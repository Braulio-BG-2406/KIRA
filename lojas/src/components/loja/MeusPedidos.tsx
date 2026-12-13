"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatarReais } from "@/lib/dinheiro";

// "Meus pedidos" sem cadastro: cada pedido feito neste aparelho fica guardado no navegador,
// e a página "Acompanhar pedido" mostra a lista. Nada sai do aparelho.

export type PedidoGuardado = { codigo: string; numero: number; totalCentavos: number; criadoEm: string };

const chave = (slug: string) => `pedidos:${slug}`;

export function lerPedidosGuardados(slug: string): PedidoGuardado[] {
  try {
    const lista = JSON.parse(localStorage.getItem(chave(slug)) ?? "[]");
    return Array.isArray(lista) ? lista.filter((p) => p && typeof p.codigo === "string") : [];
  } catch {
    return [];
  }
}

/** guarda o pedido aberto na lista do aparelho (o mais recente primeiro, até 20) */
export function GuardarPedido({ slug, pedido }: { slug: string; pedido: PedidoGuardado }) {
  const { codigo, numero, totalCentavos, criadoEm } = pedido;
  useEffect(() => {
    try {
      const outros = lerPedidosGuardados(slug).filter((p) => p.codigo !== codigo);
      localStorage.setItem(chave(slug), JSON.stringify([{ codigo, numero, totalCentavos, criadoEm }, ...outros].slice(0, 20)));
    } catch {}
  }, [slug, codigo, numero, totalCentavos, criadoEm]);
  return null;
}

/** lista dos pedidos feitos neste aparelho */
export function PedidosDoAparelho({ slug, base }: { slug: string; base: string }) {
  const [lista, setLista] = useState<PedidoGuardado[] | null>(null);
  useEffect(() => setLista(lerPedidosGuardados(slug)), [slug]);
  if (!lista?.length) return null;
  return (
    <section className="mt-12">
      <h2 className="font-titulo text-2xl text-marca">Seus pedidos neste aparelho</h2>
      <ul className="mt-4 divide-y divide-stone-200 border-y border-stone-200 text-sm">
        {lista.map((p) => (
          <li key={p.codigo}>
            <Link href={`${base}/pedido/${p.codigo}`} className="flex items-center justify-between gap-4 py-3 hover:bg-stone-50">
              <span>
                Pedido #{p.numero}
                <span className="block text-xs text-stone-500">
                  {new Date(p.criadoEm).toLocaleDateString("pt-BR")} · código {p.codigo}
                </span>
              </span>
              <span className="text-right">
                {formatarReais(p.totalCentavos)}
                <span className="block text-xs underline">ver situação</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
