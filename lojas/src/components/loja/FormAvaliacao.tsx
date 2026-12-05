"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

function Enviar() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="mt-4 w-full rounded-md bg-marca px-6 py-3 font-medium text-white hover:brightness-110 disabled:opacity-60">
      {pending ? "Enviando…" : "Enviar avaliação"}
    </button>
  );
}

const ROTULOS = ["", "Ruim", "Regular", "Bom", "Muito bom", "Excelente"];

/** estrelas + comentário; a ação (servidor) confere o pedido de novo */
export function FormAvaliacao({ acao, codigo }: { acao: (fd: FormData) => Promise<void>; codigo: string }) {
  const [nota, setNota] = useState(0);
  const [sobre, setSobre] = useState(0);
  const mostrada = sobre || nota;
  return (
    <form action={acao} className="mt-4 text-left">
      <input type="hidden" name="codigo" value={codigo} />
      <input type="hidden" name="nota" value={nota} />
      <fieldset>
        <legend className="text-sm text-stone-600">Sua nota</legend>
        <div className="mt-1 flex items-center gap-1" onMouseLeave={() => setSobre(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`}
              aria-pressed={nota === n}
              onClick={() => setNota(n)}
              onMouseEnter={() => setSobre(n)}
              className={`text-3xl leading-none transition ${n <= mostrada ? "text-amber-500" : "text-stone-300"}`}
            >
              ★
            </button>
          ))}
          <span className="ml-2 text-sm text-stone-600">{ROTULOS[mostrada]}</span>
        </div>
      </fieldset>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="text-stone-600">Seu nome</span>
          <input name="nome" maxLength={60} required className="campo mt-1" />
        </label>
        <label className="block text-sm">
          <span className="text-stone-600">Cidade (opcional)</span>
          <input name="cidade" maxLength={60} className="campo mt-1" />
        </label>
      </div>
      <label className="mt-3 block text-sm">
        <span className="text-stone-600">Conte como foi a compra e o que achou do produto</span>
        <textarea name="comentario" rows={4} maxLength={800} required minLength={5} className="campo mt-1" />
      </label>
      <p className="mt-2 text-xs text-stone-500">No site aparecem só o seu primeiro nome e a inicial do sobrenome.</p>
      {nota === 0 ? (
        <p className="mt-4 rounded-md bg-stone-100 px-4 py-3 text-center text-sm text-stone-600">Toque nas estrelas para dar sua nota.</p>
      ) : (
        <Enviar />
      )}
    </form>
  );
}
