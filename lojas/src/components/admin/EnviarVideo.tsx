"use client";

import { useState } from "react";

/** formulário de envio de vídeo (vai para /api/painel/videos, fora das server actions) */
export function EnviarVideo({ produtos }: { produtos: { id: number; nome: string }[] }) {
  const [enviando, setEnviando] = useState(false);
  return (
    <form action="/api/painel/videos" method="post" encType="multipart/form-data" className="space-y-3" onSubmit={() => setEnviando(true)}>
      <label className="block">
        <span className="rotulo">Vídeo (MP4 ou MOV do celular, até 60 MB)</span>
        <input name="video" type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm" className="campo" required />
      </label>
      <label className="block">
        <span className="rotulo">Título (opcional)</span>
        <input name="titulo" maxLength={80} placeholder="Ex.: Relógio Aviador no pulso" className="campo" />
      </label>
      <label className="block">
        <span className="rotulo">Produto mostrado (opcional: o vídeo leva para a página dele)</span>
        <select name="produtoId" className="campo" defaultValue="">
          <option value="">Nenhum</option>
          {produtos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="botao-primario w-full" disabled={enviando}>
        {enviando ? "Enviando… (pode levar 1 minuto)" : "Enviar vídeo"}
      </button>
    </form>
  );
}
