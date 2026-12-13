import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { pedidoHistorico, pedidos, type Pedido } from "@/db/schema";
import { ErroNegocio } from "./erros";

// Direito de arrependimento (Código de Defesa do Consumidor, art. 49, e Decreto 7.962/2013, art. 5):
// em compra fora da loja física, o cliente pode desistir em até 7 dias do recebimento,
// pelo mesmo meio em que comprou, e a loja confirma na hora que recebeu o pedido.

export const PRAZO_ARREPENDIMENTO_DIAS = 7;
const DIA = 86_400_000;

/** canais de venda a distância (no balcão não vale; marketplace tem o processo dele) */
const CANAIS_A_DISTANCIA = new Set(["site", "whatsapp", "instagram"]);

type PedidoBasico = Pick<Pedido, "canal" | "status" | "arrependimentoEm" | "criadoEm">;

/** pode desistir agora? entregueEm = quando o pedido virou "entregue" (se virou) */
export function podeDesistir(p: PedidoBasico, entregueEm: Date | null, agora = new Date()): boolean {
  if (!CANAIS_A_DISTANCIA.has(p.canal) || p.status === "cancelado" || p.arrependimentoEm) return false;
  // antes de entregar sempre pode; depois, até 7 dias do recebimento (sem data, conta da compra)
  if (p.status !== "entregue") return true;
  const desde = entregueEm ?? p.criadoEm;
  return agora.getTime() - desde.getTime() <= PRAZO_ARREPENDIMENTO_DIAS * DIA;
}

export async function dataDeEntrega(pedidoId: number): Promise<Date | null> {
  const [h] = await db
    .select({ criadoEm: pedidoHistorico.criadoEm })
    .from(pedidoHistorico)
    .where(and(eq(pedidoHistorico.pedidoId, pedidoId), eq(pedidoHistorico.status, "entregue")))
    .orderBy(desc(pedidoHistorico.id))
    .limit(1);
  return h?.criadoEm ?? null;
}

export function protocoloArrependimento(p: Pick<Pedido, "numero" | "arrependimentoEm">): string {
  const d = p.arrependimentoEm ?? new Date();
  const dia = d.toISOString().slice(0, 10).replace(/-/g, "");
  return `ARR-${p.numero}-${dia}`;
}

/** registra o pedido de desistência e devolve o protocolo (a loja combina a devolução e o reembolso) */
export async function registrarArrependimento(lojaId: number, codigo: string, motivo: string): Promise<string> {
  const [p] = await db.select().from(pedidos).where(and(eq(pedidos.lojaId, lojaId), eq(pedidos.codigo, codigo.toUpperCase())));
  if (!p) throw new ErroNegocio("Pedido não encontrado.");
  if (p.arrependimentoEm) return protocoloArrependimento(p);
  if (!podeDesistir(p, await dataDeEntrega(p.id))) {
    throw new ErroNegocio(
      p.status === "cancelado"
        ? "Este pedido já está cancelado."
        : `O prazo de ${PRAZO_ARREPENDIMENTO_DIAS} dias para desistir pelo site já passou. Fale com a loja pelo WhatsApp ou e-mail.`,
    );
  }
  const agora = new Date();
  const texto = motivo.trim().slice(0, 500) || null;
  await db.transaction(async (tx) => {
    await tx.update(pedidos).set({ arrependimentoEm: agora, arrependimentoMotivo: texto, atualizadoEm: agora }).where(eq(pedidos.id, p.id));
    await tx.insert(pedidoHistorico).values({
      pedidoId: p.id,
      status: p.status,
      nota: `Cliente pediu pelo site para desistir da compra (direito de arrependimento, CDC art. 49).${texto ? ` Motivo: ${texto}` : ""}`,
    });
  });
  return protocoloArrependimento({ numero: p.numero, arrependimentoEm: agora });
}
