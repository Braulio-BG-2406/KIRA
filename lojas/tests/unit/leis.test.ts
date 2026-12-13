import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, fecharDb } from "@/db";
import { pedidoHistorico, pedidos } from "@/db/schema";
import { criarPedido } from "@/lib/pedidos";
import { dataDeEntrega, podeDesistir, registrarArrependimento } from "@/lib/arrependimento";
import { empresaDaLoja, empresaEmUmaLinha, faltaNaEmpresa, formatarDocumento } from "@/lib/empresa";
import { banco, criarLoja, criarProduto } from "./_banco";

const endereco = { cep: "01001000", logradouro: "Praça da Sé", numero: "1", bairro: "Sé", cidade: "São Paulo", uf: "SP" };

beforeEach(banco);
afterAll(fecharDb);

describe("quem vende (Decreto 7.962)", () => {
  it("formata CNPJ e CPF e aponta o que falta", () => {
    expect(formatarDocumento("12345678000190")).toBe("12.345.678/0001-90");
    expect(formatarDocumento("12345678901")).toBe("123.456.789-01");
    const vazia = empresaDaLoja({ slug: "nova", nome: "Nova", empresa: {} });
    expect(faltaNaEmpresa(vazia, null)).toHaveLength(4);
    const ok = empresaDaLoja({ slug: "nova", nome: "Nova", empresa: { razao: "Nova LTDA", documento: "12345678000190", endereco: "Rua A, 1 - SP" } });
    expect(faltaNaEmpresa(ok, "a@b.com")).toEqual([]);
    expect(empresaEmUmaLinha(ok)).toBe("Nova LTDA · CNPJ 12.345.678/0001-90 · Rua A, 1 - SP");
    // a Infinite já tem os dados fixos no código
    expect(empresaDaLoja({ slug: "infinite", nome: "Infinite", empresa: {} }).rotuloDocumento).toBe("CNPJ");
  });
});

describe("direito de arrependimento (CDC art. 49)", () => {
  it("vale antes da entrega e até 7 dias depois; não vale no balcão nem cancelado", () => {
    const base = { canal: "site" as const, status: "enviado" as const, arrependimentoEm: null, criadoEm: new Date("2026-12-01") };
    expect(podeDesistir(base, null)).toBe(true);
    const entregue = { ...base, status: "entregue" as const };
    const agora = new Date("2026-12-10T12:00:00Z");
    expect(podeDesistir(entregue, new Date("2026-12-05T12:00:00Z"), agora)).toBe(true);
    expect(podeDesistir(entregue, new Date("2026-12-02T12:00:00Z"), agora)).toBe(false);
    expect(podeDesistir({ ...base, canal: "loja_fisica" }, null)).toBe(false);
    expect(podeDesistir({ ...base, status: "cancelado" }, null)).toBe(false);
    expect(podeDesistir({ ...base, arrependimentoEm: new Date() }, null)).toBe(false);
  });

  it("registra o pedido de desistência com protocolo e histórico, uma vez só", async () => {
    const loja = await criarLoja();
    const { variante } = await criarProduto(loja.id, "Relógio", 10000, 5);
    const p = await criarPedido({
      lojaId: loja.id,
      cliente: { nome: "Ana", email: "ana@x.com", telefone: "11999990000" },
      itens: [{ varianteId: variante.id, quantidade: 1 }],
      entrega: { metodo: "entrega", descricao: "", endereco },
      formaPagamento: "pix",
      canal: "site",
    });
    const protocolo = await registrarArrependimento(loja.id, p.codigo.toLowerCase(), "Não serviu");
    expect(protocolo).toMatch(new RegExp(`^ARR-${p.numero}-\\d{8}$`));
    const [depois] = await db.select().from(pedidos).where(eq(pedidos.id, p.id));
    expect(depois.arrependimentoEm).toBeInstanceOf(Date);
    expect(depois.arrependimentoMotivo).toBe("Não serviu");
    expect(await registrarArrependimento(loja.id, p.codigo, "de novo")).toBe(protocolo);
    const notas = (await db.select().from(pedidoHistorico).where(eq(pedidoHistorico.pedidoId, p.id))).filter((h) => h.nota?.includes("arrependimento"));
    expect(notas).toHaveLength(1);
    await expect(registrarArrependimento(loja.id, "NAOEXISTE", "")).rejects.toThrow(/não encontrado/);
  });

  it("depois de 7 dias da entrega o site recusa", async () => {
    const loja = await criarLoja();
    const { variante } = await criarProduto(loja.id, "Relógio", 10000, 5);
    const p = await criarPedido({
      lojaId: loja.id,
      cliente: { nome: "Bia", telefone: "11988887777" },
      itens: [{ varianteId: variante.id, quantidade: 1 }],
      entrega: { metodo: "retirada", descricao: "" },
      formaPagamento: "pix",
      canal: "site",
      jaPago: true,
    });
    await db.update(pedidos).set({ status: "entregue" }).where(eq(pedidos.id, p.id));
    await db.insert(pedidoHistorico).values({ pedidoId: p.id, status: "entregue", criadoEm: new Date(Date.now() - 10 * 86_400_000) });
    expect(await dataDeEntrega(p.id)).toBeInstanceOf(Date);
    await expect(registrarArrependimento(loja.id, p.codigo, "")).rejects.toThrow(/prazo/);
  });
});
