import Link from "next/link";
import { dreDoPeriodo, deslocarMes, periodoDoMes, periodoLivre } from "@/lib/dre";
import { variacao } from "@/lib/dre-contas";
import { formatarReais } from "@/lib/dinheiro";
import { hojeSP } from "@/lib/datas";

function Kpi({ rotulo, valor, atual, anterior, extra, inverso }: { rotulo: string; valor: string; atual: number; anterior: number; extra?: string; inverso?: boolean }) {
  const v = variacao(atual, anterior);
  const bom = v != null && (inverso ? v <= 0 : v >= 0);
  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <p className="text-xs text-stone-500">{rotulo}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-stone-900 sm:text-2xl">{valor}</p>
      <p className="mt-1 text-xs text-stone-500">
        {v == null ? <span>—</span> : <span className={bom ? "text-green-700" : "text-red-600"}>{v >= 0 ? "▲" : "▼"} {Math.abs(v).toLocaleString("pt-BR")}%</span>}
        {extra && <span> · {extra}</span>}
      </p>
    </div>
  );
}

const pct = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pt-BR")}%`);

/** indicadores do mês até hoje, comparados com o mesmo período do mês passado */
export async function KpisVendas({ lojaId }: { lojaId: number }) {
  const hoje = hojeSP();
  const mes = hoje.slice(0, 7);
  const atualP = periodoLivre(`${mes}-01`, hoje);
  const antes = periodoDoMes(deslocarMes(mes, -1));
  // mesmo dia do mês passado (ou o último dia, se o mês passado for mais curto)
  const anteriorP = periodoLivre(antes.de, hoje.slice(8) <= antes.ate.slice(8) ? `${antes.mes}-${hoje.slice(8)}` : antes.ate);
  const [a, b] = await Promise.all([dreDoPeriodo(lojaId, atualP), dreDoPeriodo(lojaId, anteriorP)]);
  return (
    <section className="mb-6">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-stone-800">Este mês até hoje</h2>
        <p className="text-xs text-stone-500">
          comparado com {anteriorP.rotulo} · <Link href="/admin/dre" className="underline">ver a DRE</Link>
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi rotulo="Vendas (receita líquida)" valor={formatarReais(a.receitaLiquidaCentavos)} atual={a.receitaLiquidaCentavos} anterior={b.receitaLiquidaCentavos} extra={`antes ${formatarReais(b.receitaLiquidaCentavos)}`} />
        <Kpi rotulo="Pedidos pagos" valor={String(a.pedidos)} atual={a.pedidos} anterior={b.pedidos} extra={`antes ${b.pedidos}`} />
        <Kpi rotulo="Ticket médio" valor={formatarReais(a.ticketMedioCentavos)} atual={a.ticketMedioCentavos} anterior={b.ticketMedioCentavos} extra={`antes ${formatarReais(b.ticketMedioCentavos)}`} />
        <Kpi rotulo="Margem de contribuição" valor={formatarReais(a.margemContribuicaoCentavos)} atual={a.margemContribuicaoCentavos} anterior={b.margemContribuicaoCentavos} extra={`${pct(a.margemContribuicaoPct)} das vendas`} />
        <Kpi rotulo="Lucro líquido" valor={formatarReais(a.lucroLiquidoCentavos)} atual={a.lucroLiquidoCentavos} anterior={b.lucroLiquidoCentavos} extra={`${pct(a.lucroLiquidoPct)} das vendas`} />
        <Kpi
          rotulo="Markup realizado"
          valor={a.markupRealizado == null ? "—" : `${a.markupRealizado.toLocaleString("pt-BR")}x`}
          atual={a.markupRealizado ?? 0}
          anterior={b.markupRealizado ?? 0}
          extra={`custo das peças ${formatarReais(a.cmvCentavos)}`}
        />
      </div>
    </section>
  );
}
