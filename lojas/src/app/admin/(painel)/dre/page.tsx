import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { custoHistorico, produtos, variantes } from "@/db/schema";
import { contexto } from "@/lib/painel";
import { custosFixosPendentes, deslocarMes, periodoDoMes, periodoLivre, relatorioDre } from "@/lib/dre";
import { acaoLancarCustosFixos } from "./acoes";
import { Enviar } from "@/components/admin/Botoes";
import { linhasDaDre, variacao } from "@/lib/dre-contas";
import { formatarPercentual, formatarReais } from "@/lib/dinheiro";
import { formatarDataHora } from "@/lib/datas";
import { Aviso, Cabecalho, Cartao, Indicador, Tabela } from "@/components/admin/ui";

const pctTxt = (v: number | null | undefined) => (v == null ? "—" : `${v.toLocaleString("pt-BR")}%`);
const vezes = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}x`);

function Comparacao({ atual, anterior }: { atual: number; anterior: number }) {
  const v = variacao(atual, anterior);
  if (v == null) return <span className="text-stone-400">—</span>;
  return <span className={v >= 0 ? "text-green-700" : "text-red-600"}>{v >= 0 ? "▲" : "▼"} {Math.abs(v).toLocaleString("pt-BR")}%</span>;
}

export default async function PaginaDre({ searchParams }: { searchParams: Promise<{ mes?: string; de?: string; ate?: string; ok?: string; erro?: string }> }) {
  const { loja } = await contexto();
  const sp = await searchParams;
  const periodo = sp.de || sp.ate ? periodoLivre(sp.de, sp.ate) : periodoDoMes(sp.mes);
  const [{ atual: d, antes, anterior, estoque: e, config: c }, historico] = await Promise.all([
    relatorioDre(loja.id, periodo),
    db
      .select({ h: custoHistorico, produto: produtos.nome, produtoId: produtos.id, variacao: variantes.nome })
      .from(custoHistorico)
      .innerJoin(variantes, eq(variantes.id, custoHistorico.varianteId))
      .innerJoin(produtos, eq(produtos.id, variantes.produtoId))
      .where(eq(custoHistorico.lojaId, loja.id))
      .orderBy(desc(custoHistorico.criadoEm))
      .limit(8),
  ]);
  const linhas = linhasDaDre(d, antes);
  const fixosFaltando = periodo.mes ? await custosFixosPendentes(loja.id, periodo.mes, c.custosFixos) : [];
  const mes = periodo.mes;
  const q = `de=${periodo.de}&ate=${periodo.ate}`;
  const semConfig = !c.taxaCartaoBp && !c.taxaPixMpBp && !c.impostoBp && !c.embalagemCentavos && !c.insumosPorPecaCentavos;

  return (
    <>
      <Cabecalho titulo="DRE">
        {mes && <Link href={`/admin/dre?mes=${deslocarMes(mes, -1)}`} className="botao-secundario" aria-label="Mês anterior">←</Link>}
        <span className="self-center text-sm font-medium">{periodo.rotulo}</span>
        {mes && <Link href={`/admin/dre?mes=${deslocarMes(mes, 1)}`} className="botao-secundario" aria-label="Próximo mês">→</Link>}
        <a href={`/admin/exportar?tipo=dre&${q}`} className="botao-secundario">Baixar CSV</a>
      </Cabecalho>

      <Aviso ok={sp.ok} erro={sp.erro} />
      {mes && fixosFaltando.length > 0 && (
        <form action={acaoLancarCustosFixos} className="mb-4 flex flex-wrap items-center gap-3 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-900 print:hidden">
          <input type="hidden" name="mes" value={mes} />
          <span>
            {fixosFaltando.length} custo(s) fixo(s) ainda não lançado(s) neste mês ({formatarReais(fixosFaltando.reduce((s, f) => s + f.valorCentavos, 0))}):{" "}
            {fixosFaltando.slice(0, 6).map((f) => f.nome).join(", ")}
            {fixosFaltando.length > 6 ? "…" : ""}.
          </span>
          <Enviar className="botao-secundario ml-auto">Lançar no Financeiro</Enviar>
        </form>
      )}
      <form className="mb-6 flex flex-wrap items-end gap-3 rounded-lg border border-stone-200 bg-white p-4 print:hidden">
        <label><span className="rotulo">De</span><input type="date" name="de" defaultValue={periodo.de} className="campo" /></label>
        <label><span className="rotulo">Até</span><input type="date" name="ate" defaultValue={periodo.ate} className="campo" /></label>
        <button className="botao-primario">Ver período</button>
        {!mes && <Link href="/admin/dre" className="text-sm underline">voltar ao mês</Link>}
        <p className="ml-auto text-xs text-stone-500">Comparando com {anterior.rotulo}.</p>
      </form>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador rotulo="Receita líquida" valor={formatarReais(d.receitaLiquidaCentavos)} detalhe={`${d.pedidos} pedido(s) · antes ${formatarReais(antes.receitaLiquidaCentavos)}`} />
        <Indicador rotulo="Margem de contribuição" valor={formatarReais(d.margemContribuicaoCentavos)} detalhe={`${pctTxt(d.margemContribuicaoPct)} da receita · antes ${formatarReais(antes.margemContribuicaoCentavos)}`} />
        <Indicador rotulo="Lucro líquido" valor={formatarReais(d.lucroLiquidoCentavos)} detalhe={`${pctTxt(d.lucroLiquidoPct)} da receita · antes ${formatarReais(antes.lucroLiquidoCentavos)}`} />
        <Indicador
          rotulo="Ponto de equilíbrio"
          valor={d.pontoEquilibrioCentavos != null ? formatarReais(d.pontoEquilibrioCentavos) : "—"}
          detalhe={d.pontoEquilibrioCentavos != null ? "vendas no período para lucro zero" : "precisa de margem de contribuição positiva"}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <Cartao titulo="Demonstrativo de resultado">
          <Tabela>
            <thead>
              <tr><th></th><th className="text-right">{mes ? "Este mês" : "Período"}</th><th className="text-right">% receita</th><th className="text-right">Antes</th><th className="text-right">Variação</th></tr>
            </thead>
            <tbody>
              {linhas.map((l, i) => {
                const pctReceita = l.tipo === "resultado" || l.tipo === "menos" ? (l.pctAtual ?? (d.receitaLiquidaCentavos ? Math.round((l.atual / d.receitaLiquidaCentavos) * 1000) / 10 : null)) : null;
                return (
                  <tr key={i} className={l.tipo === "resultado" ? "bg-stone-50 font-semibold" : ""}>
                    <td className={l.tipo === "detalhe" ? "pl-8 text-stone-500" : ""}>{l.rotulo}</td>
                    <td className={`text-right tabular-nums ${l.tipo === "resultado" && l.atual < 0 ? "text-red-600" : ""}`}>{formatarReais(l.atual)}</td>
                    <td className="text-right tabular-nums text-stone-500">{pctReceita == null ? "" : pctTxt(pctReceita)}</td>
                    <td className="text-right tabular-nums text-stone-500">{formatarReais(l.anterior)}</td>
                    <td className="text-right text-xs tabular-nums">{l.tipo === "detalhe" ? "" : <Comparacao atual={l.atual} anterior={l.anterior} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </Tabela>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><dt className="text-xs text-stone-500">Markup realizado</dt><dd className="font-medium">{vezes(d.markupRealizado)}</dd></div>
            <div><dt className="text-xs text-stone-500">Ticket médio</dt><dd className="font-medium">{formatarReais(d.ticketMedioCentavos)}</dd></div>
            <div><dt className="text-xs text-stone-500">Envios com frete grátis</dt><dd className="font-medium">{d.custosVariaveis.freteGratisPedidos}</dd></div>
            <div><dt className="text-xs text-stone-500">Lucro bruto</dt><dd className="font-medium">{pctTxt(d.lucroBrutoPct)}</dd></div>
          </dl>
          <p className="mt-4 text-xs text-stone-500">
            Entram os pedidos pagos no período (pela data do pagamento), sem os cancelados. O custo das peças é o gravado no pedido na hora da venda. Os custos operacionais são as
            despesas do <Link href="/admin/financeiro" className="underline">Financeiro</Link> com vencimento no período (menos as canceladas e as compras de mercadoria, que já entram no custo das peças).
            O frete cobrado do cliente entra na receita e sai como custo (é repassado ao correio).
          </p>
          {(d.avisos.custoAtualUsado.length > 0 || d.avisos.semCusto.length > 0 || d.avisos.taxaEstimada > 0) && (
            <ul className="mt-4 space-y-1 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {d.avisos.semCusto.length > 0 && (
                <li>
                  {d.avisos.semCusto.length} item(ns) vendido(s) sem custo nenhum: o custo das peças ficou menor do que é (
                  {d.avisos.semCusto.slice(0, 5).map((a) => `#${a.pedido} ${a.produto}`).join(", ")}
                  {d.avisos.semCusto.length > 5 ? "…" : ""}).
                </li>
              )}
              {d.avisos.custoAtualUsado.length > 0 && (
                <li>
                  {d.avisos.custoAtualUsado.length} item(ns) sem custo gravado no pedido: usado o custo de hoje (
                  {d.avisos.custoAtualUsado.slice(0, 5).map((a) => `#${a.pedido} ${a.produto}`).join(", ")}
                  {d.avisos.custoAtualUsado.length > 5 ? "…" : ""}).
                </li>
              )}
              {d.avisos.taxaEstimada > 0 && <li>{d.avisos.taxaEstimada} pedido(s) do Mercado Pago sem a forma de pagamento: usada a taxa do cartão.</li>}
            </ul>
          )}
        </Cartao>

        <div className="space-y-6">
          <Cartao titulo="Estoque agora">
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between"><dt className="text-stone-500">Valor a custo</dt><dd className="font-semibold tabular-nums">{formatarReais(e.valorCustoCentavos)}</dd></div>
              <div className="flex justify-between"><dt className="text-stone-500">Valor a preço de venda</dt><dd className="font-semibold tabular-nums">{formatarReais(e.valorVendaCentavos)}</dd></div>
              <div className="flex justify-between"><dt className="text-stone-500">Markup médio (preço ÷ custo)</dt><dd className="font-semibold tabular-nums">{vezes(e.markupMedio)}</dd></div>
              <div className="flex justify-between"><dt className="text-stone-500">Lucro potencial</dt><dd className="font-semibold tabular-nums">{formatarReais(e.lucroPotencialCentavos)}</dd></div>
              <div className="flex justify-between"><dt className="text-stone-500">Peças</dt><dd className="tabular-nums">{e.pecas}</dd></div>
            </dl>
            {e.semCusto.length > 0 && (
              <div className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
                <p className="font-medium">{e.semCusto.length} variação(ões) sem custo cadastrado</p>
                <p className="text-xs">O lucro aparece maior do que é. {e.valorVendaSemCustoCentavos > 0 && `${formatarReais(e.valorVendaSemCustoCentavos)} do estoque (a preço de venda) está fora do markup.`} Cadastre no produto ou peça à Kira: &quot;o custo do relógio X é R$ 150&quot;.</p>
                <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
                  {e.semCusto.map((v, i) => (
                    <li key={i}>
                      <Link href={`/admin/produtos/${v.produtoId}`} className="underline">{v.produto}</Link>
                      {v.variacao !== "Padrão" && <span> · {v.variacao}</span>}
                      <span className="text-xs"> ({v.estoque} un.)</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Cartao>

          <Cartao titulo="Custos das vendas">
            <ul className="space-y-1 text-sm">
              <li className="flex justify-between"><span className="text-stone-500">Taxa cartão</span><span>{formatarPercentual(c.taxaCartaoBp)}</span></li>
              <li className="flex justify-between"><span className="text-stone-500">Taxa Pix Mercado Pago</span><span>{formatarPercentual(c.taxaPixMpBp)}</span></li>
              <li className="flex justify-between"><span className="text-stone-500">Taxa boleto</span><span>{formatarPercentual(c.taxaBoletoBp)}</span></li>
              <li className="flex justify-between"><span className="text-stone-500">Taxa Pix direto</span><span>{formatarPercentual(c.taxaPixDiretoBp)}</span></li>
              <li className="flex justify-between"><span className="text-stone-500">Imposto sobre a venda</span><span>{formatarPercentual(c.impostoBp)}</span></li>
              <li className="flex justify-between"><span className="text-stone-500">Embalagem por pedido</span><span>{formatarReais(c.embalagemCentavos)}</span></li>
              <li className="flex justify-between"><span className="text-stone-500">Insumos por peça</span><span>{formatarReais(c.insumosPorPecaCentavos)}</span></li>
              <li className="flex justify-between"><span className="text-stone-500">Comissão{c.comissaoSoForaDoSite ? " (fora do site)" : ""}</span><span>{formatarPercentual(c.comissaoBp)}</span></li>
              <li className="flex justify-between"><span className="text-stone-500">Custos fixos do mês</span><span>{formatarReais(c.custosFixos.reduce((s, f) => s + f.valorCentavos, 0))}</span></li>
              <li className="flex justify-between"><span className="text-stone-500">Envio com frete grátis</span><span>{formatarReais(c.freteGratisCentavos)}</span></li>
            </ul>
            {semConfig && <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">Ainda zerados: a margem aparece maior do que é.</p>}
            <Link href="/admin/configuracoes#custos" className="mt-3 inline-block text-sm underline">Mudar em Configurações</Link>
          </Cartao>

          {historico.length > 0 && (
            <Cartao titulo="Últimas mudanças de custo">
              <ul className="space-y-2 text-sm">
                {historico.map(({ h, produto, produtoId, variacao: vn }) => (
                  <li key={h.id}>
                    <Link href={`/admin/produtos/${produtoId}`} className="hover:underline">{produto}{vn !== "Padrão" ? ` · ${vn}` : ""}</Link>
                    <p className="text-xs text-stone-500">
                      {formatarReais(h.custoAnteriorCentavos)} → {formatarReais(h.custoNovoCentavos)} · {h.origem === "kira" ? "pela Kira" : "no painel"} · {formatarDataHora(h.criadoEm)}
                    </p>
                  </li>
                ))}
              </ul>
            </Cartao>
          )}
        </div>
      </div>
    </>
  );
}
