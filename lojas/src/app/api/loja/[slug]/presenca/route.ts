import { buscarLoja } from "@/lib/lojas";
import { dentroDoLimite, ipDe } from "@/lib/limite";
import { registrarPresenca } from "@/lib/presenca";

/** aviso de "estou com o site aberto"; devolve quantas pessoas estão vendo agora */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!dentroDoLimite(`presenca:${ipDe(req)}`, 120, 60_000)) return Response.json({ erro: "muitas chamadas" }, { status: 429 });
  let corpo: { v?: unknown; p?: unknown };
  try {
    corpo = await req.json();
  } catch {
    return Response.json({ erro: "JSON inválido" }, { status: 400 });
  }
  const visitante = typeof corpo.v === "string" && /^[a-z0-9]{16,40}$/.test(corpo.v) ? corpo.v : null;
  const produto = typeof corpo.p === "string" && /^[a-z0-9-]{1,120}$/.test(corpo.p) ? corpo.p : null;
  if (!visitante) return Response.json({ erro: "visitante inválido" }, { status: 400 });
  if (!(await buscarLoja(slug))) return Response.json({ erro: "loja não existe" }, { status: 404 });
  return Response.json(registrarPresenca(slug, visitante, produto), { headers: { "Cache-Control": "no-store" } });
}
