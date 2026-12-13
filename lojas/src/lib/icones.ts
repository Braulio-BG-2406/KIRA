import type { ChaveIcone, ConfigIcones } from "@/db/schema";

// Botões de ícone da vitrine: cores e imagens escolhidas no painel (Ajustes → Ícones e botões).

export const CHAVES_ICONE: { chave: ChaveIcone; nome: string }[] = [
  { chave: "whatsapp", nome: "WhatsApp" },
  { chave: "instagram", nome: "Instagram" },
  { chave: "busca", nome: "Buscar (topo)" },
  { chave: "sacola", nome: "Sacola (topo)" },
  { chave: "conta", nome: "Minha conta (topo)" },
  { chave: "menu", nome: "Menu (topo)" },
  { chave: "qualidade", nome: "Qualidade" },
  { chave: "entrega", nome: "Entrega" },
  { chave: "pagamento", nome: "Pagamento" },
  { chave: "troca", nome: "Troca e garantia" },
  { chave: "seguro", nome: "Site seguro" },
];

/** cores padrão do tema escuro (dourado sobre preto) */
export const ICONES_PADRAO = { cor: "#c5a978", fundo: "#161616", borda: "#4a4130", formato: "redondo" as const, marcas: false, cartoesColoridos: true };

const COR = /^#[0-9a-f]{6}$/i;

export function iconesDaLoja(c: ConfigIcones | null | undefined) {
  const v = c ?? {};
  return {
    cor: v.cor && COR.test(v.cor) ? v.cor : ICONES_PADRAO.cor,
    fundo: v.fundo && COR.test(v.fundo) ? v.fundo : ICONES_PADRAO.fundo,
    borda: v.borda && COR.test(v.borda) ? v.borda : ICONES_PADRAO.borda,
    formato: v.formato === "quadrado" ? ("quadrado" as const) : ("redondo" as const),
    marcas: v.marcas ?? ICONES_PADRAO.marcas,
    cartoesColoridos: v.cartoesColoridos ?? ICONES_PADRAO.cartoesColoridos,
    // só imagens guardadas pela própria loja
    imagens: Object.fromEntries(Object.entries(v.imagens ?? {}).filter(([, u]) => typeof u === "string" && u.startsWith("/uploads/"))) as Partial<Record<ChaveIcone, string>>,
  };
}

export type Icones = ReturnType<typeof iconesDaLoja>;

/** variáveis de CSS usadas pelos botões (no elemento de fora da vitrine) */
export function varsDosIcones(i: Icones): Record<string, string> {
  return { "--ic-cor": i.cor, "--ic-fundo": i.fundo, "--ic-borda": i.borda, "--ic-raio": i.formato === "quadrado" ? "10px" : "9999px" };
}
