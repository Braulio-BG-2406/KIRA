import { notFound, redirect } from "next/navigation";
import { baseDaLoja, buscarLoja } from "@/lib/lojas";
import { contaAtual } from "@/lib/conta-sessao";
import { FormEntrar } from "@/components/loja/conta/FormsAcesso";
import { destinoDepoisDoLogin } from "../destino";

export const metadata = { title: "Entrar", robots: { index: false } };

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ voltar?: string }> };

export default async function PaginaEntrar({ params, searchParams }: Props) {
  const { slug } = await params;
  const loja = await buscarLoja(slug);
  if (!loja) notFound();
  const base = await baseDaLoja(slug);
  const { destino, voltar } = destinoDepoisDoLogin(base, (await searchParams).voltar);
  if (await contaAtual(loja)) redirect(destino);
  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <h1 className="font-titulo text-4xl text-marca">Entrar</h1>
      <p className="mb-8 mt-2 text-sm text-stone-600">Entre para comprar com seus dados e endereços salvos e ver todos os seus pedidos.</p>
      <FormEntrar slug={slug} base={base} destino={destino} voltar={voltar} />
    </div>
  );
}
