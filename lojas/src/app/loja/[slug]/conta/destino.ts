// para onde voltar depois de entrar ou criar a conta (só lugares conhecidos do site, nunca outro endereço)
export function destinoDepoisDoLogin(base: string, voltar: string | undefined) {
  return voltar === "checkout" ? { destino: `${base}/checkout`, voltar } : { destino: `${base}/conta`, voltar: undefined };
}
