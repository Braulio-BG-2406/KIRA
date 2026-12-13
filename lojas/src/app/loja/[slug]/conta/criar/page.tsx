import { notFound, redirect } from "next/navigation";
import { baseDaLoja, buscarLoja } from "@/lib/lojas";
import { contaAtual } from "@/lib/conta-sessao";
import { paginasDaLoja } from "@/lib/paginas";
import { FormCriarConta } from "@/components/loja/conta/FormsAcesso";
import { destinoDepoisDoLogin } from "../destino";

export const metadata = { title: "Criar conta", robots: { index: false } };

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ voltar?: string }> };

export default async function PaginaCriarConta({ params, searchParams }: Props) {
  const { slug } = await params;
  const loja = await buscarLoja(slug);
  if (!loja) notFound();
  const base = await baseDaLoja(slug);
  const { destino, voltar } = destinoDepoisDoLogin(base, (await searchParams).voltar);
  if (await contaAtual(loja)) redirect(destino);
  const privacidade = paginasDaLoja(slug).some((p) => p.slug === "privacidade") ? `${base}/privacidade` : null;
  return (
    <div className="mx-auto max-w-lg px-4 py-14">
      <h1 className="font-titulo text-4xl text-marca">Criar conta</h1>
      <p className="mb-8 mt-2 text-sm text-stone-600">Cadastre-se uma vez: nas próximas compras seus dados e endereços já vêm preenchidos.</p>
      <FormCriarConta slug={slug} base={base} destino={destino} voltar={voltar} privacidade={privacidade} />
    </div>
  );
}
