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
      .number({ required_error: "Informe o estoque.", invalid_type_error: "estoque precisa ser número." })
      .int("estoque precisa ser inteiro.")
      .min(0, "Estoque não pode ser negativo.")
      .max(100_000),
    descricao: z.string({ required_error: "Informe a descrição." }).trim().max(5000, "Descrição muito longa (máximo 5000)."),
    categoria: z.string().trim().max(80).optional().nullable(),
    imagemBase64: z.string().trim().optional().nullable(),
    imagemUrl: z.string().trim().max(2000).optional().nullable(),
    mimeType: z.string().trim().max(40).optional().nullable(),
  })
  .refine((d) => !!d.imagemBase64 !== !!d.imagemUrl, { message: "Mande a foto em imagemBase64 ou em imagemUrl (uma das duas)." });

export type ProdutoKira = z.infer<typeof CorpoProdutoKira>;

const normalizar = (t: string) => semAcentos(t).toLowerCase().trim();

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

export type ResultadoCadastro = { id: number; slug: string; imagem: string; jaExistia: boolean; avisos: string[] };

/**
 * Cria o produto à venda com uma variação ("Padrão"), o estoque inicial e a foto.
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
  if (recente[0]) return { id: recente[0].id, slug: recente[0].slug, imagem: recente[0].url ?? "", jaExistia: true, avisos: ["Esse produto já tinha sido cadastrado agora há pouco; nada foi duplicado."] };

  let categoriaId: number | null = null;
  if (d.categoria) {
    const cats = await db.select().from(categorias).where(eq(categorias.lojaId, loja.id));
    const alvo = normalizar(d.categoria);
    const achada = cats.find((c) => normalizar(c.nome) === alvo || c.slug === criarSlug(d.categoria!));
    if (achada) categoriaId = achada.id;
    else avisos.push(`A coleção "${d.categoria}" não existe na loja; o produto ficou sem coleção. Coleções: ${cats.map((c) => c.nome).join(", ") || "nenhuma"}.`);
  }

  const citadas = marcasDeTerceiros(d.nome, d.descricao);
  if (citadas.length) avisos.push(`O texto cita ${citadas.join(", ")}: o produto fica no site, mas não vai para o Google nem para os marketplaces.`);

  // a foto primeiro: se ela não serve, nada é criado
  const foto = d.imagemBase64 ? lerBase64(d.imagemBase64, d.mimeType) : await baixarImagem(d.imagemUrl!, d.mimeType);
  const imagem = await salvarImagemBytes(foto.bytes, foto.tipo);

  try {
    const criado = await db.transaction(async (tx) => {
      const slug = await slugLivre(tx, loja.id, d.nome);
      const [p] = await tx
        .insert(produtos)
        .values({ lojaId: loja.id, categoriaId, nome: d.nome, slug, descricao: d.descricao, ativo: true })
        .returning({ id: produtos.id, slug: produtos.slug });
      const [v] = await tx.insert(variantes).values({ produtoId: p.id, nome: "Padrão", precoCentavos: d.precoCentavos, estoque: d.estoque }).returning({ id: variantes.id });
      if (d.estoque > 0) {
        await tx.insert(movimentosEstoque).values({ lojaId: loja.id, varianteId: v.id, quantidade: d.estoque, tipo: "entrada", nota: "Estoque inicial (cadastro pela Kira)" });
      }
      await tx.insert(produtoImagens).values({ produtoId: p.id, url: imagem, ordem: 0 });
      return p;
    });
    if (d.estoque === 0) avisos.push("Estoque 0: o produto aparece como esgotado.");
    return { ...criado, imagem, jaExistia: false, avisos };
  } catch (e) {
    await apagarImagem(imagem);
    throw e;
  }
}
