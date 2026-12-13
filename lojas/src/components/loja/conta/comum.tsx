"use client";

import { useState } from "react";
import Link from "next/link";
import { UFS } from "@/lib/frete";
import { soDigitos } from "@/lib/texto";

export type EnderecoForm = { cep: string; logradouro: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string };
export const ENDERECO_VAZIO: EnderecoForm = { cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "" };

/** chama a API da conta; devolve a resposta ou { ok: false, erro } */
export async function chamarConta(slug: string, acao: string, corpo: unknown = {}): Promise<{ ok: boolean; erro?: string; pedidosAntigos?: number }> {
  try {
    const r = await fetch(`/api/loja/${slug}/conta/${acao}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    });
    const d = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, ...d } : { ok: false, erro: d.erro ?? "Não deu certo. Tente de novo." };
  } catch {
    return { ok: false, erro: "Sem conexão. Tente de novo." };
  }
}

export async function buscarCep(cep: string): Promise<Partial<EnderecoForm> | null> {
  const n = soDigitos(cep);
  if (n.length !== 8) return null;
  try {
    const d = await (await fetch(`https://viacep.com.br/ws/${n}/json/`)).json();
    if (d.erro) return null;
    return { logradouro: d.logradouro, bairro: d.bairro, cidade: d.localidade, uf: d.uf };
  } catch {
    return null;
  }
}

export function Campo({ rotulo, ...extra }: { rotulo: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="rotulo">{rotulo}</span>
      <input className="campo" {...extra} />
    </label>
  );
}

/** senha com botão de mostrar */
export function CampoSenha({ rotulo, valor, mudar, novo = false, nome = "senha" }: { rotulo: string; valor: string; mudar: (v: string) => void; novo?: boolean; nome?: string }) {
  const [ver, setVer] = useState(false);
  return (
    <label className="block">
      <span className="rotulo">{rotulo}</span>
      <span className="relative block">
        <input
          className="campo pr-16"
          type={ver ? "text" : "password"}
          value={valor}
          onChange={(e) => mudar(e.target.value)}
          autoComplete={novo ? "new-password" : "current-password"}
          minLength={novo ? 8 : undefined}
          required
          name={nome}
        />
        <button type="button" onClick={() => setVer(!ver)} className="absolute inset-y-0 right-2 text-xs text-stone-500 underline">
          {ver ? "esconder" : "mostrar"}
        </button>
      </span>
      {novo && <span className="mt-1 block text-xs text-stone-500">Pelo menos 8 caracteres.</span>}
    </label>
  );
}

export function CamposEndereco({ e, mudar, obrigatorio = true }: { e: EnderecoForm; mudar: (e: EnderecoForm) => void; obrigatorio?: boolean }) {
  const set = (k: keyof EnderecoForm) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => mudar({ ...e, [k]: ev.target.value });
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
        <Campo
          rotulo="CEP"
          value={e.cep}
          onChange={set("cep")}
          onBlur={async (ev) => {
            const achado = await buscarCep(ev.target.value);
            if (achado) mudar({ ...e, cep: ev.target.value, ...Object.fromEntries(Object.entries(achado).filter(([, v]) => v)) });
          }}
          inputMode="numeric"
          autoComplete="postal-code"
          required={obrigatorio}
        />
        <Campo rotulo="Rua" value={e.logradouro} onChange={set("logradouro")} required={obrigatorio} autoComplete="address-line1" />
      </div>
      <div className="grid gap-3 sm:grid-cols-[120px_1fr_1fr]">
        <Campo rotulo="Número" value={e.numero} onChange={set("numero")} required={obrigatorio} />
        <Campo rotulo="Complemento" value={e.complemento} onChange={set("complemento")} autoComplete="address-line2" />
        <Campo rotulo="Bairro" value={e.bairro} onChange={set("bairro")} required={obrigatorio} />
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
        <Campo rotulo="Cidade" value={e.cidade} onChange={set("cidade")} required={obrigatorio} autoComplete="address-level2" />
        <label className="block">
          <span className="rotulo">UF</span>
          <select className="campo" value={e.uf} onChange={set("uf")} required={obrigatorio}>
            <option value="">—</option>
            {UFS.map((uf) => (
              <option key={uf}>{uf}</option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}

export function AceitePrivacidade({ marcado, mudar, privacidade }: { marcado: boolean; mudar: (v: boolean) => void; privacidade: string | null }) {
  return (
    <label className="flex items-start gap-2 text-sm text-stone-600">
      <input type="checkbox" checked={marcado} onChange={(e) => mudar(e.target.checked)} className="mt-1" required name="aceite" />
      <span>
        Li e aceito a{" "}
        {privacidade ? (
          <Link href={privacidade} target="_blank" className="underline">
            política de privacidade
          </Link>
        ) : (
          "política de privacidade"
        )}
        . Meus dados ficam guardados para as compras e as entregas, e posso excluir a conta quando quiser.
      </span>
    </label>
  );
}

export function Aviso({ texto, tipo = "erro" }: { texto: string; tipo?: "erro" | "ok" }) {
  if (!texto) return null;
  return (
    <p role={tipo === "erro" ? "alert" : "status"} className={`rounded-md p-3 text-sm ${tipo === "erro" ? "bg-red-50 text-red-700" : "bg-green-50 text-green-800"}`}>
      {texto}
    </p>
  );
}
