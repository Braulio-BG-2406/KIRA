import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { avaliacoes, pedidos, type OrigemAvaliacao, type StatusAvaliacao } from "@/db/schema";
import { contexto, executar, inteiro, texto } from "@/lib/painel";
import { ORIGENS_AVALIACAO, validarAvaliacao } from "@/lib/avaliacoes";
import { formatarData } from "@/lib/datas";
import { ErroNegocio } from "@/lib/erros";
import { Aviso, Cabecalho, Cartao, Vazio } from "@/components/admin/ui";
import { Confirmar, Enviar } from "@/components/admin/Botoes";

export const metadata = { title: "Avaliações" };

const STATUS: Record<StatusAvaliacao, string> = { pendente: "Esperando aprovação", aprovada: "No site", oculta: "Escondida" };

async function acaoStatus(fd: FormData) {
  "use server";
  const { loja } = await contexto();
  await executar("/admin/avaliacoes", async () => {
    const status = texto(fd, "status") as StatusAvaliacao;
    if (!STATUS[status]) throw new ErroNegocio("Situação inválida.");
    await db.update(avaliacoes).set({ status }).where(and(eq(avaliacoes.id, inteiro(fd, "id")), eq(avaliacoes.lojaId, loja.id)));
  }, texto(fd, "status") === "aprovada" ? "Avaliação publicada no site." : "Avaliação escondida do site.");
}

async function acaoResponder(fd: FormData) {
  "use server";
  const { loja } = await contexto();
  await executar("/admin/avaliacoes", async () => {
    const resposta = texto(fd, "resposta").slice(0, 600) || null;
    await db.update(avaliacoes).set({ resposta }).where(and(eq(avaliacoes.id, inteiro(fd, "id")), eq(avaliacoes.lojaId, loja.id)));
  }, "Resposta salva.");
}

async function acaoExcluir(fd: FormData) {
  "use server";
  const { loja } = await contexto();
  await executar("/admin/avaliacoes", async () => {
    await db.delete(avaliacoes).where(and(eq(avaliacoes.id, inteiro(fd, "id")), eq(avaliacoes.lojaId, loja.id)));
  }, "Avaliação excluída.");
}

async function acaoRegistrar(fd: FormData) {
  "use server";
  const { loja } = await contexto();
  await executar("/admin/avaliacoes", async () => {
    const origem = texto(fd, "origem") as OrigemAvaliacao;
    if (!ORIGENS_AVALIACAO[origem] || origem === "site") throw new ErroNegocio("Diga onde o cliente mandou a avaliação.");
    const dados = validarAvaliacao({ nome: texto(fd, "nome"), cidade: texto(fd, "cidade"), nota: inteiro(fd, "nota"), comentario: texto(fd, "comentario") });
    await db.insert(avaliacoes).values({ lojaId: loja.id, origem, status: "aprovada", ...dados });
  }, "Avaliação registrada e publicada no site.");
}

function Estrelas({ nota }: { nota: number }) {
  return (
    <span className="text-amber-500" aria-label={`${nota} de 5 estrelas`}>
      {"★".repeat(nota)}
      <span className="text-stone-300">{"★".repeat(5 - nota)}</span>
    </span>
  );
}

export default async function Avaliacoes({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const { loja } = await contexto();
  const [lista, sp] = await Promise.all([
    db
      .select({ a: avaliacoes, pedido: pedidos.numero })
      .from(avaliacoes)
      .leftJoin(pedidos, eq(pedidos.id, avaliacoes.pedidoId))
      .where(eq(avaliacoes.lojaId, loja.id))
      .orderBy(desc(avaliacoes.criadoEm)),
    searchParams,
  ]);
  const pendentes = lista.filter((l) => l.a.status === "pendente").length;
  return (
    <>
      <Cabecalho titulo="Avaliações dos clientes" />
      <Aviso ok={sp.ok} erro={sp.erro} />
      {pendentes > 0 && (
        <p className="mb-5 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {pendentes === 1 ? "1 avaliação espera" : `${pendentes} avaliações esperam`} sua aprovação para aparecer no site.
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Cartao>
          {lista.length === 0 ? (
            <Vazio>
              Nenhuma avaliação ainda. Depois que o pagamento é confirmado, o cliente pode avaliar na página do pedido (o mesmo link de acompanhar o pedido). Elogios que você já recebeu
              no WhatsApp ou no Instagram podem ser registrados ao lado.
            </Vazio>
          ) : (
            <ul className="divide-y divide-stone-200">
              {lista.map(({ a, pedido }) => (
                <li key={a.id} className="py-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <Estrelas nota={a.nota} />
                    <strong className="text-stone-900">{a.nome}</strong>
                    {a.cidade && <span className="text-stone-500">{a.cidade}</span>}
                    <span className="text-xs text-stone-500">
                      {formatarData(a.criadoEm)} · {a.origem === "site" ? `pedido #${pedido ?? "—"}` : `via ${ORIGENS_AVALIACAO[a.origem]}`}
                    </span>
                    <span className={`ml-auto rounded-full px-2 py-0.5 text-xs ${a.status === "aprovada" ? "bg-green-100 text-green-800" : a.status === "pendente" ? "bg-amber-100 text-amber-800" : "bg-stone-100 text-stone-600"}`}>
                      {STATUS[a.status]}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm text-stone-700">{a.comentario}</p>
                  <form action={acaoResponder} className="mt-2 flex gap-2">
                    <input type="hidden" name="id" value={a.id} />
                    <input name="resposta" defaultValue={a.resposta ?? ""} maxLength={600} placeholder="Responder (aparece no site, opcional)" className="campo text-sm" />
                    <Enviar className="botao-secundario shrink-0 text-sm">Salvar</Enviar>
                  </form>
                  <div className="mt-2 flex gap-4 text-xs">
                    {a.status !== "aprovada" && (
                      <form action={acaoStatus}>
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="status" value="aprovada" />
                        <button className="font-medium text-green-700 underline">publicar no site</button>
                      </form>
                    )}
                    {a.status !== "oculta" && (
                      <form action={acaoStatus}>
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="status" value="oculta" />
                        <button className="underline">esconder</button>
                      </form>
                    )}
                    <form action={acaoExcluir}>
                      <input type="hidden" name="id" value={a.id} />
                      <Confirmar pergunta="Excluir esta avaliação?" className="text-red-600 underline">excluir</Confirmar>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
        <Cartao titulo="Registrar avaliação recebida">
          <form action={acaoRegistrar} className="space-y-3">
            <p className="text-xs text-stone-500">Para elogios reais que o cliente mandou no WhatsApp, no Instagram ou pessoalmente. No site aparece de onde veio.</p>
            <input name="nome" placeholder="Nome do cliente" maxLength={60} className="campo" required />
            <input name="cidade" placeholder="Cidade (opcional)" maxLength={60} className="campo" />
            <div className="grid grid-cols-2 gap-2">
              <select name="nota" className="campo" defaultValue="5">
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "estrela" : "estrelas"}
                  </option>
                ))}
              </select>
              <select name="origem" className="campo" defaultValue="whatsapp">
                {(["whatsapp", "instagram", "pessoalmente", "outro"] as const).map((o) => (
                  <option key={o} value={o}>
                    {ORIGENS_AVALIACAO[o]}
                  </option>
                ))}
              </select>
            </div>
            <textarea name="comentario" rows={4} maxLength={800} placeholder="O que o cliente disse" className="campo" required />
            <Enviar className="botao-primario w-full">Registrar</Enviar>
          </form>
        </Cartao>
      </div>
    </>
  );
}
