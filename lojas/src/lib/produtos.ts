import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { produtos } from "@/db/schema";
import { criarSlug } from "./texto";

type Transacao = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** endereço da página do produto: o nome em minúsculas, com número no fim se já existir na loja */
export async function slugLivre(tx: Transacao | typeof db, lojaId: number, texto: string, ignorarId?: number | null): Promise<string> {
  const base = criarSlug(texto);
  let slug = base;
  for (let n = 2; ; n++) {
    const filtro = [eq(produtos.lojaId, lojaId), eq(produtos.slug, slug)];
    if (ignorarId) filtro.push(ne(produtos.id, ignorarId));
    const [existe] = await tx.select({ id: produtos.id }).from(produtos).where(and(...filtro));
    if (!existe) return slug;
    slug = `${base}-${n}`;
  }
}
