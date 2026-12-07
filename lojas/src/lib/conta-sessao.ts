import "server-only";
import { cookies } from "next/headers";
import type { Loja } from "@/db/schema";
import { apagarSessao, contaDoToken, criarSessao, DURACAO_SESSAO_MS, type ContaCliente } from "./conta-cliente";

// Cookie da conta do cliente: um por loja (as lojas podem dividir o mesmo endereço em /loja/<slug>)
// e com nome diferente do cookie do painel ("sessao"), então uma sessão nunca vale pela outra.

export const nomeCookieConta = (slug: string) => `conta_${slug.replace(/[^a-z0-9-]/gi, "")}`;

export async function abrirSessaoConta(loja: Pick<Loja, "id" | "slug">, clienteId: number) {
  const token = await criarSessao(loja.id, clienteId);
  (await cookies()).set(nomeCookieConta(loja.slug), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && (process.env.APP_URL ?? "").startsWith("https"),
    path: "/",
    maxAge: DURACAO_SESSAO_MS / 1000,
  });
}

export async function fecharSessaoConta(loja: Pick<Loja, "slug">) {
  const jar = await cookies();
  const token = jar.get(nomeCookieConta(loja.slug))?.value;
  if (token) await apagarSessao(token);
  jar.delete(nomeCookieConta(loja.slug));
}

/** cliente logado nesta loja, ou null */
export async function contaAtual(loja: Pick<Loja, "id" | "slug">): Promise<ContaCliente | null> {
  const token = (await cookies()).get(nomeCookieConta(loja.slug))?.value;
  if (!token || token.length > 100) return null;
  return contaDoToken(loja.id, token);
}

/**
 * pedidos que mudam a conta só valem vindos do próprio site
 * (o cookie já é SameSite=Lax; isto barra o resto, como formulário de outro site)
 */
export function origemDoSite(req: Request): boolean {
  const origem = req.headers.get("origin");
  if (!origem) return req.headers.get("sec-fetch-site") !== "cross-site";
  try {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    return new URL(origem).host === host;
  } catch {
    return false;
  }
}
