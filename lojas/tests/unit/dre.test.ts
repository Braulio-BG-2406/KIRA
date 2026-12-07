import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, fecharDb } from "@/db";
import { CUSTOS_PADRAO, custoHistorico, cupons, lancamentos, pedidoItens, pedidos, variantes, type ConfigCustos } from "@/db/schema";
import { calcularDre, decomposicaoDaReceita, indicadoresDeEstoque, linhasDaDre, markupEMargem, metaDeVendas, precificarPeca, progressoDaMeta, type PedidoDre } from "@/lib/dre-contas";
import { categoriaDaDespesa } from "@/lib/categorias-financeiro";
import { lerPercentual, lerReais } from "@/lib/dinheiro";
import { cancelarPedido, criarPedido, marcarComoPago, type NovoPedido } from "@/lib/pedidos";
import { criarLancamento } from "@/lib/financeiro";
import { custosFixosPendentes, dreDoPeriodo, estoqueDaLoja, lancarCustosFixos, periodoAnterior, periodoDoMes, periodoLivre, salvarCustos } from "@/lib/dre";
import { hojeSP } from "@/lib/datas";
import { banco, criarLoja, criarProduto } from "./_banco";

const custos = (c: Partial<ConfigCustos> = {}): ConfigCustos => ({ ...CUSTOS_PADRAO, ...c });

function pedido(p: Partial<PedidoDre> = {}): PedidoDre {
  return {
    numero: 1,
    canal: "site",
    formaPagamento: "pix",
    mpTipoPagamento: null,
    taxaPagamentoCentavos: null,
    subtotalCentavos: 10000,
    freteCentavos: 0,
    descontoCentavos: 0,
    descontoPixCentavos: 0,
    totalCentavos: 10000,
    metodoEntrega: "retirada",
    itens: [{ produto: "Relógio", variacao: "Padrão", quantidade: 1, precoUnitCentavos: 10000, custoUnitCentavos: 4000, custoAtualCentavos: 4000 }],
    ...p,
  };
}

describe("contas da DRE (sem banco)", () => {
  it("receita, desconto, CMV, margem de contribuição e lucro líquido", () => {
    // R$ 200 em produtos + R$ 20 de frete, cupom de R$ 20 e Pix de R$ 10 de desconto
    const p = pedido({
      formaPagamento: "mercadopago",
      mpTipoPagamento: "credit_card",
      subtotalCentavos: 20000,
      freteCentavos: 2000,
      descontoCentavos: 2000,
      descontoPixCentavos: 1000,
      totalCentavos: 19000,
      metodoEntrega: "entrega",
      itens: [{ produto: "Relógio", variacao: "Padrão", quantidade: 2, precoUnitCentavos: 10000, custoUnitCentavos: 3000, custoAtualCentavos: 3500 }],
    });
    const d = calcularDre([p], [{ categoria: "Marketing e anúncios", valorCentavos: 3000 }, { categoria: "Compra de mercadoria", valorCentavos: 99999 }], custos({ taxaCartaoBp: 500, impostoBp: 400, embalagemCentavos: 300, insumosPorPecaCentavos: 100 }));
    expect(d.receitaBrutaCentavos).toBe(22000);
    expect(d.descontosCentavos).toBe(3000);
    expect(d.receitaLiquidaCentavos).toBe(19000);
    // custo gravado no pedido (3000), não o de hoje (3500)
    expect(d.cmvCentavos).toBe(6000);
    expect(d.lucroBrutoCentavos).toBe(13000);
    // taxa 5% de 190 = 9,50; imposto 4% = 7,60; frete repassado 20; embalagem 3; insumos 2 peças × 1
    expect(d.custosVariaveis).toMatchObject({ taxasCentavos: 950, impostoCentavos: 760, freteCentavos: 2000, embalagemCentavos: 300, insumosCentavos: 200 });
    expect(d.margemContribuicaoCentavos).toBe(13000 - 950 - 760 - 2000 - 300 - 200);
    expect(d.margemContribuicaoPct).toBe(46.3);
    // compra de mercadoria não entra (já está no CMV)
    expect(d.custosOperacionais).toEqual([{ nome: "Marketing e anúncios", valorCentavos: 3000 }]);
    expect(d.lucroLiquidoCentavos).toBe(8790 - 3000);
    // (200 − 30) ÷ 60
    expect(d.markupRealizado).toBe(2.83);
    // 30 ÷ (87,90/190)
    expect(d.pontoEquilibrioCentavos).toBe(Math.round(3000 / (8790 / 19000)));
    expect(d.avisos.semCusto).toHaveLength(0);
  });

  it("frete grátis: a loja paga o envio (valor das Configurações)", () => {
    const gratis = pedido({ metodoEntrega: "entrega", freteCentavos: 0 });
    const retirada = pedido({ numero: 2, metodoEntrega: "retirada" });
    const d = calcularDre([gratis, retirada], [], custos({ freteGratisCentavos: 2500 }));
    expect(d.custosVariaveis.freteGratisPedidos).toBe(1);
    expect(d.custosVariaveis.freteCentavos).toBe(2500);
  });

  it("produto sem custo: usa o custo de hoje e avisa; sem custo nenhum também avisa", () => {
    const p = pedido({
      itens: [
        { produto: "Relógio A", variacao: "Padrão", quantidade: 1, precoUnitCentavos: 5000, custoUnitCentavos: 0, custoAtualCentavos: 2000 },
        { produto: "Relógio B", variacao: "Padrão", quantidade: 1, precoUnitCentavos: 5000, custoUnitCentavos: 0, custoAtualCentavos: 0 },
      ],
    });
    const d = calcularDre([p], [], custos());
    expect(d.cmvCentavos).toBe(2000);
    expect(d.avisos.custoAtualUsado).toEqual([{ pedido: 1, produto: "Relógio A", variacao: "Padrão" }]);
    expect(d.avisos.semCusto).toEqual([{ pedido: 1, produto: "Relógio B", variacao: "Padrão" }]);
  });

  it("taxa por forma de pagamento; a taxa real do Mercado Pago vale mais que o %", () => {
    const c = custos({ taxaCartaoBp: 500, taxaPixMpBp: 100, taxaBoletoBp: 300, taxaPixDiretoBp: 0 });
    const d = calcularDre(
      [
        pedido({ numero: 1, formaPagamento: "mercadopago", mpTipoPagamento: "bank_transfer" }),
        pedido({ numero: 2, formaPagamento: "mercadopago", mpTipoPagamento: "ticket" }),
        pedido({ numero: 3, formaPagamento: "mercadopago", mpTipoPagamento: "credit_card", taxaPagamentoCentavos: 432 }),
        pedido({ numero: 4, formaPagamento: "mercadopago" }),
        pedido({ numero: 5, formaPagamento: "pix" }),
      ],
      [],
      c,
    );
    // Pix MP 1,00 + boleto 3,00 + cartão real 4,32 + cartão estimado 5,00 + Pix direto 0
    expect(d.custosVariaveis.taxasCentavos).toBe(100 + 300 + 432 + 500);
    expect(d.avisos.taxaEstimada).toBe(1);
  });

  it("comissão só nas vendas fora do site (ou em todas)", () => {
    const ps = [pedido({ numero: 1, canal: "site" }), pedido({ numero: 2, canal: "whatsapp" })];
    expect(calcularDre(ps, [], custos({ comissaoBp: 3000 })).custosVariaveis.comissaoCentavos).toBe(3000);
    expect(calcularDre(ps, [], custos({ comissaoBp: 3000, comissaoSoForaDoSite: false })).custosVariaveis.comissaoCentavos).toBe(6000);
  });

  it("sem vendas: tudo zero, sem divisão por zero", () => {
    const d = calcularDre([], [{ categoria: "Aluguel", valorCentavos: 50000 }], custos());
    expect(d.lucroLiquidoCentavos).toBe(-50000);
    expect(d.margemContribuicaoPct).toBeNull();
    expect(d.pontoEquilibrioCentavos).toBeNull();
    expect(d.markupRealizado).toBeNull();
    const linhas = linhasDaDre(d, d);
    expect(linhas.at(-1)).toMatchObject({ rotulo: "= Lucro líquido", atual: -50000 });
  });

  it("estoque: valor a custo e a venda, markup médio e lista dos sem custo", () => {
    const e = indicadoresDeEstoque([
      { produtoId: 1, produto: "A", variacao: "Padrão", sku: null, estoque: 2, precoCentavos: 10000, custoCentavos: 4000, ativo: true },
      { produtoId: 2, produto: "B", variacao: "Azul", sku: "B1", estoque: 3, precoCentavos: 5000, custoCentavos: 0, ativo: true },
      { produtoId: 3, produto: "C", variacao: "Padrão", sku: null, estoque: -1, precoCentavos: 5000, custoCentavos: 1000, ativo: false },
    ]);
    expect(e).toMatchObject({ pecas: 5, valorCustoCentavos: 8000, valorVendaCentavos: 35000, markupMedio: 2.5, lucroPotencialCentavos: 12000, valorVendaSemCustoCentavos: 15000 });
    expect(e.semCusto.map((v) => v.produto)).toEqual(["B"]);
    expect(markupEMargem(10000, 4000)).toEqual({ markup: 2.5, margemPct: 60 });
  });

  it("valores e categorias no jeito brasileiro", () => {
    expect(lerReais("1.234,56")).toBe(123456);
    expect(lerReais("1.500")).toBe(150000);
    expect(lerReais("1.50")).toBe(150);
    expect(lerPercentual("4,98")).toBe(498);
    expect(lerPercentual("4.98%")).toBe(498);
    expect(lerPercentual("101")).toBeNull();
    expect(categoriaDaDespesa("anúncio no Instagram")).toBe("Marketing e anúncios");
    expect(categoriaDaDespesa("contador")).toBe("Contador");
    expect(categoriaDaDespesa("pró-labore")).toBe("Pró-labore");
    expect(categoriaDaDespesa("Aluguel")).toBe("Aluguel");
    expect(categoriaDaDespesa("coisa qualquer")).toBe("Outras despesas");
  });

  it("períodos: mês, livre e o anterior", () => {
    expect(periodoDoMes("2026-03")).toMatchObject({ de: "2026-03-01", ate: "2026-03-31", mes: "2026-03" });
    expect(periodoAnterior(periodoDoMes("2026-01"))).toMatchObject({ de: "2025-12-01", ate: "2025-12-31" });
    const livre = periodoLivre("2026-03-11", "2026-03-20");
    expect(livre.mes).toBeNull();
    expect(periodoAnterior(livre)).toMatchObject({ de: "2026-03-01", ate: "2026-03-10" });
    expect(periodoLivre("2026-02-01", "2026-02-28").mes).toBe("2026-02");
  });
});

// ---------- com banco ----------

const endereco = { cep: "01001000", logradouro: "Praça da Sé", numero: "1", bairro: "Sé", cidade: "São Paulo", uf: "SP" };
const novo = (lojaId: number, itens: NovoPedido["itens"], extra: Partial<NovoPedido> = {}): NovoPedido => ({
  lojaId,
  cliente: { nome: "Ana" },
  itens,
  entrega: { metodo: "retirada", descricao: "Retirada" },
  formaPagamento: "pix",
  canal: "site",
  ...extra,
});

describe("DRE com pedidos de verdade", () => {
  beforeEach(banco);

  it("só pedidos pagos e não cancelados; cupom, frete grátis, custo gravado e despesas do mês", async () => {
    const loja = await criarLoja();
    await salvarCustos(loja.id, custos({ freteGratisCentavos: 1800, embalagemCentavos: 200 }));
    const a = await criarProduto(loja.id, "Relógio Aço", 30000, 10, 12000);
    const b = await criarProduto(loja.id, "Relógio Couro", 20000, 10, 0);
    await db.insert(cupons).values({ lojaId: loja.id, codigo: "DEZ", tipo: "fixo", valor: 1000 });

    // pago, com cupom e frete grátis (acima de R$ 300 na loja de teste)
    const p1 = await criarPedido(novo(loja.id, [{ varianteId: a.variante.id, quantidade: 2 }], { cupomCodigo: "DEZ", entrega: { metodo: "entrega", descricao: "", endereco } }));
    await marcarComoPago(p1.id);
    // pago e depois cancelado: fica de fora
    const p2 = await criarPedido(novo(loja.id, [{ varianteId: a.variante.id, quantidade: 1 }]));
    await marcarComoPago(p2.id);
    await cancelarPedido(p2.id, "desistiu");
    // não pago: fica de fora
    await criarPedido(novo(loja.id, [{ varianteId: a.variante.id, quantidade: 1 }]));
    // pago, produto sem custo na venda; o custo é cadastrado depois
    const p4 = await criarPedido(novo(loja.id, [{ varianteId: b.variante.id, quantidade: 1 }], { jaPago: true, canal: "whatsapp" }));
    await db.update(variantes).set({ custoCentavos: 8000 }).where(eq(variantes.id, b.variante.id));

    const hoje = hojeSP();
    await criarLancamento({ lojaId: loja.id, tipo: "despesa", categoria: "Marketing e anúncios", descricao: "Anúncio", valorCentavos: 5000, vencimento: hoje, pago: true });
    const cancelada = await criarLancamento({ lojaId: loja.id, tipo: "despesa", categoria: "Aluguel", descricao: "Aluguel", valorCentavos: 50000, vencimento: hoje, pago: false });
    await db.update(lancamentos).set({ status: "cancelado" }).where(eq(lancamentos.id, cancelada.id));

    const d = await dreDoPeriodo(loja.id, periodoDoMes());
    expect(d.pedidos).toBe(2);
    expect(d.receitaBrutaCentavos).toBe(60000 + 20000);
    expect(d.descontosCentavos).toBe(1000);
    expect(d.receitaLiquidaCentavos).toBe(p1.totalCentavos + p4.totalCentavos);
    expect(d.cmvCentavos).toBe(24000 + 8000);
    expect(d.avisos.custoAtualUsado).toEqual([{ pedido: p4.numero, produto: "Relógio Couro", variacao: "Padrão" }]);
    expect(d.custosVariaveis.freteGratisPedidos).toBe(1);
    expect(d.custosVariaveis.freteCentavos).toBe(1800);
    expect(d.custosVariaveis.embalagemCentavos).toBe(400);
    expect(d.custosOperacionais).toEqual([{ nome: "Marketing e anúncios", valorCentavos: 5000 }]);
    expect(d.lucroLiquidoCentavos).toBe(79000 - 32000 - 1800 - 400 - 5000);

    const e = await estoqueDaLoja(loja.id);
    // A: 10 − 2 − 1 (aguardando) = 7 (o cancelado devolveu); B: 9
    expect(e.valorCustoCentavos).toBe(7 * 12000 + 9 * 8000);
    expect(e.semCusto).toHaveLength(0);
  });

  it("painel de vendas: realizado, séries por mês e dia, canais, produtos e pedidos em aberto", async () => {
    const { dadosDoPainel } = await import("@/lib/painel-vendas");
    const loja = await criarLoja();
    const a = await criarProduto(loja.id, "Relógio Aço", 30000, 10, 12000);
    const p1 = await criarPedido(novo(loja.id, [{ varianteId: a.variante.id, quantidade: 2 }]));
    await marcarComoPago(p1.id);
    await criarPedido(novo(loja.id, [{ varianteId: a.variante.id, quantidade: 1 }], { jaPago: true, canal: "whatsapp" }));
    await criarPedido(novo(loja.id, [{ varianteId: a.variante.id, quantidade: 1 }]));
    const hoje = hojeSP();
    const d = await dadosDoPainel(loja.id, periodoDoMes(), null);
    expect(d.realizado).toMatchObject({ pedidos: 2, pecas: 3 });
    expect(d.meses).toHaveLength(12);
    expect(d.meses.at(-1)).toMatchObject({ chave: hoje.slice(0, 7), pedidos: 2 });
    expect(d.dias.find((x) => x.chave === hoje)?.pedidos).toBe(2);
    expect(d.porCanal.map((c) => c.canal).sort()).toEqual(["site", "whatsapp"]);
    expect(d.produtos).toEqual([{ produto: "Relógio Aço", valorCentavos: 90000, quantidade: 3 }]);
    expect(d.operacao.aguardandoPagamento.pedidos).toBe(1);
    expect(d.operacao.hoje.pedidos).toBe(2);
    const soWhats = await dadosDoPainel(loja.id, periodoDoMes(), "whatsapp");
    expect(soWhats.realizado.pedidos).toBe(1);
  });

  it("custos fixos viram despesas do mês uma vez só", async () => {
    const loja = await criarLoja();
    await salvarCustos(loja.id, custos({ custosFixos: [{ nome: "Aluguel", valorCentavos: 50000, categoria: "Aluguel" }, { nome: "Luz", valorCentavos: 15000, categoria: "Contas (luz, água, internet)" }] }));
    const mes = hojeSP().slice(0, 7);
    expect(await lancarCustosFixos(loja.id, mes)).toEqual({ lancados: 2, totalCentavos: 65000 });
    expect(await lancarCustosFixos(loja.id, mes)).toEqual({ lancados: 0, totalCentavos: 0 });
    expect(await custosFixosPendentes(loja.id, mes, [{ nome: "Luz", valorCentavos: 1, categoria: "x" }])).toEqual([]);
    const d = await dreDoPeriodo(loja.id, periodoDoMes(mes));
    expect(d.custosOperacionaisCentavos).toBe(65000);
  });
});

// ---------- API da Kira ----------

const TOKEN = "token-de-teste-da-kira-123456";
let GET: typeof import("@/app/api/kira/[acao]/route").GET;
let POST: typeof import("@/app/api/kira/[acao]/route").POST;

afterAll(fecharDb);
beforeAll(async () => {
  ({ GET, POST } = await import("@/app/api/kira/[acao]/route"));
});

function chamar(acao: string, corpo?: unknown, { loja = "bg-imports", metodo = "POST", busca = "", token = TOKEN } = {}) {
  const url = `https://painel.exemplo.com/api/kira/${acao}?${loja ? `loja=${loja}` : ""}${busca}`;
  const req = new Request(url, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    ...(metodo === "POST" ? { body: typeof corpo === "string" ? corpo : JSON.stringify(corpo ?? {}) } : {}),
  });
  const ctx = { params: Promise.resolve({ acao }) };
  return metodo === "POST" ? POST(req, ctx) : GET(req, ctx);
}

describe("API da Kira: custos", () => {
  beforeEach(async () => {
    await banco();
    process.env.KIRA_API_TOKEN = TOKEN;
    process.env.APP_URL = "https://painel.exemplo.com";
  });

  it("recusa sem o token", async () => {
    await criarLoja("bg-imports");
    expect((await chamar("despesa", { valor: "10", descricao: "x" }, { token: "errado-errado-errado" })).status).toBe(401);
  });

  it("custo-produto pelo nome aproximado: atualiza todas as variações, grava histórico e devolve markup e margem", async () => {
    const loja = await criarLoja("bg-imports");
    const { produto, variante } = await criarProduto(loja.id, "Relógio Aviador Preto", 50000, 2);
    const r = await chamar("custo-produto", { produto: "aviador preto", custo: "1.250,00" });
    expect(r.status).toBe(200);
    const d = await r.json();
    expect(d).toMatchObject({ ok: true, produto: { id: produto.id }, variacoes: [{ custoAnteriorCentavos: 0, custoNovoCentavos: 125000, markup: 0.4, margemPct: -150 }] });
    const [v] = await db.select().from(variantes).where(eq(variantes.id, variante.id));
    expect(v.custoCentavos).toBe(125000);
    const hist = await db.select().from(custoHistorico);
    expect(hist).toMatchObject([{ varianteId: variante.id, custoAnteriorCentavos: 0, custoNovoCentavos: 125000, origem: "kira" }]);
  });

  it("custo-produto com mais de um parecido: devolve a lista e não muda nada", async () => {
    const loja = await criarLoja("bg-imports");
    await criarProduto(loja.id, "Relógio Aviador Preto", 50000, 2);
    await criarProduto(loja.id, "Relógio Aviador Prata", 50000, 2);
    const r = await chamar("custo-produto", { produto: "aviador", custo: 150 });
    expect(r.status).toBe(409);
    const d = await r.json();
    expect(d.ok).toBe(false);
    expect(d.opcoes).toHaveLength(2);
    expect((await db.select().from(variantes)).every((v) => v.custoCentavos === 0)).toBe(true);
    expect(await db.select().from(custoHistorico)).toHaveLength(0);
  });

  it("custo-produto por SKU e por variação; valores inválidos são recusados", async () => {
    const loja = await criarLoja("bg-imports");
    const { produto, variante } = await criarProduto(loja.id, "Colar Pérola", 20000, 2);
    await db.update(variantes).set({ sku: "CP-1", nome: "Dourado" }).where(eq(variantes.id, variante.id));
    const [azul] = await db.insert(variantes).values({ produtoId: produto.id, nome: "Prata", precoCentavos: 20000, estoque: 1 }).returning();
    expect((await chamar("custo-produto", { sku: "cp-1", custoCentavos: 5000 })).status).toBe(200);
    expect((await chamar("custo-produto", { id: produto.id, variacao: "prata", custo: 60 })).status).toBe(200);
    const vs = await db.select().from(variantes).where(eq(variantes.produtoId, produto.id));
    expect(vs.find((v) => v.id === variante.id)?.custoCentavos).toBe(5000);
    expect(vs.find((v) => v.id === azul.id)?.custoCentavos).toBe(6000);
    for (const custo of ["-10", "0", "abc", 0]) {
      const r = await chamar("custo-produto", { id: produto.id, custo });
      expect(r.status).toBe(400);
    }
    expect((await chamar("custo-produto", { id: produto.id, variacao: "rosé", custo: 10 })).status).toBe(404);
  });

  it("despesa: lança no Financeiro, acha a categoria e soma nos custos operacionais do mês", async () => {
    const loja = await criarLoja("bg-imports");
    const r1 = await chamar("despesa", { valor: "1.234,56", descricao: "Anúncio no Instagram" });
    expect(r1.status).toBe(201);
    expect(await r1.json()).toMatchObject({ ok: true, categoria: "Marketing e anúncios", valorCentavos: 123456, pago: true, custosOperacionaisDoMesCentavos: 123456, avisos: [] });
    const r2 = await chamar("despesa", { valorCentavos: 30000, descricao: "Honorários", categoria: "contador", pago: false });
    expect(await r2.json()).toMatchObject({ categoria: "Contador", pago: false, custosOperacionaisDoMesCentavos: 153456 });
    // repetida: lança e avisa
    const r3 = await (await chamar("despesa", { valor: "1.234,56", descricao: "Anúncio no Instagram" })).json();
    expect(r3.avisos[0]).toMatch(/igual/);
    expect(await db.select().from(lancamentos).where(eq(lancamentos.lojaId, loja.id))).toHaveLength(3);
    // data em outro formato e erros
    const r4 = await (await chamar("despesa", { valor: 50, descricao: "Caixinhas", data: "05/01/2026" })).json();
    expect(r4).toMatchObject({ data: "2026-01-05", categoria: "Embalagens", mes: "2026-01" });
    expect((await chamar("despesa", { valor: "-5", descricao: "x x" })).status).toBe(400);
    expect((await chamar("despesa", { valor: "10", descricao: "x x", data: "31/02/2026" })).status).toBe(400);
    expect((await chamar("despesa", { descricao: "sem valor" })).status).toBe(400);
    expect((await chamar("despesa", { valor: 10, descricao: "sem loja" }, { loja: "" })).status).toBe(400);
  });

  it("GET dre devolve DRE, estoque e o aviso de produtos sem custo", async () => {
    const loja = await criarLoja("bg-imports");
    await criarProduto(loja.id, "Relógio Sem Custo", 40000, 3);
    await criarProduto(loja.id, "Relógio Com Custo", 40000, 1, 10000);
    await chamar("despesa", { valor: 100, descricao: "Contador" });
    const r = await chamar("dre", undefined, { metodo: "GET", busca: `&mes=${hojeSP().slice(0, 7)}` });
    expect(r.status).toBe(200);
    const [l] = (await r.json()).lojas;
    expect(l.dre).toMatchObject({ custosOperacionaisCentavos: 10000, lucroLiquidoCentavos: -10000 });
    expect(l.estoque).toMatchObject({ valorCustoCentavos: 10000, valorVendaCentavos: 160000, markupMedio: 4 });
    expect(l.estoque.produtosSemCusto.map((p: { produto: string }) => p.produto)).toEqual(["Relógio Sem Custo"]);
    expect(l.avisos[0]).toMatch(/sem custo/);
    expect(l.resumoTexto).toMatch(/Lucro líquido/);
    expect((await chamar("dre", undefined, { metodo: "GET", busca: "&mes=2026-13" })).status).toBe(400);
  });

  it("GET meta devolve a meta do mês e quanto falta", async () => {
    const loja = await criarLoja("bg-imports");
    await criarProduto(loja.id, "Relógio", 40000, 10, 10000);
    await salvarCustos(loja.id, custos({ lucroDesejadoBp: 1000, custosFixos: [{ nome: "Aluguel", valorCentavos: 65000, categoria: "Aluguel" }] }));
    const r = await chamar("meta", undefined, { metodo: "GET" });
    expect(r.status).toBe(200);
    const [l] = (await r.json()).lojas;
    // margem 75% (custo 25%), lucro 10%: 650 ÷ 0,65 = 1.000
    expect(l.meta).toMatchObject({ margemContribuicaoPct: 75, metaCentavos: 100000, pedidosMeta: 3 });
    expect(l.progresso).toMatchObject({ vendidoCentavos: 0, faltaCentavos: 100000 });
    expect(l.resumoTexto).toMatch(/meta de .*R\$\s?1\.000,00/);
  });

  it("custos-fixos lança a lista do mês uma vez", async () => {
    const loja = await criarLoja("bg-imports");
    await salvarCustos(loja.id, custos({ custosFixos: [{ nome: "Aluguel", valorCentavos: 50000, categoria: "Aluguel" }] }));
    expect(await (await chamar("custos-fixos", { mes: "2026-12" })).json()).toMatchObject({ ok: true, lancados: 1, totalCentavos: 50000 });
    expect(await (await chamar("custos-fixos", { mes: "2026-12" })).json()).toMatchObject({ ok: true, lancados: 0 });
  });
});

// garante que a tabela de itens continua guardando o custo na venda (a DRE depende disso)
describe("custo gravado no pedido", () => {
  beforeEach(banco);
  it("pedido_itens guarda o custo do momento da venda", async () => {
    const loja = await criarLoja();
    const { variante } = await criarProduto(loja.id, "Anel", 10000, 5, 3300);
    const p = await criarPedido(novo(loja.id, [{ varianteId: variante.id, quantidade: 1 }]));
    const [i] = await db.select().from(pedidoItens).where(eq(pedidoItens.pedidoId, p.id));
    expect(i.custoUnitCentavos).toBe(3300);
    expect((await db.select().from(pedidos)).length).toBe(1);
  });
});

describe("custos da Infinite", () => {
  it("a migração grava os mesmos valores do código", async () => {
    const { readFile } = await import("node:fs/promises");
    const { CUSTOS_INFINITE } = await import("@/lib/custos-infinite");
    const sql = await readFile(new URL("../../drizzle/0013_dre_e_custos.sql", import.meta.url), "utf8");
    const json = sql.match(/SELECT "id", '(.+)'::jsonb FROM "lojas" WHERE "slug" = 'infinite'/)![1].replace(/''/g, "'");
    const sql14 = await readFile(new URL("../../drizzle/0014_precificacao_e_meta.sql", import.meta.url), "utf8");
    const novos = sql14.match(/SET "config" = '(.+)'::jsonb \|\| "config"/)![1];
    // 0013 grava a base; 0014 acrescenta precificação e meta
    expect({ ...JSON.parse(novos), ...JSON.parse(json) }).toEqual(CUSTOS_INFINITE);
    expect(CUSTOS_INFINITE.insumosPorPecaCentavos).toBe(100 + 15 + 400 + 23 + 100 + 40 + 150);
    expect(CUSTOS_INFINITE.custosFixos.reduce((s, f) => s + f.valorCentavos, 0)).toBe(389190);
  });
});

describe("precificação e decomposição", () => {
  it("bate com a planilha da Infinite: varejo = custo × 4 + 8, atacado ÷ 2, consignado ÷ 1,25", async () => {
    const { CUSTOS_INFINITE } = await import("@/lib/custos-infinite");
    // VENEZIANA 45+5: custo da peça 10,50 → varejo 49,99 na planilha
    const p = precificarPeca(4999, 1050, CUSTOS_INFINITE);
    expect(p.sugeridoCentavos).toBe(5000);
    expect(p.atacadoCentavos).toBe(2500);
    expect(p.consignadoCentavos).toBe(3999);
    // 49,99 − 10,50 − 8,28 insumos = 31,21 no site; com 30% da vendedora (15,00) = 16,21
    expect(p.lucroSiteCentavos).toBe(3121);
    expect(p.lucroVendedoraCentavos).toBe(3121 - 1500);
    expect(p.markup).toBe(4.76);
    // loja sem markup padrão nem atacado: colunas vazias
    expect(precificarPeca(4999, 1050, custos())).toMatchObject({ sugeridoCentavos: null, atacadoCentavos: null, consignadoCentavos: null, lucroSiteCentavos: 3949 });
  });

  it("decomposição: custos e lucro somam a receita líquida", () => {
    const d = calcularDre([pedido({ canal: "whatsapp" })], [{ categoria: "Aluguel", valorCentavos: 1000 }], custos({ comissaoBp: 3000, insumosPorPecaCentavos: 500 }));
    const partes = decomposicaoDaReceita(d);
    expect(partes.map((p) => p.nome)).toEqual(["Custo das peças", "Embalagem e insumos", "Comissão das vendedoras", "Aluguel", "Lucro líquido"]);
    expect(partes.reduce((s, p) => s + p.valorCentavos, 0)).toBe(d.receitaLiquidaCentavos);
    expect(partes.at(-1)).toMatchObject({ valorCentavos: 1500, pct: 15 }); // 100 − 40 − 5 − 30 − 10
  });
});

describe("meta de vendas", () => {
  const estoque = (custo: number, venda: number, pecas: number) => ({
    pecas,
    valorCustoCentavos: custo,
    valorVendaCentavos: venda,
    markupMedio: null,
    lucroPotencialCentavos: venda - custo,
    valorVendaSemCustoCentavos: 0,
    semCusto: [],
  });
  const semHistorico = { meses: 3, pedidos: 0, pecas: 0, receitaLiquidaCentavos: 0, custosOperacionaisCentavos: 0 };

  it("meta = custos fixos ÷ (margem − lucro desejado), com o ticket do preço médio do estoque", () => {
    // estoque com markup 4 (custo 25% do preço); 100 peças de R$ 50
    const c = custos({ custosFixos: [{ nome: "Aluguel", valorCentavos: 100000, categoria: "Aluguel" }], impostoBp: 500, lucroDesejadoBp: 1000 });
    const m = metaDeVendas(estoque(125000, 500000, 100), c, semHistorico);
    expect(m.margemContribuicaoPct).toBe(70); // 100 − 25 − 5
    expect(m.equilibrioCentavos).toBe(142857); // 1000 ÷ 0,70
    expect(m.metaCentavos).toBe(166667); // 1000 ÷ 0,60
    expect(m.ticketMedioCentavos).toBe(5000);
    expect(m.fonteTicket).toBe("estoque");
    expect(m.pedidosMeta).toBe(34);
    expect(m.mesesDeEstoque).toBe(3); // 5000 ÷ 1666,67
    expect(m.reposicaoCentavos).toBe(41667);
  });

  it("usa o ticket e as peças por pedido das vendas quando há histórico; insumos entram na margem", () => {
    const c = custos({ custosFixos: [{ nome: "Aluguel", valorCentavos: 100000, categoria: "Aluguel" }], insumosPorPecaCentavos: 500, lucroDesejadoBp: 0 });
    const m = metaDeVendas(estoque(125000, 500000, 100), c, { meses: 3, pedidos: 10, pecas: 20, receitaLiquidaCentavos: 100000, custosOperacionaisCentavos: 0 });
    expect(m.ticketMedioCentavos).toBe(10000);
    expect(m.pecasPorPedido).toBe(2);
    expect(m.margemContribuicaoPct).toBe(65); // 100 − 25 − (2 × 5 ÷ 100)
    expect(m.metaCentavos).toBe(m.equilibrioCentavos);
  });

  it("sem custos fixos cadastrados usa a média do Financeiro; margem pequena demais avisa e não inventa meta", () => {
    const m = metaDeVendas(estoque(125000, 500000, 100), custos({ lucroDesejadoBp: 1000 }), { ...semHistorico, custosOperacionaisCentavos: 300000 });
    expect(m.custosFixosCentavos).toBe(100000);
    expect(m.fonteFixos).toBe("financeiro");
    const ruim = metaDeVendas(estoque(475000, 500000, 100), custos({ custosFixos: [{ nome: "A", valorCentavos: 1000, categoria: "Aluguel" }], lucroDesejadoBp: 1000 }), semHistorico);
    expect(ruim.metaCentavos).toBeNull();
    expect(ruim.avisos.join(" ")).toContain("não dá para ter 10% de lucro");
    expect(metaDeVendas(estoque(0, 500000, 100), custos(), semHistorico).metaCentavos).toBeNull();
    // sem custos fixos (nem na configuração, nem no Financeiro): sem meta, com aviso
    const semFixos = metaDeVendas(estoque(125000, 500000, 100), custos(), semHistorico);
    expect(semFixos).toMatchObject({ metaCentavos: null, equilibrioCentavos: null, pedidosMeta: null, margemContribuicaoPct: 75 });
    expect(semFixos.avisos[0]).toMatch(/custos fixos/);
    // margem folgada: sem o aviso de "não dá para ter X% de lucro"
    expect(semFixos.avisos.join(" ")).not.toMatch(/não dá para ter/);
  });

  it("progresso: falta, projeção pelo ritmo e quanto vender por dia", () => {
    const m = metaDeVendas(estoque(125000, 500000, 100), custos({ custosFixos: [{ nome: "A", valorCentavos: 100000, categoria: "Aluguel" }], impostoBp: 500, lucroDesejadoBp: 1000 }), semHistorico);
    const g = progressoDaMeta(m, 50000, 10, 10, 31);
    expect(g.faltaCentavos).toBe(116667);
    expect(g.projecaoCentavos).toBe(155000);
    expect(g.porDiaNecessarioCentavos).toBe(Math.round(116667 / 22));
    expect(g.faltamPedidos).toBe(24);
    expect(g.pctDaMeta).toBe(30);
  });
});
