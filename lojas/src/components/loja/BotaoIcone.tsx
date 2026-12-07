import type { ChaveIcone } from "@/db/schema";

// Desenhos padrão de cada botão (a loja pode trocar por uma imagem própria no painel).
const DESENHOS: Record<ChaveIcone, React.ReactNode> = {
  whatsapp: (
    <path
      fill="currentColor"
      stroke="none"
      d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.5-.3Z"
    />
  ),
  instagram: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  busca: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-4.2-4.2" />
    </>
  ),
  sacola: (
    <>
      <path d="M5.5 8h13l-1 12.5h-11L5.5 8Z" />
      <path d="M9 8a3 3 0 0 1 6 0" />
    </>
  ),
  conta: (
    <>
      <circle cx="12" cy="8.5" r="3.8" />
      <path d="M4.8 20a7.2 7.2 0 0 1 14.4 0" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  qualidade: <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3Zm-3 9 2 2 4-4" />,
  entrega: <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm10 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />,
  pagamento: <path d="M3 6h18v12H3zM3 10h18M7 15h3" />,
  troca: <path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v3h3" />,
  seguro: (
    <>
      <path d="M12 2.5l8 3.2v5.6c0 5-3.4 9.3-8 10.7-4.6-1.4-8-5.7-8-10.7V5.7l8-3.2Z" />
      <rect x="8.5" y="10.5" width="7" height="5.5" rx="1" />
      <path d="M10 10.5V9a2 2 0 0 1 4 0v1.5" />
    </>
  ),
};

const TAMANHOS = { p: "h-9 w-9", m: "h-11 w-11", g: "h-14 w-14" };
const DESENHO = { p: 17, m: 21, g: 26 };

/**
 * Botão redondo (ou quadrado) com imagem: cores das variáveis --ic-* (escolhidas no painel)
 * ou, com "marcas", nas cores do WhatsApp e do Instagram.
 */
export function BotaoIcone({ chave, imagem, tamanho = "m", marcas = false, className = "" }: { chave: ChaveIcone; imagem?: string; tamanho?: "p" | "m" | "g"; marcas?: boolean; className?: string }) {
  const marca = marcas && (chave === "whatsapp" || chave === "instagram");
  const cores = marca
    ? chave === "whatsapp"
      ? "border-transparent bg-[#25d366] text-white"
      : "border-transparent bg-[linear-gradient(45deg,#f9a825,#e91e63_50%,#7b1fa2)] text-white"
    : "border-[var(--ic-borda,#4a4130)] bg-[var(--ic-fundo,#161616)] text-[var(--ic-cor,#c5a978)]";
  return (
    <span
      data-icone={chave}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[var(--ic-raio,9999px)] border transition group-hover:brightness-125 ${TAMANHOS[tamanho]} ${cores} ${className}`}
      aria-hidden
    >
      {imagem ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imagem} alt="" className="h-full w-full object-cover" />
      ) : (
        <svg width={DESENHO[tamanho]} height={DESENHO[tamanho]} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          {DESENHOS[chave]}
        </svg>
      )}
    </span>
  );
}
