"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Script from "next/script";
import type { Rastreamento as R } from "@/db/schema";

// Google Analytics e Pixel da Meta guardam cookies que não são necessários para comprar.
// Pela LGPD (e o guia de cookies da ANPD), só carregam depois que o visitante aceita.
// A escolha fica no aparelho e pode ser trocada pelo link "Cookies" do rodapé.

const CHAVE = "cookies:consentimento";
const EVENTO = "abrir-preferencias-cookies";

type Escolha = "sim" | "nao" | null;

function lerEscolha(): Escolha {
  try {
    const v = localStorage.getItem(CHAVE);
    return v === "sim" || v === "nao" ? v : null;
  } catch {
    return null;
  }
}

/** Google Analytics 4 e Pixel da Meta, quando a loja configurou e o visitante aceitou */
export function Rastreamento({ r, privacidade }: { r: R; privacidade?: string | null }) {
  const temRastreio = !!(r.googleAnalytics || r.metaPixel);
  const [escolha, setEscolha] = useState<Escolha>(null);
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    const e = lerEscolha();
    setEscolha(e);
    if (temRastreio && !e) setAberto(true);
    const abrir = () => setAberto(true);
    window.addEventListener(EVENTO, abrir);
    return () => window.removeEventListener(EVENTO, abrir);
  }, [temRastreio]);

  function escolher(v: "sim" | "nao") {
    try {
      localStorage.setItem(CHAVE, v);
    } catch {}
    setEscolha(v);
    setAberto(false);
    // quem tinha aceitado e recusou: recarrega para os scripts saírem da página
    if (v === "nao" && escolha === "sim") window.location.reload();
  }

  return (
    <>
      {escolha === "sim" && r.googleAnalytics && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${r.googleAnalytics}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${r.googleAnalytics}');`}
          </Script>
        </>
      )}
      {escolha === "sim" && r.metaPixel && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${r.metaPixel}');fbq('track','PageView');`}
        </Script>
      )}
      {aberto && (
        <div
          role="dialog"
          aria-label="Cookies"
          className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-2xl rounded-xl border border-stone-300 bg-white p-4 text-sm text-stone-700 shadow-xl sm:inset-x-6"
        >
          <p>
            {temRastreio
              ? "Usamos cookies necessários para o site funcionar (sacola e login). Com a sua permissão, também usamos cookies de estatística e de anúncios (Google e Meta) para medir visitas e melhorar a loja."
              : "Este site usa apenas cookies necessários para funcionar (sacola e login). Nenhum cookie de estatística ou de anúncios está ligado."}{" "}
            {privacidade && (
              <Link href={privacidade} className="underline">
                Política de privacidade
              </Link>
            )}
          </p>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            {temRastreio ? (
              <>
                <button type="button" onClick={() => escolher("nao")} className="rounded-md border border-stone-300 px-4 py-2 font-medium text-stone-800 hover:bg-stone-50">
                  Só os necessários
                </button>
                <button type="button" onClick={() => escolher("sim")} className="rounded-md bg-stone-900 px-4 py-2 font-medium text-white hover:bg-stone-700">
                  Aceitar todos
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setAberto(false)} className="rounded-md bg-stone-900 px-4 py-2 font-medium text-white hover:bg-stone-700">
                Entendi
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/** link do rodapé que reabre a escolha de cookies */
export function BotaoCookies({ className = "" }: { className?: string }) {
  return (
    <button type="button" className={`underline-offset-2 hover:underline ${className}`} onClick={() => window.dispatchEvent(new Event(EVENTO))}>
      Cookies
    </button>
  );
}
