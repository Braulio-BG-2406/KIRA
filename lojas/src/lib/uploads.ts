import "server-only";
import { randomBytes } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, readdir, stat, writeFile, unlink } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as StreamWeb } from "node:stream/web";
import path from "node:path";
import { ErroNegocio } from "./erros";

export const PASTA_UPLOADS = path.resolve(process.env.UPLOAD_DIR ?? "./uploads");

// sem SVG: pode carregar script
export const TIPOS_IMAGEM: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

function assinaturaConfere(bytes: Buffer, tipo: string): boolean {
  const hex = bytes.subarray(0, 12).toString("hex");
  if (tipo === "image/jpeg") return hex.startsWith("ffd8ff");
  if (tipo === "image/png") return hex.startsWith("89504e47");
  if (tipo === "image/gif") return hex.startsWith("47494638");
  if (tipo === "image/webp") return hex.startsWith("52494646") && bytes.subarray(8, 12).toString() === "WEBP";
  return false;
}

export const LIMITE_FOTO_BYTES = 8 * 1024 * 1024;

/** descobre o tipo da imagem pelos primeiros bytes (null se não for JPG, PNG, WEBP ou GIF) */
export function tipoPelaAssinatura(bytes: Buffer): string | null {
  return Object.keys(TIPOS_IMAGEM).find((t) => assinaturaConfere(bytes, t)) ?? null;
}

/** guarda a foto e devolve a URL pública (/uploads/...) */
export async function salvarImagem(arquivo: File): Promise<string> {
  if (!TIPOS_IMAGEM[arquivo.type]) throw new ErroNegocio("Envie fotos em JPG, PNG, WEBP ou GIF.");
  if (arquivo.size > LIMITE_FOTO_BYTES) throw new ErroNegocio("Cada foto pode ter no máximo 8 MB.");
  return salvarImagemBytes(Buffer.from(await arquivo.arrayBuffer()), arquivo.type);
}

/** mesma gravação do painel, a partir dos bytes (foto enviada pela Kira) */
export async function salvarImagemBytes(bytes: Buffer, tipo: string, prefixo = ""): Promise<string> {
  const ext = TIPOS_IMAGEM[tipo];
  if (!ext) throw new ErroNegocio("Envie fotos em JPG, PNG, WEBP ou GIF.");
  if (bytes.length === 0) throw new ErroNegocio("A foto veio vazia.");
  if (bytes.length > LIMITE_FOTO_BYTES) throw new ErroNegocio("Cada foto pode ter no máximo 8 MB.");
  if (!assinaturaConfere(bytes, tipo)) throw new ErroNegocio("O arquivo não parece ser uma imagem válida.");
  await mkdir(PASTA_UPLOADS, { recursive: true });
  const nome = `${prefixo}${Date.now().toString(36)}-${randomBytes(6).toString("hex")}.${ext}`;
  await writeFile(path.join(PASTA_UPLOADS, nome), bytes);
  return `/uploads/${nome}`;
}

// vídeos da vitrine: MP4 (e MOV do iPhone, que é o mesmo formato por dentro) ou WEBM
export const TIPOS_VIDEO: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm" };
export const LIMITE_VIDEO_BYTES = 60 * 1024 * 1024;

/** descobre o tipo do vídeo pelos primeiros bytes (null se não for MP4/MOV ou WEBM) */
export function tipoVideoPelaAssinatura(bytes: Buffer): string | null {
  if (bytes.length >= 8 && bytes.subarray(4, 8).toString("latin1") === "ftyp") return "video/mp4";
  if (bytes.subarray(0, 4).toString("hex") === "1a45dfa3") return "video/webm";
  return null;
}

/** guarda o vídeo (sem carregar tudo na memória) e devolve a URL pública (/uploads/...) */
export async function salvarVideo(arquivo: File): Promise<string> {
  if (!arquivo.size) throw new ErroNegocio("Escolha um vídeo.");
  if (arquivo.size > LIMITE_VIDEO_BYTES) throw new ErroNegocio("O vídeo pode ter no máximo 60 MB. Use um vídeo mais curto (até 30 segundos fica ótimo).");
  const tipo = tipoVideoPelaAssinatura(Buffer.from(await arquivo.slice(0, 16).arrayBuffer()));
  if (!tipo) throw new ErroNegocio("Envie o vídeo em MP4, MOV (iPhone) ou WEBM.");
  await mkdir(PASTA_UPLOADS, { recursive: true });
  const nome = `${Date.now().toString(36)}-${randomBytes(6).toString("hex")}.${TIPOS_VIDEO[tipo]}`;
  const destino = path.join(PASTA_UPLOADS, nome);
  try {
    await pipeline(Readable.fromWeb(arquivo.stream() as unknown as StreamWeb), createWriteStream(destino));
  } catch (e) {
    await unlink(destino).catch(() => {});
    throw e;
  }
  return `/uploads/${nome}`;
}

export async function apagarImagem(url: string) {
  const nome = path.basename(url);
  if (!url.startsWith("/uploads/") || !/^[\w.-]+$/.test(nome)) return;
  await unlink(path.join(PASTA_UPLOADS, nome)).catch(() => {});
}

/**
 * Foto de passagem (ex.: o post que a Kira manda ao Instagram, que baixa a foto por um link público).
 * Fica 2 dias em /uploads/tmp-... e é apagada na próxima foto de passagem que chegar depois disso.
 */
export async function salvarFotoDePassagem(bytes: Buffer, tipo: string, horas = 48): Promise<string> {
  const url = await salvarImagemBytes(bytes, tipo, "tmp-");
  const limite = Date.now() - horas * 3600_000;
  for (const nome of await readdir(PASTA_UPLOADS).catch(() => [] as string[])) {
    if (!nome.startsWith("tmp-") || `/uploads/${nome}` === url) continue;
    const info = await stat(path.join(PASTA_UPLOADS, nome)).catch(() => null);
    if (info && info.mtimeMs < limite) await unlink(path.join(PASTA_UPLOADS, nome)).catch(() => {});
  }
  return url;
}
