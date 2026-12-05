import type { InstagramNoSite as Dados } from "@/lib/instagram-site";

const compacto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const n = (v: number) => compacto.format(v);

function Icone({ d, cheio = false }: { d: string; cheio?: boolean }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill={cheio ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

const PLAY = "M8 5v14l11-7z";
const CORACAO = "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z";
const OLHO = "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z";
const BALAO = "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z";

/** últimos posts e Reels do Instagram, com os números de cada um (atualizados a cada hora pelo n8n) */
export function InstagramNoSite({ dados }: { dados: NonNullable<Dados> }) {
  const perfil = `https://instagram.com/${dados.usuario}`;
  return (
    <section id="instagram" className="mx-auto max-w-[1440px] scroll-mt-24 px-5 pt-24 sm:px-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="sobrelinha-j">Siga no Instagram</p>
          <a href={perfil} target="_blank" rel="noopener" className="mt-1 block font-titulo text-4xl text-[#f3efe6] transition hover:text-[#c5a978] sm:text-5xl">
            @{dados.usuario}
          </a>
        </div>
        <div className="flex items-center gap-5">
          {dados.seguidores != null && dados.seguidores > 0 && (
            <p className="text-right">
              <span className="block font-titulo text-3xl text-[#f3efe6]">{n(dados.seguidores)}</span>
              <span className="text-[12px] uppercase tracking-[0.18em] text-[#8a857c]">seguidores</span>
            </p>
          )}
          <a href={perfil} target="_blank" rel="noopener" className="botao-ouro">
            Seguir <span aria-hidden>→</span>
          </a>
        </div>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {dados.posts.map((p) => {
          const reels = p.tipo === "reels" || p.tipo === "video";
          return (
            <li key={p.id}>
              <a
                href={p.link}
                target="_blank"
                rel="noopener"
                className="painel-j group relative block aspect-[4/5] overflow-hidden"
                aria-label={`${reels ? "Reels" : "Post"} no Instagram${p.legenda ? `: ${p.legenda.slice(0, 80)}` : ""}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.imagem} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]" />
                {reels && (
                  <span className="absolute right-3 top-3 rounded-full bg-[#0b0b0c]/70 p-1.5 text-[#f3efe6]">
                    <Icone d={PLAY} cheio />
                  </span>
                )}
                <div className="absolute inset-x-0 bottom-0 flex flex-wrap gap-x-3 gap-y-1 bg-gradient-to-t from-[#0b0b0c]/90 to-transparent px-3 pb-3 pt-10 text-[12px] text-[#f3efe6]">
                  {p.visualizacoes != null && p.visualizacoes > 0 && (
                    <span className="flex items-center gap-1" title="visualizações">
                      <Icone d={reels ? PLAY : OLHO} cheio={reels} /> {n(p.visualizacoes)}
                    </span>
                  )}
                  {p.curtidas != null && p.curtidas > 0 && (
                    <span className="flex items-center gap-1" title="curtidas">
                      <Icone d={CORACAO} /> {n(p.curtidas)}
                    </span>
                  )}
                  {p.comentarios != null && p.comentarios > 0 && (
                    <span className="flex items-center gap-1" title="comentários">
                      <Icone d={BALAO} /> {n(p.comentarios)}
                    </span>
                  )}
                </div>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
