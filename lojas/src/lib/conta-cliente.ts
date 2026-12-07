import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gt, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { clientes, pedidos, sessoesClientes, type Endereco } from "@/db/schema";
import { conferirSenha, gerarHashSenha } from "./auth-hash";
import { ErroNegocio } from "./erros";
import { soDigitos } from "./texto";
import { erroDeSenha, juntarEndereco, normalizarEmail, provaQueEhAMesmaPessoa, removerEnderecoDaLista, MAX_ENDERECOS } from "./conta-regras";

// Conta do cliente na vitrine: uma linha da tabela "clientes" (a mesma da área Clientes do painel)
// que ganhou senha. Este arquivo não mexe em cookies (isso fica em conta-sessao.ts).

export const DURACAO_SESSAO_MS = 60 * 86_400_000;
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export type ContaCliente = {
  id: number;
  lojaId: number;
  nome: string;
  email: string;
  telefone: string | null;
  documento: string | null;
  enderecos: Endereco[];
};

const camposConta = {
  id: clientes.id,
  lojaId: clientes.lojaId,
  nome: clientes.nome,
  email: clientes.email,
  telefone: clientes.telefone,
  documento: clientes.documento,
  enderecos: clientes.enderecos,
};

const comEmail = (lojaId: number, email: string) => and(eq(clientes.lojaId, lojaId), sql`lower(${clientes.email}) = ${email}`);

export type NovoCadastro = {
  lojaId: number;
  nome: string;
  email: string;
  telefone: string;
  documento?: string | null;
  senha: string;
  aceitePrivacidade: boolean;
  endereco?: Endereco | null;
};

/**
 * cria a conta. Se a pessoa já comprou com este e-mail e o telefone ou o CPF batem,
 * a conta nasce no cadastro que já existe e os pedidos antigos aparecem nela.
 */
export async function cadastrarConta(c: NovoCadastro): Promise<{ clienteId: number; pedidosAntigos: number }> {
  const email = normalizarEmail(c.email);
  if (!c.aceitePrivacidade) throw new ErroNegocio("Para criar a conta, aceite a política de privacidade.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErroNegocio("E-mail inválido.");
  if (c.nome.trim().length < 2) throw new ErroNegocio("Informe seu nome.");
  const tel = soDigitos(c.telefone);
  if (tel.length < 10 || tel.length > 13) throw new ErroNegocio("Telefone inválido.");
  const erroSenha = erroDeSenha(c.senha);
  if (erroSenha) throw new ErroNegocio(erroSenha);
  const senhaHash = await gerarHashSenha(c.senha);
  const documento = soDigitos(c.documento) || null;
  if (documento && documento.length !== 11 && documento.length !== 14) throw new ErroNegocio("CPF ou CNPJ inválido.");
  const agora = new Date();

  const contaRepetida = () => new ErroNegocio("Já existe uma conta com este e-mail. Use “Entrar” (ou fale com a loja se esqueceu a senha).");
  return db.transaction(async (tx) => {
    const [jaTem] = await tx.select({ id: clientes.id }).from(clientes).where(and(comEmail(c.lojaId, email), isNotNull(clientes.senhaHash)));
    if (jaTem) throw contaRepetida();

    const antigos = await tx
      .select()
      .from(clientes)
      .where(and(comEmail(c.lojaId, email), isNull(clientes.senhaHash)))
      .orderBy(desc(clientes.id));
    const meus = antigos.filter((a) => provaQueEhAMesmaPessoa(a, { telefone: tel, documento }));

    let enderecos: Endereco[] = [];
    for (const a of [...meus].reverse()) if (a.endereco) enderecos = juntarEndereco(enderecos, a.endereco);
    if (c.endereco) enderecos = juntarEndereco(enderecos, c.endereco);

    const dados = {
      nome: c.nome.trim(),
      email,
      telefone: tel,
      ...(documento ? { documento } : {}),
      senhaHash,
      contaCriadaEm: agora,
      aceitePrivacidadeEm: agora,
      enderecos,
      ...(enderecos[0] ? { endereco: enderecos[0] } : {}),
    };

    let clienteId: number;
    if (meus.length) {
      clienteId = meus[0].id;
      await tx.update(clientes).set(dados).where(eq(clientes.id, clienteId));
      // cadastros repetidos da mesma pessoa viram um só
      const outros = meus.slice(1).map((m) => m.id);
      if (outros.length) {
        await tx.update(pedidos).set({ clienteId }).where(inArray(pedidos.clienteId, outros));
        await tx.delete(clientes).where(inArray(clientes.id, outros));
      }
    } else {
      [{ id: clienteId }] = await tx
        .insert(clientes)
        .values({ lojaId: c.lojaId, ...dados })
        .returning({ id: clientes.id });
    }
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(pedidos).where(eq(pedidos.clienteId, clienteId));
    return { clienteId, pedidosAntigos: n };
  }).catch((e) => {
    // duas abas criando a mesma conta ao mesmo tempo: o índice único segura a segunda
    if ((e as { code?: string })?.code === "23505" || (e as { cause?: { code?: string } })?.cause?.code === "23505") throw contaRepetida();
    throw e;
  });
}

/** confere e-mail e senha; devolve a conta ou null (sempre gasta o mesmo tempo, exista ou não a conta) */
export async function conferirLogin(lojaId: number, emailDigitado: string, senha: string): Promise<number | null> {
  const email = normalizarEmail(emailDigitado);
  const [c] = await db
    .select({ id: clientes.id, senhaHash: clientes.senhaHash })
    .from(clientes)
    .where(and(comEmail(lojaId, email), isNotNull(clientes.senhaHash)));
  if (!c?.senhaHash) {
    await gerarHashSenha(senha);
    return null;
  }
  return (await conferirSenha(senha, c.senhaHash)) ? c.id : null;
}

/** grava a sessão e devolve o token (que vai no cookie) */
export async function criarSessao(lojaId: number, clienteId: number): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.delete(sessoesClientes).where(lt(sessoesClientes.expiraEm, new Date()));
  await db.insert(sessoesClientes).values({ id: hashToken(token), clienteId, lojaId, expiraEm: new Date(Date.now() + DURACAO_SESSAO_MS) });
  return token;
}

export async function apagarSessao(token: string) {
  await db.delete(sessoesClientes).where(eq(sessoesClientes.id, hashToken(token)));
}

/** conta dona do token, só se for desta loja e ainda tiver senha (conta excluída derruba a sessão) */
export async function contaDoToken(lojaId: number, token: string): Promise<ContaCliente | null> {
  const [c] = await db
    .select(camposConta)
    .from(sessoesClientes)
    .innerJoin(clientes, eq(clientes.id, sessoesClientes.clienteId))
    .where(
      and(
        eq(sessoesClientes.id, hashToken(token)),
        eq(sessoesClientes.lojaId, lojaId),
        eq(clientes.lojaId, lojaId),
        gt(sessoesClientes.expiraEm, new Date()),
        isNotNull(clientes.senhaHash),
      ),
    );
  return c?.email ? { ...c, email: c.email, enderecos: c.enderecos ?? [] } : null;
}

/** pedidos da conta, do mais novo para o mais antigo */
export async function pedidosDaConta(lojaId: number, clienteId: number) {
  return db
    .select({
      codigo: pedidos.codigo,
      numero: pedidos.numero,
      status: pedidos.status,
      totalCentavos: pedidos.totalCentavos,
      criadoEm: pedidos.criadoEm,
      formaPagamento: pedidos.formaPagamento,
    })
    .from(pedidos)
    .where(and(eq(pedidos.lojaId, lojaId), eq(pedidos.clienteId, clienteId)))
    .orderBy(desc(pedidos.criadoEm))
    .limit(100);
}

export async function atualizarDados(lojaId: number, clienteId: number, d: { nome: string; telefone: string; documento?: string | null }) {
  const tel = soDigitos(d.telefone);
  if (d.nome.trim().length < 2) throw new ErroNegocio("Informe seu nome.");
  if (tel.length < 10 || tel.length > 13) throw new ErroNegocio("Telefone inválido.");
  const documento = soDigitos(d.documento);
  if (documento && documento.length !== 11 && documento.length !== 14) throw new ErroNegocio("CPF ou CNPJ inválido.");
  await db
    .update(clientes)
    .set({ nome: d.nome.trim(), telefone: tel, documento: documento || null })
    .where(and(eq(clientes.id, clienteId), eq(clientes.lojaId, lojaId)));
}

async function lerEnderecos(lojaId: number, clienteId: number) {
  const [c] = await db.select({ enderecos: clientes.enderecos }).from(clientes).where(and(eq(clientes.id, clienteId), eq(clientes.lojaId, lojaId)));
  if (!c) throw new ErroNegocio("Conta não encontrada.");
  return c.enderecos ?? [];
}

export async function guardarEndereco(lojaId: number, clienteId: number, e: Endereco) {
  const lista = juntarEndereco(await lerEnderecos(lojaId, clienteId), e);
  await db.update(clientes).set({ enderecos: lista, endereco: lista[0] }).where(eq(clientes.id, clienteId));
}

export async function removerEndereco(lojaId: number, clienteId: number, indice: number) {
  const atual = await lerEnderecos(lojaId, clienteId);
  if (indice < 0 || indice >= Math.min(atual.length, MAX_ENDERECOS)) return;
  const lista = removerEnderecoDaLista(atual, indice);
  await db.update(clientes).set({ enderecos: lista }).where(eq(clientes.id, clienteId));
}

export async function trocarSenha(lojaId: number, clienteId: number, atual: string, nova: string) {
  const [c] = await db.select({ senhaHash: clientes.senhaHash }).from(clientes).where(and(eq(clientes.id, clienteId), eq(clientes.lojaId, lojaId)));
  if (!c?.senhaHash || !(await conferirSenha(atual, c.senhaHash))) throw new ErroNegocio("A senha atual não confere.");
  const erro = erroDeSenha(nova);
  if (erro) throw new ErroNegocio(erro);
  await db.update(clientes).set({ senhaHash: await gerarHashSenha(nova) }).where(eq(clientes.id, clienteId));
  // derruba as outras sessões (quem troca a senha pode estar tirando alguém da conta)
  await db.delete(sessoesClientes).where(eq(sessoesClientes.clienteId, clienteId));
}

const EM_ANDAMENTO = ["aguardando_pagamento", "pago", "separacao", "enviado"] as const;

/**
 * LGPD: apaga a conta e os dados pessoais do cadastro. Os pedidos continuam na loja
 * (a lei manda guardar o registro das vendas), mas sem nome, e-mail, telefone ou CPF no cadastro.
 * Com pedido em andamento, espera: a loja ainda precisa do contato para entregar.
 */
export async function excluirConta(lojaId: number, clienteId: number, senha: string) {
  const [c] = await db.select({ senhaHash: clientes.senhaHash }).from(clientes).where(and(eq(clientes.id, clienteId), eq(clientes.lojaId, lojaId)));
  if (!c?.senhaHash || !(await conferirSenha(senha, c.senhaHash))) throw new ErroNegocio("A senha não confere.");
  const [aberto] = await db
    .select({ numero: pedidos.numero })
    .from(pedidos)
    .where(and(eq(pedidos.clienteId, clienteId), inArray(pedidos.status, [...EM_ANDAMENTO])))
    .limit(1);
  if (aberto) {
    throw new ErroNegocio(`O pedido #${aberto.numero} ainda está em andamento. Dá para excluir a conta depois da entrega (ou peça à loja pelo WhatsApp).`);
  }
  await db.transaction(async (tx) => {
    await tx.delete(sessoesClientes).where(eq(sessoesClientes.clienteId, clienteId));
    await tx
      .update(clientes)
      .set({
        nome: "Cliente que excluiu a conta",
        email: null,
        telefone: null,
        documento: null,
        endereco: null,
        enderecos: [],
        observacoes: `Conta excluída pelo cliente em ${new Date().toLocaleDateString("pt-BR")} (LGPD).`,
        senhaHash: null,
        contaCriadaEm: null,
        aceitePrivacidadeEm: null,
      })
      .where(eq(clientes.id, clienteId));
  });
}

/**
 * "esqueci a senha" enquanto o site não manda e-mail: a loja gera no painel uma senha provisória,
 * passa ao cliente pelo WhatsApp e ele troca em Minha conta. Derruba as sessões abertas.
 */
export async function gerarSenhaProvisoria(lojaId: number, clienteId: number): Promise<string> {
  const letras = "abcdefghjkmnpqrstuvwxyz23456789";
  const senha = Array.from(randomBytes(10), (b) => letras[b % letras.length]).join("");
  const r = await db
    .update(clientes)
    .set({ senhaHash: await gerarHashSenha(senha) })
    .where(and(eq(clientes.id, clienteId), eq(clientes.lojaId, lojaId), isNotNull(clientes.senhaHash)))
    .returning({ id: clientes.id });
  if (!r.length) throw new ErroNegocio("Este cliente não tem conta no site.");
  await db.delete(sessoesClientes).where(eq(sessoesClientes.clienteId, clienteId));
  return senha;
}

/** o painel pode trocar o e-mail do cliente, mas não para o e-mail de outra conta */
export async function emailLivreParaConta(lojaId: number, clienteId: number, email: string | null): Promise<boolean> {
  if (!email) return true;
  const [outra] = await db
    .select({ id: clientes.id })
    .from(clientes)
    .where(and(comEmail(lojaId, normalizarEmail(email)), isNotNull(clientes.senhaHash), sql`${clientes.id} <> ${clienteId}`));
  return !outra;
}
