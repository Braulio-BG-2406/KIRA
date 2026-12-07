import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { lojaPagamentos, type Loja, type Pedido } from "@/db/schema";

// Checkout Pro do Mercado Pago: o cliente paga (Pix, cartão, boleto) na página do MP
// e o MP avisa o nosso webhook. O webhook sempre confere o pagamento na API do MP,
// então um aviso falso não marca pedido como pago.

const API = "https://api.mercadopago.com";

type LojaRef = Pick<Loja, "id" | "slug">;

export function variavelMercadoPago(slug: string): string {
  return `MERCADOPAGO_TOKEN_${slug.toUpperCase().replace(/-/g, "_")}`;
}

/** de onde vem o Access Token: variável do servidor (vale mais) ou o painel */
export async function configMercadoPago(loja: LojaRef): Promise<{ token: string; origem: "servidor" | "painel" } | null> {
  const doServidor = process.env[variavelMercadoPago(loja.slug)];
  if (doServidor) return { token: doServidor, origem: "servidor" };
  const [linha] = await db.select({ token: lojaPagamentos.mercadopagoToken }).from(lojaPagamentos).where(eq(lojaPagamentos.lojaId, loja.id));
  return linha?.token ? { token: linha.token, origem: "painel" } : null;
}

export async function tokenMercadoPago(loja: LojaRef): Promise<string | null> {
  return (await configMercadoPago(loja))?.token ?? null;
}

/** o token tem o formato do Mercado Pago? (APP_USR-... de produção ou TEST-... de teste) */
export function tokenMercadoPagoValido(token: string): boolean {
  return /^(APP_USR|TEST)-[\w-]{20,300}$/.test(token);
}

/** confere no Mercado Pago se o token funciona; devolve o apelido da conta */
export async function conferirTokenMercadoPago(token: string): Promise<{ ok: true; conta: string } | { ok: false; motivo: string }> {
  try {
    const r = await fetch(`${API}/users/me`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) });
    if (r.status === 401 || r.status === 403) return { ok: false, motivo: "O Mercado Pago recusou esse token. Copie de novo o Access Token de produção." };
    if (!r.ok) return { ok: false, motivo: `O Mercado Pago não respondeu como esperado (${r.status}). Tente de novo em instantes.` };
    const d = (await r.json()) as { nickname?: string; email?: string };
    return { ok: true, conta: d.nickname || d.email || "conta do Mercado Pago" };
  } catch {
    return { ok: false, motivo: "Não consegui falar com o Mercado Pago agora. Tente de novo em instantes." };
  }
}

export function urlPublica(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export async function criarPreferencia(p: {
  loja: Loja;
  pedido: Pedido;
  cliente: { nome: string; email?: string | null };
  urlPedido: string;
}): Promise<{ id: string; link: string }> {
  const token = await tokenMercadoPago(p.loja);
  if (!token) throw new Error("Mercado Pago não configurado para esta loja.");
  // um item só com o total do pedido (já com frete e desconto): o valor cobrado bate sempre
  const corpo: Record<string, unknown> = {
    items: [
      {
        id: String(p.pedido.id),
        title: `${p.loja.nome} - pedido #${p.pedido.numero}`.slice(0, 250),
        quantity: 1,
        unit_price: p.pedido.totalCentavos / 100,
        currency_id: "BRL",
      },
    ],
    external_reference: String(p.pedido.id),
    statement_descriptor: p.loja.nome.replace(/[^\w ]/g, "").slice(0, 22),
    back_urls: { success: p.urlPedido, pending: p.urlPedido, failure: p.urlPedido },
    notification_url: `${urlPublica()}/api/pagamentos/mercadopago/${p.loja.slug}`,
    payer: { name: p.cliente.nome, ...(p.cliente.email ? { email: p.cliente.email } : {}) },
  };
  // o MP só aceita voltar sozinho para endereço https
  if (urlPublica().startsWith("https://")) corpo.auto_return = "approved";

  const r = await fetch(`${API}/checkout/preferences`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
  if (!r.ok) throw new Error(`Mercado Pago recusou a preferência (${r.status}): ${(await r.text()).slice(0, 300)}`);
  const dados = (await r.json()) as { id: string; init_point: string };
  return { id: dados.id, link: dados.init_point };
}

export type PagamentoMP = {
  id: number;
  status: string;
  external_reference: string | null;
  transaction_amount: number;
  /** credit_card, debit_card, bank_transfer (Pix), ticket (boleto), account_money... */
  payment_type_id?: string | null;
  fee_details?: { type?: string; amount?: number; fee_payer?: string }[] | null;
};

/** taxa paga pela loja (fee_payer "collector") em centavos; null se o Mercado Pago não informou */
export function taxaDoPagamento(p: PagamentoMP): number | null {
  if (!Array.isArray(p.fee_details) || p.fee_details.length === 0) return null;
  const total = p.fee_details.filter((f) => !f.fee_payer || f.fee_payer === "collector").reduce((s, f) => s + (Number(f.amount) || 0), 0);
  return Math.round(total * 100);
}

export async function consultarPagamento(loja: LojaRef, id: string): Promise<PagamentoMP | null> {
  const token = await tokenMercadoPago(loja);
  if (!token || !/^\d+$/.test(id)) return null;
  const r = await fetch(`${API}/v1/payments/${id}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  return (await r.json()) as PagamentoMP;
}

export function linkDaPreferencia(id: string): string {
  return `https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=${encodeURIComponent(id)}`;
}
