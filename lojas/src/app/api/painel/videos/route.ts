import { and, eq, max } from "drizzle-orm";
import { db } from "@/db";
import { produtos, videosVitrine } from "@/db/schema";
import { usuarioAtual } from "@/lib/auth";
import { lojaDoPainel } from "@/lib/lojas";
import { comAviso } from "@/lib/painel";
import { ErroNegocio } from "@/lib/erros";
import { LIMITE_VIDEO_BYTES, apagarImagem, salvarVideo } from "@/lib/uploads";

// Envio de vídeo pelo painel. Fica fora das server actions de propósito: o vídeo é grande
// (até 60 MB) e as server actions aceitam no máximo 12 MB, inclusive as da vitrine.

const VOLTAR = "/admin/videos";

// endereço relativo: atrás do Caddy, req.url traz o endereço interno do container
const irPara = (caminho: string) => new Response(null, { status: 303, headers: { Location: caminho } });
const voltar = (_req: Request, tipo: "ok" | "erro", msg: string) => irPara(comAviso(VOLTAR, tipo, msg));

/** o formulário tem de vir do próprio painel (mesmo endereço) */
function mesmaOrigem(req: Request): boolean {
  const origem = req.headers.get("origin");
  if (!origem) return false;
  try {
    return new URL(origem).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  if (!mesmaOrigem(req)) return new Response("Origem não permitida", { status: 403 });
  if (!(await usuarioAtual())) return irPara("/admin/login");
  // folga para os outros campos do formulário
  if (Number(req.headers.get("content-length") ?? 0) > LIMITE_VIDEO_BYTES + 1024 * 1024) {
    return voltar(req, "erro", "O vídeo pode ter no máximo 60 MB. Use um vídeo mais curto (até 30 segundos fica ótimo).");
  }
  const loja = await lojaDoPainel();
  let url: string | null = null;
  try {
    const fd = await req.formData();
    const arquivo = fd.get("video");
    if (!(arquivo instanceof File)) throw new ErroNegocio("Escolha um vídeo.");
    const titulo = String(fd.get("titulo") ?? "").trim().slice(0, 80) || null;
    const produtoId = Number(fd.get("produtoId")) || null;
    if (produtoId) {
      const [p] = await db.select({ id: produtos.id }).from(produtos).where(and(eq(produtos.id, produtoId), eq(produtos.lojaId, loja.id)));
      if (!p) throw new ErroNegocio("Produto não encontrado.");
    }
    url = await salvarVideo(arquivo);
    const [{ ultima }] = await db.select({ ultima: max(videosVitrine.ordem) }).from(videosVitrine).where(eq(videosVitrine.lojaId, loja.id));
    await db.insert(videosVitrine).values({ lojaId: loja.id, url, titulo, produtoId, ordem: (ultima ?? 0) + 1 });
    return voltar(req, "ok", "Vídeo enviado. Ele já aparece na página inicial.");
  } catch (e) {
    if (url) await apagarImagem(url);
    if (e instanceof ErroNegocio) return voltar(req, "erro", e.message);
    console.error("envio de vídeo", e);
    return voltar(req, "erro", "Não consegui receber o vídeo. Tente de novo.");
  }
}
