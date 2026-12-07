// Gráficos do painel de vendas em SVG puro (sem JavaScript no navegador).
// Um eixo só, barras finas com ponta arredondada, rótulos só onde ajudam; passar o mouse mostra o valor (<title>).
import { formatarReais } from "@/lib/dinheiro";

const MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
const COR_REAL = "#1c1917"; // stone-900
const COR_META = "#d6d3d1"; // stone-300
const COR_DESTAQUE = "#b08d3c"; // dourado das lojas

/** "R$ 7,5 mil", "R$ 1,2 mi" */
export function reaisCurto(c: number): string {
  const r = c / 100;
  const abs = Math.abs(r);
  if (abs >= 1_000_000) return `R$ ${(r / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (abs >= 1_000) return `R$ ${(r / 1_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return `R$ ${Math.round(r).toLocaleString("pt-BR")}`;
}

function Legenda({ itens }: { itens: { cor: string; nome: string; tracejado?: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
      {itens.map((i) => (
        <span key={i.nome} className="inline-flex items-center gap-1.5">
          {i.tracejado ? <span className="inline-block w-4 border-t-2 border-dashed" style={{ borderColor: i.cor }} /> : <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: i.cor }} />}
          {i.nome}
        </span>
      ))}
    </div>
  );
}

/** 12 meses: meta (cinza) e realizado (escuro; o mês do filtro em dourado) */
export function GraficoMetaRealizado({ meses, metaMensalCentavos, mesAtual }: { meses: { chave: string; valorCentavos: number }[]; metaMensalCentavos: number | null; mesAtual: string }) {
  const W = 640;
  const H = 220;
  const topo = 22;
  const base = H - 24;
  const maior = Math.max(1, metaMensalCentavos ?? 0, ...meses.map((m) => m.valorCentavos));
  const y = (v: number) => base - (v / maior) * (base - topo);
  const passo = W / meses.length;
  const larg = Math.min(18, passo / 3);
  return (
    <div>
      <Legenda itens={[...(metaMensalCentavos ? [{ cor: COR_META, nome: "Meta" }] : []), { cor: COR_REAL, nome: "Realizado" }, { cor: COR_DESTAQUE, nome: "Mês do filtro" }]} />
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-auto w-full" role="img" aria-label="Meta e vendas realizadas nos últimos 12 meses">
        <line x1={0} x2={W} y1={base} y2={base} stroke="#e7e5e4" />
        {meses.map((m, i) => {
          const cx = passo * i + passo / 2;
          const mesN = Number(m.chave.slice(5, 7));
          const destaque = m.chave === mesAtual;
          const pctMeta = metaMensalCentavos ? Math.round((m.valorCentavos / metaMensalCentavos) * 100) : null;
          return (
            <g key={m.chave}>
              <title>{`${MESES[mesN - 1]} ${m.chave.slice(0, 4)}: vendido ${formatarReais(m.valorCentavos)}${metaMensalCentavos ? ` de ${formatarReais(metaMensalCentavos)} (${pctMeta}% da meta)` : ""}`}</title>
              {/* área maior que a barra, para o mouse */}
              <rect x={cx - passo / 2} y={topo - 20} width={passo} height={base - topo + 20} fill="transparent" />
              {metaMensalCentavos ? <path d={barra(cx - larg - 1, y(metaMensalCentavos), larg, base)} fill={COR_META} /> : null}
              {m.valorCentavos > 0 && <path d={barra(metaMensalCentavos ? cx + 1 : cx - larg / 2, y(m.valorCentavos), larg, base)} fill={destaque ? COR_DESTAQUE : COR_REAL} />}
              {m.valorCentavos > 0 && (
                <text x={metaMensalCentavos ? cx + 1 + larg / 2 : cx} y={y(m.valorCentavos) - 5} textAnchor="middle" fontSize={9.5} fill="#44403c">
                  {reaisCurto(m.valorCentavos).replace("R$ ", "")}
                </text>
              )}
              <text x={cx} y={H - 8} textAnchor="middle" fontSize={10} fill={destaque ? "#1c1917" : "#78716c"} fontWeight={destaque ? 600 : 400}>
                {MESES[mesN - 1]}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** barra vertical com a ponta de cima arredondada (4px) e presa na base */
function barra(x: number, yTopo: number, w: number, base: number) {
  const h = Math.max(0, base - yTopo);
  const r = Math.min(4, w / 2, h);
  return `M${x},${base} V${yTopo + r} Q${x},${yTopo} ${x + r},${yTopo} H${x + w - r} Q${x + w},${yTopo} ${x + w},${yTopo + r} V${base} Z`;
}

/** vendas de cada dia do período, com a linha da meta por dia (tracejada) */
export function GraficoDiario({ dias, metaDiaCentavos }: { dias: { chave: string; valorCentavos: number; pedidos: number }[]; metaDiaCentavos: number | null }) {
  const W = 640;
  const H = 220;
  const topo = 22;
  const base = H - 24;
  const esq = 8;
  const dir = W - 8;
  if (dias.length === 0) return null;
  const maior = Math.max(1, metaDiaCentavos ?? 0, ...dias.map((d) => d.valorCentavos));
  const x = (i: number) => (dias.length === 1 ? (esq + dir) / 2 : esq + (i / (dias.length - 1)) * (dir - esq));
  const y = (v: number) => base - (v / maior) * (base - topo);
  const caminho = dias.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.valorCentavos).toFixed(1)}`).join(" ");
  const iMaior = dias.reduce((m, d, i) => (d.valorCentavos > dias[m].valorCentavos ? i : m), 0);
  const marcarDia = (i: number) => i === 0 || i === dias.length - 1 || (dias.length <= 31 && (i + 1) % 5 === 0);
  return (
    <div>
      <Legenda itens={[{ cor: COR_REAL, nome: "Vendido no dia" }, ...(metaDiaCentavos ? [{ cor: COR_DESTAQUE, nome: "Meta por dia", tracejado: true }] : [])]} />
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-auto w-full" role="img" aria-label="Vendas por dia no período">
        <line x1={0} x2={W} y1={base} y2={base} stroke="#e7e5e4" />
        {metaDiaCentavos ? <line x1={esq} x2={dir} y1={y(metaDiaCentavos)} y2={y(metaDiaCentavos)} stroke={COR_DESTAQUE} strokeWidth={1.5} strokeDasharray="5 4" /> : null}
        <path d={caminho} fill="none" stroke={COR_REAL} strokeWidth={2} strokeLinejoin="round" />
        {dias.map((d, i) => (
          <g key={d.chave}>
            <title>{`${d.chave.slice(8)}/${d.chave.slice(5, 7)}: ${formatarReais(d.valorCentavos)} em ${d.pedidos} pedido(s)`}</title>
            <rect x={x(i) - (dir - esq) / dias.length / 2} y={topo - 20} width={(dir - esq) / dias.length} height={base - topo + 20} fill="transparent" />
            <circle cx={x(i)} cy={y(d.valorCentavos)} r={d.valorCentavos > 0 ? 4 : 2.5} fill={d.valorCentavos > 0 ? COR_REAL : "#a8a29e"} stroke="#fff" strokeWidth={2} />
            {i === iMaior && d.valorCentavos > 0 && (
              <text x={x(i)} y={y(d.valorCentavos) - 9} textAnchor="middle" fontSize={10} fill="#1c1917" fontWeight={600}>
                {reaisCurto(d.valorCentavos)}
              </text>
            )}
            {marcarDia(i) && (
              <text x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : i === dias.length - 1 ? "end" : "middle"} fontSize={10} fill="#78716c">
                {Number(d.chave.slice(8))}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

/** lista com barras horizontais (uma cor só), valor à direita */
export function BarrasHorizontais({ itens, formato = "reais" }: { itens: { nome: string; valor: number; detalhe?: string }[]; formato?: "reais" | "numero" }) {
  const maior = Math.max(1, ...itens.map((i) => i.valor));
  const fmt = (v: number) => (formato === "reais" ? reaisCurto(v) : v.toLocaleString("pt-BR"));
  if (itens.length === 0) return <p className="text-sm text-stone-500">Sem vendas no período.</p>;
  return (
    <ul className="space-y-1.5">
      {itens.map((i, n) => (
        <li key={`${i.nome}-${n}`} className="grid grid-cols-[minmax(0,7.5rem)_1fr_auto] items-center gap-2 text-xs" title={`${i.nome}: ${formato === "reais" ? formatarReais(i.valor) : i.valor}${i.detalhe ? ` · ${i.detalhe}` : ""}`}>
          <span className="truncate text-stone-600">{i.nome}</span>
          <span className="h-3 rounded-r-sm bg-stone-100">
            <span className="block h-3 rounded-r-sm" style={{ width: `${Math.max(2, (i.valor / maior) * 100)}%`, background: n === 0 ? COR_DESTAQUE : COR_REAL }} />
          </span>
          <span className="whitespace-nowrap text-right tabular-nums text-stone-700">{fmt(i.valor)}</span>
        </li>
      ))}
    </ul>
  );
}

/** colunas verticais simples (carteira de clientes) */
export function Colunas({ itens }: { itens: { nome: string; valor: number }[] }) {
  const maior = Math.max(1, ...itens.map((i) => i.valor));
  return (
    <div className="flex h-40 items-end justify-around gap-2">
      {itens.map((i, n) => (
        <div key={i.nome} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${i.nome}: ${i.valor}`}>
          <span className="text-xs font-semibold tabular-nums text-stone-800">{i.valor.toLocaleString("pt-BR")}</span>
          <span className="w-full max-w-8 rounded-t" style={{ height: `${Math.max(2, (i.valor / maior) * 100)}%`, background: [COR_META, COR_REAL, COR_DESTAQUE, "#78716c"][n % 4] }} />
          <span className="text-center text-[10px] leading-tight text-stone-500">{i.nome}</span>
        </div>
      ))}
    </div>
  );
}
