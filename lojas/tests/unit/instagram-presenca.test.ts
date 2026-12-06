import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { db, fecharDb } from "@/db";
import { instagramPosts } from "@/db/schema";
import { banco, criarLoja } from "./_banco";
import { contarPresenca, registrarPresenca, zerarPresenca } from "@/lib/presenca";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const TOKEN = "token-de-teste-da-kira-123456";
let pasta: string;
let POST: typeof import("@/app/api/kira/[acao]/route").POST;
let ig: typeof import("@/lib/instagram-site");
const fetchOriginal = globalThis.fetch;

beforeAll(async () => {
  pasta = await mkdtemp(path.join(tmpdir(), "insta-"));
  process.env.UPLOAD_DIR = pasta;
  ({ POST } = await import("@/app/api/kira/[acao]/route"));
  ig = await import("@/lib/instagram-site");
});
beforeEach(async () => {
  await banco();
  process.env.KIRA_API_TOKEN = TOKEN;
  globalThis.fetch = (async () => new Response(Buffer.from(PNG, "base64"), { status: 200, headers: { "Content-Type": "image/png" } })) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = fetchOriginal;
});
afterAll(async () => {
  await rm(pasta, { recursive: true, force: true });
  await fecharDb();
});

const post = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  tipo: "reels",
  link: `https://www.instagram.com/reel/${id}/`,
  imagemUrl: `https://scontent.cdninstagram.com/${id}.jpg`,
  legenda: "Relógio novo",
  curtidas: 10,
  comentarios: 2,
  visualizacoes: 1500,
  data: "2026-12-01T12:00:00+0000".replace("+0000", "+00:00"),
  ...extra,
});

function chamar(corpo: unknown, token = TOKEN) {
  return POST(
    new Request("https://painel.exemplo.com/api/kira/instagram?loja=bg-imports", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(corpo) }),
    { params: Promise.resolve({ acao: "instagram" }) },
  );
}

describe("Instagram no site", () => {
  it("guarda conta e posts com a capa na loja; depois só atualiza os números e tira o que saiu", async () => {
    const loja = await criarLoja("bg-imports");
    expect((await chamar({ usuario: "@bgimports_brasil", seguidores: 1200, posts: [post("A1")] }, "errado")).status).toBe(401);
    const r = await chamar({ usuario: "@bgimports_brasil", seguidores: 1200, posts: [post("A1"), post("B2", { tipo: "foto", link: "https://www.instagram.com/p/B2/" })] });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true, novos: 2, atualizados: 0, removidos: 0 });
    expect((await readdir(pasta)).length).toBe(2);

    const r2 = await chamar({ usuario: "bgimports_brasil", seguidores: 1300, posts: [post("A1", { visualizacoes: 2000 })] });
    expect(await r2.json()).toMatchObject({ novos: 0, atualizados: 1, removidos: 1 });
    expect((await readdir(pasta)).length).toBe(1);

    const dados = await ig.instagramDaLoja(loja.id);
    expect(dados).toMatchObject({ usuario: "bgimports_brasil", seguidores: 1300 });
    expect(dados!.posts).toHaveLength(1);
    expect(dados!.posts[0]).toMatchObject({ igId: "A1", visualizacoes: 2000, tipo: "reels" });
    expect(dados!.posts[0].imagem).toMatch(/^\/uploads\//);
  });

  it("recusa link que não é do Instagram e capa em endereço interno", async () => {
    await criarLoja("bg-imports");
    expect((await chamar({ usuario: "bg", posts: [post("A1", { link: "https://golpe.com/x" })] })).status).toBe(400);
    const r = await chamar({ usuario: "bg", posts: [post("A1", { imagemUrl: "http://10.0.0.1/x.jpg" })] });
    expect(await r.json()).toMatchObject({ ok: true, novos: 0 });
    expect(await db.select().from(instagramPosts)).toHaveLength(0);
  });
});

describe("foto de passagem para o Instagram", () => {
  const enviar = (fd: FormData, token = TOKEN) =>
    POST(new Request("https://painel.exemplo.com/api/kira/foto", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: fd }), { params: Promise.resolve({ acao: "foto" }) });

  it("guarda a foto e devolve um link público; recusa sem token e o que não é imagem", async () => {
    const fd = new FormData();
    fd.set("foto", new File([Buffer.from(PNG, "base64")], "post.png", { type: "image/png" }));
    const r = await enviar(fd);
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.url).toMatch(/\/uploads\/tmp-[\w-]+\.png$/);
    expect((await readdir(pasta)).some((n) => j.url.endsWith(n))).toBe(true);

    expect((await enviar(fd, "errado")).status).toBe(401);
    const ruim = new FormData();
    ruim.set("foto", new File([Buffer.from("não é imagem")], "x.png", { type: "image/png" }));
    expect((await enviar(ruim)).status).toBe(400);
  });
});

describe("pessoas vendo agora", () => {
  it("conta cada visitante uma vez, por loja e por produto, e esquece quem saiu há mais de 1 minuto", () => {
    zerarPresenca();
    const t = 1_000_000;
    registrarPresenca("bg-imports", "a".repeat(16), "aviador", t);
    registrarPresenca("bg-imports", "b".repeat(16), "aviador", t + 1000);
    registrarPresenca("bg-imports", "b".repeat(16), "aviador", t + 2000);
    registrarPresenca("bg-imports", "c".repeat(16), null, t + 3000);
    registrarPresenca("infinite", "d".repeat(16), null, t + 3000);
    expect(contarPresenca("bg-imports", "aviador", t + 4000)).toEqual({ site: 3, produto: 2 });
    expect(contarPresenca("bg-imports", "aviador", t + 61_500)).toEqual({ site: 2, produto: 1 });
  });
});
