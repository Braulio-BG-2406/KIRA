// Topo do painel de vendas, no formato de um painel de gestão: filtros numa faixa escura,
// quatro cartões (realizado, meta, desvio, data prevista), gráficos e a situação dos pedidos.
import Link from "next/link";
import type { CanalVenda } from "@/db/schema";
import type { Dre, MetaVendas } from "@/lib/dre-contas";
import { periodoDoMes, periodoLivre } from "@/lib/dre";
import { dadosDoPainel, dataPrevistaDaMeta } from "@/lib/painel-vendas";
import { NOMES_CANAL } from "@/lib/rotulos";
import { formatarReais } from "@/lib/dinheiro";
import { diaSP, formatarData, formatarDataHora, hojeSP, somarDias } from "@/lib/datas";
import { BarrasHorizontais, Colunas, GraficoDiario, GraficoMetaRealizado } from "@/components/admin/GraficosVendas";

export type Filtros = { de?: string; ate?: string; canal?: string; q?: string };

const CANAIS = Object.keys(NOMES_CANAL) as CanalVenda[];
const pctTxt = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);

function periodoDosFiltros(sp: Filtros) {
  return sp.de || sp.ate ? periodoLivre(sp.de || sp.ate, sp.ate || sp.de) : periodoDoMes();
}

const ICONES = {
  dinheiro: "M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  alvo: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-4a6 6 0 1 0 0-12 6 6 0 0 0 0 12Zm0-4a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  desvio: "M22 17l-8.5-8.5-5 5L2 7M16 17h6v-6",
  subida: "M22 7l-8.5 8.5-5-5L2 17M16 7h6v6",
  calendario: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z",
  ticket: "M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2ZM13 5v2M13 17v2M13 11v2",
  relogio: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 6v6l4 2",
  caixa: "M21 8l-9-5-9 5v8l9 5 9-5ZM3 8l9 5 9-5M12 13v8",
  x: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM15 9l-6 6M9 9l6 6",
};

function Icone({ d, className = "h-7 w-7" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={d} />
    </svg>
  );
}

function CartaoTopo({ icone, rotulo, valor, detalhe, cor }: { icone: string; rotulo: string; valor: string; detalhe?: string; cor?: "bom" | "ruim" }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-stone-200 bg-white p-4">
      <span className="mt-0.5 text-stone-700"><Icone d={icone} /></span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-stone-500">{rotulo}</p>
        <p className={`mt-0.5 truncate text-xl font-semibold tabular-nums sm:text-2xl ${cor === "bom" ? "text-green-700" : cor === "ruim" ? "text-red-600" : "text-stone-900"}`}>{valor}</p>
        {detalhe && <p className="mt-0.5 text-xs text-stone-500">{detalhe}</p>}
      </div>
    </div>
  );
}

function Quadro({ titulo, children, className = "" }: { titulo: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-stone-200 bg-white p-4 ${className}`}>
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-stone-700">{titulo}</h3>
      {children}
    </section>
  );
}

function Mini({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe: string }) {
  return (
    <div className="min-w-0 px-4 py-3">
      <p className="text-xs font-medium text-stone-500">{rotulo}</p>
      <p className="mt-0.5 truncate text-lg font-semibold tabular-nums text-stone-900" title={valor}>{valor}</p>
      <p className="truncate text-xs text-stone-500" title={detalhe}>{detalhe}</p>
    </div>
  );
}

/** faixa escura com o título e os filtros (período e tipo de venda) */
export function PainelTopo({ loja, sp }: { loja: string; sp: Filtros }) {
  const p = periodoDosFiltros(sp);
  return (
    <header className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg bg-stone-950 px-4 py-3 text-white">
      <div>
        <h1 className="text-xl font-bold tracking-wide sm:text-2xl">
          GESTÃO DE <span className="text-[#c9a54e]">VENDAS</span>
        </h1>
        <p className="text-xs text-stone-400">{loja} · dados de {formatarDataHora(new Date())}</p>
      </div>
      <form className="ml-auto flex flex-wrap items-end gap-2 text-stone-900">
        {sp.q && <input type="hidden" name="q" value={sp.q} />}
        <label className="text-xs text-stone-300">
          De
          <input type="date" name="de" defaultValue={p.de} className="mt-0.5 block rounded border-0 bg-white px-2 py-1.5 text-sm text-stone-900" />
        </label>
        <label className="text-xs text-stone-300">
          Até
          <input type="date" name="ate" defaultValue={p.ate} className="mt-0.5 block rounded border-0 bg-white px-2 py-1.5 text-sm text-stone-900" />
        </label>
        <label className="text-xs text-stone-300">
          Tipo de venda
          <select name="canal" defaultValue={sp.canal ?? ""} className="mt-0.5 block rounded border-0 bg-white px-2 py-1.5 text-sm text-stone-900">
            <option value="">Todos</option>
            {CANAIS.map((c) => (
              <option key={c} value={c}>{NOMES_CANAL[c]}</option>
            ))}
          </select>
        </label>
        <button className="rounded bg-[#c9a54e] px-3 py-1.5 text-sm font-medium text-stone-950 hover:bg-[#d8b764]">Filtrar</button>
        {(sp.de || sp.ate || sp.canal) && <Link href="/admin/vendas" className="px-1 py-1.5 text-xs text-stone-300 underline">limpar</Link>}
      </form>
    </header>
  );
}

/** dias úteis (seg. a sex.) de amanhã até a data, inclusive */
function diasUteisAte(data: string, hoje = hojeSP()): number {
  let n = 0;
  for (let d = somarDias(diaSP(hoje), 1); hojeSP(d) <= data && n < 400; d = somarDias(d, 1)) {
    const dia = new Date(d.getTime() + 12 * 3_600_000).getUTCDay();
    if (dia !== 0 && dia !== 6) n++;
  }
  return n;
}

export async function Painel({ lojaId, sp, meta, atualDre }: { lojaId: number; sp: Filtros; meta: MetaVendas; atualDre: Dre }) {
  const p = periodoDosFiltros(sp);
  const canal = CANAIS.includes(sp.canal as CanalVenda) ? (sp.canal as CanalVenda) : null;
  const dados = await dadosDoPainel(lojaId, p, canal);
  const hoje = hojeSP();

  // meta do período: a meta do mês, proporcional aos dias quando o período não é o mês inteiro
  const diasPeriodo = dados.dias.length;
  const diasMes = Number(periodoDoMes(p.de.slice(0, 7)).ate.slice(8));
  const metaMes = meta.metaCentavos;
  const metaPeriodo = metaMes == null ? null : p.mes ? metaMes : Math.round((metaMes * diasPeriodo) / diasMes);
  const vendido = dados.realizado.valorCentavos;
  const desvio = metaPeriodo == null ? null : vendido - metaPeriodo;
  const atingido = metaPeriodo ? Math.round((vendido / metaPeriodo) * 1000) / 10 : null;

  const emAndamento = p.de <= hoje && hoje <= p.ate;
  const diasCorridos = emAndamento ? Math.round((diaSP(hoje).getTime() - p.inicio.getTime()) / 86_400_000) + 1 : diasPeriodo;
  const projetado = emAndamento ? Math.round((vendido / Math.max(1, diasCorridos)) * diasPeriodo) : vendido;
  const prevista = metaPeriodo ? (vendido >= metaPeriodo ? null : dataPrevistaDaMeta(p, vendido, metaPeriodo, emAndamento ? hoje : p.ate)) : null;
  const ticket = dados.realizado.pedidos ? Math.round(vendido / dados.realizado.pedidos) : 0;
  // margem de contribuição só faz sentido para o mês atual sem filtro de canal (é o que a DRE calcula)
  const margem = !canal && p.mes === hoje.slice(0, 7) ? atualDre.margemContribuicaoCentavos : null;
  const top = dados.produtos[0];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <CartaoTopo
          icone={ICONES.dinheiro}
          rotulo="Venda realizada"
          valor={formatarReais(vendido)}
          detalhe={[margem != null ? `${formatarReais(margem)} de margem` : null, emAndamento ? `projetado ${formatarReais(projetado)}` : null].filter(Boolean).join(" · ") || `${dados.realizado.pedidos} pedido(s)`}
        />
        <CartaoTopo
          icone={ICONES.alvo}
          rotulo={p.mes ? "Meta do mês" : "Meta do período"}
          valor={metaPeriodo == null ? "—" : formatarReais(metaPeriodo)}
          detalhe={metaPeriodo == null ? "cadastre os custos fixos (link abaixo)" : `${meta.pedidosMeta ?? "—"} pedidos de ${formatarReais(meta.ticketMedioCentavos)} no mês`}
        />
        <CartaoTopo
          icone={desvio != null && desvio >= 0 ? ICONES.subida : ICONES.desvio}
          rotulo="Desvio da meta"
          valor={desvio == null ? "—" : `${desvio >= 0 ? "+" : "−"}${formatarReais(Math.abs(desvio))}`}
          detalhe={atingido == null ? undefined : `${pctTxt(atingido)} da meta atingida`}
          cor={desvio == null ? undefined : desvio >= 0 ? "bom" : "ruim"}
        />
        <CartaoTopo
          icone={ICONES.calendario}
          rotulo="Data prevista da meta"
          valor={desvio != null && desvio >= 0 ? "Batida!" : prevista ? formatarData(prevista) : "—"}
          detalhe={
            desvio != null && desvio >= 0
              ? "meta do período alcançada"
              : prevista
                ? prevista > p.ate
                  ? `depois do fim do período (${diasUteisAte(prevista)} dias úteis)`
                  : `faltam ${diasUteisAte(prevista)} dias úteis`
                : metaPeriodo == null
                  ? "sem meta"
                  : "sem vendas para estimar"
          }
          cor={desvio != null && desvio >= 0 ? "bom" : prevista && prevista > p.ate ? "ruim" : undefined}
        />
      </div>

      {metaPeriodo == null && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          A meta aparece quando a loja tiver os <strong>custos fixos do mês</strong> (aluguel, internet, anúncios…).{" "}
          <Link href="/admin/configuracoes#custos" className="font-medium underline">Cadastrar agora</Link>: em &quot;Custos fixos de todo mês&quot;, um por linha, como <code>Aluguel = 500,00</code>, e clique em Salvar custos.
          {meta.avisos.filter((a) => !a.startsWith("Cadastre os custos fixos")).map((a) => <span key={a} className="mt-1 block text-xs">{a}</span>)}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        <Quadro titulo="Evolução meta x realizado (12 meses)" className="lg:col-span-5">
          <GraficoMetaRealizado meses={dados.meses} metaMensalCentavos={canal ? null : metaMes} mesAtual={p.ate.slice(0, 7)} />
        </Quadro>
        <Quadro titulo={`Vendas por dia · ${p.rotulo}`} className="lg:col-span-4">
          <p className="-mt-2 mb-2 text-xs text-stone-500">{dados.realizado.pedidos} pedido(s) pago(s)</p>
          <GraficoDiario dias={dados.dias} metaDiaCentavos={canal || metaMes == null ? null : Math.round(metaMes / diasMes)} />
        </Quadro>
        <Quadro titulo="Carteira de clientes" className="lg:col-span-3">
          <Colunas
            itens={[
              { nome: "Cadastrados", valor: dados.clientes.cadastrados },
              { nome: "Compraram", valor: dados.clientes.compraram },
              { nome: "Novos", valor: dados.clientes.novos },
              { nome: "Voltaram", valor: dados.clientes.recorrentes },
            ]}
          />
        </Quadro>
      </div>

      <div className="grid divide-y divide-stone-100 rounded-lg border border-stone-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-5 lg:divide-x">
        <Mini rotulo="Atingido da meta" valor={pctTxt(atingido)} detalhe={metaPeriodo ? `${formatarReais(vendido)} de ${formatarReais(metaPeriodo)}` : "sem meta"} />
        <Mini rotulo="Produto mais vendido" valor={top ? formatarReais(top.valorCentavos) : "—"} detalhe={top ? `${top.produto} (${top.quantidade} un.)` : "sem vendas"} />
        <Mini rotulo="Vendas hoje" valor={formatarReais(dados.operacao.hoje.valorCentavos)} detalhe={`${dados.operacao.hoje.pedidos} pedido(s) pago(s) hoje`} />
        <Mini rotulo="Aguardando pagamento" valor={formatarReais(dados.operacao.aguardandoPagamento.valorCentavos)} detalhe={`${dados.operacao.aguardandoPagamento.pedidos} pedido(s) em aberto`} />
        <Mini
          rotulo="Pagamento atrasado"
          valor={String(dados.operacao.aguardandoPagamento.vencidos)}
          detalhe={dados.operacao.aguardandoPagamento.vencidos ? "pedido(s) há mais de 3 dias sem pagar" : "nenhum pedido atrasado"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <Quadro titulo="Vendas por canal" className="lg:col-span-4">
          <BarrasHorizontais
            itens={dados.porCanal.map((c) => ({
              nome: NOMES_CANAL[c.canal],
              valor: c.valorCentavos,
              detalhe: `${c.pedidos} pedido(s)`,
            }))}
          />
          {canal && <p className="mt-2 text-xs text-stone-500">Mostra todos os canais, mesmo com o filtro.</p>}
        </Quadro>
        <Quadro titulo="Produtos mais vendidos" className="lg:col-span-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs text-stone-500">Valor vendido</p>
              <BarrasHorizontais itens={dados.produtos.map((x) => ({ nome: x.produto, valor: x.valorCentavos }))} />
            </div>
            <div>
              <p className="mb-2 text-xs text-stone-500">Quantidade de peças</p>
              <BarrasHorizontais formato="numero" itens={[...dados.produtos].sort((a, b) => b.quantidade - a.quantidade).map((x) => ({ nome: x.produto, valor: x.quantidade }))} />
            </div>
          </div>
        </Quadro>
        <Quadro titulo="Desempenho por pedido" className="lg:col-span-3">
          <ul className="space-y-3">
            {[
              { icone: ICONES.ticket, rotulo: "Ticket médio", valor: formatarReais(ticket), detalhe: `${dados.realizado.pecas} peça(s) em ${dados.realizado.pedidos} pedido(s)` },
              { icone: ICONES.relogio, rotulo: "Aguardando pagamento", valor: formatarReais(dados.operacao.aguardandoPagamento.valorCentavos), detalhe: `${dados.operacao.aguardandoPagamento.pedidos} pedido(s)`, href: "/admin/pedidos?status=aguardando_pagamento" },
              { icone: ICONES.caixa, rotulo: "Para separar e enviar", valor: formatarReais(dados.operacao.aEnviar.valorCentavos), detalhe: `${dados.operacao.aEnviar.pedidos} pedido(s) pagos`, href: "/admin/pedidos?status=pago" },
              { icone: ICONES.x, rotulo: "Cancelados no período", valor: formatarReais(dados.operacao.cancelados.valorCentavos), detalhe: `${dados.operacao.cancelados.pedidos} cancelado(s)`, href: "/admin/pedidos?status=cancelado" },
            ].map((x) => (
              <li key={x.rotulo} className="flex items-start gap-3">
                <span className="text-stone-700"><Icone d={x.icone} className="h-6 w-6" /></span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-stone-500">{x.href ? <Link href={x.href} className="hover:underline">{x.rotulo}</Link> : x.rotulo}</p>
                  <p className="text-lg font-semibold tabular-nums text-stone-900">{x.valor}</p>
                  <p className="text-xs text-stone-500">{x.detalhe}</p>
                </div>
              </li>
            ))}
          </ul>
        </Quadro>
      </div>
    </div>
  );
}
