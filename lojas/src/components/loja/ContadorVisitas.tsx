"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

// Conta as páginas vistas para o relatório diário (nada aparece na tela).
// O visitante é um número aleatório guardado neste navegador; a origem (Instagram, Google...) é lida
// só na primeira página da visita.

function visitante(): string | null {
  try {
    let id = localStorage.getItem("visitante_loja");
    if (!id) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 24);
      localStorage.setItem("visitante_loja", id);
    }
    return id;
  } catch {
    return null;
  }
}

function origemDaSessao(): { r: string; u: string } {
  try {
    const salvo = sessionStorage.getItem("origem_visita");
    if (salvo) return JSON.parse(salvo) as { r: string; u: string };
    const o = { r: document.referrer || "", u: new URLSearchParams(location.search).get("utm_source") || "" };
    sessionStorage.setItem("origem_visita", JSON.stringify(o));
    return o;
  } catch {
    return { r: "", u: "" };
  }
}

export function ContadorVisitas({ slug }: { slug: string }) {
  const caminho = usePathname();
  useEffect(() => {
    const v = visitante();
    if (!v || !caminho) return;
    const { r, u } = origemDaSessao();
    fetch(`/api/loja/${slug}/visita`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ v, c: caminho, r, u }),
      keepalive: true,
    }).catch(() => {});
  }, [slug, caminho]);
  return null;
}
