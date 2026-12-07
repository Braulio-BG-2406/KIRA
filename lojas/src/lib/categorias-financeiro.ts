import { semAcentos } from "./texto";

/** categorias sugeridas no Financeiro; a DRE agrupa as despesas por elas */
export const CATEGORIAS_FINANCEIRO = {
  receita: ["Vendas", "Outras receitas"],
  despesa: [
    "Marketing e anúncios",
    "Plataforma e internet",
    "Contador",
    "Embalagens",
    "Frete e correios",
    "Pró-labore",
    "Salários e comissões",
    "Taxas e tarifas",
    "Aluguel",
    "Contas (luz, água, internet)",
    "Impostos",
    "Sistemas e assinaturas",
    "Compra de mercadoria",
    "Outras despesas",
  ],
};

const norm = (t: string) => semAcentos(t).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// palavras que levam a cada categoria (a Kira manda do jeito que o dono falou)
const PALAVRAS: [string, string[]][] = [
  ["Marketing e anúncios", ["marketing", "anuncio", "anuncios", "ads", "trafego", "impulsionamento", "impulsionar", "propaganda", "publicidade", "influencer", "influenciador", "meta", "facebook", "instagram", "google"]],
  ["Plataforma e internet", ["plataforma", "internet", "hospedagem", "dominio", "vps", "servidor", "site", "locaweb", "wifi"]],
  ["Contador", ["contador", "contabilidade", "contabil"]],
  ["Embalagens", ["embalagem", "embalagens", "caixa", "caixinha", "caixinhas", "sacola", "sacolas", "saquinho", "papel de seda", "fita"]],
  ["Frete e correios", ["frete", "correio", "correios", "envio", "envios", "transportadora", "sedex", "pac", "motoboy", "entrega"]],
  ["Pró-labore", ["pro labore", "prolabore", "retirada", "meu salario"]],
  ["Salários e comissões", ["salario", "salarios", "comissao", "comissoes", "funcionario", "funcionaria", "vendedora", "vendedor", "freela", "diaria"]],
  ["Taxas e tarifas", ["taxa", "taxas", "tarifa", "tarifas", "juros", "banco", "maquininha"]],
  ["Aluguel", ["aluguel", "condominio"]],
  ["Contas (luz, água, internet)", ["luz", "agua", "energia", "telefone", "celular"]],
  ["Impostos", ["imposto", "impostos", "das", "simples", "mei", "iss", "icms"]],
  ["Sistemas e assinaturas", ["sistema", "assinatura", "assinaturas", "aplicativo", "app", "software", "canva", "n8n", "mensalidade"]],
  ["Compra de mercadoria", ["mercadoria", "fornecedor", "estoque", "reposicao", "pecas", "relogios", "semijoias"]],
];

/** acha a categoria certa para o texto que veio (ou "Outras despesas") */
export function categoriaDaDespesa(texto: string | null | undefined): string {
  const t = norm(texto ?? "");
  if (!t) return "Outras despesas";
  const exata = CATEGORIAS_FINANCEIRO.despesa.find((c) => norm(c) === t);
  if (exata) return exata;
  const palavras = ` ${t} `;
  for (const [cat, chaves] of PALAVRAS) if (chaves.some((k) => palavras.includes(` ${k} `))) return cat;
  return "Outras despesas";
}
