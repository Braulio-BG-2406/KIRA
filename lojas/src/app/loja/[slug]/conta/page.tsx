import { notFound, redirect } from "next/navigation";
import { baseDaLoja, buscarLoja } from "@/lib/lojas";
import { contaAtual } from "@/lib/conta-sessao";
import { pedidosDaConta } from "@/lib/conta-cliente";
import { MinhaConta } from "@/components/loja/conta/MinhaConta";

export const metadata = { title: "Minha conta", robots: { index: false } };

export default async function PaginaMinhaConta({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const loja = await buscarLoja(slug);
  if (!loja) notFound();
  const base = await baseDaLoja(slug);
  const conta = await contaAtual(loja);
  if (!conta) redirect(`${base}/conta/entrar`);
  const pedidos = await pedidosDaConta(loja.id, conta.id);
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <MinhaConta
        slug={slug}
        base={base}
        conta={{ nome: conta.nome, email: conta.email, telefone: conta.telefone, documento: conta.documento, enderecos: conta.enderecos }}
        pedidos={pedidos.map((p) => ({ codigo: p.codigo, numero: p.numero, status: p.status, totalCentavos: p.totalCentavos, criadoEm: p.criadoEm.toISOString() }))}
      />
    </div>
  );
}
