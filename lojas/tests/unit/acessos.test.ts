import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, fecharDb } from "@/db";
import { pedidos, produtos } from "@/db/schema";
import { banco, criarLoja } from "./_banco";
import { etapaDoCaminho, ehRobo, origemDaVisita, produtoDoCaminho } from "@/lib/acessos-regras";
import { acessosDoDia, registrarVisita, relatorioDeAcessos, rotuloDoDia, textoDosAcessos } from "@/lib/acessos";

beforeEach(() => banco());
afterAll(() => fecharDb());

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
const IG_APP = `${IPHONE} Instagram 312.0.0.0`;

describe("regras dos acessos", () => {
  it("descobre de onde o visitante veio", () => {
    expect(origemDaVisita({ ua: IG_APP })).toBe("instagram");
    expect(origemDaVisita({ ua: IPHONE, ref: "https://l.instagram.com/?u=x" })).toBe("instagram");
    expect(origemDaVisita({ ua: IPHONE, ref: "https://www.google.com.br/" })).toBe("google");
    expect(origemDaVisita({ ua: IPHONE, utm: "whatsapp" })).toBe("whatsapp");
    // link do anúncio vale mais que o navegador do Instagram
    expect(origemDaVisita({ ua: IG_APP, utm: "anuncio" })).toBe("anuncio");
    expect(origemDaVisita({ ua: IPHONE, ref: "https://loja.com.br/produto/x", hostDaLoja: "loja.com.br" })).toBe("direto");
    expect(origemDaVisita({ ua: IPHONE, ref: "https://blog.qualquer.com/" })).toBe("outros_sites");
    expect(origemDaVisita({ ua: IPHONE })).toBe("direto");
  });

  it("reconhece robôs, etapas e produto pelo caminho", () => {
    expect(ehRobo("Googlebot/2.1")).toBe(true);
    expect(ehRobo(null)).toBe(true);
    expect(ehRobo(IPHONE)).toBe(false);
    expect(etapaDoCaminho("/")).toBe(0);
    expect(etapaDoCaminho("/loja/bg/produto/relogio-azul")).toBe(1);
    expect(etapaDoCaminho("/carrinho")).toBe(2);
    expect(etapaDoCaminho("/loja/bg/checkout")).toBe(3);
    expect(produtoDoCaminho("/produto/relogio-azul")).toBe("relogio-azul");
    expect(produtoDoCaminho("/categoria/x")).toBeNull();
    expect(rotuloDoDia("2026-12-07")).toBe("seg 07/12");
  });
});

describe("relatório de acessos", () => {
  const ONTEM = new Date("2026-12-07T15:00:00-03:00");
  const ANTEONTEM = new Date("2026-12-06T15:00:00-03:00");

  it("conta visitantes, novos, origem, produtos, caminho da compra e vendas", async () => {
    const loja = await criarLoja("bg-imports");
    await db.insert(produtos).values({ lojaId: loja.id, nome: "Relógio Azul", slug: "relogio-azul" });
    const a = "aaaaaaaaaaaaaaaaaaaa";
    const b = "bbbbbbbbbbbbbbbbbbbb";
    // "a" já tinha vindo anteontem; ontem volta e vai até o pagamento
    await registrarVisita(loja.id, { visitante: a, caminho: "/", origem: "google", celular: false }, ANTEONTEM);
    await registrarVisita(loja.id, { visitante: a, caminho: "/", origem: "instagram", celular: true }, ONTEM);
    await registrarVisita(loja.id, { visitante: a, caminho: "/produto/relogio-azul", origem: "instagram", celular: true }, ONTEM);
    await registrarVisita(loja.id, { visitante: a, caminho: "/produto/relogio-azul", origem: "instagram", celular: true }, ONTEM);
    await registrarVisita(loja.id, { visitante: a, caminho: "/checkout", origem: "instagram", celular: true }, ONTEM);
    // "b" é novo e só vê a página inicial
    await registrarVisita(loja.id, { visitante: b, caminho: "/", origem: "direto", celular: false }, ONTEM);
    await db.insert(pedidos).values({
      lojaId: loja.id,
      numero: 1,
      codigo: "AC0001",
      canal: "site",
      status: "pago",
      statusPagamento: "aprovado",
      formaPagamento: "pix",
      subtotalCentavos: 19900,
      totalCentavos: 19900,
      entrega: { metodo: "retirada", descricao: "Retirada" },
      criadoEm: ONTEM,
      pagoEm: ONTEM,
    });

    const r = await acessosDoDia(loja, "2026-12-07");
    expect(r).toMatchObject({ visitantes: 2, novos: 1, paginas: 5, celular: 1 });
    expect(r.origens.map((o) => o.origem).sort()).toEqual(["direto", "instagram"]);
    expect(r.produtos).toEqual([{ slug: "relogio-azul", nome: "Relógio Azul", visualizacoes: 2 }]);
    expect(r.caminho).toEqual({ viramProduto: 1, abriramCarrinho: 1, chegaramAoPagamento: 1, pedidosNoSite: 1 });
    expect(r.vendas).toEqual({ pedidos: 1, valorCentavos: 19900 });
    expect(r.comparacao.diaAnterior).toBe(1);

    const texto = textoDosAcessos(r);
    expect(texto).toMatch(/2 visitantes, 1 novo · \+100% que o dia anterior/);
    expect(texto).toMatch(/Relógio Azul \(2\)/);
    expect(texto).toMatch(/1 pedido no site \(50% dos visitantes\)/);
    expect(texto).toMatch(/R\$\s?199,00/);

    const rel = await relatorioDeAcessos([loja], "2026-12-07");
    expect(rel.resumoTexto).toMatch(/^📊 Relatório de (ontem, )?seg 07\/12/);
  });

  it("dia sem acessos avisa sem quebrar", async () => {
    const loja = await criarLoja("infinite");
    const r = await acessosDoDia(loja, "2026-12-07");
    expect(r.visitantes).toBe(0);
    expect(textoDosAcessos(r)).toMatch(/Nenhum acesso registrado/);
  });

  it("a rota do site conta a visita e ignora robôs; a Kira lê o relatório", async () => {
    const loja = await criarLoja("bg-imports");
    const { POST } = await import("@/app/api/loja/[slug]/visita/route");
    const enviar = (ua: string, corpo: unknown, cookie = "") =>
      POST(
        new Request("https://bg.exemplo.com/api/loja/bg-imports/visita", {
          method: "POST",
          headers: { "Content-Type": "application/json", "user-agent": ua, cookie, host: "bg.exemplo.com" },
          body: JSON.stringify(corpo),
        }),
        { params: Promise.resolve({ slug: "bg-imports" }) },
      );
    const v = "cccccccccccccccccccc";
    expect((await enviar(IG_APP, { v, c: "/" })).status).toBe(204);
    expect((await enviar("Googlebot/2.1", { v: "dddddddddddddddddddd", c: "/" })).status).toBe(204);
    expect((await enviar(IPHONE, { v: "eeeeeeeeeeeeeeeeeeee", c: "/" }, "sessao=abc")).status).toBe(204);
    expect((await enviar(IPHONE, { v: "curto", c: "/" })).status).toBe(400);

    const TOKEN = "token-de-teste-da-kira-123456";
    process.env.KIRA_API_TOKEN = TOKEN;
    const { GET } = await import("@/app/api/kira/[acao]/route");
    const { hojeSP } = await import("@/lib/datas");
    const res = await GET(new Request(`https://painel.exemplo.com/api/kira/acessos?dia=${hojeSP()}`, { headers: { Authorization: `Bearer ${TOKEN}` } }), {
      params: Promise.resolve({ acao: "acessos" }),
    });
    const corpo = await res.json();
    expect(corpo.lojas[0]).toMatchObject({ visitantes: 1, celular: 1 });
    expect(corpo.lojas[0].origens[0].origem).toBe("instagram");
    expect(corpo.resumoTexto).toMatch(/Site da Loja Teste/);
    void loja;
  });
});

describe("campanha de Natal", () => {
  it("só aparece no prazo e mostra o cupom só se ele estiver ativo", async () => {
    const { campanhaAtiva, campanhaNoPrazo } = await import("@/lib/campanha");
    const { cupons } = await import("@/db/schema");
    const c = { id: "x", inicio: "2026-12-08", fim: "2026-12-24", sobrelinha: "", titulo: "", texto: "" };
    expect(campanhaNoPrazo(c, "2026-12-07")).toBe(false);
    expect(campanhaNoPrazo(c, "2026-12-24")).toBe(true);
    expect(campanhaNoPrazo(c, "2026-12-25")).toBe(false);

    const loja = await criarLoja("bg-imports");
    const dia = new Date("2026-12-10T12:00:00-03:00");
    expect((await campanhaAtiva(loja, dia))?.cupomAtivo).toBeNull();
    await db.insert(cupons).values({ lojaId: loja.id, codigo: "NATAL", tipo: "percentual", valor: 10, minimoCentavos: 20000 });
    expect((await campanhaAtiva(loja, dia))?.cupomAtivo).toEqual({ codigo: "NATAL", texto: expect.stringMatching(/10% de desconto em compras a partir de R\$\s?200,00/) });
    expect(await campanhaAtiva(loja, new Date("2026-12-26T12:00:00-03:00"))).toBeNull();
    expect(await campanhaAtiva(await criarLoja("infinite"), dia)).toBeNull();
  });
});
