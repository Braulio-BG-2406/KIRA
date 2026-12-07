// Dados da última compra guardados no próprio aparelho (localStorage), para quem compra sem conta
// não digitar tudo de novo. Nada disso vai para o servidor até a próxima compra.

export type DadosLembrados = {
  cliente: { nome: string; email: string; telefone: string; documento: string };
  endereco: { cep: string; logradouro: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string };
};

const chave = (slug: string) => `checkout:${slug}`;
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : "");

export function lerDadosLembrados(slug: string): DadosLembrados | null {
  try {
    const d = JSON.parse(localStorage.getItem(chave(slug)) ?? "null");
    if (!d || typeof d !== "object") return null;
    const c = d.cliente ?? {};
    const e = d.endereco ?? {};
    return {
      cliente: { nome: str(c.nome), email: str(c.email), telefone: str(c.telefone, 30), documento: str(c.documento, 20) },
      endereco: {
        cep: str(e.cep, 10),
        logradouro: str(e.logradouro),
        numero: str(e.numero, 20),
        complemento: str(e.complemento, 100),
        bairro: str(e.bairro, 100),
        cidade: str(e.cidade, 100),
        uf: str(e.uf, 2),
      },
    };
  } catch {
    return null;
  }
}

export function guardarDadosLembrados(slug: string, d: DadosLembrados) {
  try {
    localStorage.setItem(chave(slug), JSON.stringify(d));
  } catch {}
}

export function esquecerDadosLembrados(slug: string) {
  try {
    localStorage.removeItem(chave(slug));
  } catch {}
}
