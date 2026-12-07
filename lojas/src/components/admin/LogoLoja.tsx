import { logoDoPainel } from "@/lib/visual";

/** logo da loja escolhida no painel (ou as iniciais, se a loja não tiver logo) */
export function LogoLoja({ loja, tamanho = 40, className = "" }: { loja: { slug: string; nome: string; logoUrl: string | null }; tamanho?: number; className?: string }) {
  const src = logoDoPainel(loja);
  const iniciais = loja.nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={`Logo ${loja.nome}`} width={tamanho} height={tamanho} className={`shrink-0 rounded-lg bg-stone-900 object-contain ${className}`} style={{ width: tamanho, height: tamanho }} />
  ) : (
    <span className={`flex shrink-0 items-center justify-center rounded-lg bg-stone-900 font-bold text-[#c9a54e] ${className}`} style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.36 }} aria-label={loja.nome}>
      {iniciais}
    </span>
  );
}
