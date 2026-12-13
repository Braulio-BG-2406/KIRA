"use client";

import { useActionState } from "react";

type Estado = { senha?: string; erro?: string };

/** gera a senha provisória e mostra uma vez só, para a loja passar ao cliente */
export function SenhaProvisoria({ acao, clienteId }: { acao: (antes: Estado, fd: FormData) => Promise<Estado>; clienteId: number }) {
  const [estado, enviar, enviando] = useActionState(acao, {});
  return (
    <form action={enviar} className="space-y-2">
      <input type="hidden" name="id" value={clienteId} />
      {estado.senha ? (
        <p className="rounded-md bg-green-50 p-3 text-sm text-green-800">
          Senha provisória: <strong className="select-all font-mono text-base">{estado.senha}</strong>
          <span className="mt-1 block text-xs">Mande ao cliente pelo WhatsApp e peça para trocar em Minha conta. Ela não aparece de novo.</span>
        </p>
      ) : (
        <button
          className="botao-secundario w-full"
          disabled={enviando}
          onClick={(e) => {
            if (!confirm("Gerar uma senha nova? A senha atual do cliente para de funcionar.")) e.preventDefault();
          }}
        >
          {enviando ? "Gerando…" : "Gerar senha provisória"}
        </button>
      )}
      {estado.erro && <p className="text-sm text-red-700">{estado.erro}</p>}
    </form>
  );
}
