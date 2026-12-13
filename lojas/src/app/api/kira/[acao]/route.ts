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
          // o cliente pediu para desistir da compra pelo site (direito de arrependimento)
          querDesistir: !!p.arrependimentoEm,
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
      const lista = await listarVitrine({ lojaId: l.id, busca: q, destaque: !q, limite: 5 });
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
    return Response.json({ produtos: resultado, dica: q ? undefined : "sem ?q= vêm os destaques com estoque" });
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

  return Response.json({ erro: "ação desconhecida", acoes: ["resumo", "pedidos", "estoque-baixo", "produtos", "divulgar", "clientes", "POST produtos", "POST manutencao"] }, { status: 404 });
}

export async function POST(req: Request, { params }: Ctx) {
  if (!kiraAutorizada(req)) return Response.json({ erro: "não autorizado" }, { status: 401 });
  const { acao } = await params;
  if (acao === "produtos") return cadastrarProduto(req);
  if (acao === "instagram") return receberInstagram(req);
  if (acao === "foto") return receberFoto(req);
  if (acao !== "manutencao") return Response.json({ erro: "ação desconhecida", acoes: ["POST produtos", "POST instagram", "POST foto", "POST manutencao"] }, { status: 404 });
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
