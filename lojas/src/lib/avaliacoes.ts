import "server-only";
import { and, count, desc, eq, avg, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { avaliacoes, pedidos, type Avaliacao, type Loja, type Pedido, type StatusAvaliacao } from "@/db/schema";
import { ErroNegocio } from "./erros";

// Avaliações dos clientes. Quem comprou no site avalia pela página do pedido; o dono também
// pode registrar no painel um elogio recebido no WhatsApp ou no Instagram (aparece com a origem).
// Nada vai para o site sem aprovação no painel.

/** pedidos que já podem ser avaliados: pagos (o cliente já comprou de verdade) */
const STATUS_AVALIAVEIS: Pedido["status"][] = ["pago", "separacao", "enviado", "entregue"];

export { ORIGENS_AVALIACAO } from "./avaliacoes-rotulos";

export function pedidoPodeSerAvaliado(p: Pick<Pedido, "status">): boolean {
  return STATUS_AVALIAVEIS.includes(p.status);
}

export type DadosAvaliacao = { nome: string; cidade?: string | null; nota: number; comentario: string };

/** confere e limpa o que o cliente (ou o dono) escreveu */
export function validarAvaliacao(d: DadosAvaliacao): { nome: string; cidade: string | null; nota: number; comentario: string } {
  const nome = d.nome.trim().replace(/\s+/g, " ");
  const cidade = (d.cidade ?? "").trim().replace(/\s+/g, " ") || null;
  const comentario = d.comentario.trim().replace(/\n{3,}/g, "\n\n");
  if (nome.length < 2) throw new ErroNegocio("Escreva seu nome.");
  if (nome.length > 60) throw new ErroNegocio("Nome muito longo (máximo 60 letras).");
  if (cidade && cidade.length > 60) throw new ErroNegocio("Cidade muito longa (máximo 60 letras).");
  if (!Number.isInteger(d.nota) || d.nota < 1 || d.nota > 5) throw new ErroNegocio("Escolha de 1 a 5 estrelas.");
  if (comentario.length < 5) throw new ErroNegocio("Conte um pouco como foi (pelo menos 5 letras).");
  if (comentario.length > 800) throw new ErroNegocio("Comentário muito longo (máximo 800 letras).");
  return { nome, cidade, nota: d.nota, comentario };
}

/** primeiro nome + inicial do sobrenome (ex.: "Carlos M."), para não expor o nome completo do cliente */
export function nomePublico(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  if (partes.length === 1) return partes[0];
  return `${partes[0]} ${partes[partes.length - 1][0].toUpperCase()}.`;
}

/** avaliação do cliente a partir da página do pedido (uma por pedido) */
export async function avaliarPedido(loja: Loja, codigo: string, d: DadosAvaliacao): Promise<void> {
  const dados = validarAvaliacao(d);
  const [pedido] = await db
    .select({ id: pedidos.id, status: pedidos.status })
    .from(pedidos)
    .where(and(eq(pedidos.lojaId, loja.id), eq(pedidos.codigo, codigo.toUpperCase())));
  if (!pedido) throw new ErroNegocio("Pedido não encontrado.");
  if (!pedidoPodeSerAvaliado(pedido)) throw new ErroNegocio("Você poderá avaliar assim que o pagamento for confirmado.");
  const inseridos = await db
    .insert(avaliacoes)
    .values({ lojaId: loja.id, pedidoId: pedido.id, origem: "site", ...dados })
    .onConflictDoNothing()
    .returning({ id: avaliacoes.id });
  if (!inseridos.length) throw new ErroNegocio("Este pedido já foi avaliado. Obrigado!");
}

export async function avaliacaoDoPedido(pedidoId: number): Promise<Avaliacao | null> {
  const [a] = await db.select().from(avaliacoes).where(eq(avaliacoes.pedidoId, pedidoId));
  return a ?? null;
}

export type AvaliacaoPublica = Pick<Avaliacao, "id" | "nota" | "comentario" | "cidade" | "resposta" | "origem" | "criadoEm"> & { nome: string };
export type ResumoAvaliacoes = { total: number; media: number; lista: AvaliacaoPublica[] };

/** avaliações aprovadas para mostrar no site, com a média */
export async function avaliacoesPublicas(lojaId: number, limite = 12): Promise<ResumoAvaliacoes> {
  const aprovadas = and(eq(avaliacoes.lojaId, lojaId), eq(avaliacoes.status, "aprovada"));
  const [[soma], lista] = await Promise.all([
    db.select({ total: count(), media: avg(avaliacoes.nota) }).from(avaliacoes).where(aprovadas),
    db.select().from(avaliacoes).where(aprovadas).orderBy(desc(avaliacoes.criadoEm)).limit(limite),
  ]);
  return {
    total: Number(soma?.total ?? 0),
    media: Math.round(Number(soma?.media ?? 0) * 10) / 10,
    lista: lista.map((a) => ({
      id: a.id,
      nota: a.nota,
      comentario: a.comentario,
      cidade: a.cidade,
      resposta: a.resposta,
      origem: a.origem,
      criadoEm: a.criadoEm,
      nome: nomePublico(a.nome),
    })),
  };
}

/** números das avaliações para o painel: média e total das aprovadas, quantas esperam aprovação e as últimas */
export async function resumoAvaliacoesPainel(lojaId: number) {
  const [[aprovadas], [pendentes], [porNota], ultimas] = await Promise.all([
    db.select({ total: count(), media: avg(avaliacoes.nota) }).from(avaliacoes).where(and(eq(avaliacoes.lojaId, lojaId), eq(avaliacoes.status, "aprovada"))),
    db.select({ total: count() }).from(avaliacoes).where(and(eq(avaliacoes.lojaId, lojaId), eq(avaliacoes.status, "pendente"))),
    db
      .select({
        n5: sql<number>`count(*) filter (where ${avaliacoes.nota} = 5)::int`,
        n4: sql<number>`count(*) filter (where ${avaliacoes.nota} = 4)::int`,
        n3: sql<number>`count(*) filter (where ${avaliacoes.nota} = 3)::int`,
        n2: sql<number>`count(*) filter (where ${avaliacoes.nota} = 2)::int`,
        n1: sql<number>`count(*) filter (where ${avaliacoes.nota} = 1)::int`,
      })
      .from(avaliacoes)
      .where(and(eq(avaliacoes.lojaId, lojaId), eq(avaliacoes.status, "aprovada"))),
    db.select().from(avaliacoes).where(eq(avaliacoes.lojaId, lojaId)).orderBy(desc(avaliacoes.criadoEm)).limit(4),
  ]);
  return {
    total: Number(aprovadas?.total ?? 0),
    media: Math.round(Number(aprovadas?.media ?? 0) * 10) / 10,
    pendentes: Number(pendentes?.total ?? 0),
    porNota: [porNota?.n5 ?? 0, porNota?.n4 ?? 0, porNota?.n3 ?? 0, porNota?.n2 ?? 0, porNota?.n1 ?? 0],
    ultimas: ultimas.map((a) => ({ id: a.id, nome: nomePublico(a.nome), nota: a.nota, comentario: a.comentario, status: a.status, origem: a.origem, criadoEm: a.criadoEm })),
  };
}

/**
 * avaliações que a Kira ainda não avisou (das lojas pedidas). Com marcar = true, ficam marcadas como avisadas
 * e não voltam na próxima consulta.
 */
export async function avaliacoesParaAvisar(lojaIds: number[], marcar: boolean) {
  if (lojaIds.length === 0) return [];
  const lista = await db
    .select()
    .from(avaliacoes)
    .where(and(inArray(avaliacoes.lojaId, lojaIds), isNull(avaliacoes.avisadaKiraEm)))
    .orderBy(avaliacoes.criadoEm)
    .limit(50);
  if (marcar && lista.length) {
    await db.update(avaliacoes).set({ avisadaKiraEm: new Date() }).where(inArray(avaliacoes.id, lista.map((a) => a.id)));
  }
  return lista;
}

/** aprovar (publicar), esconder ou responder uma avaliação — usado pela Kira */
export async function moderarAvaliacao(lojaId: number, id: number, d: { acao?: "aprovar" | "esconder"; resposta?: string | null }) {
  const [a] = await db.select().from(avaliacoes).where(and(eq(avaliacoes.id, id), eq(avaliacoes.lojaId, lojaId)));
  if (!a) throw new ErroNegocio("Avaliação não encontrada nesta loja.");
  const status: StatusAvaliacao | undefined = d.acao === "aprovar" ? "aprovada" : d.acao === "esconder" ? "oculta" : undefined;
  const resposta = d.resposta === undefined ? undefined : d.resposta?.trim().slice(0, 600) || null;
  if (!status && resposta === undefined) throw new ErroNegocio('Diga o que fazer: "acao": "aprovar" ou "esconder", e/ou uma "resposta".');
  const [nova] = await db
    .update(avaliacoes)
    .set({ ...(status ? { status } : {}), ...(resposta !== undefined ? { resposta } : {}), avisadaKiraEm: a.avisadaKiraEm ?? new Date() })
    .where(eq(avaliacoes.id, a.id))
    .returning();
  return nova;
}
