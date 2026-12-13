"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Categoria } from "./tipos";
import { BotaoIcone } from "./BotaoIcone";

type Props = {
  base: string;
  nome: string;
  logo: string | null;
  categorias: Categoria[];
  menu: { nome: string; href: string }[];
  paginas: { nome: string; href: string }[];
  whatsapp: string | null;
  instagram: string | null;
  /** "peças" ou "modelos" */
  palavra?: string;
  /** "Todas as peças" ou "Todos os modelos" */
  todas?: string;
  /** imagem própria do botão do menu (painel) */
  imagemBotao?: string;
  marcas?: boolean;
  imagens?: { whatsapp?: string; instagram?: string };
  /** cores dos ícones (o menu abre fora da vitrine, então leva as variáveis junto) */
  estilo?: Record<string, string>;
};

/** menu em tela cheia (no celular é o único menu; no computador mostra todas as coleções e páginas) */
export function MenuJoalheria({ base, nome, logo, categorias, menu, paginas, whatsapp, instagram, palavra = "peças", todas = "Todas as peças", imagemBotao, marcas = false, imagens = {}, estilo }: Props) {
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    document.body.style.overflow = aberto ? "hidden" : "";
    const fechar = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    window.addEventListener("keydown", fechar);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", fechar);
    };
  }, [aberto]);

  const fechar = () => setAberto(false);
  const pequeno = "block py-1.5 text-[15px] text-[#c2bdb4] transition hover:text-[#f3efe6]";

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="group inline-flex"
        aria-expanded={aberto}
        aria-label="Abrir menu"
      >
        <BotaoIcone chave="menu" imagem={imagemBotao} tamanho="p" />
      </button>
      {aberto &&
        createPortal(
          <div data-tema="joalheria" style={estilo as React.CSSProperties} className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true" aria-label="Menu">
            <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between px-5 sm:px-10">
              <Link href={base || "/"} onClick={fechar} aria-label={nome}>
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logo} alt={nome} className="h-[26px] w-auto sm:h-[30px]" />
                ) : (
                  <span className="font-titulo text-2xl tracking-[0.12em]">{nome}</span>
                )}
              </Link>
              <button type="button" onClick={fechar} className="flex h-10 items-center gap-3 text-[14px] text-[#f3efe6]" aria-label="Fechar menu">
                Fechar
                <span className="relative h-4 w-5" aria-hidden>
                  <span className="absolute top-1/2 h-px w-5 rotate-45 bg-current" />
                  <span className="absolute top-1/2 h-px w-5 -rotate-45 bg-current" />
                </span>
              </button>
            </div>
            <nav className="mx-auto grid max-w-[1440px] gap-12 px-5 pb-16 pt-6 sm:px-10 md:grid-cols-[2fr_1fr] md:pt-14">
              <div>
                <form action={`${base}/busca`} className="mb-10 max-w-md">
                  <input name="q" type="search" placeholder={`Buscar ${palavra}`} className="campo py-3" aria-label={`Buscar ${palavra}`} />
                </form>
                <p className="sobrelinha-j mb-5">Coleções</p>
                <ul className="grid gap-x-10 gap-y-2 sm:grid-cols-2">
                  <li>
                    <Link href={`${base}/catalogo`} onClick={fechar} className="font-titulo text-4xl text-[#f3efe6] transition hover:text-[#c5a978]">
                      {todas}
                    </Link>
                  </li>
                  {categorias.map((c) => (
                    <li key={c.id}>
                      <Link href={`${base}/categoria/${c.slug}`} onClick={fechar} className="font-titulo text-4xl text-[#f3efe6] transition hover:text-[#c5a978]">
                        {c.nome}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-8 md:border-l md:border-[#30302d] md:pl-12">
                <div>
                  <p className="sobrelinha-j mb-4">Loja</p>
                  {menu.map((m) => (
                    <Link key={m.href} href={`${base}${m.href}`} onClick={fechar} className={pequeno}>
                      {m.nome}
                    </Link>
                  ))}
                  <Link href={`${base}/conta`} onClick={fechar} className={pequeno}>
                    Minha conta
                  </Link>
                  <Link href={`${base}/carrinho`} onClick={fechar} className={pequeno}>
                    Sacola
                  </Link>
                  <Link href={`${base}/pedido`} onClick={fechar} className={pequeno}>
                    Acompanhar pedido
                  </Link>
                </div>
                {paginas.length > 0 && (
                  <div>
                    <p className="sobrelinha-j mb-4">Ajuda</p>
                    {paginas.map((p) => (
                      <Link key={p.href} href={`${base}${p.href}`} onClick={fechar} className={pequeno}>
                        {p.nome}
                      </Link>
                    ))}
                  </div>
                )}
                <div>
                  <p className="sobrelinha-j mb-4">Atendimento</p>
                  {whatsapp && (
                    <a href={whatsapp} target="_blank" rel="noopener" className={`${pequeno} group flex items-center gap-3`}>
                      <BotaoIcone chave="whatsapp" imagem={imagens.whatsapp} marcas={marcas} tamanho="p" />
                      WhatsApp
                    </a>
                  )}
                  {instagram && (
                    <a href={`https://instagram.com/${instagram}`} target="_blank" rel="noopener" className={`${pequeno} group flex items-center gap-3`}>
                      <BotaoIcone chave="instagram" imagem={imagens.instagram} marcas={marcas} tamanho="p" />
                      Instagram
                    </a>
                  )}
                </div>
              </div>
            </nav>
          </div>,
          document.body,
        )}
    </>
  );
}
