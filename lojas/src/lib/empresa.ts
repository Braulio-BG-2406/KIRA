import type { Loja } from "@/db/schema";
import { visualDaLoja } from "./visual";
import { soDigitos } from "./texto";

// Quem vende. O Decreto 7.962/2013 (comércio eletrônico) manda mostrar em destaque no site:
// nome empresarial, CNPJ (ou CPF), endereço físico e um contato eletrônico.
// O que a loja preencher no painel vale; senão, o que estiver fixo em src/lib/visual.ts.

export type Empresa = { razao: string; documento: string; rotuloDocumento: "CNPJ" | "CPF" | ""; endereco: string };

export function formatarDocumento(d: string | null | undefined): string {
  const n = soDigitos(d);
  if (n.length === 14) return n.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  if (n.length === 11) return n.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  return (d ?? "").trim();
}

export function empresaDaLoja(loja: Pick<Loja, "slug" | "nome" | "empresa">): Empresa {
  const fixo = visualDaLoja(loja.slug).empresa;
  const e = loja.empresa ?? {};
  const razao = (e.razao || fixo?.razao || "").trim();
  const doc = soDigitos(e.documento || fixo?.cnpj);
  return {
    razao,
    documento: formatarDocumento(doc),
    rotuloDocumento: doc.length === 14 ? "CNPJ" : doc.length === 11 ? "CPF" : "",
    endereco: (e.endereco || fixo?.endereco || "").trim(),
  };
}

/** o que falta para cumprir a lei (vazio = completo) */
export function faltaNaEmpresa(e: Empresa, email: string | null | undefined): string[] {
  const falta: string[] = [];
  if (!e.razao) falta.push("razão social (ou nome completo)");
  if (!e.rotuloDocumento) falta.push("CNPJ ou CPF");
  if (!e.endereco) falta.push("endereço");
  if (!email) falta.push("e-mail de contato");
  return falta;
}

/** "Razão · CNPJ 00.000.000/0001-00 · Endereço" com o que houver */
export function empresaEmUmaLinha(e: Empresa): string {
  return [e.razao, e.rotuloDocumento && `${e.rotuloDocumento} ${e.documento}`, e.endereco].filter(Boolean).join(" · ");
}
