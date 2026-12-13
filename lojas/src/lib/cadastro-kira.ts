import "server-only";
import { isIP } from "node:net";
import { and, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { categorias, movimentosEstoque, produtoImagens, produtos, variantes, type Loja } from "@/db/schema";
import { ErroNegocio } from "./erros";
import { criarSlug, semAcentos } from "./texto";
import { LIMITE_FOTO_BYTES, TIPOS_IMAGEM, apagarImagem, salvarImagemBytes, tipoPelaAssinatura } from "./uploads";
import { marcasDeTerceiros } from "./marcas";
import { slugLivre } from "./produtos";

// Cadastro de produto pela Kira (n8n): o dono manda a foto no Telegram, a Kira
// prepara o texto e, ao tocar em "Publicar", chama POST /api/kira/produtos.

const normalizar = (t: string) => semAcentos(t).toLowerCase().trim();

const fotoOpcional = {
  imagemBase64: z.string().trim().optional().nullable(),
  imagemUrl: z.string().trim().max(2000).optional().nullable(),
  mimeType: z.string().trim().max(40).optional().nullable(),
};

/** uma variação (ex.: uma cor), com estoque, preço (se for diferente) e foto próprios */
const VariacaoKira = z
  .object({
    nome: z.string({ required_error: "Informe o nome de cada variação (ex.: Azul marinho)." }).trim().min(1, "Variação sem nome.").max(40, "Nome da variação muito longo (máximo 40)."),
    precoCentavos: z.number({ invalid_type_error: "precoCentavos da variação precisa ser número (centavos)." }).int().min(100).max(100_000_000).optional().nullable(),
    estoque: z.number({ required_error: "Informe o estoque de cada variação.", invalid_type_error: "estoque da variação precisa ser número." }).int().min(0).max(100_000),
    ...fotoOpcional,
  })
  .refine((v) => !(v.imagemBase64 && v.imagemUrl), { message: "Cada variação manda a foto em imagemBase64 ou em imagemUrl, não nas duas." });

/** corpo da chamada; valores em centavos */
export const CorpoProdutoKira = z
  .object({
    nome: z.string({ required_error: "Informe o nome." }).trim().min(2, "O nome precisa ter pelo menos 2 letras.").max(120, "Nome muito longo (máximo 120)."),
    precoCentavos: z
      .number({ required_error: "Informe precoCentavos.", invalid_type_error: "precoCentavos precisa ser número (centavos)." })
      .int("precoCentavos precisa ser inteiro (em centavos: R$ 499,90 = 49990).")
      .min(100, "Preço mínimo: R$ 1,00 (100 centavos).")
      .max(100_000_000, "Preço alto demais."),
    estoque: z
      .number({ invalid_type_error: "estoque precisa ser número." })
      .int("estoque precisa ser inteiro.")
      .min(0, "Estoque não pode ser negativo.")
      .max(100_000)
      .optional()
      .nullable(),
    descricao: z.string({ required_error: "Informe a descrição." }).trim().max(5000, "Descrição muito longa (máximo 5000)."),
    categoria: z.string().trim().max(80).optional().nullable(),
    ...fotoOpcional,
    /** grade de cores/tamanhos: sem ela, o produto tem uma variação só ("Padrão") */
    variacoes: z.array(VariacaoKira).max(12, "No máximo 12 variações.").optional().nullable(),
  })
  .refine((d) => !(d.imagemBase64 && d.imagemUrl), { message: "Mande a foto em imagemBase64 ou em imagemUrl (uma das duas)." })
  .refine((d) => d.variacoes?.length || d.imagemBase64 || d.imagemUrl, { message: "Mande a foto em imagemBase64 ou em imagemUrl (uma das duas)." })
  .refine((d) => d.variacoes?.length || d.estoque != null, { message: "Informe o estoque.", path: ["estoque"] })
  .refine((d) => !d.variacoes?.length || d.imagemBase64 || d.imagemUrl || d.variacoes.some((v) => v.imagemBase64 || v.imagemUrl), {
    message: "Mande pelo menos uma foto (do produto ou de uma variação).",
  })
  .refine((d) => !d.variacoes?.length || new Set(d.variacoes.map((v) => normalizar(v.nome))).size === d.variacoes.length, {
    message: "Há variações com o mesmo nome.",
    path: ["variacoes"],
  });

export type ProdutoKira = z.infer<typeof CorpoProdutoKira>;


/** tipo da foto: o informado (se for aceito) tem de bater com os bytes; sem ele, vale o dos bytes */
function tipoDaFoto(bytes: Buffer, informado?: string | null): string {
  const real = tipoPelaAssinatura(bytes);
  if (!real) throw new ErroNegocio("A foto não parece ser JPG, PNG, WEBP ou GIF.");
  const t = informado?.toLowerCase().replace("image/jpg", "image/jpeg");
  if (t && TIPOS_IMAGEM[t] && t !== real) throw new ErroNegocio(`mimeType diz ${t}, mas a foto é ${real}.`);
  return real;
}

/** base64 puro ou "data:image/jpeg;base64,..." */
export function lerBase64(valor: string, mimeType?: string | null): { bytes: Buffer; tipo: string } {
  const dataUrl = /^data:([\w/+.-]+);base64,/i.exec(valor);
  const limpo = (dataUrl ? valor.slice(dataUrl[0].length) : valor).replace(/\s/g, "");
  // 4 letras de base64 = 3 bytes: confere o tamanho antes de decodificar
  if (limpo.length > Math.ceil(LIMITE_FOTO_BYTES / 3) * 4 + 4) throw new ErroNegocio("A foto pode ter no máximo 8 MB.");
  if (!/^[A-Za-z0-9+/_-]*={0,2}$/.test(limpo)) throw new ErroNegocio("imagemBase64 não é um base64 válido.");
  const bytes = Buffer.from(limpo, "base64");
  if (bytes.length === 0) throw new ErroNegocio("A foto veio vazia.");
  return { bytes, tipo: tipoDaFoto(bytes, mimeType ?? dataUrl?.[1]) };
}

/** endereço que aponta para dentro da VPS (banco, n8n, a própria loja): a Kira não deve mandar */
export function enderecoInterno(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".internal") || h.endsWith(".local") || !h.includes(".")) return true;
  const versao = isIP(h);
  if (versao === 4) {
    const [a, b] = h.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  if (versao === 6) return h === "::1" || h === "::" || /^f[cd]/.test(h) || /^fe[89ab]/.test(h) || h.startsWith("::ffff:");
  return false;
}

/** baixa a foto de um endereço público (ex.: arquivo do Telegram), com limite de 8 MB */
export async function baixarImagem(endereco: string, mimeType?: string | null): Promise<{ bytes: Buffer; tipo: string }> {
  let url: URL;
  try {
    url = new URL(endereco);
  } catch {
    throw new ErroNegocio("imagemUrl não é um endereço válido.");
  }
  for (let salto = 0; ; salto++) {
    if (!["http:", "https:"].includes(url.protocol)) throw new ErroNegocio("imagemUrl precisa começar com https://.");
    if (enderecoInterno(url.hostname)) throw new ErroNegocio("imagemUrl precisa ser um endereço público.");
    let r: Response;
    try {
      r = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20_000), headers: { Accept: "image/*" } });
    } catch {
      throw new ErroNegocio("Não consegui baixar a foto de imagemUrl.");
    }
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
      if (salto >= 3) throw new ErroNegocio("imagemUrl redireciona demais.");
      url = new URL(r.headers.get("location")!, url);
      continue;
    }
    if (!r.ok || !r.body) throw new ErroNegocio(`Não consegui baixar a foto de imagemUrl (resposta ${r.status}).`);
    if (Number(r.headers.get("content-length") ?? 0) > LIMITE_FOTO_BYTES) throw new ErroNegocio("A foto pode ter no máximo 8 MB.");
    const partes: Uint8Array[] = [];
    let total = 0;
    const leitor = r.body.getReader();
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      total += value.length;
      if (total > LIMITE_FOTO_BYTES) {
        await leitor.cancel().catch(() => {});
        throw new ErroNegocio("A foto pode ter no máximo 8 MB.");
      }
      partes.push(value);
    }
    const bytes = Buffer.concat(partes);
    if (bytes.length === 0) throw new ErroNegocio("A foto veio vazia.");
    return { bytes, tipo: tipoDaFoto(bytes, mimeType) };
  }
}

export type VariacaoCadastrada = { nome: string; precoCentavos: number; estoque: number; imagem: string | null };
export type ResultadoCadastro = { id: number; slug: string; imagem: string; jaExistia: boolean; avisos: string[]; variacoes: VariacaoCadastrada[] };

type FotoKira = { imagemBase64?: string | null; imagemUrl?: string | null; mimeType?: string | null };
const temFoto = (f: FotoKira) => !!(f.imagemBase64 || f.imagemUrl);
async function lerFoto(f: FotoKira) {
  return f.imagemBase64 ? lerBase64(f.imagemBase64, f.mimeType) : baixarImagem(f.imagemUrl!, f.mimeType);
}

/**
 * Cria o produto à venda com o estoque inicial e as fotos: uma variação ("Padrão") ou a grade enviada
 * (ex.: cores), cada variação com estoque, preço e foto próprios. As fotos das variações entram na galeria.
 * Se o mesmo produto (nome e preço) foi criado há menos de 10 minutos, devolve o que já existe:
 * um segundo toque em "Publicar" não duplica.
 */
export async function cadastrarProdutoDaKira(loja: Loja, d: ProdutoKira): Promise<ResultadoCadastro> {
  const avisos: string[] = [];

  const recente = await db
    .select({ id: produtos.id, slug: produtos.slug, url: produtoImagens.url })
    .from(produtos)
    .innerJoin(variantes, eq(variantes.produtoId, produtos.id))
    .leftJoin(produtoImagens, eq(produtoImagens.produtoId, produtos.id))
    .where(
      and(
        eq(produtos.lojaId, loja.id),
        eq(produtos.nome, d.nome),
        eq(variantes.precoCentavos, d.precoCentavos),
        gte(produtos.criadoEm, new Date(Date.now() - 10 * 60_000)),
      ),
    )
    .limit(1);
  if (recente[0]) {
    const vs = await db.select().from(variantes).where(eq(variantes.produtoId, recente[0].id));
    return {
      id: recente[0].id,
      slug: recente[0].slug,
      imagem: recente[0].url ?? "",
      jaExistia: true,
      avisos: ["Esse produto já tinha sido cadastrado agora há pouco; nada foi duplicado."],
      variacoes: vs.map((v) => ({ nome: v.nome, precoCentavos: v.precoCentavos, estoque: v.estoque, imagem: v.imagem })),
    };
  }

  let categoriaId: number | null = null;
  if (d.categoria) {
    const cats = await db.select().from(categorias).where(eq(categorias.lojaId, loja.id));
    const alvo = normalizar(d.categoria);
    const achada = cats.find((c) => normalizar(c.nome) === alvo || c.slug === criarSlug(d.categoria!));
    if (achada) categoriaId = achada.id;
    else avisos.push(`A coleção "${d.categoria}" não existe na loja; o produto ficou sem coleção. Coleções: ${cats.map((c) => c.nome).join(", ") || "nenhuma"}.`);
  }

  const grade = d.variacoes?.length
    ? d.variacoes.map((v) => ({ ...v, precoCentavos: v.precoCentavos ?? d.precoCentavos }))
    : [{ nome: "Padrão", precoCentavos: d.precoCentavos, estoque: d.estoque ?? 0 }];
  const citadas = marcasDeTerceiros(d.nome, d.descricao, ...grade.map((v) => v.nome));
  if (citadas.length) avisos.push(`O texto cita ${citadas.join(", ")}: o produto fica no site, mas não vai para o Google nem para os marketplaces.`);

  // as fotos primeiro: se alguma não serve, nada é criado
  const salvas: string[] = [];
  const guardar = async (f: FotoKira) => {
    const foto = await lerFoto(f);
    const url = await salvarImagemBytes(foto.bytes, foto.tipo);
    salvas.push(url);
    return url;
  };
  let imagem = "";
  const fotosDaGrade: (string | null)[] = [];
  try {
    if (temFoto(d)) imagem = await guardar(d);
    for (const v of grade) {
      if (!("imagemBase64" in v) || !temFoto(v)) {
        fotosDaGrade.push(null);
        continue;
      }
      try {
        fotosDaGrade.push(await guardar(v));
      } catch (e) {
        if (e instanceof ErroNegocio) throw new ErroNegocio(`Foto da variação "${v.nome}": ${e.message}`);
        throw e;
      }
    }
  } catch (e) {
    for (const u of salvas) await apagarImagem(u);
    throw e;
  }
  if (!imagem) imagem = fotosDaGrade.find((u) => u) ?? "";

  try {
    const criado = await db.transaction(async (tx) => {
      const slug = await slugLivre(tx, loja.id, d.nome);
      const [p] = await tx
        .insert(produtos)
        .values({ lojaId: loja.id, categoriaId, nome: d.nome, slug, descricao: d.descricao, ativo: true })
        .returning({ id: produtos.id, slug: produtos.slug });
      for (const [ordem, g] of grade.entries()) {
        const [v] = await tx
          .insert(variantes)
          .values({ produtoId: p.id, nome: g.nome, precoCentavos: g.precoCentavos, estoque: g.estoque, imagem: fotosDaGrade[ordem], ordem })
          .returning({ id: variantes.id });
        if (g.estoque > 0) {
          await tx.insert(movimentosEstoque).values({ lojaId: loja.id, varianteId: v.id, quantidade: g.estoque, tipo: "entrada", nota: "Estoque inicial (cadastro pela Kira)" });
        }
      }
      // galeria: a foto do produto e depois a de cada variação, sem repetir
      const galeria = [...new Set([imagem, ...fotosDaGrade].filter((u): u is string => !!u))];
      for (const [ordem, url] of galeria.entries()) await tx.insert(produtoImagens).values({ produtoId: p.id, url, ordem });
      return p;
    });
    const total = grade.reduce((s, g) => s + g.estoque, 0);
    if (total === 0) avisos.push("Estoque 0: o produto aparece como esgotado.");
    else if (grade.length > 1) {
      const esgotadas = grade.filter((g) => g.estoque === 0).map((g) => g.nome);
      if (esgotadas.length) avisos.push(`Sem estoque (aparecem riscadas): ${esgotadas.join(", ")}.`);
    }
    return {
      ...criado,
      imagem,
      jaExistia: false,
      avisos,
      variacoes: grade.map((g, i) => ({ nome: g.nome, precoCentavos: g.precoCentavos, estoque: g.estoque, imagem: fotosDaGrade[i] })),
    };
  } catch (e) {
    for (const u of salvas) await apagarImagem(u);
    throw e;
  }
}
