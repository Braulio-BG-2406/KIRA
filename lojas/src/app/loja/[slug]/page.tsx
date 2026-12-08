import Link from "next/link";
import { notFound } from "next/navigation";
import { baseDaLoja, buscarLoja } from "@/lib/lojas";
import { categoriasDaLoja, listarVitrine, type Ordem } from "@/lib/catalogo";
import { GradeProdutos } from "@/components/loja/CartaoProduto";
import { InicioRelojoaria } from "@/components/loja/InicioRelojoaria";
import { InicioJoalheria } from "@/components/loja/InicioJoalheria";
import { visualDaLoja } from "@/lib/visual";
import { visualComFotos } from "@/lib/vitrine-fotos";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { videosVitrine } from "@/db/schema";
import { avaliacoesPublicas } from "@/lib/avaliacoes";
import { instagramDaLoja } from "@/lib/instagram-site";
import { formatarReais } from "@/lib/dinheiro";
import { campanhaAtiva } from "@/lib/campanha";
import type { VideoDaVitrine } from "@/components/loja/VideosVitrine";

const ORDENS = ["novidades", "menor", "maior"];

export default async function VitrineInicio({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ordem?: string }> }) {
  const { slug } = await params;
  const loja = await buscarLoja(slug);
  if (!loja) notFound();
  const ordemPedida = (await searchParams).ordem;
  const ordem = ORDENS.includes(ordemPedida ?? "") ? (ordemPedida as Ordem) : undefined;
  const [base, cats, destaques, todos] = await Promise.all([
    baseDaLoja(slug),
    categoriasDaLoja(loja.id),
    listarVitrine({ lojaId: loja.id, destaque: true, limite: 8 }),
    listarVitrine({ lojaId: loja.id, limite: 48, ordem }),
  ]);

  if (loja.tema === "joalheria") {
    // o catálogo inteiro (centenas de peças) fica em /catalogo; aqui só capas, novidades e seleção
    const [tudo, listaVideos, avaliacoes, instagramPosts] = await Promise.all([
      listarVitrine({ lojaId: loja.id, limite: 5000 }),
      db.select().from(videosVitrine).where(and(eq(videosVitrine.lojaId, loja.id), eq(videosVitrine.ativo, true))).orderBy(asc(videosVitrine.ordem), asc(videosVitrine.id)).limit(12),
      avaliacoesPublicas(loja.id, 12),
      instagramDaLoja(loja.id, 8),
    ]);
    // o vídeo só leva ao produto se ele estiver à venda
    const videos: VideoDaVitrine[] = listaVideos.map((v) => {
      const p = tudo.find((x) => x.id === v.produtoId);
      return { id: v.id, url: v.url, titulo: v.titulo, produto: p ? { nome: p.nome, href: `${base}/produto/${p.slug}`, preco: formatarReais(p.precoMin) } : null };
    });
    const colecoes = cats
      .map((c) => {
        const daCategoria = tudo.filter((p) => p.categoriaId === c.id);
        return { ...c, total: daCategoria.length, capa: daCategoria.find((p) => p.imagens.length && p.estoqueTotal > 0)?.imagens[0] };
      })
      .filter((c) => c.total > 0);
    const recentes = (l: typeof tudo) => [...l].sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime());
    const disponiveis = tudo.filter((p) => p.estoqueTotal > 0);
    const comFoto = disponiveis.filter((p) => p.imagens.length);
    // peças com foto primeiro; sem foto só completam a vitrine
    const novidades = [...recentes(comFoto), ...recentes(disponiveis.filter((p) => !p.imagens.length))].slice(0, 8);
    const selecao = (destaques.filter((p) => p.imagens.length).length >= 4 ? destaques.filter((p) => p.imagens.length) : comFoto.filter((p) => !novidades.includes(p)).sort((a, b) => b.precoMin - a.precoMin))
      .slice(0, 10);
    // sem banner próprio, a abertura mostra o produto disponível mais valioso (com foto)
    const capa = [...comFoto].sort((a, b) => b.precoMin - a.precoMin)[0]?.imagens[0];
    const campanha = await campanhaAtiva(loja);
    // presentes: disponíveis com foto, do mais barato ao mais caro
    const presentes = campanha ? [...comFoto].sort((a, b) => a.precoMin - b.precoMin).slice(0, 10) : [];
    return (
      <InicioJoalheria
        loja={loja}
        base={base}
        visual={visualComFotos(visualDaLoja(slug), loja.vitrine)}
        categorias={colecoes}
        novidades={novidades}
        destaques={selecao}
        totalPecas={tudo.length}
        capa={capa}
        videos={videos}
        avaliacoes={avaliacoes}
        instagramPosts={instagramPosts}
        campanha={campanha}
        presentes={presentes}
      />
    );
  }

  if (loja.tema === "relojoaria") {
    // capa e quantidade de cada coleção, a partir dos produtos à venda
    const colecoes = cats
      .map((c) => {
        const daCategoria = todos.filter((p) => p.categoriaId === c.id);
        // capa: peça disponível com foto; sem nenhuma, qualquer uma com foto
        const capa = daCategoria.find((p) => p.imagens.length && p.estoqueTotal > 0) ?? daCategoria.find((p) => p.imagens.length);
        return { ...c, total: daCategoria.length, capa: capa?.imagens[0] };
      })
      .filter((c) => c.total > 0);
    return <InicioRelojoaria loja={loja} base={base} categorias={colecoes} destaques={destaques} todos={todos} ordem={ordem} />;
  }

  const gratis = loja.frete.entrega.ativo ? loja.frete.entrega.gratisAcimaCentavos : null;
  return (
    <>
      <section className="bg-marca text-white">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:py-20">
          <p className="text-xs uppercase tracking-[0.3em] text-destaque">{loja.nome}</p>
          <h1 className="mt-3 max-w-2xl font-titulo text-4xl leading-tight sm:text-5xl">{loja.slogan ?? loja.nome}</h1>
          {loja.sobre && <p className="mt-4 max-w-xl text-white/75">{loja.sobre}</p>}
          <a href="#produtos" className="mt-8 inline-block rounded-md bg-destaque px-6 py-3 text-sm font-medium text-white hover:brightness-110">
            Ver produtos
          </a>
        </div>
      </section>

      {gratis != null && (
        <p className="border-b border-stone-200 bg-stone-50 py-2 text-center text-xs text-stone-600">
          Frete grátis nas compras a partir de {(gratis / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
        </p>
      )}

      <div className="mx-auto max-w-6xl px-4">
        {cats.length > 0 && (
          <div className="mt-10 flex flex-wrap gap-2">
            {cats.map((c) => (
              <Link key={c.id} href={`${base}/categoria/${c.slug}`} className="rounded-full border border-stone-300 px-4 py-1.5 text-sm hover:border-marca hover:text-marca">
                {c.nome}
              </Link>
            ))}
          </div>
        )}

        {destaques.length > 0 && (
          <section className="mt-12">
            <h2 className="mb-6 font-titulo text-3xl text-marca">Destaques</h2>
            <GradeProdutos produtos={destaques} base={base} condicoes={loja} />
          </section>
        )}

        <section id="produtos" className="mt-16 scroll-mt-28">
          <h2 className="mb-6 font-titulo text-3xl text-marca">Todos os produtos</h2>
          <GradeProdutos produtos={todos} base={base} condicoes={loja} />
        </section>
      </div>
    </>
  );
}
