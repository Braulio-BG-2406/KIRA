"use client";

import { useEffect, useState } from "react";

function idDoVisitante(): string {
  try {
    let id = sessionStorage.getItem("visitante");
    if (!id) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 24);
      sessionStorage.setItem("visitante", id);
    }
    return id;
  } catch {
    return Math.random().toString(36).slice(2).padEnd(16, "0");
  }
}

/**
 * Número real de pessoas com o site (ou este produto) aberto agora.
 * Só aparece quando há mais alguém além de quem está vendo.
 */
export function PessoasVendo({ slug, produto, className = "" }: { slug: string; produto?: string; className?: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const visitante = idDoVisitante();
    let ativo = true;
    const avisar = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch(`/api/loja/${slug}/presenca`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ v: visitante, p: produto ?? null }) });
        if (!r.ok) return;
        const d = (await r.json()) as { site: number; produto: number };
        if (ativo) setN(produto ? d.produto : d.site);
      } catch {
        // sem internet: fica como está
      }
    };
    avisar();
    const t = setInterval(avisar, 25_000);
    document.addEventListener("visibilitychange", avisar);
    return () => {
      ativo = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", avisar);
    };
  }, [slug, produto]);
  if (n < 2) return null;
  return (
    <p className={`flex items-center gap-2 text-[13px] text-[#c2bdb4] ${className}`} role="status">
      <span className="relative flex h-2 w-2" aria-hidden>
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#4ade80] opacity-60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-[#4ade80]" />
      </span>
      {n} pessoas {produto ? "vendo este produto agora" : "no site agora"}
    </p>
  );
}
