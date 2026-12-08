import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { cupons, type Loja } from "@/db/schema";
import { aplicarCupom } from "./cupom";
import { formatarReais } from "./dinheiro";
import { hojeSP } from "./datas";
import { visualDaLoja, type Campanha } from "./visual";

export type CampanhaAtiva = Campanha & { cupomAtivo: { codigo: string; texto: string } | null };

export function campanhaNoPrazo(c: Campanha | undefined, hoje: string): boolean {
  return !!c && c.inicio <= hoje && hoje <= c.fim;
}

/** a campanha da loja, se estiver no prazo; o cupom só vai junto se existir e valer hoje */
export async function campanhaAtiva(loja: Loja, agora = new Date()): Promise<CampanhaAtiva | null> {
  const c = visualDaLoja(loja.slug).campanha;
  if (!campanhaNoPrazo(c, hojeSP(agora)) || !c) return null;
  let cupomAtivo: CampanhaAtiva["cupomAtivo"] = null;
  if (c.cupom) {
    const [cupom] = await db.select().from(cupons).where(and(eq(cupons.lojaId, loja.id), eq(cupons.codigo, c.cupom.toUpperCase())));
    // vale para alguma compra? (testa com um valor alto, só para saber se está ativo, no prazo e com usos)
    if (cupom && aplicarCupom({ ...cupom, minimoCentavos: 0 }, 1_000_000, agora).ok) {
      const quanto = cupom.tipo === "percentual" ? `${cupom.valor}% de desconto` : `${formatarReais(cupom.valor)} de desconto`;
      const minimo = cupom.minimoCentavos > 0 ? ` em compras a partir de ${formatarReais(cupom.minimoCentavos)}` : "";
      cupomAtivo = { codigo: cupom.codigo, texto: quanto + minimo };
    }
  }
  return { ...c, cupomAtivo };
}
