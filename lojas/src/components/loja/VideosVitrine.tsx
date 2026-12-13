"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

export type VideoDaVitrine = { id: number; url: string; titulo: string | null; produto: { nome: string; href: string; preco: string } | null };

/** toca só quando aparece na tela (economiza a internet do celular) */
function Video({ url, titulo }: { url: string; titulo: string | null }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) v.play().catch(() => {});
        else v.pause();
      },
      { threshold: 0.4 },
    );
    obs.observe(v);
    return () => obs.disconnect();
  }, []);
  return (
    <video
      ref={ref}
      src={`${url}#t=0.1`}
      muted
      loop
      playsInline
      preload="metadata"
      aria-label={titulo ?? "Vídeo de um modelo da loja"}
      className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-[1.02]"
    />
  );
}

/** vídeos em pé (como o Reels) mostrando os modelos; cada um pode levar para o produto */
export function VideosVitrine({ videos, instagram }: { videos: VideoDaVitrine[]; instagram: string | null }) {
  if (!videos.length) return null;
  return (
    <section id="videos" className="mx-auto max-w-[1440px] scroll-mt-24 px-5 pt-20 sm:px-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="sobrelinha-j">Em movimento</p>
          <h2 className="mt-1 font-titulo text-4xl text-[#f3efe6] sm:text-5xl">Veja no pulso</h2>
        </div>
        {instagram && (
          <a href={`https://instagram.com/${instagram}`} target="_blank" rel="noopener" className="text-[14px] text-[#c2bdb4] hover:text-[#f3efe6]">
            Mais vídeos no Instagram <span aria-hidden>→</span>
          </a>
        )}
      </div>
      <ul className="sem-barra -mx-5 flex snap-x gap-4 overflow-x-auto px-5 sm:-mx-10 sm:px-10">
        {videos.map((v) => {
          const conteudo = (
            <>
              <div className="painel-j relative aspect-[9/16] overflow-hidden">
                <Video url={v.url} titulo={v.titulo ?? v.produto?.nome ?? null} />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0b0b0c]/90 to-transparent px-4 pb-4 pt-16">
                  {(v.titulo || v.produto) && <p className="text-[14px] text-[#f3efe6]">{v.titulo ?? v.produto?.nome}</p>}
                  {v.produto && (
                    <p className="mt-0.5 text-[13px] text-[#c5a978]">
                      {v.produto.preco} <span aria-hidden>→</span>
                    </p>
                  )}
                </div>
              </div>
            </>
          );
          return (
            <li key={v.id} className="w-[62%] shrink-0 snap-start sm:w-[260px]">
              {v.produto ? (
                <Link href={v.produto.href} className="group block" aria-label={`Ver ${v.produto.nome}`}>
                  {conteudo}
                </Link>
              ) : (
                <div className="group">{conteudo}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
