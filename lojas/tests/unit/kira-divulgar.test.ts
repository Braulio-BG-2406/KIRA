import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, fecharDb } from "@/db";
import { produtos } from "@/db/schema";
import { banco, criarLoja, criarProduto } from "./_banco";

beforeEach(() => banco());
afterAll(() => fecharDb());

const TOKEN = "token-de-teste-da-kira-123456";
async function divulgar(busca = "loja=bg-imports") {
  process.env.KIRA_API_TOKEN = TOKEN;
  const { GET } = await import("@/app/api/kira/[acao]/route");
  const r = await GET(new Request(`https://painel.exemplo.com/api/kira/divulgar?${busca}`, { headers: { Authorization: `Bearer ${TOKEN}` } }), {
    params: Promise.resolve({ acao: "divulgar" }),
  });
  return (await r.json()) as { produtos: { produto: string }[] };
}

describe("produtos para o post da Kira", () => {
  it("sem nenhum destaque, manda os produtos com estoque (e não uma lista vazia)", async () => {
    const loja = await criarLoja("bg-imports");
    await criarProduto(loja.id, "Relógio Azul", 23999, 1);
    await criarProduto(loja.id, "Relógio Esgotado", 23999, 0);
    expect((await divulgar()).produtos.map((p) => p.produto)).toEqual(["Relógio Azul"]);
  });

  it("com destaque, manda só os destaques", async () => {
    const loja = await criarLoja("bg-imports");
    const { produto } = await criarProduto(loja.id, "Relógio Destaque", 25999, 2);
    await criarProduto(loja.id, "Relógio Comum", 22999, 2);
    await db.update(produtos).set({ destaque: true }).where(eq(produtos.id, produto.id));
    expect((await divulgar()).produtos.map((p) => p.produto)).toEqual(["Relógio Destaque"]);
  });
});
