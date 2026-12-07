import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, fecharDb } from "@/db";
import { clientes, pedidos, sessoesClientes } from "@/db/schema";
import { criarPedido, marcarComoPago, type NovoPedido } from "@/lib/pedidos";
import {
  cadastrarConta,
  conferirLogin,
  contaDoToken,
  criarSessao,
  excluirConta,
  guardarEndereco,
  pedidosDaConta,
  removerEndereco,
  trocarSenha,
} from "@/lib/conta-cliente";
import { erroDeSenha, juntarEndereco, provaQueEhAMesmaPessoa, telefoneComparavel } from "@/lib/conta-regras";
import { ErroNegocio } from "@/lib/erros";
import { banco, criarLoja, criarProduto } from "./_banco";

const endereco = { cep: "01001000", logradouro: "Praça da Sé", numero: "1", bairro: "Sé", cidade: "São Paulo", uf: "SP" };
const outroEndereco = { cep: "20040002", logradouro: "Rua do Ouvidor", numero: "50", bairro: "Centro", cidade: "Rio de Janeiro", uf: "RJ" };

function compra(lojaId: number, varianteId: number, cliente: NovoPedido["cliente"], extra: Partial<NovoPedido> = {}): NovoPedido {
  return {
    lojaId,
    cliente,
    itens: [{ varianteId, quantidade: 1 }],
    entrega: { metodo: "entrega", descricao: "", endereco },
    formaPagamento: "pix",
    canal: "site",
    ...extra,
  };
}

const maria = { nome: "Maria Souza", email: "maria@email.com", telefone: "(11) 99999-0000" };
const cadastroMaria = { nome: "Maria Souza", email: "Maria@Email.com", telefone: "11999990000", senha: "segredo-forte-1", aceitePrivacidade: true };

beforeEach(banco);
afterAll(fecharDb);

describe("regras da conta", () => {
  it("compara telefone com e sem 55 e exige telefone ou CPF iguais", () => {
    expect(telefoneComparavel("+55 (11) 99999-0000")).toBe("11999990000");
    expect(provaQueEhAMesmaPessoa({ telefone: "5511999990000" }, { telefone: "(11) 99999-0000" })).toBe(true);
    expect(provaQueEhAMesmaPessoa({ telefone: "11999990000" }, { telefone: "11888880000" })).toBe(false);
    expect(provaQueEhAMesmaPessoa({ telefone: "11999990000", documento: "12345678901" }, { telefone: "1", documento: "123.456.789-01" })).toBe(true);
    // cadastro vazio não prova nada
    expect(provaQueEhAMesmaPessoa({}, { telefone: "", documento: "" })).toBe(false);
  });

  it("senha fraca é recusada", () => {
    expect(erroDeSenha("1234")).toMatch(/8 caracteres/);
    expect(erroDeSenha("11111111")).toMatch(/fácil/);
    expect(erroDeSenha("relogio-azul-77")).toBeNull();
  });

  it("endereços: o último usado vai para o começo, sem repetir, até 5", () => {
    let lista = juntarEndereco([], endereco);
    lista = juntarEndereco(lista, outroEndereco);
    lista = juntarEndereco(lista, { ...endereco, cep: "01001-000" });
    expect(lista.map((e) => e.uf)).toEqual(["SP", "RJ"]);
    for (let i = 0; i < 10; i++) lista = juntarEndereco(lista, { ...endereco, numero: String(100 + i) });
    expect(lista).toHaveLength(5);
  });
});

describe("conta do cliente", () => {
  it("cria a conta com senha em hash e entra com e-mail e senha", async () => {
    const loja = await criarLoja();
    const { clienteId, pedidosAntigos } = await cadastrarConta({ lojaId: loja.id, ...cadastroMaria });
    expect(pedidosAntigos).toBe(0);
    const [c] = await db.select().from(clientes).where(eq(clientes.id, clienteId));
    expect(c.email).toBe("maria@email.com");
    expect(c.senhaHash).toMatch(/^scrypt\$/);
    expect(c.senhaHash).not.toContain("segredo");
    expect(c.aceitePrivacidadeEm).toBeInstanceOf(Date);
    expect(await conferirLogin(loja.id, " MARIA@email.com ", "segredo-forte-1")).toBe(clienteId);
    expect(await conferirLogin(loja.id, "maria@email.com", "errada-123456")).toBeNull();
    expect(await conferirLogin(loja.id, "ninguem@email.com", "segredo-forte-1")).toBeNull();
  });

  it("exige aceite da privacidade e não repete e-mail", async () => {
    const loja = await criarLoja();
    await expect(cadastrarConta({ lojaId: loja.id, ...cadastroMaria, aceitePrivacidade: false })).rejects.toThrow(/privacidade/);
    await cadastrarConta({ lojaId: loja.id, ...cadastroMaria });
    await expect(cadastrarConta({ lojaId: loja.id, ...cadastroMaria })).rejects.toThrow(ErroNegocio);
    // outra loja: conta separada
    const outra = await criarLoja("outra");
    await expect(cadastrarConta({ lojaId: outra.id, ...cadastroMaria })).resolves.toBeTruthy();
  });

  it("pedidos antigos com o mesmo e-mail e telefone aparecem na conta", async () => {
    const loja = await criarLoja();
    const { variante } = await criarProduto(loja.id, "Relógio", 10000, 10);
    await criarPedido(compra(loja.id, variante.id, maria));
    await criarPedido(compra(loja.id, variante.id, { ...maria, email: "MARIA@email.com" }));
    const { clienteId, pedidosAntigos } = await cadastrarConta({ lojaId: loja.id, ...cadastroMaria });
    expect(pedidosAntigos).toBe(2);
    expect(await pedidosDaConta(loja.id, clienteId)).toHaveLength(2);
    // o cadastro do painel virou a conta (não duplicou)
    expect(await db.select().from(clientes)).toHaveLength(1);
    const [c] = await db.select().from(clientes);
    expect(c.enderecos).toHaveLength(1);
  });

  it("só o e-mail não basta: alguém com outro telefone não leva os pedidos de outra pessoa", async () => {
    const loja = await criarLoja();
    const { variante } = await criarProduto(loja.id, "Relógio", 10000, 10);
    await criarPedido(compra(loja.id, variante.id, maria));
    // um estranho compra com o e-mail da Maria e outro telefone: não mexe no cadastro dela
    await criarPedido(compra(loja.id, variante.id, { nome: "Estranho", email: "maria@email.com", telefone: "21988887777" }));
    const cadMaria = (await db.select().from(clientes)).find((c) => c.nome === "Maria Souza")!;
    expect(cadMaria.telefone).toBe("11999990000");
    // e cria a conta com esse telefone: leva só o pedido dele
    const r = await cadastrarConta({ lojaId: loja.id, ...cadastroMaria, nome: "Estranho", telefone: "21988887777" });
    expect(r.pedidosAntigos).toBe(1);
    const [p] = await db.select().from(pedidos).where(eq(pedidos.clienteId, cadMaria.id));
    expect(p).toBeTruthy();
  });

  it("logado, o pedido entra na conta e guarda o endereço; visitante com mesmo e-mail e telefone também", async () => {
    const loja = await criarLoja();
    const { variante } = await criarProduto(loja.id, "Relógio", 10000, 10);
    const { clienteId } = await cadastrarConta({ lojaId: loja.id, ...cadastroMaria });
    await criarPedido(compra(loja.id, variante.id, maria, { contaClienteId: clienteId, entrega: { metodo: "entrega", descricao: "", endereco: outroEndereco } }));
    await criarPedido(compra(loja.id, variante.id, { ...maria, nome: "Outro Nome" }));
    const lista = await pedidosDaConta(loja.id, clienteId);
    expect(lista).toHaveLength(2);
    const [c] = await db.select().from(clientes).where(eq(clientes.id, clienteId));
    expect(c.enderecos[0].uf).toBe("RJ");
    // o pedido do visitante não muda o nome da conta
    expect(c.nome).toBe("Maria Souza");
    // a conta de outra loja não serve
    const outra = await criarLoja("outra");
    const { variante: v2 } = await criarProduto(outra.id, "Anel", 5000, 3);
    const p = await criarPedido(compra(outra.id, v2.id, maria, { contaClienteId: clienteId }));
    expect(p.clienteId).not.toBe(clienteId);
  });

  it("sessão vale só na loja dela e cai quando a senha muda", async () => {
    const loja = await criarLoja();
    const outra = await criarLoja("outra");
    const { clienteId } = await cadastrarConta({ lojaId: loja.id, ...cadastroMaria });
    const token = await criarSessao(loja.id, clienteId);
    expect((await contaDoToken(loja.id, token))?.id).toBe(clienteId);
    expect(await contaDoToken(outra.id, token)).toBeNull();
    expect(await contaDoToken(loja.id, "token-inventado")).toBeNull();
    // o banco guarda só o hash do token
    const [s] = await db.select().from(sessoesClientes);
    expect(s.id).not.toBe(token);
    await expect(trocarSenha(loja.id, clienteId, "errada-000000", "nova-senha-123")).rejects.toThrow(/não confere/);
    await trocarSenha(loja.id, clienteId, "segredo-forte-1", "nova-senha-123");
    expect(await contaDoToken(loja.id, token)).toBeNull();
    expect(await conferirLogin(loja.id, "maria@email.com", "nova-senha-123")).toBe(clienteId);
  });

  it("endereços salvos: guardar e remover", async () => {
    const loja = await criarLoja();
    const { clienteId } = await cadastrarConta({ lojaId: loja.id, ...cadastroMaria, endereco });
    await guardarEndereco(loja.id, clienteId, outroEndereco);
    let [c] = await db.select().from(clientes).where(eq(clientes.id, clienteId));
    expect(c.enderecos.map((e) => e.uf)).toEqual(["RJ", "SP"]);
    await removerEndereco(loja.id, clienteId, 0);
    [c] = await db.select().from(clientes).where(eq(clientes.id, clienteId));
    expect(c.enderecos.map((e) => e.uf)).toEqual(["SP"]);
  });

  it("excluir conta (LGPD): espera pedido em andamento, depois apaga os dados e mantém o pedido", async () => {
    const loja = await criarLoja();
    const { variante } = await criarProduto(loja.id, "Relógio", 10000, 10);
    const { clienteId } = await cadastrarConta({ lojaId: loja.id, ...cadastroMaria, documento: "123.456.789-01" });
    const p = await criarPedido(compra(loja.id, variante.id, maria, { contaClienteId: clienteId }));
    const token = await criarSessao(loja.id, clienteId);
    await expect(excluirConta(loja.id, clienteId, "senha-errada-1")).rejects.toThrow(/não confere/);
    await expect(excluirConta(loja.id, clienteId, "segredo-forte-1")).rejects.toThrow(/andamento/);
    await marcarComoPago(p.id);
    await db.update(pedidos).set({ status: "entregue" }).where(eq(pedidos.id, p.id));
    await excluirConta(loja.id, clienteId, "segredo-forte-1");
    const [c] = await db.select().from(clientes).where(eq(clientes.id, clienteId));
    expect(c).toMatchObject({ email: null, telefone: null, documento: null, senhaHash: null, enderecos: [] });
    expect(await contaDoToken(loja.id, token)).toBeNull();
    expect(await db.select().from(pedidos)).toHaveLength(1);
    // o e-mail fica livre para uma conta nova
    await expect(cadastrarConta({ lojaId: loja.id, ...cadastroMaria })).resolves.toMatchObject({ pedidosAntigos: 0 });
  });
});

describe("senha provisória (painel)", () => {
  it("troca a senha, derruba as sessões e recusa quem não tem conta", async () => {
    const { gerarSenhaProvisoria, emailLivreParaConta } = await import("@/lib/conta-cliente");
    const loja = await criarLoja();
    const { variante } = await criarProduto(loja.id, "Relógio", 10000, 10);
    const { clienteId } = await cadastrarConta({ lojaId: loja.id, ...cadastroMaria });
    const token = await criarSessao(loja.id, clienteId);
    const senha = await gerarSenhaProvisoria(loja.id, clienteId);
    expect(senha).toHaveLength(10);
    expect(await contaDoToken(loja.id, token)).toBeNull();
    expect(await conferirLogin(loja.id, "maria@email.com", senha)).toBe(clienteId);
    const p = await criarPedido(compra(loja.id, variante.id, { nome: "Sem Conta", email: "sem@conta.com", telefone: "11911112222" }));
    await expect(gerarSenhaProvisoria(loja.id, p.clienteId!)).rejects.toThrow(/não tem conta/);
    expect(await emailLivreParaConta(loja.id, p.clienteId!, "MARIA@email.com")).toBe(false);
    expect(await emailLivreParaConta(loja.id, clienteId, "maria@email.com")).toBe(true);
  });
});
