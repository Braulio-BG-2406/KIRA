const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatarReais(centavos: number): string {
  return brl.format(centavos / 100);
}

/** "1.234,56", "1234,56", "1234.56" ou "R$ 12" -> centavos. Devolve null se não for um valor. */
export function lerReais(texto: string | null | undefined): number | null {
  if (texto == null) return null;
  let s = String(texto).replace(/[R$\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  // "1.500" sem vírgula é mil e quinhentos (ponto de milhar)
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100);
}

/** centavos -> "1234,56" para preencher campos de formulário */
export function reaisParaCampo(centavos: number | null | undefined): string {
  if (centavos == null) return "";
  return (centavos / 100).toFixed(2).replace(".", ",");
}

/** "4,98", "4.98%" ou "5" -> centésimos de ponto (498). Devolve null se não for um percentual de 0 a 100. */
export function lerPercentual(texto: string | null | undefined): number | null {
  if (texto == null) return null;
  const s = String(texto).replace(/[%\s]/g, "").replace(",", ".");
  if (!s) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const bp = Math.round(parseFloat(s) * 100);
  return bp <= 10000 ? bp : null;
}

/** 498 -> "4,98%" */
export function formatarPercentual(bp: number): string {
  return `${(bp / 100).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}%`;
}

/** 498 -> "4,98" para preencher campos */
export function percentualParaCampo(bp: number): string {
  return (bp / 100).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2, useGrouping: false });
}
