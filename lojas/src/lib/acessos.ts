import "server-only";
import { and, desc, eq, gte, lt, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { pedidos, produtoVisualizacoesDia, produtos, visitasDia, type Loja, type OrigemVisita } from "@/db/schema";
import { diaSP, hojeSP, somarDias } from "./datas";
import { formatarReais } from "./dinheiro";
import { NOMES_ORIGEM, etapaDoCaminho, produtoDoCaminho } from "./acessos-regras";

// Acessos do site, contados pela própria loja (sem Google Analytics): visitantes por dia, de onde vieram,
// produtos mais vistos e até onde chegaram na compra. Serve o relatório diário da Kira.

export { etapaDoCaminho, origemDaVisita, produtoDoCaminho, ehRobo, NOMES_ORIGEM } from "./acessos-regras";

/** guarda os acessos por 13 meses; o resto é apagado aos poucos */
const DIAS_GUARDADOS = 400;

export type VisitaRecebida = { visitante: string; caminho: string; origem: OrigemVisita; celular: boolean };

/** soma uma página vista ao visitante do dia (e ao produto, se for página de produto) */
export async function registrarVisita(lojaId: number, v: VisitaRecebida, agora = new Date()) {
  const dia = hojeSP(agora);
  const etapa = etapaDoCaminho(v.caminho);
  await db
    .insert(visitasDia)
    .values({ lojaId, dia, visitante: v.visitante, origem: v.origem, paginas: 1, etapa, celular: v.celular })
    .onConflictDoUpdate({
      target: [visitasDia.lojaId, visitasDia.dia, visitasDia.visitante],
      set: {
        paginas: sql`least(${visitasDia.paginas} + 1, 5000)`,
        etapa: sql`greatest(${visitasDia.etapa}, ${etapa})`,
      },
    });
  const produto = produtoDoCaminho(v.caminho);
  if (produto) {
    await db
      .insert(produtoVisualizacoesDia)
      .values({ lojaId, dia, produtoSlug: produto, visualizacoes: 1 })
      .onConflictDoUpdate({
        target: [produtoVisualizacoesDia.lojaId, produtoVisualizacoesDia.dia, produtoVisualizacoesDia.produtoSlug],
        set: { visualizacoes: sql`${produtoVisualizacoesDia.visualizacoes} + 1` },
      });
  }
}

export async function apagarAcessosAntigos(agora = new Date()) {
  const limite = hojeSP(somarDias(agora, -DIAS_GUARDADOS));
  await db.delete(visitasDia).where(lt(visitasDia.dia, limite));
  await db.delete(produtoVisualizacoesDia).where(lt(produtoVisualizacoesDia.dia, limite));
}

/** o dia de ontem em São Paulo */
export function ontemSP(agora = new Date()): string {
  return hojeSP(somarDias(diaSP(hojeSP(agora)), -1));
}

function diaMais(dia: string, n: number) {
  return hojeSP(somarDias(diaSP(dia), n));
}

const conta = sql<number>`count(*)::int`;

export type AcessosDoDia = {
  loja: { slug: string; nome: string };
  dia: string;
  visitantes: number;
  novos: number;
  paginas: number;
  celular: number;
  origens: { origem: OrigemVisita; nome: string; visitantes: number }[];
  produtos: { slug: string; nome: string; visualizacoes: number }[];
  caminho: { viramProduto: number; abriramCarrinho: number; chegaramAoPagamento: number; pedidosNoSite: number };
  vendas: { pedidos: number; valorCentavos: number };
  comparacao: { diaAnterior: number; media7: number };
};

export async function acessosDoDia(loja: Loja, dia: string): Promise<AcessosDoDia> {
  const doDia = and(eq(visitasDia.lojaId, loja.id), eq(visitasDia.dia, dia));
  const inicio = diaSP(dia);
  const fim = somarDias(inicio, 1);
  const dataPgto = sql`coalesce(${pedidos.pagoEm}, ${pedidos.criadoEm})`;

  const [[geral], [novos], origens, vistos, anteriores, [pedidosSite], [vendas]] = await Promise.all([
    db
      .select({
        visitantes: conta,
        paginas: sql<number>`coalesce(sum(${visitasDia.paginas}), 0)::int`,
        celular: sql<number>`count(*) filter (where ${visitasDia.celular})::int`,
        produto: sql<number>`count(*) filter (where ${visitasDia.etapa} >= 1)::int`,
        carrinho: sql<number>`count(*) filter (where ${visitasDia.etapa} >= 2)::int`,
        pagamento: sql<number>`count(*) filter (where ${visitasDia.etapa} >= 3)::int`,
      })
      .from(visitasDia)
      .where(doDia),
    db
      .select({ q: conta })
      .from(visitasDia)
      .where(
        and(
          doDia,
          sql`not exists (select 1 from ${visitasDia} v2 where v2.loja_id = ${visitasDia.lojaId} and v2.visitante = ${visitasDia.visitante} and v2.dia < ${visitasDia.dia})`,
        ),
      ),
    db.select({ origem: visitasDia.origem, visitantes: conta }).from(visitasDia).where(doDia).groupBy(visitasDia.origem).orderBy(desc(conta)),
    db
      .select({ slug: produtoVisualizacoesDia.produtoSlug, visualizacoes: produtoVisualizacoesDia.visualizacoes, nome: produtos.nome })
      .from(produtoVisualizacoesDia)
      .leftJoin(produtos, and(eq(produtos.lojaId, produtoVisualizacoesDia.lojaId), eq(produtos.slug, produtoVisualizacoesDia.produtoSlug)))
      .where(and(eq(produtoVisualizacoesDia.lojaId, loja.id), eq(produtoVisualizacoesDia.dia, dia)))
      .orderBy(desc(produtoVisualizacoesDia.visualizacoes))
      .limit(5),
    db
      .select({ dia: visitasDia.dia, q: conta })
      .from(visitasDia)
      .where(and(eq(visitasDia.lojaId, loja.id), gte(visitasDia.dia, diaMais(dia, -7)), lt(visitasDia.dia, dia)))
      .groupBy(visitasDia.dia),
    db
      .select({ q: conta })
      .from(pedidos)
      .where(and(eq(pedidos.lojaId, loja.id), eq(pedidos.canal, "site"), gte(pedidos.criadoEm, inicio), lt(pedidos.criadoEm, fim))),
    db
      .select({ q: conta, valor: sql<number>`coalesce(sum(${pedidos.totalCentavos}), 0)::int` })
      .from(pedidos)
      .where(
        and(eq(pedidos.lojaId, loja.id), eq(pedidos.statusPagamento, "aprovado"), ne(pedidos.status, "cancelado"), gte(dataPgto, inicio), lt(dataPgto, fim)),
      ),
  ]);

  const porDia = new Map(anteriores.map((a) => [String(a.dia), a.q]));
  let soma7 = 0;
  for (let i = 1; i <= 7; i++) soma7 += porDia.get(diaMais(dia, -i)) ?? 0;

  return {
    loja: { slug: loja.slug, nome: loja.nome },
    dia,
    visitantes: geral.visitantes,
    novos: novos.q,
    paginas: geral.paginas,
    celular: geral.celular,
    origens: origens.map((o) => ({ origem: o.origem, nome: NOMES_ORIGEM[o.origem] ?? o.origem, visitantes: o.visitantes })),
    produtos: vistos.map((p) => ({ slug: p.slug, nome: p.nome ?? p.slug, visualizacoes: p.visualizacoes })),
    caminho: { viramProduto: geral.produto, abriramCarrinho: geral.carrinho, chegaramAoPagamento: geral.pagamento, pedidosNoSite: pedidosSite.q },
    vendas: { pedidos: vendas.q, valorCentavos: vendas.valor },
    comparacao: { diaAnterior: porDia.get(diaMais(dia, -1)) ?? 0, media7: Math.round(soma7 / 7) },
  };
}

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export function rotuloDoDia(dia: string): string {
  const [a, m, d] = dia.split("-").map(Number);
  const semana = SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()];
  return `${semana} ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

function variacao(atual: number, antes: number): string {
  if (antes <= 0) return "";
  const p = Math.round(((atual - antes) / antes) * 100);
  return p === 0 ? " · igual ao dia anterior" : ` · ${p > 0 ? "+" : ""}${p}% que o dia anterior`;
}

function pct(parte: number, total: number): string {
  if (!total) return "0%";
  const p = (parte / total) * 100;
  return `${p < 10 && p > 0 ? p.toFixed(1).replace(".", ",") : Math.round(p)}%`;
}

/** texto do relatório para o Telegram (sem formatação especial) */
export function textoDosAcessos(a: AcessosDoDia): string {
  const linhas = [`🌐 Site da ${a.loja.nome}`];
  if (!a.visitantes) {
    linhas.push("Nenhum acesso registrado nesse dia.");
  } else {
    linhas.push(
      `👥 ${a.visitantes} ${a.visitantes === 1 ? "visitante" : "visitantes"}, ${a.novos} ${a.novos === 1 ? "novo" : "novos"}${variacao(a.visitantes, a.comparacao.diaAnterior)}`,
      `📄 ${a.paginas} páginas vistas, ${pct(a.celular, a.visitantes)} pelo celular` + (a.comparacao.media7 ? ` · média dos 7 dias antes: ${a.comparacao.media7} visitantes` : ""),
    );
    if (a.origens.length) linhas.push(`📍 De onde vieram: ${a.origens.map((o) => `${o.nome} ${o.visitantes}`).join(", ")}`);
    if (a.produtos.length) linhas.push(`👀 Mais vistos: ${a.produtos.map((p) => `${p.nome} (${p.visualizacoes})`).join("; ")}`);
    const c = a.caminho;
    linhas.push(
      `🛒 Caminho da compra: ${c.viramProduto} viram produto → ${c.abriramCarrinho} abriram o carrinho → ${c.chegaramAoPagamento} chegaram ao pagamento → ${c.pedidosNoSite} ${c.pedidosNoSite === 1 ? "pedido" : "pedidos"} no site (${pct(c.pedidosNoSite, a.visitantes)} dos visitantes)`,
    );
  }
  linhas.push(
    a.vendas.pedidos
      ? `💰 Vendas pagas no dia (todos os canais): ${a.vendas.pedidos} ${a.vendas.pedidos === 1 ? "pedido" : "pedidos"}, ${formatarReais(a.vendas.valorCentavos)}`
      : "💰 Nenhuma venda paga no dia.",
  );
  return linhas.join("\n");
}

export async function relatorioDeAcessos(lojas: Loja[], dia: string) {
  const resultado = await Promise.all(lojas.map((l) => acessosDoDia(l, dia)));
  const cabecalho = `📊 Relatório de ${dia === ontemSP() ? "ontem, " : ""}${rotuloDoDia(dia)}`;
  return {
    dia,
    lojas: resultado,
    resumoTexto: [cabecalho, ...resultado.map(textoDosAcessos)].join("\n\n"),
  };
}
