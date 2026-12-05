import type { OrigemAvaliacao } from "@/db/schema";

export const ORIGENS_AVALIACAO: Record<OrigemAvaliacao, string> = {
  site: "Compra no site",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  pessoalmente: "Pessoalmente",
  outro: "Outro",
};

/** como a origem aparece no site, embaixo do nome do cliente */
export const ORIGEM_NO_SITE: Record<OrigemAvaliacao, string> = {
  site: "✓ Compra verificada",
  whatsapp: "Enviada pelo WhatsApp",
  instagram: "Enviada pelo Instagram",
  pessoalmente: "Cliente da loja",
  outro: "Cliente da loja",
};
