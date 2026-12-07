import { CUSTOS_PADRAO, type ConfigCustos } from "@/db/schema";

/**
 * Custos da Infinite tirados da planilha "Nova BD INFINITE.xlsx" (aba CONFIG.-INSUMOS):
 * insumos por peça (brinde 1,00 + adesivo 0,15 + sacola 4,00 + TEG 0,23 + mão de obra 1,00 + cartão garantia 0,40 + frete 1,50),
 * comissão das vendedoras de 30% e os custos fixos do mês. A migração 0013 grava os mesmos valores numa base que já existe.
 */
export const CUSTOS_INFINITE: ConfigCustos = {
  ...CUSTOS_PADRAO,
  insumosPorPecaCentavos: 828,
  comissaoBp: 3000,
  comissaoSoForaDoSite: true,
  // planilha: varejo = custo × 4 + 8; atacado = varejo ÷ 2; consignado = varejo ÷ 1,25
  markupPadraoCentesimos: 400,
  acrescimoSugeridoCentavos: 800,
  descontoAtacadoBp: 5000,
  descontoConsignadoBp: 2000,
  // meta de vendas: quanto vender para pagar tudo e ainda sobrar 10% de lucro
  lucroDesejadoBp: 1000,
  custosFixos: [
    { nome: "Aluguel", valorCentavos: 50000, categoria: "Aluguel" },
    { nome: "Luz", valorCentavos: 15000, categoria: "Contas (luz, água, internet)" },
    { nome: "Água", valorCentavos: 6000, categoria: "Contas (luz, água, internet)" },
    { nome: "Telefone", valorCentavos: 3800, categoria: "Contas (luz, água, internet)" },
    { nome: "Internet", valorCentavos: 10000, categoria: "Plataforma e internet" },
    { nome: "Assistente", valorCentavos: 40000, categoria: "Salários e comissões" },
    { nome: "Influencer", valorCentavos: 50000, categoria: "Marketing e anúncios" },
    { nome: "Tráfego pago", valorCentavos: 30000, categoria: "Marketing e anúncios" },
    { nome: "Produção de conteúdo (2x)", valorCentavos: 60000, categoria: "Marketing e anúncios" },
    { nome: "Brinde mensal", valorCentavos: 15000, categoria: "Marketing e anúncios" },
    { nome: "Advogados", valorCentavos: 65000, categoria: "Outras despesas" },
    { nome: "Treinamentos", valorCentavos: 20000, categoria: "Outras despesas" },
    { nome: "Adapta (12x)", valorCentavos: 10000, categoria: "Sistemas e assinaturas" },
    { nome: "Maletas Estojoias (10x)", valorCentavos: 14390, categoria: "Outras despesas" },
  ],
};
