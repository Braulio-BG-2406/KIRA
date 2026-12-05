import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { produtos, videosVitrine } from "@/db/schema";
import { contexto, executar, inteiro, texto } from "@/lib/painel";
import { apagarImagem } from "@/lib/uploads";
import { Aviso, Cabecalho, Cartao, Vazio } from "@/components/admin/ui";
import { Confirmar } from "@/components/admin/Botoes";
import { EnviarVideo } from "@/components/admin/EnviarVideo";

export const metadata = { title: "Vídeos da página inicial" };

async function acaoAlternar(fd: FormData) {
  "use server";
  const { loja } = await contexto();
  await executar("/admin/videos", async () => {
    await db.update(videosVitrine).set({ ativo: texto(fd, "ativo") === "1" }).where(and(eq(videosVitrine.id, inteiro(fd, "id")), eq(videosVitrine.lojaId, loja.id)));
  });
}

async function acaoMover(fd: FormData) {
  "use server";
  const { loja } = await contexto();
  await executar("/admin/videos", async () => {
    const lista = await db.select().from(videosVitrine).where(eq(videosVitrine.lojaId, loja.id)).orderBy(asc(videosVitrine.ordem), asc(videosVitrine.id));
    const i = lista.findIndex((v) => v.id === inteiro(fd, "id"));
    const j = i + (texto(fd, "para") === "cima" ? -1 : 1);
    if (i < 0 || j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    await db.transaction(async (tx) => {
      for (const [ordem, v] of lista.entries()) await tx.update(videosVitrine).set({ ordem }).where(eq(videosVitrine.id, v.id));
    });
  }, "Ordem salva.");
}

async function acaoExcluir(fd: FormData) {
  "use server";
  const { loja } = await contexto();
  await executar("/admin/videos", async () => {
    const [v] = await db.delete(videosVitrine).where(and(eq(videosVitrine.id, inteiro(fd, "id")), eq(videosVitrine.lojaId, loja.id))).returning();
    if (v) await apagarImagem(v.url);
  }, "Vídeo excluído.");
}

export default async function Videos({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const { loja } = await contexto();
  const [lista, prods, sp] = await Promise.all([
    db
      .select({ v: videosVitrine, produto: produtos.nome })
      .from(videosVitrine)
      .leftJoin(produtos, eq(produtos.id, videosVitrine.produtoId))
      .where(eq(videosVitrine.lojaId, loja.id))
      .orderBy(asc(videosVitrine.ordem), asc(videosVitrine.id)),
    db.select({ id: produtos.id, nome: produtos.nome }).from(produtos).where(and(eq(produtos.lojaId, loja.id), eq(produtos.ativo, true))).orderBy(asc(produtos.nome)),
    searchParams,
  ]);
  return (
    <>
      <Cabecalho titulo="Vídeos da página inicial" />
      <Aviso ok={sp.ok} erro={sp.erro} />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Cartao>
          {lista.length === 0 ? (
            <Vazio>Nenhum vídeo ainda. Envie vídeos curtos (10 a 30 segundos) mostrando os modelos no pulso: eles aparecem na página inicial, sem som, tocando sozinhos.</Vazio>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {lista.map(({ v, produto }, i) => (
                <li key={v.id} className={`rounded-lg border border-stone-200 p-3 ${v.ativo ? "" : "opacity-50"}`}>
                  <video src={v.url} muted playsInline controls preload="metadata" className="aspect-[9/16] w-full rounded-md bg-black object-cover" />
                  <p className="mt-2 text-sm font-medium text-stone-900">{v.titulo || "Sem título"}</p>
                  {produto && <p className="text-xs text-stone-500">Leva para: {produto}</p>}
                  <div className="mt-2 flex flex-wrap gap-3 text-xs">
                    <form action={acaoMover}>
                      <input type="hidden" name="id" value={v.id} />
                      <input type="hidden" name="para" value="cima" />
                      <button className="underline disabled:opacity-40" disabled={i === 0}>← antes</button>
                    </form>
                    <form action={acaoMover}>
                      <input type="hidden" name="id" value={v.id} />
                      <input type="hidden" name="para" value="baixo" />
                      <button className="underline disabled:opacity-40" disabled={i === lista.length - 1}>depois →</button>
                    </form>
                    <form action={acaoAlternar}>
                      <input type="hidden" name="id" value={v.id} />
                      <input type="hidden" name="ativo" value={v.ativo ? "0" : "1"} />
                      <button className="underline">{v.ativo ? "esconder" : "mostrar"}</button>
                    </form>
                    <form action={acaoExcluir}>
                      <input type="hidden" name="id" value={v.id} />
                      <Confirmar pergunta="Excluir este vídeo?" className="text-red-600 underline">excluir</Confirmar>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
        <Cartao titulo="Enviar vídeo">
          <EnviarVideo produtos={prods} />
          <p className="mt-3 text-xs text-stone-500">Dica: vídeo em pé (como o Reels), com o relógio bem iluminado. Dá para baixar os seus Reels do Instagram e enviar aqui.</p>
        </Cartao>
      </div>
    </>
  );
}
