import { buscarLoja } from "@/lib/lojas";
import { dentroDoLimite, ipDe } from "@/lib/limite";
import { ehCelular, ehRobo, origemDaVisita } from "@/lib/acessos-regras";
import { registrarVisita } from "@/lib/acessos";

/**
 * Conta uma página vista no site (para o relatório diário da Kira).
 * Corpo: { v: visitante (número aleatório do navegador), c: caminho, r: site anterior, u: utm_source }.
 * Não guarda IP, nome nem nada pessoal; robôs e o dono logado no painel não contam.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!dentroDoLimite(`visita:${ipDe(req)}`, 60, 60_000)) return new Response(null, { status: 429 });
  const ua = req.headers.get("user-agent");
  if (ehRobo(ua)) return new Response(null, { status: 204 });
  if (/(^|;\s*)sessao=/.test(req.headers.get("cookie") ?? "")) return new Response(null, { status: 204 });
  let corpo: { v?: unknown; c?: unknown; r?: unknown; u?: unknown };
  try {
    corpo = await req.json();
  } catch {
    return Response.json({ erro: "JSON inválido" }, { status: 400 });
  }
  const visitante = typeof corpo.v === "string" && /^[a-z0-9]{16,40}$/.test(corpo.v) ? corpo.v : null;
  const caminho = typeof corpo.c === "string" && corpo.c.startsWith("/") ? corpo.c.slice(0, 300) : null;
  if (!visitante || !caminho) return Response.json({ erro: "dados inválidos" }, { status: 400 });
  const ref = typeof corpo.r === "string" ? corpo.r.slice(0, 500) : null;
  const utm = typeof corpo.u === "string" ? corpo.u.slice(0, 60) : null;
  const loja = await buscarLoja(slug);
  if (!loja) return Response.json({ erro: "loja não existe" }, { status: 404 });
  const hostDaLoja = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(":")[0];
  await registrarVisita(loja.id, { visitante, caminho, origem: origemDaVisita({ utm, ref, ua, hostDaLoja }), celular: ehCelular(ua) });
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
