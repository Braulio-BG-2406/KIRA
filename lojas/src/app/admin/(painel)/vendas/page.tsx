import Link from "next/link";
import { contexto } from "@/lib/painel";
import { deslocarMes, dreDoPeriodo, metaDoMes, periodoDoMes, variantesDaLoja } from "@/lib/dre";
import { decomposicaoDaReceita, precificarPeca } from "@/lib/dre-contas";
import { formatarReais } from "@/lib/dinheiro";
import { Cartao, Tabela } from "@/components/admin/ui";
import { KpisVendas } from "@/components/admin/KpisVendas";
import { Painel, PainelTopo, type Filtros } from "./Painel";

export const dynamic = "force-dynamic";

const pctTxt = (v: number | null | undefined) => (v == null ? "—" : `${v.toLocaleString("pt-BR")}%`);
const vezes = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}x`);
const reaisOuTraco = (v: number | null) => (v == null ? "—" : formatarReais(v));

export default async function PainelDeVendas({ searchParams }: { searchParams: Promise<Filtros> }) {
  const { loja } = await contexto();
  const sp = await searchParams;
  const busca = (sp.q ?? "").trim().toLowerCase();
  const { mes, meta: m, atual, estoque, config: c } = await metaDoMes(loja.id);

  // decomposição: o mês atual; se ainda não vendeu nada, o mês passado
  const mesPassado = periodoDoMes(deslocarMes(mes.mes!, -1));
  const usarPassado = atual.receitaLiquidaCentavos <= 0;
  const dDecomp = usarPassado ? await dreDoPeriodo(loja.id, mesPassado, c) : atual;
  const partes = decomposicaoDaReceita(dDecomp);
  const maiorParte = Math.max(1, ...partes.map((p) => Math.abs(p.valorCentavos)));

  const variantes = (await variantesDaLoja(loja.id)).filter((v) => v.ativo || v.estoque > 0);
  const filtradas = busca ? variantes.filter((v) => `${v.produto} ${v.variacao} ${v.sku ?? ""}`.toLowerCase().includes(busca)) : variantes;
  const linhas = filtradas.slice(0, 300).map((v) => ({ v, p: precificarPeca(v.precoCentavos, v.custoCentavos, c) }));
  const temSugerido = c.markupPadraoCentesimos > 0;
  const temAtacado = c.descontoAtacadoBp > 0;
  const temConsignado = c.descontoConsignadoBp > 0;
  const vendedoraDiferente = c.comissaoBp > 0 && c.comissaoSoForaDoSite;


  return (
    <>
      <PainelTopo loja={loja.nome} sp={sp} />
      <Painel lojaId={loja.id} sp={sp} meta={m} atualDre={atual} />
      <div className="mt-8" />
      <KpisVendas lojaId={loja.id} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Cartao titulo="Como a meta foi calculada">
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-stone-600">Custos fixos do mês {m.fonteFixos === "financeiro" ? "(média do Financeiro)" : ""}</dt>
            <dd className="text-right tabular-nums">{formatarReais(m.custosFixosCentavos)}</dd>
            {m.estrutura.map((e) => (
              <div key={e.nome} className="contents">
                <dt className="pl-3 text-stone-500">− {e.nome}</dt>
                <dd className="text-right tabular-nums text-stone-500">{pctTxt(e.pct)} das vendas</dd>
              </div>
            ))}
            <dt className="font-medium">Sobra de cada venda (margem de contribuição)</dt>
            <dd className="text-right font-medium tabular-nums">{pctTxt(m.margemContribuicaoPct)}</dd>
            <dt className="text-stone-600">Lucro desejado</dt>
            <dd className="text-right tabular-nums">{pctTxt(m.lucroDesejadoPct)}</dd>
            <dt className="text-stone-600">Ticket médio usado {m.fonteTicket === "vendas" ? "(últimos 3 meses)" : "(preço médio do estoque)"}</dt>
            <dd className="text-right tabular-nums">{formatarReais(m.ticketMedioCentavos)}</dd>
            <dt className="text-stone-600">Peças por pedido</dt>
            <dd className="text-right tabular-nums">{m.pecasPorPedido.toLocaleString("pt-BR")}</dd>
          </dl>
          <p className="mt-3 rounded-md bg-stone-50 px-3 py-2 text-xs text-stone-600">
            Meta = custos fixos ÷ (margem − lucro desejado) = {formatarReais(m.custosFixosCentavos)} ÷ {pctTxt(m.margemContribuicaoPct == null ? null : Math.round((m.margemContribuicaoPct - m.lucroDesejadoPct) * 10) / 10)} ={" "}
            <strong>{reaisOuTraco(m.metaCentavos)}</strong>
          </p>
          <dl className="mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 border-t border-stone-100 pt-3 text-sm">
            <dt className="text-stone-600">Estoque a preço de venda</dt>
            <dd className="text-right tabular-nums">{formatarReais(estoque.valorVendaCentavos)}</dd>
            <dt className="text-stone-600">Estoque a preço de custo</dt>
            <dd className="text-right tabular-nums">{formatarReais(estoque.valorCustoCentavos)}</dd>
            <dt className="text-stone-600">O estoque dura (vendendo a meta)</dt>
            <dd className="text-right tabular-nums">{m.mesesDeEstoque == null ? "—" : `${m.mesesDeEstoque.toLocaleString("pt-BR")} meses`}</dd>
            <dt className="text-stone-600">Para repor por mês (custo das peças)</dt>
            <dd className="text-right tabular-nums">{reaisOuTraco(m.reposicaoCentavos)}</dd>
          </dl>
          {m.avisos.length > 0 && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-amber-800">
              {m.avisos.map((a) => <li key={a}>{a}</li>)}
            </ul>
          )}
        </Cartao>

        <Cartao titulo={`Para onde vai cada R$ 100 vendido — ${usarPassado ? mesPassado.rotulo : "este mês"}`}>
          {dDecomp.receitaLiquidaCentavos <= 0 ? (
            <p className="text-sm text-stone-500">Ainda não há vendas pagas para decompor.</p>
          ) : (
            <>
              <p className="mb-3 text-xs text-stone-500">Vendas de {formatarReais(dDecomp.receitaLiquidaCentavos)} divididas entre os custos e o que sobrou.</p>
              <ul className="space-y-2">
                {partes.map((p) => (
                  <li key={p.nome} className="grid grid-cols-[9rem_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[12rem_1fr_auto]" title={`${p.nome}: ${formatarReais(p.valorCentavos)} (${pctTxt(p.pct)})`}>
                    <span className={`truncate ${p.tipo === "lucro" ? "font-medium text-stone-900" : "text-stone-600"}`}>{p.nome}</span>
                    <span className="h-2.5 rounded-sm bg-stone-100">
                      <span
                        className={`block h-2.5 rounded-sm ${p.tipo === "lucro" ? (p.valorCentavos >= 0 ? "bg-green-600" : "bg-red-500") : "bg-stone-500"}`}
                        style={{ width: `${Math.max(1, (Math.abs(p.valorCentavos) / maiorParte) * 100)}%` }}
                      />
                    </span>
                    <span className="whitespace-nowrap text-right tabular-nums text-stone-700">
                      {formatarReais(p.valorCentavos)} <span className="text-stone-400">· {pctTxt(p.pct)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Cartao>
      </div>

      <section className="mt-6">
        <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-stone-800">Tabela de precificação</h2>
            <p className="text-xs text-stone-500">
              Por peça: custo, preço, insumos ({formatarReais(c.insumosPorPecaCentavos)}), taxa do cartão e imposto, comissão e o que sobra.
              {temSugerido && ` Sugerido = custo × ${(c.markupPadraoCentesimos / 100).toLocaleString("pt-BR")} + ${formatarReais(c.acrescimoSugeridoCentavos)}.`}
            </p>
          </div>
          <form className="flex gap-2">
            {sp.de && <input type="hidden" name="de" value={sp.de} />}
            {sp.ate && <input type="hidden" name="ate" value={sp.ate} />}
            {sp.canal && <input type="hidden" name="canal" value={sp.canal} />}
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Buscar peça ou SKU" className="campo w-48" />
            <button className="botao-secundario">Buscar</button>
          </form>
        </div>
        <Tabela>
          <thead>
            <tr>
              <th>Peça</th>
              <th className="text-right">Custo</th>
              <th className="text-right">Preço</th>
              {temSugerido && <th className="text-right">Sugerido</th>}
              {temAtacado && <th className="text-right">Atacado</th>}
              {temConsignado && <th className="text-right">Consignado</th>}
              <th className="text-right">Insumos</th>
              <th className="text-right">Taxa + imposto</th>
              <th className="text-right">Comissão</th>
              <th className="text-right">{vendedoraDiferente ? "Lucro no site" : "Lucro"}</th>
              {vendedoraDiferente && <th className="text-right">Lucro vendedora</th>}
              <th className="text-right">Margem</th>
              <th className="text-right">Markup</th>
            </tr>
          </thead>
          <tbody>
            {linhas.length === 0 && (
              <tr>
                <td colSpan={13} className="text-center text-stone-500">Nenhuma peça encontrada.</td>
              </tr>
            )}
            {linhas.map(({ v, p }, i) => {
              const semCusto = v.custoCentavos <= 0;
              const negativo = p.lucroSiteCentavos < 0 || p.lucroVendedoraCentavos < 0;
              return (
                <tr key={`${v.produtoId}-${i}`} className={semCusto ? "bg-amber-50" : negativo ? "bg-red-50" : undefined}>
                  <td>
                    <Link href={`/admin/produtos/${v.produtoId}`} className="hover:underline">{v.produto}</Link>
                    {v.variacao && v.variacao !== "Padrão" && <span className="text-stone-500"> · {v.variacao}</span>}
                    {semCusto && <span className="ml-1 text-xs text-amber-700">(sem custo)</span>}
                  </td>
                  <td className="text-right tabular-nums">{semCusto ? "—" : formatarReais(v.custoCentavos)}</td>
                  <td className="text-right tabular-nums">{formatarReais(v.precoCentavos)}</td>
                  {temSugerido && (
                    <td className={`text-right tabular-nums ${p.sugeridoCentavos != null && v.precoCentavos < p.sugeridoCentavos ? "text-amber-700" : ""}`} title={p.sugeridoCentavos != null && v.precoCentavos < p.sugeridoCentavos ? "preço abaixo do sugerido" : undefined}>
                      {reaisOuTraco(p.sugeridoCentavos)}
                    </td>
                  )}
                  {temAtacado && <td className="text-right tabular-nums">{reaisOuTraco(p.atacadoCentavos)}</td>}
                  {temConsignado && <td className="text-right tabular-nums">{reaisOuTraco(p.consignadoCentavos)}</td>}
                  <td className="text-right tabular-nums text-stone-500">{formatarReais(p.insumosCentavos)}</td>
                  <td className="text-right tabular-nums text-stone-500">{formatarReais(p.taxaCentavos + p.impostoCentavos)}</td>
                  <td className="text-right tabular-nums text-stone-500">{formatarReais(p.comissaoCentavos)}</td>
                  <td className={`text-right tabular-nums font-medium ${p.lucroSiteCentavos < 0 ? "text-red-600" : ""}`}>{semCusto ? "—" : formatarReais(p.lucroSiteCentavos)}</td>
                  {vendedoraDiferente && <td className={`text-right tabular-nums ${p.lucroVendedoraCentavos < 0 ? "text-red-600" : ""}`}>{semCusto ? "—" : formatarReais(p.lucroVendedoraCentavos)}</td>}
                  <td className="text-right tabular-nums">{semCusto ? "—" : pctTxt(p.margemSitePct)}</td>
                  <td className="text-right tabular-nums">{vezes(p.markup)}</td>
                </tr>
              );
            })}
          </tbody>
        </Tabela>
        {filtradas.length > 300 && <p className="mt-2 text-xs text-stone-500">Mostrando 300 de {filtradas.length} peças. Use a busca para achar as outras.</p>}
        <p className="mt-2 text-xs text-stone-500">Amarelo: peça sem custo cadastrado. Vermelho: peça que dá prejuízo nesse preço.</p>
      </section>
    </>
  );
}
