import "server-only";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { segredosApp } from "@/db/schema";

// Códigos dos aplicativos de Mercado Livre e Shopee. O dono cola no painel; eles ficam na
// tabela segredos_app e são copiados para process.env quando o site liga (instrumentation.ts)
// e a cada salvamento, para o resto do código seguir lendo process.env como antes.
// Uma variável já definida no servidor (.env) vale mais e não é trocada.

export const CHAVES_CANAIS = ["ML_CLIENT_ID", "ML_CLIENT_SECRET", "SHOPEE_PARTNER_ID", "SHOPEE_PARTNER_KEY"] as const;
export type ChaveCanal = (typeof CHAVES_CANAIS)[number];

// chaves que vieram do painel (as outras, se existirem, vieram do servidor)
const doPainel = new Set<string>();

export function origemSegredo(chave: ChaveCanal): "servidor" | "painel" | null {
  if (!process.env[chave]) return null;
  return doPainel.has(chave) ? "painel" : "servidor";
}

/** copia para process.env o que foi salvo no painel (sem passar por cima do servidor) */
export async function carregarSegredos(): Promise<void> {
  const linhas = await db.select().from(segredosApp).where(inArray(segredosApp.chave, [...CHAVES_CANAIS]));
  for (const { chave, valor } of linhas) {
    if (process.env[chave] && !doPainel.has(chave)) continue;
    process.env[chave] = valor;
    doPainel.add(chave);
  }
}

/** grava os códigos (valor vazio apaga) e já passa a usar */
export async function salvarSegredos(valores: Partial<Record<ChaveCanal, string | null>>): Promise<void> {
  for (const [chave, valor] of Object.entries(valores) as [ChaveCanal, string | null][]) {
    if (origemSegredo(chave) === "servidor") continue;
    if (valor) {
      await db.insert(segredosApp).values({ chave, valor }).onConflictDoUpdate({ target: segredosApp.chave, set: { valor, atualizadoEm: new Date() } });
      process.env[chave] = valor;
      doPainel.add(chave);
    } else {
      await db.delete(segredosApp).where(inArray(segredosApp.chave, [chave]));
      delete process.env[chave];
      doPainel.delete(chave);
    }
  }
}
