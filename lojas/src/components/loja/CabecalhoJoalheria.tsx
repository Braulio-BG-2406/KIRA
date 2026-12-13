import Link from "next/link";
import type { Categoria } from "./tipos";
import { IconeCarrinho } from "./IconeCarrinho";
import { MenuJoalheria } from "./MenuJoalheria";
import { BotaoIcone } from "./BotaoIcone";
import { varsDosIcones, type Icones } from "@/lib/icones";

type Props = {
  slug: string;
  base: string;
  nome: string;
  logo: string | null;
  categorias: Categoria[];
  menu: { nome: string; href: string }[];
  paginas: { nome: string; href: string }[];
  whatsapp: string | null;
  instagram: string | null;
  palavra?: string;
  todas?: string;
  icones: Icones;
};

/** cabeçalho escuro: logo à esquerda, menu no meio, busca, conta e sacola à direita */
export function CabecalhoJoalheria({ slug, base, nome, logo, categorias, menu, paginas, whatsapp, instagram, palavra, todas, icones }: Props) {
  const link = "text-[14px] text-[#f3efe6]/90 transition hover:text-[#c5a978]";
  return (
    <header className="sticky top-0 z-30 border-b border-[#f3efe6]/8 bg-[#0b0b0c]/92 text-[#f3efe6] backdrop-blur-md">
      <div className="mx-auto flex h-[68px] max-w-[1440px] items-center gap-6 px-5 sm:px-10">
        <Link href={base || "/"} aria-label={nome} className="shrink-0">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt={nome} className="h-[26px] w-auto sm:h-[30px]" />
          ) : (
            <span className="font-titulo text-2xl tracking-[0.12em]">{nome}</span>
          )}
        </Link>
        <nav className="mx-auto hidden items-center gap-8 lg:flex" aria-label="Principal">
          {menu.slice(0, 1).map((m) => (
            <Link key={m.href} href={`${base}${m.href}`} className={link}>
              {m.nome}
            </Link>
          ))}
          <Link href={`${base}/catalogo`} className={link}>
            Coleções
          </Link>
          {menu.slice(1).map((m) => (
            <Link key={m.href} href={`${base}${m.href}`} className={link}>
              {m.nome}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-4 lg:ml-0">
          <Link href={`${base}/busca`} className={`${link} group flex items-center gap-2`} aria-label="Buscar">
            <BotaoIcone chave="busca" imagem={icones.imagens.busca} tamanho="p" />
            <span className="hidden sm:inline">Buscar</span>
          </Link>
          <Link href={`${base}/conta`} className={`${link} group flex`} aria-label="Minha conta" title="Minha conta">
            <BotaoIcone chave="conta" imagem={icones.imagens.conta} tamanho="p" />
          </Link>
          <IconeCarrinho slug={slug} base={base} imagem={icones.imagens.sacola} botao />
          <MenuJoalheria imagemBotao={icones.imagens.menu} marcas={icones.marcas} imagens={{ whatsapp: icones.imagens.whatsapp, instagram: icones.imagens.instagram }} estilo={varsDosIcones(icones)} base={base} nome={nome} logo={logo} categorias={categorias} menu={menu} paginas={paginas} whatsapp={whatsapp} instagram={instagram} palavra={palavra} todas={todas} />
        </div>
      </div>
    </header>
  );
}
