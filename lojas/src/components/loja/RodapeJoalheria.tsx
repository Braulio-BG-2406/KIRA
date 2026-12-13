import Link from "next/link";
import { BotaoCookies } from "./Rastreamento";
import type { Categoria } from "./tipos";
import { FormasDePagamento, SeloSiteSeguro } from "./SelosConfianca";
import { BotaoIcone } from "./BotaoIcone";
import type { Icones } from "@/lib/icones";

type Props = {
  nome: string;
  slogan: string | null;
  logo: string | null;
  base: string;
  categorias: Categoria[];
  institucional: { nome: string; href: string }[];
  ajuda: { nome: string; href: string }[];
  whatsapp: string | null;
  instagram: string | null;
  email: string | null;
  /** razão social, CNPJ e endereço numa linha (obrigatório por lei) */
  empresa?: string;
  /** Mercado Pago ligado: aceita cartão de crédito e boleto */
  cartao: boolean;
  pix: boolean;
  parcelas: number;
  avaliacoes?: { total: number; media: number };
  icones?: Icones;
};

/** rodapé escuro: logo, coleções, atendimento, páginas institucionais, pagamento e dados da empresa */
export function RodapeJoalheria({ nome, slogan, logo, base, categorias, institucional, ajuda, whatsapp, instagram, email, empresa, cartao, pix, parcelas, avaliacoes, icones }: Props) {
  const titulo = "sobrelinha-j mb-4";
  const link = "block py-1 text-[14px] text-[#c2bdb4] transition hover:text-[#f3efe6]";
  return (
    <footer id="rodape" className="mt-24 border-t border-[#f3efe6]/8 bg-[#0b0b0c] text-[#f3efe6]">
      <div className="mx-auto max-w-[1440px] px-5 pb-10 pt-16 sm:px-10">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]">
          <div>
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt={nome} className="h-16 w-auto" />
            ) : (
              <p className="font-titulo text-3xl">{nome}</p>
            )}
            {slogan && <p className="mt-5 max-w-xs text-[14px] leading-relaxed text-[#c2bdb4]">{slogan}</p>}
          </div>
          <div>
            <p className={titulo}>Loja</p>
            <Link href={`${base}/catalogo`} className={link}>
              Catálogo
            </Link>
            {categorias.slice(0, 5).map((c) => (
              <Link key={c.id} href={`${base}/categoria/${c.slug}`} className={link}>
                {c.nome}
              </Link>
            ))}
            <Link href={`${base}/pedido`} className={link}>
              Acompanhar pedido
            </Link>
            <Link href={`${base}/conta`} className={link}>
              Minha conta
            </Link>
          </div>
          <div>
            <p className={titulo}>Atendimento</p>
            {whatsapp && (
              <a href={whatsapp} target="_blank" rel="noopener" className={`${link} group flex items-center gap-3`}>
                <BotaoIcone chave="whatsapp" imagem={icones?.imagens.whatsapp} marcas={icones?.marcas} tamanho="p" />
                WhatsApp
              </a>
            )}
            {instagram && (
              <a href={`https://instagram.com/${instagram}`} target="_blank" rel="noopener" className={`${link} group flex items-center gap-3`}>
                <BotaoIcone chave="instagram" imagem={icones?.imagens.instagram} marcas={icones?.marcas} tamanho="p" />
                Instagram
              </a>
            )}
            {email && (
              <a href={`mailto:${email}`} className={`${link} break-all`}>
                {email}
              </a>
            )}
          </div>
          {institucional.length > 0 && (
            <div>
              <p className={titulo}>Institucional</p>
              {institucional.map((p) => (
                <Link key={p.href} href={`${base}${p.href}`} className={link}>
                  {p.nome}
                </Link>
              ))}
            </div>
          )}
          {ajuda.length > 0 && (
            <div>
              <p className={titulo}>Ajuda</p>
              {ajuda.map((p) => (
                <Link key={p.href} href={`${base}${p.href}`} className={link}>
                  {p.nome}
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="mt-12 grid gap-8 border-t border-[#30302d] pt-8 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <p className={titulo}>Formas de pagamento</p>
            <FormasDePagamento cartao={cartao} pix={pix} coloridos={icones?.cartoesColoridos ?? true} />
            {cartao ? (
              <>
                <p className="mt-3 text-[14px] text-[#c2bdb4]">
                  Aceitamos todos os principais cartões de crédito{parcelas > 1 ? `, em até ${parcelas}x sem juros` : ""}, Pix e boleto.
                </p>
                <p className="mt-1 text-[13px] text-[#8a857c]">Pagamento processado pelo Mercado Pago. Os dados do seu cartão não ficam na loja.</p>
              </>
            ) : (
              <p className="mt-3 text-[14px] text-[#c2bdb4]">{pix ? "Pix com confirmação rápida." : "Combine o pagamento pelo WhatsApp."}</p>
            )}
          </div>
          <div className="lg:text-right">
            <p className={titulo}>Compra segura</p>
            <SeloSiteSeguro imagem={icones?.imagens.seguro} />
            <p className="mt-3 text-[13px] text-[#8a857c]">Conexão criptografada (HTTPS) · Troca em até 7 dias · Garantia de 90 dias</p>
            {avaliacoes && avaliacoes.total > 0 && (
              <p className="mt-2 text-[13px] text-[#c2bdb4]">
                <span className="text-[#c5a978]">★</span> {avaliacoes.media.toLocaleString("pt-BR")} de 5 · {avaliacoes.total} {avaliacoes.total === 1 ? "avaliação" : "avaliações"} de clientes
              </p>
            )}
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#30302d] pt-6 text-[12px] text-[#8a857c]">
          <p>
            {empresa || nome}
            {email ? ` · ${email}` : ""} · © {new Date().getFullYear()} · <BotaoCookies />
          </p>
          <a href="#" className="flex items-center gap-2 text-[#c2bdb4] hover:text-[#f3efe6]">
            Voltar ao topo <span aria-hidden>↑</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
