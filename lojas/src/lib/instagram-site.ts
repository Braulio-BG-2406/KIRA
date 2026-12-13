import "server-only";
import { and, desc, eq, notInArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { instagramContas, instagramPosts, type InstagramPost, type Loja } from "@/db/schema";
import { ErroNegocio } from "./erros";
import { baixarImagem } from "./cadastro-kira";
import { apagarImagem, salvarImagemBytes } from "./uploads";

// Posts e Reels do Instagram na página inicial. Quem busca no Instagram é o n8n (ele já tem a chave
// da conta); a cada hora ele manda os últimos posts para POST /api/kira/instagram e a loja guarda
// a capa de cada um (o endereço da imagem no Instagram expira em poucos dias).

const numero = z.number().int().min(0).nullable().optional();

export const CorpoInstagram = z.object({
  usuario: z.string().trim().regex(/^@?[\w.]{1,30}$/, "usuario inválido (ex.: bgimports_brasil)"),
  seguidores: numero,
  posts: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        tipo: z.enum(["foto", "carrossel", "reels", "video"]),
        link: z.string().trim().url().max(300).refine((u) => /^https:\/\/(www\.)?instagram\.com\//.test(u), "link precisa ser do instagram.com"),
        imagemUrl: z.string().trim().url().max(2000),
        legenda: z.string().max(2200).nullable().optional(),
        curtidas: numero,
        comentarios: numero,
        visualizacoes: numero,
        data: z.string().datetime({ offset: true }),
      }),
    )
    .max(24),
});

export type DadosInstagram = z.infer<typeof CorpoInstagram>;

/** guarda a conta e os posts recebidos; o que saiu da lista sai do site */
export async function sincronizarInstagram(loja: Loja, d: DadosInstagram) {
  const usuario = d.usuario.replace(/^@/, "");
  await db
    .insert(instagramContas)
    .values({ lojaId: loja.id, usuario, seguidores: d.seguidores ?? null })
    .onConflictDoUpdate({ target: instagramContas.lojaId, set: { usuario, seguidores: d.seguidores ?? null, atualizadoEm: new Date() } });

  const existentes = await db.select().from(instagramPosts).where(eq(instagramPosts.lojaId, loja.id));
  const avisos: string[] = [];
  let novos = 0;
  let atualizados = 0;
  for (const p of d.posts) {
    const numeros = {
      tipo: p.tipo,
      link: p.link,
      legenda: p.legenda?.trim() || null,
      curtidas: p.curtidas ?? null,
      comentarios: p.comentarios ?? null,
      visualizacoes: p.visualizacoes ?? null,
      publicadoEm: new Date(p.data),
      atualizadoEm: new Date(),
    };
    const ja = existentes.find((e) => e.igId === p.id);
    if (ja) {
      await db.update(instagramPosts).set(numeros).where(eq(instagramPosts.id, ja.id));
      atualizados++;
      continue;
    }
    let imagem: string;
    try {
      const foto = await baixarImagem(p.imagemUrl);
      imagem = await salvarImagemBytes(foto.bytes, foto.tipo);
    } catch (e) {
      if (!(e instanceof ErroNegocio)) throw e;
      avisos.push(`post ${p.id}: ${e.message}`);
      continue;
    }
    await db.insert(instagramPosts).values({ lojaId: loja.id, igId: p.id, imagem, ...numeros });
    novos++;
  }

  const ids = d.posts.map((p) => p.id);
  const sair = and(eq(instagramPosts.lojaId, loja.id), ids.length ? notInArray(instagramPosts.igId, ids) : undefined);
  const removidos = await db.delete(instagramPosts).where(sair).returning({ imagem: instagramPosts.imagem });
  for (const r of removidos) await apagarImagem(r.imagem);
  return { novos, atualizados, removidos: removidos.length, avisos };
}

export type InstagramNoSite = { usuario: string; seguidores: number | null; posts: InstagramPost[] } | null;

/** conta e últimos posts para a página inicial (null se o n8n ainda não mandou nada) */
export async function instagramDaLoja(lojaId: number, limite = 8): Promise<InstagramNoSite> {
  const [conta] = await db.select().from(instagramContas).where(eq(instagramContas.lojaId, lojaId));
  if (!conta) return null;
  const posts = await db.select().from(instagramPosts).where(eq(instagramPosts.lojaId, lojaId)).orderBy(desc(instagramPosts.publicadoEm)).limit(limite);
  return { usuario: conta.usuario, seguidores: conta.seguidores, posts };
}
