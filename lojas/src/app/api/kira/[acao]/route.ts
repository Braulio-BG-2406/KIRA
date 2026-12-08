import { and, desc, eq, ilike, inArray } from "drizzle-orm";
import { db } from "@/db";
import { clientes, pedidos, type StatusPedido } from "@/db/schema";
import { kiraAutorizada } from "@/lib/kira";
import { todasAsLojas } from "@/lib/lojas";
import { estoqueBaixo, resumoDaLoja } from "@/lib/consultas";
import { categoriasDaLoja, listarVitrine } from "@/lib/catalogo";
import { legendaInstagram } from "@/lib/divulgacao";
import { absoluta, urlDaLoja } from "@/lib/dominios";
import { cancelarPedidosVencidos } from "@/lib/pedidos";
import { manutencaoDosCanais } from "@/lib/canais/sincronizar";
import { resumoDoMes } from "@/lib/financeiro";
import { hojeSP } from "@/lib/datas";
import { NOMES_STATUS } from "@/lib/rotulos";
import { urlPublica } from "@/lib/mercadopago";
import { CorpoInstagram, sincronizarInstagram } from "@/lib/instagram-site";
import { CorpoProdutoKira, cadastrarProdutoDaKira } from "@/lib/cadastro-kira";
import { ErroNegocio } from "@/lib/erros";
import { salvarFotoDePassagem, tipoPelaAssinatura } from "@/lib/uploads";
import { CorpoCustoProduto, CorpoDespesa, atualizarCustoPelaKira, lancarDespesaDaKira } from "@/lib/custos-kira";
import { lancarCustosFixos, metaDoMes, periodoDoMes, periodoLivre, relatorioDre } from "@/lib/dre";
import { linhasDaDre } from "@/lib/dre-contas";
import { avaliacoesParaAvisar, moderarAvaliacao, nomePublico } from "@/lib/avaliacoes";
import { z } from "zod";
import { formatarReais } from "@/lib/dinheiro";
import { apagarAcessosAntigos, ontemSP, relatorioDeAcessos } from "@/lib/acessos";
import type { Loja } from "@/db/schema";

// API da Kira (n8n): leituras e o cadastro de produto. Valores em centavos.
type Ctx = { params: Promise<{ acao: string }> };

async function lojasPedidas(req: Request) {
  const slug = new URL(req.url).searchParams.get("loja");
  const todas = await todasAsLojas();
  return slug ? todas.filter((l) => l.slug === slug) : todas;
}

export async function GET(req: Request, { params }: Ctx) {
  if (!kiraAutorizada(req)) return Response.json({ erro: "não autorizado" }, { status: 401 });
  const { acao } = await params;
  const url = new URL(req.url);
  const lojas = await lojasPedidas(req);

  if (acao === "resumo") {
    const mes = hojeSP().slice(0, 7);
    return Response.json({
      lojas: await Promise.all(lojas.map(async (l) => ({ ...(await resumoDaLoja(l)), financeiroDoMes: await resumoDoMes(l.id, mes) }))),
    });
  }

  if (acao === "pedidos") {
    const status = (url.searchParams.get("status") ?? "aguardando_pagamento,pago,separacao").split(",").filter((s) => s in NOMES_STATUS) as StatusPedido[];
    const limite = Math.min(100, parseInt(url.searchParams.get("limite") ?? "30", 10) || 30);
    const resultado = [];
    for (const l of lojas) {
      const lista = await db
        .select({ p: pedidos, cliente: clientes.nome, telefone: clientes.telefone })
        .from(pedidos)
        .leftJoin(clientes, eq(clientes.id, pedidos.clienteId))
        .where(and(eq(pedidos.lojaId, l.id), inArray(pedidos.status, status)))
        .orderBy(desc(pedidos.criadoEm))
        .limit(limite);
      resultado.push(
        ...lista.map(({ p, cliente, telefone }) => ({
          loja: l.slug,
          numero: p.numero,
          status: p.status,
          statusTexto: NOMES_STATUS[p.status],
          pago: p.statusPagamento === "aprovado",
          totalCentavos: p.totalCentavos,
          cliente,
          telefone,
          canal: p.canal,
          criadoEm: p.criadoEm,
          linkPainel: `${urlPublica()}/admin/pedidos/${p.id}`,
        })),
      );
    }
    return Response.json({ pedidos: resultado });
  }

  if (acao === "estoque-baixo") {
    return Response.json({ lojas: await Promise.all(lojas.map(async (l) => ({ loja: l.slug, minimo: l.estoqueMinimo, itens: await estoqueBaixo(l) }))) });
  }

  if (acao === "produtos") {
    const q = url.searchParams.get("q") ?? "";
    return Response.json({
      lojas: await Promise.all(
        lojas.map(async (l) => ({
          loja: l.slug,
          produtos: (await listarVitrine({ lojaId: l.id, busca: q, limite: 30 })).map((p) => ({
            nome: p.nome,
            precoMinCentavos: p.precoMin,
            estoque: p.estoqueTotal,
            variacoes: p.variantes.map((v) => ({ nome: v.nome, sku: v.sku, precoCentavos: v.precoCentavos, estoque: v.estoque })),
          })),
        })),
      ),
    });
  }

  if (acao === "divulgar") {
    // a Kira usa para montar o post do Instagram: foto pública, link e legenda
    const q = url.searchParams.get("q") ?? "";
    const resultado = [];
    for (const l of lojas) {
      const cats = await categoriasDaLoja(l.id);
      // sem busca: os destaques; loja sem nenhum destaque com estoque usa todos os produtos com estoque
      let lista = await listarVitrine({ lojaId: l.id, busca: q, destaque: !q, limite: 20 });
      if (!q && !lista.some((x) => x.estoqueTotal > 0)) lista = await listarVitrine({ lojaId: l.id, limite: 40 });
      for (const p of lista.filter((x) => x.estoqueTotal > 0)) {
        const link = `${urlDaLoja(l.slug)}/produto/${p.slug}`;
        resultado.push({
          loja: l.slug,
          produto: p.nome,
          precoCentavos: p.precoMin,
          estoque: p.estoqueTotal,
          link,
          imagens: p.imagens.map((i) => absoluta(i)),
          legenda: legendaInstagram(l, p, link, cats.find((c) => c.id === p.categoriaId)?.nome),
        });
      }
    }
    return Response.json({ produtos: resultado, dica: q ? undefined : "sem ?q= vêm os destaques com estoque (ou, sem destaques, todos com estoque)" });
  }

  if (acao === "clientes") {
    const q = (url.searchParams.get("q") ?? "").trim();
    if (!q) return Response.json({ erro: "informe ?q=" }, { status: 400 });
    const termo = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
    const lista = await db
      .select({ nome: clientes.nome, telefone: clientes.telefone, email: clientes.email, lojaId: clientes.lojaId })
      .from(clientes)
      .where(and(inArray(clientes.lojaId, lojas.map((l) => l.id)), ilike(clientes.nome, termo)))
      .limit(20);
    return Response.json({ clientes: lista.map((c) => ({ ...c, loja: lojas.find((l) => l.id === c.lojaId)?.slug })) });
  }

  if (acao === "dre") {
    // ?mes=2026-12 (ou ?ano=2026&mes=12, ou ?de=2026-12-01&ate=2026-12-15); sem nada = mês atual
    const ano = url.searchParams.get("ano");
    const mesQ = url.searchParams.get("mes");
    const de = url.searchParams.get("de");
    const ate = url.searchParams.get("ate");
    const mes = ano && mesQ ? `${ano}-${mesQ.padStart(2, "0")}` : mesQ;
    if (mes && !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return Response.json({ erro: "mês inválido: use ?mes=2026-12 ou ?ano=2026&mes=12" }, { status: 400 });
    const periodo = de || ate ? periodoLivre(de, ate) : periodoDoMes(mes);
    if (lojas.length === 0) return Response.json({ erro: "loja não encontrada" }, { status: 404 });
    return Response.json({ lojas: await Promise.all(lojas.map((l) => dreParaKira(l, periodo))) });
  }

  if (acao === "acessos") {
    // relatório do site de um dia (padrão: ontem): visitantes, origem, mais vistos, caminho da compra e vendas
    const pedido = url.searchParams.get("dia");
    const dia = pedido && /^\d{4}-\d{2}-\d{2}$/.test(pedido) && !Number.isNaN(Date.parse(pedido)) ? pedido : ontemSP();
    await apagarAcessosAntigos();
    return Response.json(await relatorioDeAcessos(lojas, dia));
  }

  if (acao === "avaliacoes") {
    // ?novas=1: as que a Kira ainda não avisou (e já marca como avisadas). Sem isso: só lista, sem marcar.
    const novas = url.searchParams.get("novas") === "1";
    const lista = await avaliacoesParaAvisar(lojas.map((l) => l.id), novas);
    const porId = new Map(lojas.map((l) => [l.id, l]));
    const itens = lista.map((a) => {
      const l = porId.get(a.lojaId)!;
      const estrelas = "★".repeat(a.nota) + "☆".repeat(5 - a.nota);
      return {
        id: a.id,
        loja: l.slug,
        lojaNome: l.nome,
        nome: a.nome,
        nomePublico: nomePublico(a.nome),
        cidade: a.cidade,
        nota: a.nota,
        estrelas,
        comentario: a.comentario,
        status: a.status,
        origem: a.origem,
        criadoEm: a.criadoEm,
        texto:
          `⭐ Nova avaliação na ${l.nome}\n${estrelas} (${a.nota}/5) de ${a.nome}${a.cidade ? `, ${a.cidade}` : ""}\n"${a.comentario}"\n` +
          (a.status === "pendente" ? `Esperando aprovação (avaliação ${a.id}). Responda "aprovar ${a.id}" ou "esconder ${a.id}".` : `Situação: ${a.status}.`),
      };
    });
    return Response.json({ total: itens.length, avaliacoes: itens, resumoTexto: itens.length ? itens.map((i) => i.texto).join("\n\n") : "Nenhuma avaliação nova." });
  }

  if (acao === "meta") {
    if (lojas.length === 0) return Response.json({ erro: "loja não encontrada" }, { status: 404 });
    return Response.json({ lojas: await Promise.all(lojas.map(metaParaKira)) });
  }

  return Response.json(
    { erro: "ação desconhecida", acoes: ["resumo", "pedidos", "estoque-baixo", "produtos", "divulgar", "clientes", "dre", "meta", "avaliacoes", "acessos", "POST produtos", "POST custo-produto", "POST despesa", "POST custos-fixos", "POST avaliacao", "POST manutencao"] },
    { status: 404 },
  );
}

export async function POST(req: Request, { params }: Ctx) {
  if (!kiraAutorizada(req)) return Response.json({ erro: "não autorizado" }, { status: 401 });
  const { acao } = await params;
  if (acao === "produtos") return cadastrarProduto(req);
  if (acao === "instagram") return receberInstagram(req);
  if (acao === "foto") return receberFoto(req);
  if (acao === "custo-produto") return custoProduto(req);
  if (acao === "despesa") return despesa(req);
  if (acao === "custos-fixos") return custosFixos(req);
  if (acao === "avaliacao") return avaliacao(req);
  if (acao !== "manutencao")
    return Response.json({ erro: "ação desconhecida", acoes: ["POST produtos", "POST custo-produto", "POST despesa", "POST custos-fixos", "POST instagram", "POST foto", "POST manutencao"] }, { status: 404 });
  const pedidosCancelados = await cancelarPedidosVencidos();
  // pedidos novos de Mercado Livre e Shopee que algum aviso não trouxe + estoque em dia
  const marketplaces = await manutencaoDosCanais();
  return Response.json({ pedidosCancelados, marketplaces });
}

// várias fotos em base64 (produto e variações)
const LIMITE_CORPO = 40 * 1024 * 1024;

/** POST /api/kira/produtos?loja=<slug>: cadastra um produto à venda, com foto */
async function cadastrarProduto(req: Request) {
  const slug = new URL(req.url).searchParams.get("loja");
  if (!slug) return Response.json({ ok: false, erro: "informe a loja: ?loja=bg-imports" }, { status: 400 });
  const loja = (await todasAsLojas()).find((l) => l.slug === slug);
  if (!loja) return Response.json({ ok: false, erro: `loja "${slug}" não existe` }, { status: 404 });
  if (Number(req.headers.get("content-length") ?? 0) > LIMITE_CORPO) {
    return Response.json({ ok: false, erro: "Fotos grandes demais: no máximo 8 MB cada e 30 MB ao todo." }, { status: 413 });
  }
  const texto = await req.text();
  if (texto.length > LIMITE_CORPO) return Response.json({ ok: false, erro: "Fotos grandes demais: no máximo 8 MB cada e 30 MB ao todo." }, { status: 413 });
  let corpo: unknown;
  try {
    corpo = JSON.parse(texto);
  } catch {
    return Response.json({ ok: false, erro: "O corpo precisa ser JSON." }, { status: 400 });
  }
  const lido = CorpoProdutoKira.safeParse(corpo);
  if (!lido.success) {
    const i = lido.error.issues[0];
    return Response.json({ ok: false, erro: i?.message ?? "Confira os campos.", campo: i?.path.join(".") || undefined }, { status: 400 });
  }
  try {
    const r = await cadastrarProdutoDaKira(loja, lido.data);
    return Response.json(
      {
        ok: true,
        id: r.id,
        slug: r.slug,
        link: `${urlDaLoja(loja.slug)}/produto/${r.slug}`,
        imagem: r.imagem ? absoluta(r.imagem) : null,
        jaExistia: r.jaExistia,
        avisos: r.avisos,
        variacoes: r.variacoes.map((v) => ({ ...v, imagem: v.imagem ? absoluta(v.imagem) : null })),
      },
      { status: r.jaExistia ? 200 : 201 },
    );
  } catch (e) {
    if (e instanceof ErroNegocio) return Response.json({ ok: false, erro: e.message }, { status: 400 });
    throw e;
  }
}

/** o n8n manda a conta e os últimos posts do Instagram para a página inicial */
async function receberInstagram(req: Request) {
  const slug = new URL(req.url).searchParams.get("loja");
  if (!slug) return Response.json({ ok: false, erro: "informe a loja: ?loja=bg-imports" }, { status: 400 });
  const loja = (await todasAsLojas()).find((l) => l.slug === slug);
  if (!loja) return Response.json({ ok: false, erro: `loja "${slug}" não existe` }, { status: 404 });
  const texto = await req.text();
  if (texto.length > 512 * 1024) return Response.json({ ok: false, erro: "corpo grande demais" }, { status: 413 });
  let corpo: unknown;
  try {
    corpo = JSON.parse(texto);
  } catch {
    return Response.json({ ok: false, erro: "O corpo precisa ser JSON." }, { status: 400 });
  }
  const lido = CorpoInstagram.safeParse(corpo);
  if (!lido.success) {
    const i = lido.error.issues[0];
    return Response.json({ ok: false, erro: i?.message ?? "Confira os campos.", campo: i?.path.join(".") || undefined }, { status: 400 });
  }
  return Response.json({ ok: true, ...(await sincronizarInstagram(loja, lido.data)) });
}

/**
 * POST /api/kira/foto: guarda uma foto de passagem (campo "foto", multipart) e devolve o link público.
 * O Instagram baixa a foto do post por esse link (o link de webhook do n8n ele às vezes não aceita).
 */
async function receberFoto(req: Request) {
  let arquivo: FormDataEntryValue | null = null;
  try {
    arquivo = (await req.formData()).get("foto");
  } catch {
    return Response.json({ ok: false, erro: 'Mande a foto como multipart, no campo "foto".' }, { status: 400 });
  }
  if (!(arquivo instanceof File) || arquivo.size === 0) return Response.json({ ok: false, erro: 'Faltou a foto (campo "foto").' }, { status: 400 });
  const bytes = Buffer.from(await arquivo.arrayBuffer());
  const tipo = tipoPelaAssinatura(bytes);
  if (tipo !== "image/jpeg" && tipo !== "image/png") return Response.json({ ok: false, erro: "A foto precisa ser JPG ou PNG." }, { status: 400 });
  try {
    const url = await salvarFotoDePassagem(bytes, tipo);
    return Response.json({ ok: true, url: absoluta(url) });
  } catch (e) {
    if (e instanceof ErroNegocio) return Response.json({ ok: false, erro: e.message }, { status: 400 });
    throw e;
  }
}

/** loja do ?loja= (obrigatória) e o corpo JSON (pequeno) */
async function lojaECorpo(req: Request): Promise<{ loja: Loja; corpo: unknown } | Response> {
  const slug = new URL(req.url).searchParams.get("loja");
  if (!slug) return Response.json({ ok: false, erro: "informe a loja: ?loja=bg-imports" }, { status: 400 });
  const loja = (await todasAsLojas()).find((l) => l.slug === slug);
  if (!loja) return Response.json({ ok: false, erro: `loja "${slug}" não existe` }, { status: 404 });
  const texto = await req.text();
  if (texto.length > 16 * 1024) return Response.json({ ok: false, erro: "corpo grande demais" }, { status: 413 });
  try {
    return { loja, corpo: JSON.parse(texto || "{}") };
  } catch {
    return Response.json({ ok: false, erro: "O corpo precisa ser JSON." }, { status: 400 });
  }
}

function erroDeCampos(e: { issues: { message: string; path: (string | number)[] }[] }) {
  const i = e.issues[0];
  return Response.json({ ok: false, erro: i?.message ?? "Confira os campos.", campo: i?.path.join(".") || undefined }, { status: 400 });
}

const reais = (c: number | null | undefined) => (c == null ? null : formatarReais(c));

/** POST /api/kira/custo-produto?loja=<slug>: atualiza o custo de um produto (ou de uma variação) */
async function custoProduto(req: Request) {
  const r = await lojaECorpo(req);
  if (r instanceof Response) return r;
  const lido = CorpoCustoProduto.safeParse(r.corpo);
  if (!lido.success) return erroDeCampos(lido.error);
  try {
    const res = await atualizarCustoPelaKira(r.loja, lido.data);
    if (!res.ok) return Response.json(res, { status: res.opcoes && res.opcoes.length > 1 ? 409 : 404 });
    return Response.json({
      ...res,
      loja: r.loja.slug,
      variacoes: res.variacoes.map((v) => ({
        ...v,
        preco: reais(v.precoCentavos),
        custoAnterior: reais(v.custoAnteriorCentavos),
        custoNovo: reais(v.custoNovoCentavos),
        markupTexto: v.markup != null ? `${v.markup.toLocaleString("pt-BR")}x` : null,
        margemTexto: v.margemPct != null ? `${v.margemPct.toLocaleString("pt-BR")}%` : null,
      })),
    });
  } catch (e) {
    if (e instanceof ErroNegocio) return Response.json({ ok: false, erro: e.message }, { status: 400 });
    throw e;
  }
}

/** POST /api/kira/despesa?loja=<slug>: lança uma despesa no Financeiro (soma nos custos operacionais do mês) */
async function despesa(req: Request) {
  const r = await lojaECorpo(req);
  if (r instanceof Response) return r;
  const lido = CorpoDespesa.safeParse(r.corpo);
  if (!lido.success) return erroDeCampos(lido.error);
  try {
    const d = await lancarDespesaDaKira(r.loja, lido.data);
    return Response.json(
      { ok: true, loja: r.loja.slug, ...d, valor: reais(d.valorCentavos), custosOperacionaisDoMes: reais(d.custosOperacionaisDoMesCentavos) },
      { status: 201 },
    );
  } catch (e) {
    if (e instanceof ErroNegocio) return Response.json({ ok: false, erro: e.message }, { status: 400 });
    throw e;
  }
}

/** números da DRE e do estoque, prontos para a Kira responder no Telegram */
async function dreParaKira(l: Loja, periodo: ReturnType<typeof periodoDoMes>) {
  const { atual: d, antes, anterior, estoque: e } = await relatorioDre(l.id, periodo);
  const pctTxt = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pt-BR")}%`);
  return {
    loja: l.slug,
    nome: l.nome,
    periodo: { de: periodo.de, ate: periodo.ate, rotulo: periodo.rotulo },
    periodoAnterior: { de: anterior.de, ate: anterior.ate, rotulo: anterior.rotulo },
    dre: {
      pedidos: d.pedidos,
      ticketMedioCentavos: d.ticketMedioCentavos,
      receitaBrutaCentavos: d.receitaBrutaCentavos,
      descontosCentavos: d.descontosCentavos,
      receitaLiquidaCentavos: d.receitaLiquidaCentavos,
      cmvCentavos: d.cmvCentavos,
      lucroBrutoCentavos: d.lucroBrutoCentavos,
      custosVariaveisCentavos: d.custosVariaveis.totalCentavos,
      margemContribuicaoCentavos: d.margemContribuicaoCentavos,
      margemContribuicaoPct: d.margemContribuicaoPct,
      custosOperacionaisCentavos: d.custosOperacionaisCentavos,
      custosOperacionaisPorCategoria: d.custosOperacionais,
      lucroLiquidoCentavos: d.lucroLiquidoCentavos,
      lucroLiquidoPct: d.lucroLiquidoPct,
      markupRealizado: d.markupRealizado,
      pontoEquilibrioCentavos: d.pontoEquilibrioCentavos,
    },
    anterior: {
      receitaLiquidaCentavos: antes.receitaLiquidaCentavos,
      margemContribuicaoCentavos: antes.margemContribuicaoCentavos,
      lucroLiquidoCentavos: antes.lucroLiquidoCentavos,
    },
    linhas: linhasDaDre(d, antes).map((x) => ({ rotulo: x.rotulo, atual: formatarReais(x.atual), anterior: formatarReais(x.anterior), pct: x.pctAtual ?? undefined })),
    estoque: {
      pecas: e.pecas,
      valorCustoCentavos: e.valorCustoCentavos,
      valorVendaCentavos: e.valorVendaCentavos,
      markupMedio: e.markupMedio,
      lucroPotencialCentavos: e.lucroPotencialCentavos,
      produtosSemCusto: e.semCusto.map((v) => ({ produtoId: v.produtoId, produto: v.produto, variacao: v.variacao, sku: v.sku, estoque: v.estoque })),
    },
    avisos: [
      ...(e.semCusto.length ? [`${e.semCusto.length} variação(ões) sem custo cadastrado: o lucro aparece maior do que é.`] : []),
      ...(d.avisos.semCusto.length ? [`${d.avisos.semCusto.length} item(ns) vendido(s) sem custo: o CMV ficou menor.`] : []),
      ...(d.avisos.custoAtualUsado.length ? [`${d.avisos.custoAtualUsado.length} item(ns) vendido(s) sem custo gravado no pedido: usado o custo de hoje.`] : []),
    ],
    resumoTexto: [
      `${l.nome}, ${periodo.rotulo}`,
      `Vendas: ${d.pedidos} pedido(s), receita líquida ${formatarReais(d.receitaLiquidaCentavos)}`,
      `Margem de contribuição: ${formatarReais(d.margemContribuicaoCentavos)} (${pctTxt(d.margemContribuicaoPct)})`,
      `Custos operacionais: ${formatarReais(d.custosOperacionaisCentavos)}`,
      `Lucro líquido: ${formatarReais(d.lucroLiquidoCentavos)} (${pctTxt(d.lucroLiquidoPct)}); antes: ${formatarReais(antes.lucroLiquidoCentavos)}`,
      `Estoque: ${formatarReais(e.valorCustoCentavos)} a custo, ${formatarReais(e.valorVendaCentavos)} a preço de venda`,
    ].join("\n"),
  };
}

/** POST /api/kira/custos-fixos?loja=<slug> { "mes": "2026-12" }: lança os custos fixos do mês (sem repetir) */
async function custosFixos(req: Request) {
  const r = await lojaECorpo(req);
  if (r instanceof Response) return r;
  const mes = (r.corpo as { mes?: unknown })?.mes ?? hojeSP().slice(0, 7);
  if (typeof mes !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return Response.json({ ok: false, erro: 'mês inválido: use "mes": "2026-12"' }, { status: 400 });
  const res = await lancarCustosFixos(r.loja.id, mes);
  return Response.json({
    ok: true,
    loja: r.loja.slug,
    mes,
    ...res,
    total: reais(res.totalCentavos),
    mensagem: res.lancados ? `${res.lancados} custo(s) fixo(s) lançado(s) como a pagar.` : "Os custos fixos deste mês já estavam lançados (ou a lista está vazia).",
  });
}

/** meta de vendas do mês e quanto falta, pronta para a Kira */
async function metaParaKira(l: Loja) {
  const { mes, meta: m, progresso: g } = await metaDoMes(l.id);
  const pctTxt = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pt-BR")}%`);
  return {
    loja: l.slug,
    nome: l.nome,
    mes: mes.mes,
    meta: m,
    progresso: g,
    resumoTexto:
      m.metaCentavos == null
        ? `${l.nome}: ainda não dá para calcular a meta. ${m.avisos.join(" ")}`
        : [
            `${l.nome}, meta de ${mes.rotulo}: ${formatarReais(m.metaCentavos)} (${m.pedidosMeta} pedidos de ${formatarReais(m.ticketMedioCentavos)})`,
            `Vendido até hoje: ${formatarReais(g.vendidoCentavos)} (${pctTxt(g.pctDaMeta)} da meta), ${g.pedidos} pedido(s)`,
            g.faltaCentavos > 0 ? `Falta: ${formatarReais(g.faltaCentavos)}, ${formatarReais(g.porDiaNecessarioCentavos)} por dia` : "Meta batida!",
            `No ritmo de hoje o mês fecha em ${formatarReais(g.projecaoCentavos)}`,
            `Empatar (lucro zero): ${formatarReais(m.equilibrioCentavos ?? 0)}`,
          ].join("\n"),
  };
}

const CorpoAvaliacao = z.object({
  id: z.coerce.number().int().positive({ message: "informe o id da avaliação" }),
  acao: z.enum(["aprovar", "esconder"], { message: 'acao: use "aprovar" ou "esconder"' }).optional(),
  resposta: z.string().max(600, "resposta: no máximo 600 letras").nullable().optional(),
});

/** POST /api/kira/avaliacao?loja=<slug>: aprova (publica no site), esconde ou responde uma avaliação */
async function avaliacao(req: Request) {
  const r = await lojaECorpo(req);
  if (r instanceof Response) return r;
  const lido = CorpoAvaliacao.safeParse(r.corpo);
  if (!lido.success) return erroDeCampos(lido.error);
  try {
    const a = await moderarAvaliacao(r.loja.id, lido.data.id, lido.data);
    const textoStatus = a.status === "aprovada" ? "publicada no site" : a.status === "oculta" ? "escondida do site" : "ainda esperando aprovação";
    return Response.json({ ok: true, loja: r.loja.slug, id: a.id, status: a.status, resposta: a.resposta, mensagem: `Avaliação ${a.id} ${textoStatus}${a.resposta ? ", com a sua resposta" : ""}.` });
  } catch (e) {
    if (e instanceof ErroNegocio) return Response.json({ ok: false, erro: e.message }, { status: 400 });
    throw e;
  }
}
