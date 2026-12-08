import type { OrigemVisita } from "@/db/schema";

// Regras puras da contagem de acessos (sem banco), para testar fácil.

export const NOMES_ORIGEM: Record<OrigemVisita, string> = {
  anuncio: "anúncios pagos",
  instagram: "Instagram",
  facebook: "Facebook",
  google: "Google",
  whatsapp: "WhatsApp",
  tiktok: "TikTok",
  outros_sites: "outros sites",
  direto: "direto",
};

const ROBO = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|embedly|pingdom|uptime|monitor|curl|wget|python|axios|node-fetch|go-http/i;

export function ehRobo(ua: string | null | undefined): boolean {
  return !ua || ROBO.test(ua);
}

export function ehCelular(ua: string | null | undefined): boolean {
  return /Mobi|Android|iPhone|iPad/i.test(ua ?? "");
}

function hostDe(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/**
 * De onde veio o visitante. Ordem: utm_source do link, navegador dentro do app (Instagram/Facebook abrem
 * o site sem dizer de onde vieram), site anterior (referrer). Links internos da própria loja contam como direto.
 */
export function origemDaVisita(p: { utm?: string | null; ref?: string | null; ua?: string | null; hostDaLoja?: string | null }): OrigemVisita {
  const utm = (p.utm ?? "").toLowerCase();
  if (utm) {
    if (/anuncio|^ads?$|paid|patrocin|cpc/.test(utm)) return "anuncio";
    if (/insta|^ig$/.test(utm)) return "instagram";
    if (/face|^fb$|meta/.test(utm)) return "facebook";
    if (/google|gads|adwords/.test(utm)) return "google";
    if (/whats|^wa$|zap/.test(utm)) return "whatsapp";
    if (/tiktok/.test(utm)) return "tiktok";
  }
  const ua = p.ua ?? "";
  if (/Instagram/i.test(ua)) return "instagram";
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return "facebook";
  const host = hostDe(p.ref);
  if (!host) return utm ? "outros_sites" : "direto";
  const propria = (p.hostDaLoja ?? "").toLowerCase().replace(/^www\./, "");
  if (propria && (host === propria || host.endsWith(`.${propria}`))) return "direto";
  if (/(^|\.)instagram\.com$/.test(host)) return "instagram";
  if (/(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(host)) return "facebook";
  if (/(^|\.)google\.[a-z.]+$/.test(host) || /(^|\.)(bing\.com|yahoo\.com|duckduckgo\.com)$/.test(host)) return "google";
  if (/(^|\.)(whatsapp\.com|wa\.me)$/.test(host)) return "whatsapp";
  if (/(^|\.)tiktok\.com$/.test(host)) return "tiktok";
  return "outros_sites";
}

/** 0 navegou, 1 viu produto, 2 abriu o carrinho, 3 chegou ao pagamento */
export function etapaDoCaminho(caminho: string): number {
  if (/\/checkout(\/|$)/.test(caminho)) return 3;
  if (/\/carrinho(\/|$)/.test(caminho)) return 2;
  if (/\/produto\/[a-z0-9-]+/.test(caminho)) return 1;
  return 0;
}

export function produtoDoCaminho(caminho: string): string | null {
  const m = caminho.match(/\/produto\/([a-z0-9-]{1,120})(\/|$|\?)/);
  return m ? m[1] : null;
}
