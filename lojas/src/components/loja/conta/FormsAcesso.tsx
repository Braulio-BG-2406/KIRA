"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AceitePrivacidade, Aviso, Campo, CampoSenha, chamarConta } from "./comum";
import { lerDadosLembrados } from "../dadosLembrados";

type Props = { slug: string; base: string; destino: string; voltar?: string };

export function FormEntrar({ slug, base, destino, voltar }: Props) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const d = lerDadosLembrados(slug);
    if (d?.cliente.email) setEmail(d.cliente.email);
  }, [slug]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    const r = await chamarConta(slug, "entrar", { email, senha });
    if (!r.ok) {
      setErro(r.erro ?? "");
      setEnviando(false);
      return;
    }
    window.location.href = destino;
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <Campo rotulo="E-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required name="email" />
      <CampoSenha rotulo="Senha" valor={senha} mudar={setSenha} />
      <Aviso texto={erro} />
      <button className="botao-primario w-full py-3" disabled={enviando}>
        {enviando ? "Entrando…" : "Entrar"}
      </button>
      <p className="text-sm text-stone-600">
        Ainda não tem conta?{" "}
        <Link href={`${base}/conta/criar${voltar ? `?voltar=${voltar}` : ""}`} className="underline">
          Criar conta
        </Link>
      </p>
      <p className="text-xs text-stone-500">Esqueceu a senha? Fale com a loja pelo WhatsApp que a gente ajuda.</p>
    </form>
  );
}

export function FormCriarConta({ slug, base, destino, voltar, privacidade }: Props & { privacidade: string | null }) {
  const [d, setD] = useState({ nome: "", email: "", telefone: "", documento: "" });
  const [senha, setSenha] = useState("");
  const [aceite, setAceite] = useState(false);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  // quem já comprou neste aparelho começa com os dados da última compra
  useEffect(() => {
    const l = lerDadosLembrados(slug);
    if (l) setD((x) => ({ ...x, ...l.cliente }));
  }, [slug]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (!aceite) return setErro("Para criar a conta, aceite a política de privacidade.");
    setEnviando(true);
    const r = await chamarConta(slug, "criar", { ...d, documento: d.documento || undefined, senha, aceitePrivacidade: aceite });
    if (!r.ok) {
      setErro(r.erro ?? "");
      setEnviando(false);
      return;
    }
    window.location.href = destino;
  }

  const set = (k: keyof typeof d) => (e: React.ChangeEvent<HTMLInputElement>) => setD({ ...d, [k]: e.target.value });
  return (
    <form onSubmit={enviar} className="space-y-4">
      <Campo rotulo="Nome completo" value={d.nome} onChange={set("nome")} autoComplete="name" required name="nome" />
      <Campo rotulo="E-mail" type="email" value={d.email} onChange={set("email")} autoComplete="email" required name="email" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="WhatsApp" type="tel" value={d.telefone} onChange={set("telefone")} autoComplete="tel" placeholder="(11) 99999-9999" required name="telefone" />
        <Campo rotulo="CPF ou CNPJ (opcional)" value={d.documento} onChange={set("documento")} inputMode="numeric" name="cpf" />
      </div>
      <CampoSenha rotulo="Crie uma senha" valor={senha} mudar={setSenha} novo />
      <AceitePrivacidade marcado={aceite} mudar={setAceite} privacidade={privacidade} />
      <p className="text-xs text-stone-500">Já comprou aqui? Use o mesmo e-mail e o mesmo WhatsApp (ou CPF) da compra e os pedidos antigos aparecem na conta.</p>
      <Aviso texto={erro} />
      <button className="botao-primario w-full py-3" disabled={enviando}>
        {enviando ? "Criando…" : "Criar conta"}
      </button>
      <p className="text-sm text-stone-600">
        Já tem conta?{" "}
        <Link href={`${base}/conta/entrar${voltar ? `?voltar=${voltar}` : ""}`} className="underline">
          Entrar
        </Link>
      </p>
    </form>
  );
}
