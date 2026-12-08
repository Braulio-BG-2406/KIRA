// Topo do painel de vendas, no formato de um painel de gestão: filtros numa faixa escura com atalhos de período,
// cartões (realizado, meta, desvio, data prevista), termômetro e ritmo da meta, gráficos e a situação dos pedidos.
import Link from "next/link";
import type { CanalVenda } from "@/db/schema";
import type { Dre, MetaVendas } from "@/lib/dre-contas";
import { deslocarMes, periodoDoMes, periodoLivre } from "@/lib/dre";
import { dadosDoPainel, dataPrevistaDaMeta } from "@/lib/painel-vendas";
import { resumoAvaliacoesPainel } from "@/lib/avaliacoes";
import { NOMES_CANAL, NOMES_PAGAMENTO } from "@/lib/rotulos";
import { formatarReais } from "@/lib/dinheiro";
import { diaSP, formatarData, formatarDataHora, hojeSP, somarDias } from "@/lib/datas";
import { LogoLoja } from "@/components/admin/LogoLoja";
import { BarrasHorizontais, GraficoAcumulado, GraficoDiario, GraficoMetaRealizado, Sparkline, Termometro, reaisCurto } from "@/components/admin/GraficosVendas";

export type Filtros = { de?: string; ate?: string; canal?: string; q?: string };

const CANAIS = Object.keys(NOMES_CANAL) as CanalVenda[];
const DOURADO = "#c9a54e";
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
  raio: "M13 2 3 14h9l-1 8 10-12h-9l1-8Z",
  pessoas: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
};

function Icone({ d, className = "h-5 w-5" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={d} />
    </svg>
  );
}

function Bolinha({ d, tom = "ouro" }: { d: string; tom?: "ouro" | "verde" | "vermelho" | "escuro" }) {
  const cores = { ouro: "bg-[#c9a54e]/15 text-[#8a6d22]", verde: "bg-green-100 text-green-700", vermelho: "bg-red-100 text-red-600", escuro: "bg-stone-900 text-[#c9a54e]" };
  return (
    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${cores[tom]}`}>
      <Icone d={d} />
    </span>
  );
}

function CartaoTopo({ icone, tom, rotulo, valor, detalhe, cor, children, fundo }: { icone: string; tom?: "ouro" | "verde" | "vermelho" | "escuro"; rotulo: string; valor: string; detalhe?: React.ReactNode; cor?: "bom" | "ruim"; children?: React.ReactNode; fundo?: string }) {
  return (
    <div className={`flex flex-col rounded-xl border border-stone-200 p-4 shadow-sm ${fundo ?? "bg-white"}`}>
      <div className="flex items-start gap-3">
        <Bolinha d={icone} tom={tom} />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">{rotulo}</p>
          <p className={`mt-0.5 truncate text-2xl font-bold tabular-nums ${cor === "bom" ? "text-green-700" : cor === "ruim" ? "text-red-600" : "text-stone-900"}`}>{valor}</p>
          {detalhe && <p className="mt-0.5 text-xs text-stone-500">{detalhe}</p>}
        </div>
      </div>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

function Quadro({ titulo, sub, children, className = "", acao }: { titulo: string; sub?: string; children: React.ReactNode; className?: string; acao?: React.ReactNode }) {
  return (
    <section className={`rounded-xl border border-stone-200 bg-white p-4 shadow-sm ${className}`}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-stone-800">
            <span className="h-3 w-1 rounded-full bg-[#c9a54e]" />
            {titulo}
          </h3>
          {sub && <p className="mt-0.5 pl-3 text-xs text-stone-500">{sub}</p>}
        </div>
        {acao}
      </div>
      {children}
    </section>
  );
}

function Mini({ icone, rotulo, valor, detalhe }: { icone: string; rotulo: string; valor: string; detalhe: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3 px-4 py-3">
      <span className="text-stone-400"><Icone d={icone} /></span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">{rotulo}</p>
        <p className="truncate text-lg font-bold tabular-nums text-stone-900" title={valor}>{valor}</p>
        <p className="truncate text-xs text-stone-500" title={detalhe}>{detalhe}</p>
      </div>
    </div>
  );
}

/** barra de progresso com a marca do "empatar" */
function Progresso({ pct, pctEquilibrio }: { pct: number; pctEquilibrio: number | null }) {
  return (
    <div className="relative h-2.5 rounded-full bg-stone-100">
      <div className={`h-2.5 rounded-full ${pct >= 100 ? "bg-green-600" : "bg-[#c9a54e]"}`} style={{ width: `${Math.min(100, Math.max(pct > 0 ? 2 : 0, pct))}%` }} />
      {pctEquilibrio != null && pctEquilibrio < 100 && <span className="absolute -top-1 w-0.5 bg-stone-700" style={{ left: `${pctEquilibrio}%`, height: 18 }} title="empatar (lucro zero)" />}
    </div>
  );
}

/** faixa escura com o título, os filtros e atalhos de período */
export function PainelTopo({ loja, sp }: { loja: { slug: string; nome: string; logoUrl: string | null }; sp: Filtros }) {
  const p = periodoDosFiltros(sp);
  const hoje = hojeSP();
  const menos = (n: number) => hojeSP(somarDias(diaSP(hoje), -n));
  const passado = periodoDoMes(deslocarMes(hoje.slice(0, 7), -1));
  const canalQ = sp.canal ? `&canal=${sp.canal}` : "";
  const atalhos = [
    { nome: "Hoje", de: hoje, ate: hoje },
    { nome: "7 dias", de: menos(6), ate: hoje },
    { nome: "Este mês", de: periodoDoMes().de, ate: periodoDoMes().ate },
    { nome: "Mês passado", de: passado.de, ate: passado.ate },
    { nome: "90 dias", de: menos(89), ate: hoje },
  ];
  return (
    <header className="mb-4 overflow-hidden rounded-xl bg-gradient-to-r from-stone-950 via-stone-900 to-stone-950 text-white shadow-md">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
        <LogoLoja loja={loja} tamanho={60} className="ring-2 ring-[#c9a54e]/70" />
        <div>
          <h1 className="text-2xl font-extrabold tracking-wide sm:text-3xl">
            GESTÃO DE <span style={{ color: DOURADO }}>VENDAS</span>
          </h1>
          <p className="text-xs text-stone-400">
            <span className="font-medium text-stone-200">{loja.nome}</span> · {p.rotulo} · atualizado {formatarDataHora(new Date())}
          </p>
        </div>
        <form className="ml-auto flex flex-wrap items-end gap-2 text-stone-900">
          {sp.q && <input type="hidden" name="q" value={sp.q} />}
          <label className="text-[11px] uppercase tracking-wide text-stone-400">
            De
            <input type="date" name="de" defaultValue={p.de} className="mt-0.5 block rounded-md border-0 bg-white px-2 py-1.5 text-sm text-stone-900" />
          </label>
          <label className="text-[11px] uppercase tracking-wide text-stone-400">
            Até
            <input type="date" name="ate" defaultValue={p.ate} className="mt-0.5 block rounded-md border-0 bg-white px-2 py-1.5 text-sm text-stone-900" />
          </label>
          <label className="text-[11px] uppercase tracking-wide text-stone-400">
            Tipo de venda
            <select name="canal" defaultValue={sp.canal ?? ""} className="mt-0.5 block rounded-md border-0 bg-white px-2 py-1.5 text-sm text-stone-900">
              <option value="">Todos</option>
              {CANAIS.map((c) => (
                <option key={c} value={c}>{NOMES_CANAL[c]}</option>
              ))}
            </select>
          </label>
          <button className="rounded-md px-4 py-1.5 text-sm font-semibold text-stone-950 hover:brightness-110" style={{ background: DOURADO }}>Filtrar</button>
        </form>
      </div>
      <nav className="flex flex-wrap items-center gap-1.5 border-t border-white/10 px-5 py-2 text-xs" style={{ borderBottom: `3px solid ${DOURADO}` }}>
        <span className="mr-1 text-stone-500">Período rápido:</span>
        {atalhos.map((a) => {
          const ativo = a.de === p.de && a.ate === p.ate;
          return (
            <Link key={a.nome} href={`/admin/vendas?de=${a.de}&ate=${a.ate}${canalQ}`} className={`rounded-full px-3 py-1 ${ativo ? "font-semibold text-stone-950" : "bg-white/5 text-stone-300 hover:bg-white/10"}`} style={ativo ? { background: DOURADO } : undefined}>
              {a.nome}
            </Link>
          );
        })}
        {(sp.de || sp.ate || sp.canal) && <Link href="/admin/vendas" className="ml-auto text-stone-400 underline">limpar filtros</Link>}
      </nav>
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

function Estrelas({ nota, pequena }: { nota: number; pequena?: boolean }) {
  const cheias = Math.round(nota);
  return (
    <span className={`tracking-tight ${pequena ? "text-sm" : "text-lg"}`} aria-label={`${nota} de 5 estrelas`}>
      <span style={{ color: DOURADO }}>{"★".repeat(cheias)}</span>
      <span className="text-stone-300">{"★".repeat(5 - cheias)}</span>
    </span>
  );
}

function Linha({ rotulo, valor, forte }: { rotulo: string; valor: string; forte?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-dashed border-stone-100 py-1.5 last:border-0">
      <span className="text-xs text-stone-500">{rotulo}</span>
      <span className={`tabular-nums ${forte ? "text-base font-bold text-stone-900" : "text-sm font-semibold text-stone-800"}`}>{valor}</span>
    </div>
  );
}

export async function Painel({ lojaId, sp, meta, atualDre }: { lojaId: number; sp: Filtros; meta: MetaVendas; atualDre: Dre }) {
  const p = periodoDosFiltros(sp);
  const canal = CANAIS.includes(sp.canal as CanalVenda) ? (sp.canal as CanalVenda) : null;
  const [dados, aval] = await Promise.all([dadosDoPainel(lojaId, p, canal), resumoAvaliacoesPainel(lojaId)]);
  const hoje = hojeSP();

  // meta do período: a meta do mês, proporcional aos dias quando o período não é o mês inteiro
  const diasPeriodo = dados.dias.length;
  const diasMes = Number(periodoDoMes(p.de.slice(0, 7)).ate.slice(8));
  const metaMes = meta.metaCentavos;
  const proporcional = (v: number | null) => (v == null ? null : p.mes ? v : Math.round((v * diasPeriodo) / diasMes));
  const metaPeriodo = proporcional(metaMes);
  const equilibrioPeriodo = proporcional(meta.equilibrioCentavos);
  const vendido = dados.realizado.valorCentavos;
  const desvio = metaPeriodo == null ? null : vendido - metaPeriodo;
  const atingido = metaPeriodo ? Math.round((vendido / metaPeriodo) * 1000) / 10 : null;
  const pctEquilibrio = metaPeriodo && equilibrioPeriodo ? Math.round((equilibrioPeriodo / metaPeriodo) * 1000) / 10 : null;

  const emAndamento = p.de <= hoje && hoje <= p.ate;
  const diasCorridos = emAndamento ? Math.round((diaSP(hoje).getTime() - p.inicio.getTime()) / 86_400_000) + 1 : diasPeriodo;
  const diasRestantes = emAndamento ? diasPeriodo - diasCorridos + 1 : 0;
  const projetado = emAndamento ? Math.round((vendido / Math.max(1, diasCorridos)) * diasPeriodo) : vendido;
  const prevista = metaPeriodo ? (vendido >= metaPeriodo ? null : dataPrevistaDaMeta(p, vendido, metaPeriodo, emAndamento ? hoje : p.ate)) : null;
  const ticket = dados.realizado.pedidos ? Math.round(vendido / dados.realizado.pedidos) : 0;
  const falta = metaPeriodo == null ? 0 : Math.max(0, metaPeriodo - vendido);
  const porDia = diasRestantes > 0 ? Math.round(falta / diasRestantes) : 0;
  const ticketPlano = ticket || meta.ticketMedioCentavos;
  const pedidosFaltam = ticketPlano > 0 ? Math.ceil(falta / ticketPlano) : null;
  // margem de contribuição só faz sentido para o mês atual sem filtro de canal (é o que a DRE calcula)
  const margem = !canal && p.mes === hoje.slice(0, 7) ? atualDre.margemContribuicaoCentavos : null;
  const top = dados.produtos[0];
  const batida = desvio != null && desvio >= 0 && metaPeriodo != null && vendido > 0;
  const totalCanais = dados.porCanal.reduce((s, c) => s + c.valorCentavos, 0);
  const totalFormas = dados.porForma.reduce((s, c) => s + c.valorCentavos, 0);
  const recompra = dados.clientes.compraram ? Math.round((dados.clientes.recorrentes / dados.clientes.compraram) * 100) : null;

  return (
    <div className="space-y-4">
      {/* cartões do topo */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <CartaoTopo
          icone={ICONES.dinheiro}
          tom="escuro"
          rotulo="Venda realizada"
          valor={formatarReais(vendido)}
          detalhe={`${dados.realizado.pedidos} pedido(s)${margem != null ? ` · ${formatarReais(margem)} de margem` : ""}`}
        >
          <div className="flex items-end justify-between gap-2">
            <p className="text-xs text-stone-500">{emAndamento ? <>projetado <strong className="text-stone-800">{formatarReais(projetado)}</strong></> : "período fechado"}</p>
            <Sparkline valores={dados.meses.map((m) => m.valorCentavos)} />
          </div>
        </CartaoTopo>
        <CartaoTopo
          icone={ICONES.alvo}
          rotulo={p.mes ? "Meta do mês" : "Meta do período"}
          valor={metaPeriodo == null ? "—" : formatarReais(metaPeriodo)}
          detalhe={metaPeriodo == null ? "cadastre os custos fixos" : `${meta.pedidosMeta ?? "—"} pedidos de ${formatarReais(meta.ticketMedioCentavos)} no mês`}
        >
          {metaPeriodo != null && (
            <>
              <Progresso pct={atingido ?? 0} pctEquilibrio={pctEquilibrio} />
              <p className="mt-1.5 flex justify-between text-[11px] text-stone-500">
                <span>{pctTxt(atingido)} atingido</span>
                <span>▮ empatar {formatarReais(equilibrioPeriodo ?? 0)}</span>
              </p>
            </>
          )}
        </CartaoTopo>
        <CartaoTopo
          icone={desvio != null && desvio >= 0 ? ICONES.subida : ICONES.desvio}
          tom={desvio == null ? "ouro" : desvio >= 0 ? "verde" : "vermelho"}
          rotulo="Desvio da meta"
          valor={desvio == null ? "—" : `${desvio >= 0 ? "+" : "−"}${formatarReais(Math.abs(desvio))}`}
          detalhe={atingido == null ? "sem meta" : desvio != null && desvio < 0 ? `faltam ${pedidosFaltam ?? "—"} pedido(s) de ${formatarReais(ticketPlano)}` : "acima da meta"}
          cor={desvio == null ? undefined : desvio >= 0 ? "bom" : "ruim"}
          fundo={desvio == null ? undefined : desvio >= 0 ? "bg-green-50/60" : "bg-red-50/50"}
        />
        <CartaoTopo
          icone={ICONES.calendario}
          tom={batida ? "verde" : "ouro"}
          rotulo="Data prevista da meta"
          valor={batida ? "Batida!" : prevista ? formatarData(prevista) : "—"}
          detalhe={
            batida
              ? "meta do período alcançada"
              : prevista
                ? prevista > p.ate
                  ? `depois do fim do período (${diasUteisAte(prevista)} dias úteis)`
                  : `faltam ${diasUteisAte(prevista)} dias úteis`
                : metaPeriodo == null
                  ? "sem meta"
                  : "a previsão aparece com a primeira venda"
          }
          cor={batida ? "bom" : prevista && prevista > p.ate ? "ruim" : undefined}
        />
      </div>

      {metaPeriodo == null && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          A meta aparece quando a loja tiver os <strong>custos fixos do mês</strong> (aluguel, internet, anúncios…).{" "}
          <Link href="/admin/configuracoes#custos" className="font-medium underline">Cadastrar agora</Link>: em &quot;Custos fixos de todo mês&quot;, um por linha, como <code>Aluguel = 500,00</code>, e clique em Salvar custos.
          {meta.avisos.filter((a) => !a.startsWith("Cadastre os custos fixos")).map((a) => <span key={a} className="mt-1 block text-xs">{a}</span>)}
        </div>
      )}

      {/* termômetro, evolução acumulada e ritmo */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Quadro titulo="Termômetro da meta" sub={p.rotulo} className="lg:col-span-3">
          <Termometro pct={atingido} pctEquilibrio={pctEquilibrio} />
          <div className="mt-2">
            <Linha rotulo="Vendido" valor={formatarReais(vendido)} forte />
            <Linha rotulo="Meta" valor={metaPeriodo == null ? "—" : formatarReais(metaPeriodo)} />
            <Linha rotulo="Empatar (lucro zero)" valor={equilibrioPeriodo == null ? "—" : formatarReais(equilibrioPeriodo)} />
            <Linha rotulo="Lucro na meta" valor={meta.lucroNaMetaCentavos == null ? "—" : `${formatarReais(proporcional(meta.lucroNaMetaCentavos) ?? 0)} (${pctTxt(meta.lucroDesejadoPct)})`} />
          </div>
        </Quadro>
        <Quadro titulo="Evolução do período" sub="vendas somadas dia a dia, comparadas com a meta" className="lg:col-span-6">
          <GraficoAcumulado dias={dados.dias} metaCentavos={canal ? null : metaPeriodo} hoje={hoje} />
        </Quadro>
        <Quadro titulo="Ritmo para bater a meta" sub={emAndamento ? `${diasRestantes} dia(s) até o fim do período` : "período encerrado"} className="lg:col-span-3">
          {metaPeriodo == null ? (
            <p className="text-sm text-stone-500">Cadastre os custos fixos para ver o ritmo.</p>
          ) : falta === 0 ? (
            <p className="rounded-lg bg-green-50 px-3 py-4 text-center text-sm font-medium text-green-800">Meta batida! Tudo o que vier agora é lucro a mais.</p>
          ) : (
            <div className="space-y-3">
              <div className="rounded-lg bg-stone-950 px-3 py-3 text-white">
                <p className="text-[11px] uppercase tracking-wide text-stone-400">Vender por dia</p>
                <p className="text-2xl font-bold tabular-nums" style={{ color: DOURADO }}>{emAndamento ? formatarReais(porDia) : "—"}</p>
                <p className="text-xs text-stone-400">para fechar {formatarReais(falta)} que faltam</p>
              </div>
              <Linha rotulo="Por semana" valor={emAndamento ? formatarReais(porDia * 7) : "—"} />
              <Linha rotulo="Pedidos que faltam" valor={pedidosFaltam == null ? "—" : String(pedidosFaltam)} />
              <Linha rotulo="Pedidos por semana" valor={pedidosFaltam == null || !emAndamento ? "—" : (Math.ceil(((pedidosFaltam / diasRestantes) * 7) * 10) / 10).toLocaleString("pt-BR")} />
              <Linha rotulo="Ticket planejado" valor={formatarReais(ticketPlano)} />
            </div>
          )}
        </Quadro>
      </div>

      {/* faixa de números rápidos */}
      <div className="grid divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white shadow-sm sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-5 lg:divide-x">
        <Mini icone={ICONES.raio} rotulo="Vendas hoje" valor={formatarReais(dados.operacao.hoje.valorCentavos)} detalhe={`${dados.operacao.hoje.pedidos} pedido(s) pago(s) hoje`} />
        <Mini icone={ICONES.ticket} rotulo="Ticket médio" valor={ticket ? formatarReais(ticket) : "—"} detalhe={`${dados.realizado.pecas} peça(s) em ${dados.realizado.pedidos} pedido(s)`} />
        <Mini icone={ICONES.alvo} rotulo="Produto campeão" valor={top ? formatarReais(top.valorCentavos) : "—"} detalhe={top ? `${top.produto} (${top.quantidade} un.)` : "sem vendas no período"} />
        <Mini icone={ICONES.relogio} rotulo="Aguardando pagamento" valor={formatarReais(dados.operacao.aguardandoPagamento.valorCentavos)} detalhe={`${dados.operacao.aguardandoPagamento.pedidos} em aberto · ${dados.operacao.aguardandoPagamento.vencidos} atrasado(s)`} />
        <Mini icone={ICONES.caixa} rotulo="Para enviar" valor={formatarReais(dados.operacao.aEnviar.valorCentavos)} detalhe={`${dados.operacao.aEnviar.pedidos} pedido(s) pago(s) para separar`} />
      </div>

      {/* histórico e dia a dia */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Quadro titulo="Meta x realizado" sub="últimos 12 meses" className="lg:col-span-7">
          <GraficoMetaRealizado meses={dados.meses} metaMensalCentavos={canal ? null : metaMes} mesAtual={p.ate.slice(0, 7)} />
        </Quadro>
        <Quadro titulo="Vendas por dia" sub={`${dados.realizado.pedidos} pedido(s) pago(s) · ${p.rotulo}`} className="lg:col-span-5">
          <div className="relative">
            <GraficoDiario dias={dados.dias} metaDiaCentavos={canal || metaMes == null ? null : Math.round(metaMes / diasMes)} />
          </div>
        </Quadro>
      </div>

      {/* produtos, canais e pagamento */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Quadro titulo="Ranking de produtos" sub="os 10 que mais venderam no período" className="lg:col-span-5">
          {dados.produtos.length === 0 ? (
            <p className="py-6 text-center text-sm text-stone-500">Sem vendas no período.</p>
          ) : (
            <ol className="space-y-2">
              {dados.produtos.map((x, i) => (
                <li key={x.produto} className="flex items-center gap-3 text-sm">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${i === 0 ? "text-stone-950" : i < 3 ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-500"}`} style={i === 0 ? { background: DOURADO } : undefined}>
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-stone-700" title={x.produto}>{x.produto}</span>
                  <span className="text-xs text-stone-500">{x.quantidade} un.</span>
                  <span className="w-20 text-right font-semibold tabular-nums text-stone-900">{reaisCurto(x.valorCentavos)}</span>
                </li>
              ))}
            </ol>
          )}
        </Quadro>
        <Quadro titulo="Vendas por canal" sub={canal ? "todos os canais, mesmo com o filtro" : "de onde vêm as vendas"} className="lg:col-span-4">
          <BarrasHorizontais
            itens={dados.porCanal.map((c) => ({
              nome: NOMES_CANAL[c.canal],
              valor: c.valorCentavos,
              detalhe: `${c.pedidos} pedido(s) · ${pctTxt(totalCanais ? Math.round((c.valorCentavos / totalCanais) * 1000) / 10 : null)} das vendas`,
            }))}
          />
          {totalCanais > 0 && (
            <p className="mt-3 text-xs text-stone-500">
              Principal: <strong className="text-stone-800">{NOMES_CANAL[dados.porCanal[0].canal]}</strong> com {pctTxt(Math.round((dados.porCanal[0].valorCentavos / totalCanais) * 1000) / 10)} das vendas.
            </p>
          )}
        </Quadro>
        <Quadro titulo="Formas de pagamento" sub="como os clientes pagam" className="lg:col-span-3">
          {dados.porForma.length === 0 ? (
            <p className="py-6 text-center text-sm text-stone-500">Sem vendas no período.</p>
          ) : (
            <ul className="space-y-2.5">
              {dados.porForma.map((f) => {
                const parte = totalFormas ? (f.valorCentavos / totalFormas) * 100 : 0;
                return (
                  <li key={f.forma} title={`${formatarReais(f.valorCentavos)} em ${f.pedidos} pedido(s)`}>
                    <div className="flex justify-between text-xs">
                      <span className="text-stone-700">{NOMES_PAGAMENTO[f.forma]}</span>
                      <span className="font-semibold tabular-nums text-stone-900">{pctTxt(Math.round(parte * 10) / 10)}</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-stone-100">
                      <div className="h-1.5 rounded-full bg-stone-800" style={{ width: `${Math.max(2, parte)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Quadro>
      </div>

      {/* clientes e pedidos */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Quadro titulo="Carteira de clientes" sub={p.rotulo} className="lg:col-span-5">
          <div className="grid grid-cols-2 gap-3">
            {[
              { rotulo: "Cadastrados", valor: dados.clientes.cadastrados, detalhe: "na loja toda" },
              { rotulo: "Compraram", valor: dados.clientes.compraram, detalhe: "no período" },
              { rotulo: "Novos", valor: dados.clientes.novos, detalhe: "primeira compra" },
              { rotulo: "Voltaram", valor: dados.clientes.recorrentes, detalhe: recompra == null ? "já tinham comprado" : `${recompra}% dos que compraram` },
            ].map((c, i) => (
              <div key={c.rotulo} className={`rounded-lg px-3 py-2.5 ${i === 0 ? "bg-stone-950 text-white" : "bg-stone-50"}`}>
                <p className={`text-[11px] font-semibold uppercase tracking-wide ${i === 0 ? "text-stone-400" : "text-stone-500"}`}>{c.rotulo}</p>
                <p className="text-2xl font-bold tabular-nums" style={i === 0 ? { color: DOURADO } : undefined}>{c.valor.toLocaleString("pt-BR")}</p>
                <p className={`text-xs ${i === 0 ? "text-stone-400" : "text-stone-500"}`}>{c.detalhe}</p>
              </div>
            ))}
          </div>
          <Link href="/admin/clientes" className="mt-3 inline-block text-xs text-stone-500 underline">ver clientes</Link>
        </Quadro>
        <Quadro titulo="Desempenho por pedido" className="lg:col-span-7">
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { icone: ICONES.ticket, rotulo: "Ticket médio", valor: ticket ? formatarReais(ticket) : "—", detalhe: `planejado ${formatarReais(meta.ticketMedioCentavos)}`, tom: "ouro" as const },
              { icone: ICONES.relogio, rotulo: "Aguardando pagamento", valor: formatarReais(dados.operacao.aguardandoPagamento.valorCentavos), detalhe: `${dados.operacao.aguardandoPagamento.pedidos} pedido(s) · cobrar no WhatsApp`, href: "/admin/pedidos?status=aguardando_pagamento", tom: "ouro" as const },
              { icone: ICONES.caixa, rotulo: "Para separar e enviar", valor: formatarReais(dados.operacao.aEnviar.valorCentavos), detalhe: `${dados.operacao.aEnviar.pedidos} pedido(s) pagos`, href: "/admin/pedidos?status=pago", tom: "escuro" as const },
              { icone: ICONES.x, rotulo: "Cancelados no período", valor: formatarReais(dados.operacao.cancelados.valorCentavos), detalhe: `${dados.operacao.cancelados.pedidos} cancelado(s)`, href: "/admin/pedidos?status=cancelado", tom: "vermelho" as const },
            ].map((x) => (
              <div key={x.rotulo} className="flex items-start gap-3 rounded-lg border border-stone-100 p-3">
                <Bolinha d={x.icone} tom={x.tom} />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">{x.href ? <Link href={x.href} className="hover:underline">{x.rotulo}</Link> : x.rotulo}</p>
                  <p className="text-lg font-bold tabular-nums text-stone-900">{x.valor}</p>
                  <p className="text-xs text-stone-500">{x.detalhe}</p>
                </div>
              </div>
            ))}
          </div>
        </Quadro>
      </div>

      {/* avaliações dos clientes */}
      <Quadro
        titulo="Avaliações dos clientes"
        sub="o que os clientes acham da loja (só as aprovadas aparecem no site)"
        acao={<Link href="/admin/avaliacoes" className="text-xs text-stone-500 underline">ver e aprovar</Link>}
      >
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="flex items-center gap-4">
              <div className="rounded-xl bg-stone-950 px-4 py-3 text-center">
                <p className="text-3xl font-extrabold tabular-nums" style={{ color: DOURADO }}>{aval.total ? aval.media.toLocaleString("pt-BR", { minimumFractionDigits: 1 }) : "—"}</p>
                <p className="text-[11px] uppercase tracking-wide text-stone-400">de 5</p>
              </div>
              <div>
                <Estrelas nota={aval.media} />
                <p className="mt-1 text-xs text-stone-500">{aval.total} avaliação(ões) publicada(s)</p>
                {aval.pendentes > 0 ? (
                  <Link href="/admin/avaliacoes" className="mt-1 inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                    {aval.pendentes} esperando aprovação
                  </Link>
                ) : (
                  <p className="mt-1 text-xs text-stone-400">nenhuma esperando aprovação</p>
                )}
              </div>
            </div>
            <ul className="mt-4 space-y-1">
              {aval.porNota.map((n, i) => {
                const estrelas = 5 - i;
                return (
                  <li key={estrelas} className="grid grid-cols-[2.5rem_1fr_2rem] items-center gap-2 text-xs" title={`${n} avaliação(ões) de ${estrelas} estrela(s)`}>
                    <span className="text-stone-500">{estrelas} ★</span>
                    <span className="h-2 rounded-full bg-stone-100">
                      <span className="block h-2 rounded-full" style={{ width: `${aval.total ? Math.max(n ? 3 : 0, (n / aval.total) * 100) : 0}%`, background: DOURADO }} />
                    </span>
                    <span className="text-right tabular-nums text-stone-600">{n}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="lg:col-span-8">
            {aval.ultimas.length === 0 ? (
              <div className="flex h-full min-h-32 flex-col items-center justify-center rounded-lg border border-dashed border-stone-200 p-4 text-center text-sm text-stone-500">
                <p>Nenhuma avaliação ainda.</p>
                <p className="mt-1 text-xs">Quem compra pode avaliar pela página do pedido. Você também pode registrar um elogio do WhatsApp em Avaliações.</p>
              </div>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {aval.ultimas.map((a) => (
                  <li key={a.id} className="rounded-lg border border-stone-100 bg-stone-50/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <Estrelas nota={a.nota} pequena />
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${a.status === "aprovada" ? "bg-green-100 text-green-800" : a.status === "pendente" ? "bg-amber-100 text-amber-800" : "bg-stone-200 text-stone-600"}`}>
                        {a.status === "aprovada" ? "no site" : a.status === "pendente" ? "esperando" : "escondida"}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-3 text-sm text-stone-700">&ldquo;{a.comentario}&rdquo;</p>
                    <p className="mt-1.5 text-xs text-stone-500">{a.nome} · {formatarData(a.criadoEm)}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Quadro>
    </div>
  );
}
