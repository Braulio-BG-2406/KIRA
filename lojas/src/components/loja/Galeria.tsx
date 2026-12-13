"use client";

import { useEffect, useState } from "react";
import { FotoProduto } from "./FotoProduto";

export function Galeria({ imagens, nome, relojoaria = false, joalheria = false }: { imagens: string[]; nome: string; relojoaria?: boolean; joalheria?: boolean }) {
  const [atual, setAtual] = useState(0);
  // ao escolher uma variação com foto própria (ex.: a cor), mostra a foto dela
  useEffect(() => {
    const trocar = (e: Event) => {
      const i = imagens.indexOf(String((e as CustomEvent).detail));
      if (i >= 0) setAtual(i);
    };
    window.addEventListener("loja:foto", trocar);
    return () => window.removeEventListener("loja:foto", trocar);
  }, [imagens]);
  return (
    <div>
      <div className={`aspect-square overflow-hidden ${joalheria ? "painel-j" : relojoaria ? "bg-[#efeeea]" : "rounded-xl bg-stone-100"}`}>
        <FotoProduto url={imagens[atual]} nome={nome} />
      </div>
      {imagens.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {imagens.map((url, i) => (
            <button
              key={url}
              type="button"
              onClick={() => setAtual(i)}
              className={`h-16 w-16 shrink-0 overflow-hidden rounded-md border-2 ${i === atual ? (joalheria ? "border-[#b89a67]" : "border-marca") : "border-transparent"}`}
              aria-label={`Foto ${i + 1}`}
            >
              <FotoProduto url={url} nome={nome} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
