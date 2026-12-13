import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { PASTA_UPLOADS, TIPOS_IMAGEM, TIPOS_VIDEO } from "@/lib/uploads";

// extensão -> tipo, a partir das mesmas listas aceitas no envio (sem SVG)
const TIPOS: Record<string, string> = Object.fromEntries(
  [...Object.entries(TIPOS_IMAGEM), ...Object.entries(TIPOS_VIDEO)].map(([tipo, ext]) => [ext, tipo]),
);

const naoEncontrado = () => new Response("Não encontrado", { status: 404 });

/**
 * Serve as fotos e os vídeos enviados pelo painel (e os importados), guardados em UPLOAD_DIR.
 * Atende pedaços do arquivo (Range): o Safari só toca vídeo assim, e o vídeo começa sem baixar tudo.
 */
async function servir(req: Request, { params }: { params: Promise<{ arquivo: string }> }, corpo: boolean) {
  const { arquivo } = await params;
  const ext = path.extname(arquivo).slice(1).toLowerCase();
  // só nomes simples: nada de ../ nem subpastas
  if (!/^[\w.-]+$/.test(arquivo) || arquivo.startsWith(".") || !TIPOS[ext]) return naoEncontrado();
  const caminho = path.join(PASTA_UPLOADS, arquivo);
  let tamanho: number;
  try {
    const info = await stat(caminho);
    if (!info.isFile()) return naoEncontrado();
    tamanho = info.size;
  } catch {
    return naoEncontrado();
  }
  const cabecalhos: Record<string, string> = {
    "Content-Type": TIPOS[ext],
    // o nome do arquivo muda a cada envio: pode guardar por muito tempo
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
  };

  let inicio = 0;
  let fim = tamanho - 1;
  let parcial = false;
  const faixa = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (faixa && (faixa[1] || faixa[2]) && tamanho > 0) {
    if (faixa[1]) {
      inicio = Number(faixa[1]);
      if (faixa[2]) fim = Math.min(Number(faixa[2]), tamanho - 1);
    } else {
      // "bytes=-500": os últimos 500 bytes
      inicio = Math.max(0, tamanho - Number(faixa[2]));
    }
    if (inicio > fim || inicio >= tamanho) {
      return new Response(null, { status: 416, headers: { ...cabecalhos, "Content-Range": `bytes */${tamanho}` } });
    }
    parcial = true;
    cabecalhos["Content-Range"] = `bytes ${inicio}-${fim}/${tamanho}`;
  }
  cabecalhos["Content-Length"] = String(tamanho === 0 ? 0 : fim - inicio + 1);

  const dados = corpo && tamanho > 0 ? (Readable.toWeb(createReadStream(caminho, { start: inicio, end: fim })) as ReadableStream) : null;
  return new Response(dados, { status: parcial ? 206 : 200, headers: cabecalhos });
}

export function GET(req: Request, ctx: { params: Promise<{ arquivo: string }> }) {
  return servir(req, ctx, true);
}

export function HEAD(req: Request, ctx: { params: Promise<{ arquivo: string }> }) {
  return servir(req, ctx, false);
}
