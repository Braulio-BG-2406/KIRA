import type { ResumoAvaliacoes } from "@/lib/avaliacoes";
import { ORIGEM_NO_SITE } from "@/lib/avaliacoes-rotulos";

function Estrelas({ nota, tamanho = 15 }: { nota: number; tamanho?: number }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${nota.toLocaleString("pt-BR")} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width={tamanho} height={tamanho} viewBox="0 0 24 24" aria-hidden fill={i <= Math.round(nota) ? "#c5a978" : "none"} stroke="#c5a978" strokeWidth="1.4">
          <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8L12 3.5Z" />
        </svg>
      ))}
    </span>
  );
}

const mes = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });

/** avaliações aprovadas no painel, no visual escuro (BG e Infinite); some quando não há nenhuma */
export function AvaliacoesClientes({ resumo, titulo = "O que dizem nossos clientes" }: { resumo: ResumoAvaliacoes; titulo?: string }) {
  if (resumo.total === 0) return null;
  return (
    <section id="avaliacoes" className="mx-auto max-w-[1440px] scroll-mt-24 px-5 pt-20 sm:px-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="sobrelinha-j">Avaliações</p>
          <h2 className="mt-1 font-titulo text-4xl text-[#f3efe6] sm:text-5xl">{titulo}</h2>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-titulo text-4xl text-[#f3efe6]">{resumo.media.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}</span>
          <span>
            <Estrelas nota={resumo.media} tamanho={17} />
            <span className="block text-[12px] text-[#8a857c]">
              {resumo.total} {resumo.total === 1 ? "avaliação" : "avaliações"}
            </span>
          </span>
        </div>
      </div>
      <ul className="sem-barra -mx-5 flex snap-x gap-4 overflow-x-auto px-5 sm:-mx-10 sm:px-10">
        {resumo.lista.map((a) => (
          <li key={a.id} className="painel-j flex w-[85%] shrink-0 snap-start flex-col p-6 sm:w-[360px]">
            <Estrelas nota={a.nota} />
            <p className="mt-4 flex-1 whitespace-pre-line text-[15px] leading-relaxed text-[#e6e1d7]">“{a.comentario}”</p>
            <p className="mt-5 text-[14px] text-[#f3efe6]">
              {a.nome}
              {a.cidade && <span className="text-[#8a857c]"> · {a.cidade}</span>}
            </p>
            <p className="mt-0.5 text-[12px] text-[#8a857c]">
              {ORIGEM_NO_SITE[a.origem]} · {mes.format(a.criadoEm)}
            </p>
            {a.resposta && (
              <p className="mt-4 border-l border-[#b89a67]/50 pl-3 text-[13px] leading-relaxed text-[#c2bdb4]">
                <span className="text-[#c5a978]">Resposta da loja:</span> {a.resposta}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
