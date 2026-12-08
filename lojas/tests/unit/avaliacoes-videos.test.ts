import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { db, fecharDb } from "@/db";
import { avaliacoes, pedidos } from "@/db/schema";
import { banco, criarLoja } from "./_banco";

let pasta: string;
let lib: typeof import("@/lib/avaliacoes");
let uploads: typeof import("@/lib/uploads");
let GET: typeof import("@/app/uploads/[arquivo]/route").GET;

beforeAll(async () => {
  pasta = await mkdtemp(path.join(tmpdir(), "videos-"));
  process.env.UPLOAD_DIR = pasta;
  lib = await import("@/lib/avaliacoes");
  uploads = await import("@/lib/uploads");
  ({ GET } = await import("@/app/uploads/[arquivo]/route"));
});
beforeEach(() => banco());
afterAll(async () => {
  await rm(pasta, { recursive: true, force: true });
  await fecharDb();
});

async function criarPedido(lojaId: number, codigo: string, status: "aguardando_pagamento" | "pago" | "entregue" | "cancelado") {
  const [p] = await db
    .insert(pedidos)
    .values({ lojaId, numero: Math.floor(Math.random() * 1e6), codigo, status, formaPagamento: "pix", subtotalCentavos: 1000, totalCentavos: 1000, entrega: { metodo: "retirada", descricao: "Retirada" } })
    .returning();
  return p;
}

const boa = { nome: "Carlos Mendes Silva", cidade: "Goiânia", nota: 5, comentario: "Relógio lindo, chegou rápido." };

describe("avaliações no painel e na Kira", () => {
  const TOKEN = "token-de-teste-da-kira-123456";
  const chamar = async (acao: string, metodo: "GET" | "POST", busca = "", corpo?: unknown) => {
    process.env.KIRA_API_TOKEN = TOKEN;
    const { GET: G, POST: P } = await import("@/app/api/kira/[acao]/route");
    const req = new Request(`https://painel.exemplo.com/api/kira/${acao}?${busca}`, {
      method: metodo,
      headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
      ...(metodo === "POST" ? { body: JSON.stringify(corpo ?? {}) } : {}),
    });
    const ctx = { params: Promise.resolve({ acao }) };
    return metodo === "GET" ? G(req, ctx) : P(req, ctx);
  };

  it("a Kira recebe cada avaliação nova uma vez e pode aprovar e responder", async () => {
    const loja = await criarLoja("bg-imports");
    await criarPedido(loja.id, "AV0001", "pago");
    await lib.avaliarPedido(loja, "AV0001", boa);

    // sem novas=1 só lista, não marca
    expect((await (await chamar("avaliacoes", "GET", "loja=bg-imports")).json()).total).toBe(1);
    const r = await (await chamar("avaliacoes", "GET", "loja=bg-imports&novas=1")).json();
    expect(r.total).toBe(1);
    expect(r.avaliacoes[0]).toMatchObject({ nota: 5, estrelas: "★★★★★", status: "pendente", loja: "bg-imports" });
    expect(r.avaliacoes[0].texto).toMatch(/Nova avaliação na .*\n★★★★★/);
    expect(r.avaliacoes[0].texto).toMatch(/aprovar \d+/);
    // na segunda consulta já não volta
    expect((await (await chamar("avaliacoes", "GET", "loja=bg-imports&novas=1")).json()).total).toBe(0);

    const id = r.avaliacoes[0].id;
    const ap = await (await chamar("avaliacao", "POST", "loja=bg-imports", { id, acao: "aprovar", resposta: "Obrigado, Carlos!" })).json();
    expect(ap).toMatchObject({ ok: true, status: "aprovada", resposta: "Obrigado, Carlos!" });
    expect((await lib.avaliacoesPublicas(loja.id)).total).toBe(1);
    // erros: sem ação, outra loja, id inexistente
    expect((await chamar("avaliacao", "POST", "loja=bg-imports", { id })).status).toBe(400);
    expect((await chamar("avaliacao", "POST", "loja=bg-imports", { id: 99999, acao: "esconder" })).status).toBe(400);

    const resumo = await lib.resumoAvaliacoesPainel(loja.id);
    expect(resumo).toMatchObject({ total: 1, media: 5, pendentes: 0, porNota: [1, 0, 0, 0, 0] });
    expect(resumo.ultimas[0]).toMatchObject({ nome: "Carlos S.", status: "aprovada" });
  });
});

describe("avaliações", () => {
  it("cliente avalia um pedido pago uma vez só; fica esperando aprovação", async () => {
    const loja = await criarLoja("bg-imports");
    await criarPedido(loja.id, "ABC123", "pago");
    await lib.avaliarPedido(loja, "abc123", boa);
    await expect(lib.avaliarPedido(loja, "ABC123", boa)).rejects.toThrow(/já foi avaliado/);
    const lista = await db.select().from(avaliacoes);
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ status: "pendente", origem: "site", nota: 5 });
    // pendente não aparece no site
    expect((await lib.avaliacoesPublicas(loja.id)).total).toBe(0);
  });

  it("não deixa avaliar pedido sem pagamento, cancelado ou de outra loja", async () => {
    const loja = await criarLoja("bg-imports");
    const outra = await criarLoja("infinite");
    await criarPedido(loja.id, "AGUARD", "aguardando_pagamento");
    await criarPedido(loja.id, "CANCEL", "cancelado");
    await criarPedido(outra.id, "OUTRA1", "entregue");
    await expect(lib.avaliarPedido(loja, "AGUARD", boa)).rejects.toThrow(/pagamento for confirmado/);
    await expect(lib.avaliarPedido(loja, "CANCEL", boa)).rejects.toThrow(/pagamento for confirmado/);
    await expect(lib.avaliarPedido(loja, "OUTRA1", boa)).rejects.toThrow(/não encontrado/);
    expect(await db.select().from(avaliacoes)).toHaveLength(0);
  });

  it.each([
    [{ ...boa, nota: 0 }, /estrelas/],
    [{ ...boa, nota: 6 }, /estrelas/],
    [{ ...boa, nota: 4.5 }, /estrelas/],
    [{ ...boa, nome: " " }, /nome/],
    [{ ...boa, comentario: "ok" }, /pelo menos/],
    [{ ...boa, comentario: "x".repeat(801) }, /800/],
  ])("valida o que foi escrito (%#)", (d, erro) => {
    expect(() => lib.validarAvaliacao(d)).toThrow(erro);
  });

  it("no site: só aprovadas, com média e nome curto", async () => {
    const loja = await criarLoja("bg-imports");
    await db.insert(avaliacoes).values([
      { lojaId: loja.id, nome: "Ana Paula Souza", nota: 5, comentario: "Perfeito", status: "aprovada" },
      { lojaId: loja.id, nome: "Bruno", nota: 4, comentario: "Muito bom", status: "aprovada", origem: "instagram", resposta: "Obrigado!" },
      { lojaId: loja.id, nome: "Escondido", nota: 1, comentario: "Spam spam", status: "oculta" },
    ]);
    const r = await lib.avaliacoesPublicas(loja.id);
    expect(r.total).toBe(2);
    expect(r.media).toBe(4.5);
    expect(r.lista.map((a) => a.nome).sort()).toEqual(["Ana S.", "Bruno"]);
    expect(lib.nomePublico("carlos mendes")).toBe("carlos M.");
  });
});

describe("vídeos", () => {
  it("reconhece MP4/MOV e WEBM pelos primeiros bytes", () => {
    expect(uploads.tipoVideoPelaAssinatura(Buffer.from("000000186674797069736f6d", "hex"))).toBe("video/mp4");
    expect(uploads.tipoVideoPelaAssinatura(Buffer.from("0000001466747970717420", "hex"))).toBe("video/mp4");
    expect(uploads.tipoVideoPelaAssinatura(Buffer.from("1a45dfa3a3428286", "hex"))).toBe("video/webm");
    expect(uploads.tipoVideoPelaAssinatura(Buffer.from("ffd8ffe000104a46", "hex"))).toBeNull();
  });

  it("guarda o vídeo e recusa o que não é vídeo", async () => {
    const mp4 = Buffer.concat([Buffer.from("000000186674797069736f6d", "hex"), Buffer.alloc(5000, 7)]);
    const url = await uploads.salvarVideo(new File([mp4], "a.mov", { type: "video/quicktime" }));
    expect(url).toMatch(/^\/uploads\/[\w-]+\.mp4$/);
    await expect(uploads.salvarVideo(new File([Buffer.from("texto qualquer")], "a.mp4", { type: "video/mp4" }))).rejects.toThrow(/MP4/);
  });

  it("entrega pedaços do vídeo (Range), como o Safari pede", async () => {
    await writeFile(path.join(pasta, "teste.mp4"), Buffer.from("0123456789"));
    const ctx = { params: Promise.resolve({ arquivo: "teste.mp4" }) };
    const inteiro = await GET(new Request("http://x/uploads/teste.mp4"), ctx);
    expect(inteiro.status).toBe(200);
    expect(inteiro.headers.get("content-type")).toBe("video/mp4");
    expect(await inteiro.text()).toBe("0123456789");
    const parte = await GET(new Request("http://x/uploads/teste.mp4", { headers: { Range: "bytes=2-5" } }), { params: Promise.resolve({ arquivo: "teste.mp4" }) });
    expect(parte.status).toBe(206);
    expect(parte.headers.get("content-range")).toBe("bytes 2-5/10");
    expect(await parte.text()).toBe("2345");
    const fim = await GET(new Request("http://x/uploads/teste.mp4", { headers: { Range: "bytes=-3" } }), { params: Promise.resolve({ arquivo: "teste.mp4" }) });
    expect(await fim.text()).toBe("789");
    const fora = await GET(new Request("http://x/uploads/teste.mp4", { headers: { Range: "bytes=20-" } }), { params: Promise.resolve({ arquivo: "teste.mp4" }) });
    expect(fora.status).toBe(416);
    expect((await GET(new Request("http://x/uploads/..%2Fsegredo.mp4"), { params: Promise.resolve({ arquivo: "../segredo.mp4" }) })).status).toBe(404);
  });
});
