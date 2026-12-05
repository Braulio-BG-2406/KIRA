import "server-only";
import { and, count, desc, eq, avg } from "drizzle-orm";
import { db } from "@/db";
import { avaliacoes, pedidos, type Avaliacao, type Loja, type Pedido } from "@/db/schema";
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
