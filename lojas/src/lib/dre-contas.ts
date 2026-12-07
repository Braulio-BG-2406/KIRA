// Contas da DRE e dos indicadores de estoque. Sem banco: recebe os dados prontos (fácil de testar).
// Tudo em centavos; percentuais da configuração em centésimos de ponto (498 = 4,98%).
import type { CanalVenda, ConfigCustos, FormaPagamento } from "@/db/schema";

export type ItemDre = {
  produto: string;
  variacao: string;
  quantidade: number;
  precoUnitCentavos: number;
  /** custo gravado no pedido na hora da venda (0 = não foi gravado) */
  custoUnitCentavos: number;
  /** custo de hoje da variação (usado quando o pedido não gravou o custo) */
  custoAtualCentavos: number | null;
};

export type PedidoDre = {
  numero: number;
  canal: CanalVenda;
  formaPagamento: FormaPagamento;
  /** tipo do pagamento no Mercado Pago (credit_card, bank_transfer, ticket...) */
  mpTipoPagamento: string | null;
  /** taxa real cobrada pelo Mercado Pago, quando veio no aviso */
  taxaPagamentoCentavos: number | null;
  subtotalCentavos: number;
  freteCentavos: number;
  descontoCentavos: number;
  descontoPixCentavos: number;
  totalCentavos: number;
  /** "entrega" com frete 0 = frete grátis pago pela loja */
  metodoEntrega: "retirada" | "entrega";
  itens: ItemDre[];
};

export type DespesaDre = { categoria: string; valorCentavos: number };

export type GrupoTaxa = "cartao" | "pix_mp" | "boleto" | "pix_direto" | "marketplace" | "sem_taxa";

export const NOMES_GRUPO_TAXA: Record<GrupoTaxa, string> = {
  cartao: "Cartão",
  pix_mp: "Pix pelo Mercado Pago",
  boleto: "Boleto",
  pix_direto: "Pix direto",
  marketplace: "Marketplace (comissão)",
  sem_taxa: "Sem taxa (dinheiro, transferência...)",
};

/** categorias do Financeiro que não são custo operacional (a mercadoria entra pelo CMV) */
export const CATEGORIAS_FORA_DA_DRE = ["Compra de mercadoria"];

export function grupoDaTaxa(forma: FormaPagamento, mpTipo: string | null): GrupoTaxa {
  if (forma === "pix") return "pix_direto";
  if (forma === "cartao") return "cartao";
  if (forma === "marketplace") return "marketplace";
  if (forma === "mercadopago") {
    if (mpTipo === "bank_transfer") return "pix_mp";
    if (mpTipo === "ticket" || mpTipo === "atm") return "boleto";
    // cartão de crédito/débito ou ainda sem o tipo: usa a taxa do cartão (a mais alta)
    return "cartao";
  }
  return "sem_taxa";
}

function bpDoGrupo(c: ConfigCustos, g: GrupoTaxa): number {
  switch (g) {
    case "cartao":
      return c.taxaCartaoBp;
    case "pix_mp":
      return c.taxaPixMpBp;
    case "boleto":
      return c.taxaBoletoBp;
    case "pix_direto":
      return c.taxaPixDiretoBp;
    case "marketplace":
      return c.taxaMarketplaceBp;
    default:
      return 0;
  }
}

const aplicar = (valor: number, bp: number) => Math.round((valor * bp) / 10000);
/** razão em % com 1 casa (ou null quando a base é zero) */
export const pct = (parte: number, base: number) => (base > 0 ? Math.round((parte / base) * 1000) / 10 : null);

export type LinhaValor = { nome: string; valorCentavos: number; detalhe?: string };

export type Dre = {
  pedidos: number;
  ticketMedioCentavos: number;
  receitaBrutaCentavos: number;
  /** parte da receita bruta que é frete cobrado do cliente */
  freteCobradoCentavos: number;
  descontosCentavos: number;
  receitaLiquidaCentavos: number;
  cmvCentavos: number;
  lucroBrutoCentavos: number;
  lucroBrutoPct: number | null;
  custosVariaveis: {
    taxas: LinhaValor[];
    taxasCentavos: number;
    impostoCentavos: number;
    freteCentavos: number;
    freteGratisPedidos: number;
    embalagemCentavos: number;
    insumosCentavos: number;
    pecas: number;
    comissaoCentavos: number;
    totalCentavos: number;
  };
  margemContribuicaoCentavos: number;
  margemContribuicaoPct: number | null;
  custosOperacionais: LinhaValor[];
  custosOperacionaisCentavos: number;
  lucroLiquidoCentavos: number;
  lucroLiquidoPct: number | null;
  /** receita dos produtos (sem frete, depois dos descontos) ÷ CMV */
  markupRealizado: number | null;
  /** receita líquida que paga os custos operacionais (lucro zero) */
  pontoEquilibrioCentavos: number | null;
  avisos: {
    /** itens cujo pedido não gravou o custo: usado o custo de hoje */
    custoAtualUsado: { pedido: number; produto: string; variacao: string }[];
    /** itens sem custo nenhum (nem no pedido, nem hoje): CMV ficou menor do que é */
    semCusto: { pedido: number; produto: string; variacao: string }[];
    /** pedidos do Mercado Pago sem o tipo de pagamento: taxa do cartão usada */
    taxaEstimada: number;
  };
};

export function calcularDre(pedidos: PedidoDre[], despesas: DespesaDre[], c: ConfigCustos): Dre {
  let receitaBruta = 0;
  let frete = 0;
  let descontos = 0;
  let receitaLiquida = 0;
  let receitaProdutos = 0;
  let cmv = 0;
  let imposto = 0;
  let freteGratisPedidos = 0;
  let pecas = 0;
  let comissao = 0;
  const taxas = new Map<GrupoTaxa, { valor: number; real: number; pedidos: number }>();
  const avisos: Dre["avisos"] = { custoAtualUsado: [], semCusto: [], taxaEstimada: 0 };

  for (const p of pedidos) {
    const desc = p.descontoCentavos + p.descontoPixCentavos;
    receitaBruta += p.subtotalCentavos + p.freteCentavos;
    frete += p.freteCentavos;
    descontos += desc;
    receitaLiquida += p.totalCentavos;
    receitaProdutos += p.subtotalCentavos - desc;

    for (const i of p.itens) {
      let custo = i.custoUnitCentavos;
      if (custo <= 0) {
        if (i.custoAtualCentavos && i.custoAtualCentavos > 0) {
          custo = i.custoAtualCentavos;
          avisos.custoAtualUsado.push({ pedido: p.numero, produto: i.produto, variacao: i.variacao });
        } else {
          custo = 0;
          avisos.semCusto.push({ pedido: p.numero, produto: i.produto, variacao: i.variacao });
        }
      }
      cmv += custo * i.quantidade;
      pecas += i.quantidade;
    }
    if (!c.comissaoSoForaDoSite || p.canal !== "site") comissao += aplicar(p.totalCentavos, c.comissaoBp);

    const g = grupoDaTaxa(p.formaPagamento, p.mpTipoPagamento);
    if (p.formaPagamento === "mercadopago" && !p.mpTipoPagamento && p.taxaPagamentoCentavos == null) avisos.taxaEstimada++;
    const taxa = p.taxaPagamentoCentavos != null ? p.taxaPagamentoCentavos : aplicar(p.totalCentavos, bpDoGrupo(c, g));
    const t = taxas.get(g) ?? { valor: 0, real: 0, pedidos: 0 };
    t.valor += taxa;
    t.pedidos++;
    if (p.taxaPagamentoCentavos != null) t.real++;
    taxas.set(g, t);

    imposto += aplicar(p.totalCentavos, c.impostoBp);
    if (p.metodoEntrega === "entrega" && p.freteCentavos === 0 && p.formaPagamento !== "marketplace") freteGratisPedidos++;
  }

  const lucroBruto = receitaLiquida - cmv;
  const linhasTaxa: LinhaValor[] = [...taxas.entries()]
    .filter(([g, t]) => g !== "sem_taxa" || t.valor > 0)
    .map(([g, t]) => ({
      nome: NOMES_GRUPO_TAXA[g],
      valorCentavos: t.valor,
      detalhe: `${t.pedidos} pedido(s)${t.real ? `, ${t.real} com a taxa real do Mercado Pago` : ""}`,
    }));
  const taxasTotal = linhasTaxa.reduce((s, l) => s + l.valorCentavos, 0);
  // o frete cobrado do cliente é repassado ao transportador; o frete grátis sai do bolso da loja
  const freteVariavel = frete + freteGratisPedidos * c.freteGratisCentavos;
  const embalagem = pedidos.length * c.embalagemCentavos;
  const insumos = pecas * c.insumosPorPecaCentavos;
  const variaveis = taxasTotal + imposto + freteVariavel + embalagem + insumos + comissao;
  const mc = lucroBruto - variaveis;
  const mcPct = pct(mc, receitaLiquida);

  const porCategoria = new Map<string, number>();
  for (const d of despesas) {
    if (CATEGORIAS_FORA_DA_DRE.includes(d.categoria)) continue;
    porCategoria.set(d.categoria, (porCategoria.get(d.categoria) ?? 0) + d.valorCentavos);
  }
  const operacionais = [...porCategoria.entries()].map(([nome, valorCentavos]) => ({ nome, valorCentavos })).sort((a, b) => b.valorCentavos - a.valorCentavos);
  const opTotal = operacionais.reduce((s, l) => s + l.valorCentavos, 0);
  const lucroLiquido = mc - opTotal;

  return {
    pedidos: pedidos.length,
    ticketMedioCentavos: pedidos.length ? Math.round(receitaLiquida / pedidos.length) : 0,
    receitaBrutaCentavos: receitaBruta,
    freteCobradoCentavos: frete,
    descontosCentavos: descontos,
    receitaLiquidaCentavos: receitaLiquida,
    cmvCentavos: cmv,
    lucroBrutoCentavos: lucroBruto,
    lucroBrutoPct: pct(lucroBruto, receitaLiquida),
    custosVariaveis: {
      taxas: linhasTaxa,
      taxasCentavos: taxasTotal,
      impostoCentavos: imposto,
      freteCentavos: freteVariavel,
      freteGratisPedidos,
      embalagemCentavos: embalagem,
      insumosCentavos: insumos,
      pecas,
      comissaoCentavos: comissao,
      totalCentavos: variaveis,
    },
    margemContribuicaoCentavos: mc,
    margemContribuicaoPct: mcPct,
    custosOperacionais: operacionais,
    custosOperacionaisCentavos: opTotal,
    lucroLiquidoCentavos: lucroLiquido,
    lucroLiquidoPct: pct(lucroLiquido, receitaLiquida),
    markupRealizado: cmv > 0 ? Math.round((receitaProdutos / cmv) * 100) / 100 : null,
    pontoEquilibrioCentavos: mcPct != null && mc > 0 ? Math.round(opTotal / (mc / receitaLiquida)) : null,
    avisos,
  };
}

export type VarianteEstoque = {
  produtoId: number;
  produto: string;
  variacao: string;
  sku: string | null;
  estoque: number;
  precoCentavos: number;
  custoCentavos: number;
  ativo: boolean;
};

export type IndicadoresEstoque = {
  pecas: number;
  valorCustoCentavos: number;
  valorVendaCentavos: number;
  /** preço ÷ custo, só das peças com custo cadastrado */
  markupMedio: number | null;
  /** venda − custo das peças com custo cadastrado */
  lucroPotencialCentavos: number;
  /** valor de venda das peças sem custo (fora do markup e do lucro potencial) */
  valorVendaSemCustoCentavos: number;
  semCusto: { produtoId: number; produto: string; variacao: string; sku: string | null; estoque: number; precoCentavos: number }[];
};

/** foto do estoque agora (soma de todas as variações) */
export function indicadoresDeEstoque(vs: VarianteEstoque[]): IndicadoresEstoque {
  let pecas = 0;
  let custo = 0;
  let venda = 0;
  let vendaComCusto = 0;
  let vendaSemCusto = 0;
  const semCusto: IndicadoresEstoque["semCusto"] = [];
  for (const v of vs) {
    const q = Math.max(0, v.estoque);
    pecas += q;
    custo += q * v.custoCentavos;
    venda += q * v.precoCentavos;
    if (v.custoCentavos > 0) vendaComCusto += q * v.precoCentavos;
    else {
      vendaSemCusto += q * v.precoCentavos;
      if (q > 0 || v.ativo) semCusto.push({ produtoId: v.produtoId, produto: v.produto, variacao: v.variacao, sku: v.sku, estoque: q, precoCentavos: v.precoCentavos });
    }
  }
  return {
    pecas,
    valorCustoCentavos: custo,
    valorVendaCentavos: venda,
    markupMedio: custo > 0 ? Math.round((vendaComCusto / custo) * 100) / 100 : null,
    lucroPotencialCentavos: vendaComCusto - custo,
    valorVendaSemCustoCentavos: vendaSemCusto,
    semCusto,
  };
}

/** markup (preço ÷ custo) e margem ((preço − custo) ÷ preço, em %) de uma peça */
export function markupEMargem(precoCentavos: number, custoCentavos: number) {
  return {
    markup: custoCentavos > 0 ? Math.round((precoCentavos / custoCentavos) * 100) / 100 : null,
    margemPct: precoCentavos > 0 ? Math.round(((precoCentavos - custoCentavos) / precoCentavos) * 1000) / 10 : null,
  };
}

/** variação em % entre dois valores (null quando o anterior é zero) */
export function variacao(atual: number, anterior: number): number | null {
  if (anterior === 0) return null;
  return Math.round(((atual - anterior) / Math.abs(anterior)) * 1000) / 10;
}

export type LinhaDre = {
  rotulo: string;
  atual: number;
  anterior: number;
  /** "resultado" = linha de total em destaque; "menos" = dedução; "detalhe" = sublinha */
  tipo: "resultado" | "menos" | "detalhe" | "receita";
  /** % sobre a receita líquida (só nas linhas de resultado) */
  pctAtual?: number | null;
  pctAnterior?: number | null;
};

/** a DRE em linhas, na ordem de leitura (usada na tela, no CSV e na Kira) */
export function linhasDaDre(a: Dre, b: Dre): LinhaDre[] {
  const linhas: LinhaDre[] = [];
  const add = (rotulo: string, f: (d: Dre) => number, tipo: LinhaDre["tipo"], pctDe?: (d: Dre) => number | null) =>
    linhas.push({ rotulo, atual: f(a), anterior: f(b), tipo, ...(pctDe ? { pctAtual: pctDe(a), pctAnterior: pctDe(b) } : {}) });
  const valorDe = (lista: (d: Dre) => LinhaValor[], nome: string) => (d: Dre) => lista(d).find((l) => l.nome === nome)?.valorCentavos ?? 0;

  add("Receita bruta (vendas pagas)", (d) => d.receitaBrutaCentavos, "receita");
  add("(−) Descontos e cupons", (d) => d.descontosCentavos, "menos");
  add("= Receita líquida", (d) => d.receitaLiquidaCentavos, "resultado");
  add("(−) Custo das peças vendidas (CMV)", (d) => d.cmvCentavos, "menos");
  add("= Lucro bruto", (d) => d.lucroBrutoCentavos, "resultado", (d) => d.lucroBrutoPct);
  add("(−) Custos variáveis", (d) => d.custosVariaveis.totalCentavos, "menos");
  const taxas = [...new Set([...a.custosVariaveis.taxas, ...b.custosVariaveis.taxas].map((l) => l.nome))];
  for (const n of taxas) add(`Taxa de pagamento: ${n}`, valorDe((d) => d.custosVariaveis.taxas, n), "detalhe");
  add("Imposto sobre a venda", (d) => d.custosVariaveis.impostoCentavos, "detalhe");
  add("Frete (repassado + frete grátis)", (d) => d.custosVariaveis.freteCentavos, "detalhe");
  add("Embalagem por pedido", (d) => d.custosVariaveis.embalagemCentavos, "detalhe");
  add("Insumos por peça (sacola, etiqueta, brinde...)", (d) => d.custosVariaveis.insumosCentavos, "detalhe");
  add("Comissão das vendedoras", (d) => d.custosVariaveis.comissaoCentavos, "detalhe");
  add("= Margem de contribuição", (d) => d.margemContribuicaoCentavos, "resultado", (d) => d.margemContribuicaoPct);
  add("(−) Custos operacionais", (d) => d.custosOperacionaisCentavos, "menos");
  const cats = [...new Set([...a.custosOperacionais, ...b.custosOperacionais].map((l) => l.nome))];
  for (const n of cats) add(n, valorDe((d) => d.custosOperacionais, n), "detalhe");
  add("= Lucro líquido", (d) => d.lucroLiquidoCentavos, "resultado", (d) => d.lucroLiquidoPct);
  return linhas;
}
