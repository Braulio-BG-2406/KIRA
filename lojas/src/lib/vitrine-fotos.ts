import type { ConfigVitrine, PainelVitrine } from "@/db/schema";
import type { VisualLoja } from "./visual";

// Fotos da página inicial (abertura, painéis das coleções e painel largo) enviadas pelo painel.
// O que a loja enviou vale mais que o fixo do código (public/lojas/<slug>/).

const daLoja = (u: unknown): u is string => typeof u === "string" && u.startsWith("/uploads/");
const painelOk = (p: PainelVitrine | null | undefined): p is PainelVitrine => !!p && daLoja(p.imagem) && !!p.categoria;

export function fotosDaVitrine(v: ConfigVitrine | null | undefined) {
  return {
    abertura: daLoja(v?.abertura) ? v!.abertura : undefined,
    paineis: (v?.paineis ?? []).filter(painelOk).slice(0, 4),
    destaque: painelOk(v?.destaque) ? v!.destaque! : null,
  };
}

/** visual da loja com as fotos do painel por cima */
export function visualComFotos(visual: VisualLoja, v: ConfigVitrine | null | undefined): VisualLoja {
  const f = fotosDaVitrine(v);
  return {
    ...visual,
    abertura: f.abertura
      ? { ...(visual.abertura ?? { titulo: [], frase: "", botao: "" }), imagem: f.abertura }
      : visual.abertura,
    paineis: f.paineis.length ? f.paineis : visual.paineis,
    destaque: f.destaque ?? visual.destaque,
  };
}
