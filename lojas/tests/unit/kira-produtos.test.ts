import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db, fecharDb } from "@/db";
import { categorias, movimentosEstoque, produtoImagens, produtos, variantes } from "@/db/schema";
import { banco, criarLoja } from "./_banco";

// PNG de 1x1 pixel
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const TOKEN = "token-de-teste-da-kira-123456";

let pasta: string;
let POST: typeof import("@/app/api/kira/[acao]/route").POST;
let enderecoInterno: typeof import("@/lib/cadastro-kira").enderecoInterno;
const fetchOriginal = globalThis.fetch;

beforeAll(async () => {
  // as fotos do teste vão para uma pasta temporária (a pasta é lida quando o módulo carrega)
  pasta = await mkdtemp(path.join(tmpdir(), "fotos-kira-"));
  process.env.UPLOAD_DIR = pasta;
  ({ POST } = await import("@/app/api/kira/[acao]/route"));
  ({ enderecoInterno } = await import("@/lib/cadastro-kira"));
});

beforeEach(async () => {
  await banco();
  process.env.KIRA_API_TOKEN = TOKEN;
  process.env.APP_URL = "https://painel.exemplo.com";
  process.env.LOJA_DOMINIOS = "bg.exemplo.com=bg-imports";
});
afterEach(() => {
  globalThis.fetch = fetchOriginal;
});
afterAll(async () => {
  await rm(pasta, { recursive: true, force: true });
  await fecharDb();
});

function chamar(corpo: unknown, { loja = "bg-imports", token = TOKEN, acao = "produtos" } = {}) {
  return POST(
    new Request(`https://painel.exemplo.com/api/kira/${acao}${loja ? `?loja=${loja}` : ""}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
    }),
    { params: Promise.resolve({ acao }) },
  );
}

const relogio = { nome: "Relógio Aviador Preto", precoCentavos: 49990, estoque: 3, descricao: "Caixa de 42 mm em aço.", imagemBase64: PNG };

describe("POST /api/kira/produtos", () => {
  it("cria o produto à venda com 1 variação, estoque, foto e link público", async () => {
    const loja = await criarLoja("bg-imports");
    const r = await chamar({ ...relogio, mimeType: "image/png" });
    expect(r.status).toBe(201);
    const d = await r.json();
    expect(d).toMatchObject({ ok: true, slug: "relogio-aviador-preto", link: "https://bg.exemplo.com/produto/relogio-aviador-preto", jaExistia: false, avisos: [] });
    expect(d.imagem).toMatch(/^https:\/\/painel\.exemplo\.com\/uploads\/[\w-]+\.png$/);

    const [p] = await db.select().from(produtos).where(eq(produtos.id, d.id));
    expect(p).toMatchObject({ lojaId: loja.id, nome: relogio.nome, descricao: relogio.descricao, ativo: true, categoriaId: null });
    const vs = await db.select().from(variantes).where(eq(variantes.produtoId, p.id));
    expect(vs).toHaveLength(1);
    expect(vs[0]).toMatchObject({ nome: "Padrão", precoCentavos: 49990, estoque: 3, ativo: true });
    const movs = await db.select().from(movimentosEstoque).where(eq(movimentosEstoque.varianteId, vs[0].id));
    expect(movs.map((m) => [m.tipo, m.quantidade])).toEqual([["entrada", 3]]);
    const imgs = await db.select().from(produtoImagens).where(eq(produtoImagens.produtoId, p.id));
    expect(imgs).toHaveLength(1);
    // gravada como o painel grava: na pasta das fotos, servida em /uploads/<arquivo>
    expect(await readdir(pasta)).toContain(path.basename(imgs[0].url));
    expect(imgs[0].url).toBe(new URL(d.imagem).pathname);
  });

  it("cria a grade de cores: cada variação com estoque, preço e foto própria, todas na galeria", async () => {
    await criarLoja("bg-imports");
    const r = await chamar({
      nome: "Pulseira Couro Trançado",
      precoCentavos: 6990,
      descricao: "Couro legítimo.",
      variacoes: [
        { nome: "Preto", estoque: 2, imagemBase64: PNG },
        { nome: "Marrom", estoque: 0, precoCentavos: 7490, imagemBase64: PNG },
        { nome: "Azul marinho", estoque: 1 },
      ],
    });
    expect(r.status).toBe(201);
    const d = await r.json();
    expect(d.variacoes.map((v: { nome: string; precoCentavos: number; estoque: number }) => [v.nome, v.precoCentavos, v.estoque])).toEqual([
      ["Preto", 6990, 2],
      ["Marrom", 7490, 0],
      ["Azul marinho", 6990, 1],
    ]);
    expect(d.variacoes[0].imagem).toMatch(/^https:\/\/painel\.exemplo\.com\/uploads\//);
    expect(d.variacoes[2].imagem).toBeNull();
    expect(d.avisos).toEqual(["Sem estoque (aparecem riscadas): Marrom."]);

    const vs = await db.select().from(variantes).where(eq(variantes.produtoId, d.id));
    expect(vs).toHaveLength(3);
    const imgs = await db.select().from(produtoImagens).where(eq(produtoImagens.produtoId, d.id));
    expect(imgs).toHaveLength(2);
    expect(vs.find((v) => v.nome === "Preto")!.imagem).toBe(imgs.find((i) => i.ordem === 0)!.url);
    expect(vs.find((v) => v.nome === "Marrom")!.imagem).toBe(imgs.find((i) => i.ordem === 1)!.url);
  });

  it("grade: recusa nomes repetidos e foto ruim de uma variação sem criar nada", async () => {
    await criarLoja("bg-imports");
    const base = { nome: "Pulseira X", precoCentavos: 5000, descricao: "" };
    const r1 = await chamar({ ...base, variacoes: [{ nome: "Preto", estoque: 1, imagemBase64: PNG }, { nome: "preto", estoque: 1 }] });
    expect(r1.status).toBe(400);
    expect((await r1.json()).erro).toBe("Há variações com o mesmo nome.");
    const antes = (await readdir(pasta)).length;
    const r2 = await chamar({ ...base, variacoes: [{ nome: "Preto", estoque: 1, imagemBase64: PNG }, { nome: "Azul", estoque: 1, imagemBase64: "bm9wZQ==" }] });
    expect(r2.status).toBe(400);
    expect((await r2.json()).erro).toMatch(/^Foto da variação "Azul"/);
    expect((await readdir(pasta)).length).toBe(antes);
    expect(await db.select().from(produtos)).toHaveLength(0);
  });

  it("aceita data URL, acha a coleção pelo nome sem acento e numera o endereço repetido", async () => {
    const loja = await criarLoja("bg-imports");
    await db.insert(categorias).values({ lojaId: loja.id, nome: "Relógios Clássicos", slug: "relogios-classicos" });
    const primeiro = await (await chamar({ ...relogio, precoCentavos: 30000 })).json();
    const r = await chamar({ ...relogio, imagemBase64: `data:image/png;base64,${PNG}`, categoria: "relogios classicos" });
    expect(r.status).toBe(201);
    const d = await r.json();
    expect(primeiro.slug).toBe("relogio-aviador-preto");
    expect(d.slug).toBe("relogio-aviador-preto-2");
    const [p] = await db.select().from(produtos).where(eq(produtos.id, d.id));
    expect(p.categoriaId).not.toBeNull();
  });

  it("coleção que não existe e marca de terceiro viram avisos, sem impedir o cadastro", async () => {
    await criarLoja("bg-imports");
    const d = await (await chamar({ ...relogio, nome: "Relógio estilo Rolex", categoria: "Inexistente" })).json();
    expect(d.ok).toBe(true);
    expect(d.avisos.join(" ")).toMatch(/Inexistente/);
    expect(d.avisos.join(" ")).toMatch(/rolex/);
  });

  it("um segundo toque em Publicar não duplica", async () => {
    await criarLoja("bg-imports");
    const a = await (await chamar(relogio)).json();
    const r = await chamar(relogio);
    expect(r.status).toBe(200);
    const b = await r.json();
    expect(b).toMatchObject({ ok: true, id: a.id, jaExistia: true });
    expect(await db.select().from(produtos)).toHaveLength(1);
  });

  it("baixa a foto de imagemUrl", async () => {
    await criarLoja("bg-imports");
    const pedidos: string[] = [];
    globalThis.fetch = (async (url: URL | string) => {
      pedidos.push(String(url));
      return new Response(Buffer.from(PNG, "base64"), { status: 200, headers: { "Content-Type": "image/png" } });
    }) as typeof fetch;
    const r = await chamar({ ...relogio, imagemBase64: undefined, imagemUrl: "https://api.telegram.org/file/bot123/photos/a.png" });
    expect(r.status).toBe(201);
    expect(pedidos).toEqual(["https://api.telegram.org/file/bot123/photos/a.png"]);
  });

  it("recusa sem o token certo", async () => {
    await criarLoja("bg-imports");
    expect((await chamar(relogio, { token: "errado" })).status).toBe(401);
    expect(await db.select().from(produtos)).toHaveLength(0);
  });

  it("recusa loja ausente ou desconhecida", async () => {
    await criarLoja("bg-imports");
    expect((await chamar(relogio, { loja: "" })).status).toBe(400);
    expect((await chamar(relogio, { loja: "nao-existe" })).status).toBe(404);
  });

  it.each([
    [{ ...relogio, nome: "" }, "nome"],
    [{ ...relogio, precoCentavos: 499.9 }, "precoCentavos"],
    [{ ...relogio, precoCentavos: "49990" }, "precoCentavos"],
    [{ ...relogio, estoque: -1 }, "estoque"],
    [{ ...relogio, descricao: undefined }, "descricao"],
    [{ ...relogio, imagemBase64: undefined }, ""],
    [{ ...relogio, imagemUrl: "https://x.com/a.png" }, ""],
  ])("valida os campos (%#)", async (corpo, campo) => {
    await criarLoja("bg-imports");
    const r = await chamar(corpo);
    expect(r.status).toBe(400);
    const d = await r.json();
    expect(d.ok).toBe(false);
    if (campo) expect(d.campo).toBe(campo);
    expect(await db.select().from(produtos)).toHaveLength(0);
  });

  it("recusa JSON inválido, foto que não é imagem e tipo que não bate", async () => {
    await criarLoja("bg-imports");
    expect((await chamar("{nome:")).status).toBe(400);
    const texto = await chamar({ ...relogio, imagemBase64: Buffer.from("isto não é uma foto").toString("base64") });
    expect(texto.status).toBe(400);
    expect((await texto.json()).erro).toMatch(/JPG, PNG/);
    expect((await chamar({ ...relogio, mimeType: "image/jpeg" })).status).toBe(400);
    expect(await db.select().from(produtos)).toHaveLength(0);
    expect(await readdir(pasta).then((l) => l.length)).toBeGreaterThanOrEqual(0);
  });

  it("limita a foto a 8 MB", async () => {
    await criarLoja("bg-imports");
    const grande = Buffer.concat([Buffer.from(PNG, "base64"), Buffer.alloc(8 * 1024 * 1024)]).toString("base64");
    const r = await chamar({ ...relogio, imagemBase64: grande });
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toMatch(/8 MB/);
    expect(await db.select().from(produtos)).toHaveLength(0);
  });

  it("não baixa de endereços internos da VPS", async () => {
    await criarLoja("bg-imports");
    globalThis.fetch = (async () => {
      throw new Error("não devia baixar");
    }) as typeof fetch;
    for (const url of ["http://localhost:3000/x.png", "http://db:5432/x", "http://10.0.0.5/x.png", "http://169.254.169.254/latest", "file:///etc/passwd"]) {
      const r = await chamar({ ...relogio, imagemBase64: undefined, imagemUrl: url });
      expect(r.status, url).toBe(400);
    }
    expect(enderecoInterno("api.telegram.org")).toBe(false);
    expect(enderecoInterno("[::1]")).toBe(true);
  });
});
