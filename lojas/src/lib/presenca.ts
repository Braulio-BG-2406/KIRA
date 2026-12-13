// Quantas pessoas estão com o site aberto agora. Cada aba aberta avisa a cada 25 segundos
// (com um número aleatório, sem dado pessoal); quem some por mais de 1 minuto deixa de contar.
// Fica na memória do servidor: a loja roda num container só.

type Visita = { loja: string; produto: string | null; ts: number };

const JANELA_MS = 60_000;
const MAXIMO = 20_000;
const visitas = new Map<string, Visita>();

function limpar(agora: number) {
  for (const [id, v] of visitas) if (agora - v.ts > JANELA_MS) visitas.delete(id);
}

export function contarPresenca(loja: string, produto: string | null, agora = Date.now()) {
  let site = 0;
  let noProduto = 0;
  for (const v of visitas.values()) {
    if (v.loja !== loja || agora - v.ts > JANELA_MS) continue;
    site++;
    if (produto && v.produto === produto) noProduto++;
  }
  return { site, produto: noProduto };
}

/** registra a visita e devolve quantas pessoas estão no site e neste produto agora (contando quem pergunta) */
export function registrarPresenca(loja: string, visitante: string, produto: string | null, agora = Date.now()) {
  if (visitas.size >= MAXIMO) limpar(agora);
  if (visitas.size < MAXIMO || visitas.has(visitante)) visitas.set(visitante, { loja, produto, ts: agora });
  return contarPresenca(loja, produto, agora);
}

/** só para os testes */
export function zerarPresenca() {
  visitas.clear();
}
