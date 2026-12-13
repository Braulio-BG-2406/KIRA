// Selos do rodapé: site seguro e formas de pagamento (desenhos ilustrativos das bandeiras).

import { BotaoIcone } from "./BotaoIcone";

type Mono = boolean;

/** moldura do cartão: colorida (como a bandeira) ou nas cores dos ícones escolhidas no painel */
function Cartao({ titulo, children, fundo = "#fff", mono }: { titulo: string; children: React.ReactNode; fundo?: string; mono: Mono }) {
  return (
    <svg viewBox="0 0 48 30" width="48" height="30" role="img" aria-label={titulo} className="shrink-0">
      <title>{titulo}</title>
      <rect x="0.5" y="0.5" width="47" height="29" rx="4" fill={mono ? "var(--ic-fundo,#161616)" : fundo} stroke={mono ? "var(--ic-borda,#4a4130)" : "#3a3a37"} />
      {children}
    </svg>
  );
}

const fonte = { fontFamily: "Arial, Helvetica, sans-serif", fontWeight: 700 } as const;
const IC = "var(--ic-cor,#c5a978)";

/** desenhos ilustrativos das bandeiras; mono = tudo na cor dos ícones */
export function bandeiras(mono: Mono) {
  const c = (cor: string) => (mono ? IC : cor);
  return {
    visa: (
      <Cartao titulo="Visa" key="visa" mono={mono}>
        <text x="24" y="20" textAnchor="middle" fontSize="13" fontStyle="italic" fill={c("#1a1f71")} style={fonte}>
          VISA
        </text>
      </Cartao>
    ),
    mastercard: (
      <Cartao titulo="Mastercard" key="mastercard" mono={mono}>
        {mono ? (
          <>
            <circle cx="19.5" cy="15" r="8" fill="none" stroke={IC} strokeWidth="1.4" />
            <circle cx="28.5" cy="15" r="8" fill="none" stroke={IC} strokeWidth="1.4" />
          </>
        ) : (
          <>
            <circle cx="19.5" cy="15" r="8" fill="#eb001b" />
            <circle cx="28.5" cy="15" r="8" fill="#f79e1b" />
            <path d="M24 8.4a8 8 0 0 1 0 13.2 8 8 0 0 1 0-13.2Z" fill="#ff5f00" />
          </>
        )}
      </Cartao>
    ),
    elo: (
      <Cartao titulo="Elo" fundo="#111" key="elo" mono={mono}>
        <circle cx="13" cy="15" r="2.6" fill={c("#ffcb05")} />
        <text x="28" y="20" textAnchor="middle" fontSize="14" fill={c("#fff")} style={fonte}>
          elo
        </text>
      </Cartao>
    ),
    amex: (
      <Cartao titulo="American Express" fundo="#2e77bc" key="amex" mono={mono}>
        <text x="24" y="19" textAnchor="middle" fontSize="10" fill={c("#fff")} style={fonte}>
          AMEX
        </text>
      </Cartao>
    ),
    hipercard: (
      <Cartao titulo="Hipercard" fundo="#b3131b" key="hipercard" mono={mono}>
        <text x="24" y="18.5" textAnchor="middle" fontSize="7.5" fill={c("#fff")} style={fonte}>
          Hipercard
        </text>
      </Cartao>
    ),
    pix: (
      <Cartao titulo="Pix" key="pix" mono={mono}>
        <path d="M13 9.5l5.5 5.5-5.5 5.5L7.5 15Z" fill={c("#32bcad")} />
        <text x="30" y="19.5" textAnchor="middle" fontSize="12" fill={c("#32bcad")} style={fonte}>
          pix
        </text>
      </Cartao>
    ),
    boleto: (
      <Cartao titulo="Boleto" key="boleto" mono={mono}>
        <path d="M10 8v12M12.5 8v12M14 8v12M17 8v12M19 8v12M22.5 8v12M24 8v12M27 8v12M29.5 8v12M31 8v12M34 8v12M36.5 8v12M38 8v12" stroke={c("#222")} strokeWidth="1.1" />
        <text x="24" y="26.5" textAnchor="middle" fontSize="4.5" fill={c("#222")} style={fonte}>
          BOLETO
        </text>
      </Cartao>
    ),
  };
}

/** cadeado + "site seguro" */
export function SeloSiteSeguro({ imagem }: { imagem?: string }) {
  return (
    <div className="inline-flex items-center gap-3 rounded-md border border-[var(--ic-borda,#4a4130)] px-4 py-3">
      <BotaoIcone chave="seguro" imagem={imagem} tamanho="m" />
      <span className="leading-tight">
        <span className="block text-[13px] font-semibold uppercase tracking-[0.14em] text-[#f3efe6]">Site seguro</span>
        <span className="block text-[12px] text-[#c2bdb4]">Certificado SSL · dados protegidos</span>
      </span>
    </div>
  );
}

/** bandeiras aceitas: com Mercado Pago, cartões e boleto; Pix quando houver chave ou Mercado Pago */
export function FormasDePagamento({ cartao, pix, coloridos = true }: { cartao: boolean; pix: boolean; coloridos?: boolean }) {
  const BANDEIRAS = bandeiras(!coloridos);
  const lista = [
    ...(cartao ? [BANDEIRAS.visa, BANDEIRAS.mastercard, BANDEIRAS.elo, BANDEIRAS.amex, BANDEIRAS.hipercard] : []),
    ...(pix ? [BANDEIRAS.pix] : []),
    ...(cartao ? [BANDEIRAS.boleto] : []),
  ];
  if (!lista.length) return null;
  return <div className="flex flex-wrap gap-2">{lista}</div>;
}
