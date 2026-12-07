import "server-only";
import { and, eq, gte, inArray, lt, ne, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { clientes, pedidoItens, pedidos, type CanalVenda } from "@/db/schema";
import { diaSP, hojeSP, somarDias } from "./datas";
import { deslocarMes, periodoDoMes, type PeriodoDre } from "./dre";

// Números do painel de vendas (no estilo de um painel de gestão): realizado, séries por mês e por dia,
// canais, produtos, clientes e a situação dos pedidos. Vendas = pedidos pagos e não cancelados, pela data do pagamento.

// o fuso vai escrito na consulta (como parâmetro o Postgres não agrupa pelo mesmo valor)
const FUSO = sql.raw(`'America/Sao_Paulo'`);
const dataPgto = sql`coalesce(${pedidos.pagoEm}, ${pedidos.criadoEm})`;

function vendidos(lojaId: number, inicio: Date, fim: Date, canal: CanalVenda | null): SQL {
  return and(
    eq(pedidos.lojaId, lojaId),
    eq(pedidos.statusPagamento, "aprovado"),
    ne(pedidos.status, "cancelado"),
    gte(dataPgto, inicio),
    lt(dataPgto, fim),
    canal ? eq(pedidos.canal, canal) : undefined,
  )!;
}

const soma = sql<number>`coalesce(sum(${pedidos.totalCentavos}), 0)::int`;
const conta = sql<number>`count(*)::int`;

export type PontoSerie = { chave: string; valorCentavos: number; pedidos: number };

export async function dadosDoPainel(lojaId: number, p: PeriodoDre, canal: CanalVenda | null) {
  const mesFim = p.ate.slice(0, 7);
  const inicio12 = periodoDoMes(deslocarMes(mesFim, -11)).inicio;
  const fim12 = periodoDoMes(mesFim).fim;
  const mesSql = sql<string>`to_char(${dataPgto} at time zone ${FUSO}, 'YYYY-MM')`;
  const diaSql = sql<string>`to_char(${dataPgto} at time zone ${FUSO}, 'YYYY-MM-DD')`;
  const hoje = hojeSP();
  const doCanal = canal ? eq(pedidos.canal, canal) : undefined;

  const [[realizado], [pecas], mensal, diario, porCanal, porForma, produtos, [clientesP], [cadastrados], abertos, aEnviar, [cancelados], [vendasHoje]] = await Promise.all([
    db.select({ valor: soma, pedidos: conta }).from(pedidos).where(vendidos(lojaId, p.inicio, p.fim, canal)),
    db
      .select({ q: sql<number>`coalesce(sum(${pedidoItens.quantidade}), 0)::int` })
      .from(pedidoItens)
      .innerJoin(pedidos, eq(pedidos.id, pedidoItens.pedidoId))
      .where(vendidos(lojaId, p.inicio, p.fim, canal)),
    db.select({ chave: mesSql, valor: soma, pedidos: conta }).from(pedidos).where(vendidos(lojaId, inicio12, fim12, canal)).groupBy(mesSql),
    db.select({ chave: diaSql, valor: soma, pedidos: conta }).from(pedidos).where(vendidos(lojaId, p.inicio, p.fim, canal)).groupBy(diaSql),
    db.select({ canal: pedidos.canal, valor: soma, pedidos: conta }).from(pedidos).where(vendidos(lojaId, p.inicio, p.fim, null)).groupBy(pedidos.canal),
    db.select({ forma: pedidos.formaPagamento, valor: soma, pedidos: conta }).from(pedidos).where(vendidos(lojaId, p.inicio, p.fim, canal)).groupBy(pedidos.formaPagamento),
    db
      .select({
        produto: pedidoItens.produtoNome,
        valor: sql<number>`sum(${pedidoItens.quantidade} * ${pedidoItens.precoUnitCentavos})::int`,
        quantidade: sql<number>`sum(${pedidoItens.quantidade})::int`,
      })
      .from(pedidoItens)
      .innerJoin(pedidos, eq(pedidos.id, pedidoItens.pedidoId))
      .where(vendidos(lojaId, p.inicio, p.fim, canal))
      .groupBy(pedidoItens.produtoNome)
      .orderBy(sql`2 desc`)
      .limit(10),
    // clientes que compraram no período; "novos" = primeira compra paga dentro do período
    db.execute<{ compraram: number; novos: number }>(sql`
      with doPeriodo as (
        select distinct ${pedidos.clienteId} as c from ${pedidos}
        where ${vendidos(lojaId, p.inicio, p.fim, canal)} and ${pedidos.clienteId} is not null
      ), primeira as (
        select ${pedidos.clienteId} as c, min(${dataPgto}) as em from ${pedidos}
        where ${pedidos.lojaId} = ${lojaId} and ${pedidos.statusPagamento} = 'aprovado' and ${pedidos.status} <> 'cancelado'
          and ${pedidos.clienteId} in (select c from doPeriodo)
        group by 1
      )
      select (select count(*) from doPeriodo)::int as compraram,
             (select count(*) from primeira where em >= ${p.inicio})::int as novos
    `).then((r) => (Array.isArray(r) ? r : (r as unknown as { rows: { compraram: number; novos: number }[] }).rows)),
    db.select({ n: conta }).from(clientes).where(eq(clientes.lojaId, lojaId)),
    db
      .select({ valor: soma, pedidos: conta, vencidos: sql<number>`count(*) filter (where ${pedidos.criadoEm} < ${somarDias(new Date(), -3)})::int` })
      .from(pedidos)
      .where(and(eq(pedidos.lojaId, lojaId), eq(pedidos.status, "aguardando_pagamento"), doCanal)),
    db
      .select({ valor: soma, pedidos: conta })
      .from(pedidos)
      .where(and(eq(pedidos.lojaId, lojaId), inArray(pedidos.status, ["pago", "separacao"]), doCanal)),
    db
      .select({ valor: soma, pedidos: conta })
      .from(pedidos)
      .where(and(eq(pedidos.lojaId, lojaId), eq(pedidos.status, "cancelado"), gte(pedidos.criadoEm, p.inicio), lt(pedidos.criadoEm, p.fim), doCanal)),
    db.select({ valor: soma, pedidos: conta }).from(pedidos).where(vendidos(lojaId, diaSP(hoje), somarDias(diaSP(hoje), 1), canal)),
  ]);

  // séries completas (meses e dias sem venda entram com zero)
  const porMes = new Map(mensal.map((m) => [m.chave, m]));
  const meses: PontoSerie[] = Array.from({ length: 12 }, (_, i) => {
    const chave = deslocarMes(mesFim, i - 11);
    const m = porMes.get(chave);
    return { chave, valorCentavos: m?.valor ?? 0, pedidos: m?.pedidos ?? 0 };
  });
  const porDia = new Map(diario.map((d) => [d.chave, d]));
  const dias: PontoSerie[] = [];
  for (let d = p.inicio; d < p.fim && dias.length < 92; d = somarDias(d, 1)) {
    const chave = hojeSP(d);
    const x = porDia.get(chave);
    dias.push({ chave, valorCentavos: x?.valor ?? 0, pedidos: x?.pedidos ?? 0 });
  }

  return {
    realizado: { valorCentavos: realizado.valor, pedidos: realizado.pedidos, pecas: pecas.q },
    meses,
    dias,
    porCanal: porCanal.map((c) => ({ canal: c.canal, valorCentavos: c.valor, pedidos: c.pedidos })).sort((a, b) => b.valorCentavos - a.valorCentavos),
    porForma: porForma.map((f) => ({ forma: f.forma, valorCentavos: f.valor, pedidos: f.pedidos })).sort((a, b) => b.valorCentavos - a.valorCentavos),
    produtos: produtos.map((x) => ({ produto: x.produto, valorCentavos: x.valor, quantidade: x.quantidade })),
    clientes: { compraram: clientesP?.compraram ?? 0, novos: clientesP?.novos ?? 0, recorrentes: (clientesP?.compraram ?? 0) - (clientesP?.novos ?? 0), cadastrados: cadastrados.n },
    operacao: {
      aguardandoPagamento: { valorCentavos: abertos[0].valor, pedidos: abertos[0].pedidos, vencidos: abertos[0].vencidos },
      aEnviar: { valorCentavos: aEnviar[0].valor, pedidos: aEnviar[0].pedidos },
      cancelados: { valorCentavos: cancelados.valor, pedidos: cancelados.pedidos },
      hoje: { valorCentavos: vendasHoje.valor, pedidos: vendasHoje.pedidos },
    },
  };
}

/** no ritmo do período, em que dia a meta é batida (null se não há vendas) */
export function dataPrevistaDaMeta(p: PeriodoDre, vendidoCentavos: number, metaCentavos: number, hoje = hojeSP()): string | null {
  if (vendidoCentavos <= 0 || metaCentavos <= 0) return null;
  const fimContado = hoje < p.ate ? hoje : p.ate;
  const diasCorridos = Math.max(1, Math.round((diaSP(fimContado).getTime() - p.inicio.getTime()) / 86_400_000) + 1);
  const porDia = vendidoCentavos / diasCorridos;
  const diasNecessarios = Math.ceil(metaCentavos / porDia);
  return hojeSP(somarDias(p.inicio, diasNecessarios - 1));
}
