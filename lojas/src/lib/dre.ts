import "server-only";
import { and, asc, eq, gte, inArray, isNull, lt, lte, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { CUSTOS_PADRAO, lancamentos, type CustoFixo, lojaCustos, pedidoItens, pedidos, produtos, variantes, type ConfigCustos } from "@/db/schema";
import { diaSP, hojeSP, somarDias } from "./datas";
import { calcularDre, indicadoresDeEstoque, metaDeVendas, progressoDaMeta, type Dre, type PedidoDre } from "./dre-contas";

export type PeriodoDre = { de: string; ate: string; inicio: Date; fim: Date; rotulo: string; mes: string | null };

const MES_OK = /^\d{4}-(0[1-9]|1[0-2])$/;
const DIA_OK = /^\d{4}-\d{2}-\d{2}$/;

export function deslocarMes(mes: string, n: number): string {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function ultimoDia(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
}

const nomeDoMes = (mes: string) => {
  const t = new Date(`${mes}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const dataBR = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export function periodoDoMes(mes?: string | null): PeriodoDre {
  const m = mes && MES_OK.test(mes) ? mes : hojeSP().slice(0, 7);
  const de = `${m}-01`;
  const ate = ultimoDia(m);
  return { de, ate, inicio: diaSP(de), fim: somarDias(diaSP(ate), 1), rotulo: nomeDoMes(m), mes: m };
}

/** período livre "AAAA-MM-DD" a "AAAA-MM-DD"; inválido = mês atual */
export function periodoLivre(de?: string | null, ate?: string | null): PeriodoDre {
  if (!de || !ate || !DIA_OK.test(de) || !DIA_OK.test(ate)) return periodoDoMes();
  const [a, b] = de <= ate ? [de, ate] : [ate, de];
  // mês inteiro vira período do mês (com o nome bonito)
  if (a.endsWith("-01") && b === ultimoDia(a.slice(0, 7))) return periodoDoMes(a.slice(0, 7));
  return { de: a, ate: b, inicio: diaSP(a), fim: somarDias(diaSP(b), 1), rotulo: `${dataBR(a)} a ${dataBR(b)}`, mes: null };
}

/** o período de antes, do mesmo tamanho (mês: o mês anterior) */
export function periodoAnterior(p: PeriodoDre): PeriodoDre {
  if (p.mes) return periodoDoMes(deslocarMes(p.mes, -1));
  const dias = Math.round((p.fim.getTime() - p.inicio.getTime()) / 86_400_000);
  const fim = p.inicio;
  const inicio = somarDias(fim, -dias);
  const de = hojeSP(inicio);
  const ate = hojeSP(somarDias(fim, -1));
  return { de, ate, inicio, fim, rotulo: `${dataBR(de)} a ${dataBR(ate)}`, mes: null };
}

export async function custosDaLoja(lojaId: number): Promise<ConfigCustos> {
  const [l] = await db.select().from(lojaCustos).where(eq(lojaCustos.lojaId, lojaId));
  return { ...CUSTOS_PADRAO, ...(l?.config ?? {}) };
}

export async function salvarCustos(lojaId: number, config: ConfigCustos) {
  await db
    .insert(lojaCustos)
    .values({ lojaId, config })
    .onConflictDoUpdate({ target: lojaCustos.lojaId, set: { config, atualizadoEm: new Date() } });
}

/** pedidos pagos (sem cancelados) pela data do pagamento */
async function pedidosDoPeriodo(lojaId: number, p: PeriodoDre): Promise<PedidoDre[]> {
  const dataPgto = sql`coalesce(${pedidos.pagoEm}, ${pedidos.criadoEm})`;
  const lista = await db
    .select()
    .from(pedidos)
    .where(and(eq(pedidos.lojaId, lojaId), eq(pedidos.statusPagamento, "aprovado"), ne(pedidos.status, "cancelado"), gte(dataPgto, p.inicio), lt(dataPgto, p.fim)))
    .orderBy(asc(pedidos.numero));
  if (lista.length === 0) return [];
  const itens = await db
    .select({ i: pedidoItens, custoAtual: variantes.custoCentavos })
    .from(pedidoItens)
    .leftJoin(variantes, eq(variantes.id, pedidoItens.varianteId))
    .where(inArray(pedidoItens.pedidoId, lista.map((x) => x.id)));
  return lista.map((x) => ({
    numero: x.numero,
    canal: x.canal,
    formaPagamento: x.formaPagamento,
    mpTipoPagamento: x.mpTipoPagamento,
    taxaPagamentoCentavos: x.taxaPagamentoCentavos,
    subtotalCentavos: x.subtotalCentavos,
    freteCentavos: x.freteCentavos,
    descontoCentavos: x.descontoCentavos,
    descontoPixCentavos: x.descontoPixCentavos,
    totalCentavos: x.totalCentavos,
    metodoEntrega: x.entrega?.metodo === "entrega" ? "entrega" : "retirada",
    itens: itens
      .filter((r) => r.i.pedidoId === x.id)
      .map(({ i, custoAtual }) => ({
        produto: i.produtoNome,
        variacao: i.varianteNome,
        quantidade: i.quantidade,
        precoUnitCentavos: i.precoUnitCentavos,
        custoUnitCentavos: i.custoUnitCentavos,
        custoAtualCentavos: custoAtual,
      })),
  }));
}

/** despesas do Financeiro (pelo vencimento), menos as canceladas e as compras de mercadoria */
async function despesasDoPeriodo(lojaId: number, p: PeriodoDre) {
  return db
    .select({ categoria: lancamentos.categoria, valorCentavos: sql<number>`sum(${lancamentos.valorCentavos})::int` })
    .from(lancamentos)
    .where(
      and(
        eq(lancamentos.lojaId, lojaId),
        eq(lancamentos.tipo, "despesa"),
        ne(lancamentos.status, "cancelado"),
        isNull(lancamentos.compraId),
        gte(lancamentos.vencimento, p.de),
        lte(lancamentos.vencimento, p.ate),
      ),
    )
    .groupBy(lancamentos.categoria);
}

export async function dreDoPeriodo(lojaId: number, p: PeriodoDre, config?: ConfigCustos): Promise<Dre> {
  const [ps, ds, c] = await Promise.all([pedidosDoPeriodo(lojaId, p), despesasDoPeriodo(lojaId, p), config ?? custosDaLoja(lojaId)]);
  return calcularDre(ps, ds, c);
}

/** todas as variações com estoque, preço e custo (para o estoque e a tabela de precificação) */
export async function variantesDaLoja(lojaId: number) {
  return db
    .select({
      produtoId: produtos.id,
      produto: produtos.nome,
      variacao: variantes.nome,
      sku: variantes.sku,
      estoque: variantes.estoque,
      precoCentavos: variantes.precoCentavos,
      custoCentavos: variantes.custoCentavos,
      ativo: sql<boolean>`${produtos.ativo} and ${variantes.ativo}`,
    })
    .from(variantes)
    .innerJoin(produtos, eq(produtos.id, variantes.produtoId))
    .where(eq(produtos.lojaId, lojaId))
    .orderBy(asc(produtos.nome), asc(variantes.ordem));
}

export async function estoqueDaLoja(lojaId: number) {
  return indicadoresDeEstoque(await variantesDaLoja(lojaId));
}

/** DRE do período, a do período anterior, o estoque e a configuração, de uma vez */
export async function relatorioDre(lojaId: number, p: PeriodoDre) {
  const config = await custosDaLoja(lojaId);
  const anterior = periodoAnterior(p);
  const [atual, antes, estoque] = await Promise.all([dreDoPeriodo(lojaId, p, config), dreDoPeriodo(lojaId, anterior, config), estoqueDaLoja(lojaId)]);
  return { periodo: p, anterior, atual, antes, estoque, config };
}

/** custos fixos da lista que ainda não viraram despesa no mês (comparando pela descrição) */
export async function custosFixosPendentes(lojaId: number, mes: string, fixos: CustoFixo[]) {
  if (fixos.length === 0) return [];
  const p = periodoDoMes(mes);
  const ja = await db
    .select({ descricao: lancamentos.descricao })
    .from(lancamentos)
    .where(and(eq(lancamentos.lojaId, lojaId), eq(lancamentos.tipo, "despesa"), ne(lancamentos.status, "cancelado"), gte(lancamentos.vencimento, p.de), lte(lancamentos.vencimento, p.ate)));
  const nomes = new Set(ja.map((l) => l.descricao.trim().toLowerCase()));
  return fixos.filter((f) => !nomes.has(f.nome.trim().toLowerCase()));
}

/** lança no Financeiro (a pagar, dia 1º do mês) os custos fixos que faltam; não repete os já lançados */
export async function lancarCustosFixos(lojaId: number, mes: string) {
  if (!MES_OK.test(mes)) throw new Error("mês inválido");
  const { custosFixos } = await custosDaLoja(lojaId);
  const faltam = await custosFixosPendentes(lojaId, mes, custosFixos);
  if (faltam.length) {
    await db.insert(lancamentos).values(
      faltam.map((f) => ({
        lojaId,
        tipo: "despesa" as const,
        categoria: f.categoria || "Outras despesas",
        descricao: f.nome.trim(),
        valorCentavos: f.valorCentavos,
        vencimento: `${mes}-01`,
        status: "pendente" as const,
      })),
    );
  }
  return { lancados: faltam.length, totalCentavos: faltam.reduce((s, f) => s + f.valorCentavos, 0) };
}

/**
 * Meta de vendas do mês (pela estrutura de custos e pelo estoque) e quanto já foi vendido.
 * O ticket médio e as peças por pedido vêm dos 3 meses fechados anteriores.
 */
export async function metaDoMes(lojaId: number, hoje = hojeSP()) {
  const mes = hoje.slice(0, 7);
  const p = periodoDoMes(mes);
  const historicoP = periodoLivre(periodoDoMes(deslocarMes(mes, -3)).de, periodoDoMes(deslocarMes(mes, -1)).ate);
  const config = await custosDaLoja(lojaId);
  const [estoque, hist, atual] = await Promise.all([
    estoqueDaLoja(lojaId),
    dreDoPeriodo(lojaId, historicoP, config),
    dreDoPeriodo(lojaId, periodoLivre(p.de, hoje), config),
  ]);
  const meta = metaDeVendas(estoque, config, {
    meses: 3,
    pedidos: hist.pedidos,
    pecas: hist.custosVariaveis.pecas,
    receitaLiquidaCentavos: hist.receitaLiquidaCentavos,
    custosOperacionaisCentavos: hist.custosOperacionaisCentavos,
  });
  const diasNoMes = Number(p.ate.slice(8));
  const progresso = progressoDaMeta(meta, atual.receitaLiquidaCentavos, atual.pedidos, Number(hoje.slice(8)), diasNoMes);
  return { mes: p, meta, progresso, atual, estoque, config };
}
