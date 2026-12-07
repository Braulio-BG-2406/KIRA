import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { custoHistorico, lancamentos, produtos, variantes, type Loja } from "@/db/schema";
import { ErroNegocio } from "./erros";
import { lerReais } from "./dinheiro";
import { hojeSP } from "./datas";
import { semAcentos } from "./texto";
import { categoriaDaDespesa } from "./categorias-financeiro";
import { CATEGORIAS_FORA_DA_DRE, markupEMargem } from "./dre-contas";
import { criarLancamento } from "./financeiro";

// A Kira registra custos pelo Telegram: custo de um produto e despesas do mês.
// Nada é apagado por aqui.

const LIMITE_VALOR = 100_000_000; // R$ 1 milhão

/** valor em reais (número ou texto "1.234,56") ou em centavos (inteiro) -> centavos > 0 */
export function valorEmCentavos(reais: unknown, centavos: unknown, campo: string): number {
  let v: number | null = null;
  if (centavos != null && centavos !== "") {
    if (typeof centavos !== "number" || !Number.isInteger(centavos)) throw new ErroNegocio(`${campo}Centavos precisa ser número inteiro (R$ 12,50 = 1250).`);
    v = centavos;
  } else if (typeof reais === "number") {
    if (!Number.isFinite(reais)) throw new ErroNegocio(`${campo} inválido.`);
    v = Math.round(reais * 100);
  } else if (typeof reais === "string") {
    v = lerReais(reais);
    if (v == null) throw new ErroNegocio(`Não entendi o valor "${reais}". Use 1.234,56 ou 1234.56.`);
  } else {
    throw new ErroNegocio(`Informe o ${campo} (ex.: "${campo}": "149,90").`);
  }
  if (!(v > 0)) throw new ErroNegocio(`O ${campo} precisa ser maior que zero.`);
  if (v > LIMITE_VALOR) throw new ErroNegocio(`O ${campo} passou de R$ 1 milhão: confira o valor.`);
  return v;
}

const norm = (t: string) => semAcentos(t).toLowerCase().replace(/\s+/g, " ").trim();

export const CorpoCustoProduto = z.object({
  id: z.number().int().positive().optional().nullable(),
  sku: z.string().trim().max(80).optional().nullable(),
  produto: z.string().trim().max(160).optional().nullable(),
  variacao: z.string().trim().max(80).optional().nullable(),
  custo: z.union([z.number(), z.string().max(30)]).optional().nullable(),
  custoCentavos: z.number().optional().nullable(),
  nota: z.string().trim().max(300).optional().nullable(),
});

type Achado = { produtoId: number; nome: string; varianteId?: number };

/** procura o produto por id, SKU ou nome aproximado */
async function acharProduto(lojaId: number, c: z.infer<typeof CorpoCustoProduto>): Promise<Achado[]> {
  if (c.id) {
    const [p] = await db.select({ id: produtos.id, nome: produtos.nome }).from(produtos).where(and(eq(produtos.id, c.id), eq(produtos.lojaId, lojaId)));
    return p ? [{ produtoId: p.id, nome: p.nome }] : [];
  }
  if (c.sku) {
    const lista = await db
      .select({ id: produtos.id, nome: produtos.nome, vid: variantes.id })
      .from(variantes)
      .innerJoin(produtos, eq(produtos.id, variantes.produtoId))
      .where(and(eq(produtos.lojaId, lojaId), sql`lower(${variantes.sku}) = lower(${c.sku})`));
    return lista.map((l) => ({ produtoId: l.id, nome: l.nome, varianteId: l.vid }));
  }
  const termo = norm(c.produto ?? "");
  if (termo.length < 2) throw new ErroNegocio('Diga qual produto: "id", "sku" ou "produto" (o nome).');
  const todos = await db.select({ id: produtos.id, nome: produtos.nome }).from(produtos).where(eq(produtos.lojaId, lojaId)).orderBy(asc(produtos.nome));
  const exatos = todos.filter((p) => norm(p.nome) === termo);
  if (exatos.length) return exatos.map((p) => ({ produtoId: p.id, nome: p.nome }));
  // todas as palavras do que o dono falou aparecem no nome (em qualquer ordem)
  const palavras = termo.split(" ").filter((w) => w.length > 1);
  return todos.filter((p) => palavras.every((w) => norm(p.nome).includes(w))).map((p) => ({ produtoId: p.id, nome: p.nome }));
}

export type ResultadoCusto =
  | {
      ok: true;
      produto: { id: number; nome: string };
      variacoes: {
        nome: string;
        sku: string | null;
        precoCentavos: number;
        custoAnteriorCentavos: number;
        custoNovoCentavos: number;
        markup: number | null;
        margemPct: number | null;
      }[];
    }
  | { ok: false; erro: string; opcoes?: { id: number; nome: string; variacoes: string[] }[] };

export async function atualizarCustoPelaKira(loja: Loja, corpo: z.infer<typeof CorpoCustoProduto>): Promise<ResultadoCusto> {
  const custo = valorEmCentavos(corpo.custo, corpo.custoCentavos, "custo");
  const achados = await acharProduto(loja.id, corpo);
  const ids = [...new Set(achados.map((a) => a.produtoId))];
  if (ids.length === 0) return { ok: false, erro: "Não achei esse produto. Confira o nome ou mande o SKU." };
  if (ids.length > 1) {
    const vs = await db.select({ produtoId: variantes.produtoId, nome: variantes.nome }).from(variantes).where(inArray(variantes.produtoId, ids)).orderBy(asc(variantes.ordem));
    return {
      ok: false,
      erro: `Achei ${ids.length} produtos parecidos. Nada foi alterado: diga qual é (pelo id ou nome completo).`,
      opcoes: ids.slice(0, 15).map((id) => ({
        id,
        nome: achados.find((a) => a.produtoId === id)!.nome,
        variacoes: vs.filter((v) => v.produtoId === id).map((v) => v.nome),
      })),
    };
  }
  const produtoId = ids[0];
  const nome = achados[0].nome;
  const todas = await db.select().from(variantes).where(eq(variantes.produtoId, produtoId)).orderBy(asc(variantes.ordem));
  let alvo = todas;
  const porSku = achados.find((a) => a.varianteId)?.varianteId;
  if (corpo.variacao) {
    const t = norm(corpo.variacao);
    alvo = todas.filter((v) => norm(v.nome) === t);
    if (alvo.length === 0) alvo = todas.filter((v) => norm(v.nome).includes(t));
    if (alvo.length !== 1) {
      return {
        ok: false,
        erro: alvo.length ? `Mais de uma variação com "${corpo.variacao}". Nada foi alterado.` : `O produto não tem a variação "${corpo.variacao}". Nada foi alterado.`,
        opcoes: [{ id: produtoId, nome, variacoes: todas.map((v) => v.nome) }],
      };
    }
  } else if (porSku) {
    alvo = todas.filter((v) => v.id === porSku);
  }
  // sem variação: o custo vale para todas as variações do produto

  const nota = corpo.nota?.trim() || "Informado pela Kira";
  await db.transaction(async (tx) => {
    for (const v of alvo) {
      if (v.custoCentavos === custo) continue;
      await tx.update(variantes).set({ custoCentavos: custo }).where(eq(variantes.id, v.id));
      await tx.insert(custoHistorico).values({ lojaId: loja.id, varianteId: v.id, custoAnteriorCentavos: v.custoCentavos, custoNovoCentavos: custo, origem: "kira", nota });
    }
  });
  return {
    ok: true,
    produto: { id: produtoId, nome },
    variacoes: alvo.map((v) => ({
      nome: v.nome,
      sku: v.sku,
      precoCentavos: v.precoCentavos,
      custoAnteriorCentavos: v.custoCentavos,
      custoNovoCentavos: custo,
      ...markupEMargem(v.precoCentavos, custo),
    })),
  };
}

export const CorpoDespesa = z.object({
  valor: z.union([z.number(), z.string().max(30)]).optional().nullable(),
  valorCentavos: z.number().optional().nullable(),
  descricao: z.string({ required_error: "Informe a descrição (ex.: Anúncio no Instagram)." }).trim().min(2, "Descrição muito curta.").max(200, "Descrição muito longa (máximo 200)."),
  categoria: z.string().trim().max(60).optional().nullable(),
  data: z.string().trim().max(10).optional().nullable(),
  pago: z.boolean().optional().nullable(),
});

/** "2026-12-07", "07/12/2026" ou "07/12" -> "AAAA-MM-DD"; vazio = hoje */
export function lerData(t: string | null | undefined): string {
  const s = (t ?? "").trim();
  if (!s) return hojeSP();
  let d: string | null = null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) d = s;
  m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/);
  if (m) {
    const ano = m[3] ? (m[3].length === 2 ? `20${m[3]}` : m[3]) : hojeSP().slice(0, 4);
    d = `${ano}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  if (!d) throw new ErroNegocio(`Data "${s}" inválida. Use 07/12/2026 ou 2026-12-07.`);
  const dt = new Date(`${d}T12:00:00Z`);
  if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== d) throw new ErroNegocio(`Data "${s}" não existe.`);
  return d;
}

export async function lancarDespesaDaKira(loja: Loja, corpo: z.infer<typeof CorpoDespesa>) {
  const valorCentavos = valorEmCentavos(corpo.valor, corpo.valorCentavos, "valor");
  const data = lerData(corpo.data);
  const categoria = categoriaDaDespesa(corpo.categoria || corpo.descricao);
  const mes = data.slice(0, 7);
  const proximo = (() => {
    const [a, m] = mes.split("-").map(Number);
    return m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, "0")}-01`;
  })();
  const avisos: string[] = [];
  // mesma despesa no mesmo dia: lança assim mesmo, mas avisa (pode ser repetição)
  const [igual] = await db
    .select({ id: lancamentos.id })
    .from(lancamentos)
    .where(
      and(
        eq(lancamentos.lojaId, loja.id),
        eq(lancamentos.tipo, "despesa"),
        eq(lancamentos.vencimento, data),
        eq(lancamentos.valorCentavos, valorCentavos),
        sql`lower(${lancamentos.descricao}) = lower(${corpo.descricao})`,
        sql`${lancamentos.status} <> 'cancelado'`,
      ),
    )
    .limit(1);
  if (igual) avisos.push("Já havia uma despesa igual nesse dia. Se foi repetida, cancele uma delas no painel (Financeiro).");
  if (CATEGORIAS_FORA_DA_DRE.includes(categoria)) avisos.push("Compra de mercadoria não entra nos custos operacionais: o custo das peças já entra na DRE quando elas são vendidas. O melhor é lançar pela tela Compras, que também atualiza o estoque e o custo.");
  const novo = await criarLancamento({ lojaId: loja.id, tipo: "despesa", categoria, descricao: corpo.descricao, valorCentavos, vencimento: data, pago: corpo.pago ?? true });
  const [tot] = await db
    .select({ total: sql<number>`coalesce(sum(${lancamentos.valorCentavos}), 0)::int` })
    .from(lancamentos)
    .where(
      and(
        eq(lancamentos.lojaId, loja.id),
        eq(lancamentos.tipo, "despesa"),
        sql`${lancamentos.status} <> 'cancelado'`,
        sql`${lancamentos.compraId} is null`,
        sql`${lancamentos.categoria} not in (${sql.join(CATEGORIAS_FORA_DA_DRE.map((c) => sql`${c}`), sql`, `)})`,
        sql`${lancamentos.vencimento} >= ${`${mes}-01`}`,
        sql`${lancamentos.vencimento} < ${proximo}`,
      ),
    );
  return {
    id: novo.id,
    descricao: novo.descricao,
    categoria,
    valorCentavos,
    data,
    pago: novo.status === "pago",
    custosOperacionaisDoMesCentavos: tot.total,
    mes,
    avisos,
  };
}
