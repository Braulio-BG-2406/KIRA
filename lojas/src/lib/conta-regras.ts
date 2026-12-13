import type { Endereco } from "@/db/schema";
import { soDigitos } from "./texto";

// Regras da conta do cliente que não dependem do banco (usadas no checkout, no cadastro e nos testes).

export const SENHA_MIN = 8;
export const MAX_ENDERECOS = 5;

export const normalizarEmail = (email: string | null | undefined) => (email ?? "").trim().toLowerCase();

/** telefone sem o 55 do Brasil, para comparar "(11) 99999-0000" com "5511999990000" */
export function telefoneComparavel(t: string | null | undefined): string {
  const n = soDigitos(t);
  return n.length >= 12 && n.startsWith("55") ? n.slice(2) : n;
}

export function erroDeSenha(senha: string): string | null {
  if (senha.length < SENHA_MIN) return `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.`;
  if (senha.length > 200) return "Senha longa demais.";
  if (/^(\d)\1+$/.test(senha) || /^(12345678|87654321|senha123|password)/i.test(senha)) return "Essa senha é fácil de adivinhar. Escolha outra.";
  return null;
}

type DadosDoCadastro = { telefone?: string | null; documento?: string | null };

/**
 * o telefone ou o CPF/CNPJ informado bate com o que já está no cadastro?
 * Sem e-mail de confirmação, é o que mostra que é a mesma pessoa
 * antes de juntar pedidos antigos a uma conta.
 */
export function provaQueEhAMesmaPessoa(guardado: DadosDoCadastro, informado: DadosDoCadastro): boolean {
  const tg = telefoneComparavel(guardado.telefone);
  const ti = telefoneComparavel(informado.telefone);
  const dg = soDigitos(guardado.documento);
  const di = soDigitos(informado.documento);
  return (tg.length >= 10 && tg === ti) || (dg.length >= 11 && dg === di);
}

const chaveEndereco = (e: Endereco) => [soDigitos(e.cep), e.numero.trim().toLowerCase(), (e.complemento ?? "").trim().toLowerCase()].join("|");

/** põe o endereço no começo da lista, sem repetir, até o máximo */
export function juntarEndereco(lista: Endereco[] | null | undefined, novo: Endereco): Endereco[] {
  const k = chaveEndereco(novo);
  return [novo, ...(lista ?? []).filter((e) => chaveEndereco(e) !== k)].slice(0, MAX_ENDERECOS);
}

export function removerEnderecoDaLista(lista: Endereco[] | null | undefined, indice: number): Endereco[] {
  return (lista ?? []).filter((_, i) => i !== indice);
}

/** "Rua X, 10 - apto 2 · Bairro · Cidade/UF" */
export function enderecoEmUmaLinha(e: Endereco): string {
  return `${e.logradouro}, ${e.numero}${e.complemento ? ` - ${e.complemento}` : ""} · ${e.bairro} · ${e.cidade}/${e.uf}`;
}
