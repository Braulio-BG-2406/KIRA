import {
  pgTable,
  serial,
  integer,
  text,
  boolean,
  timestamp,
  jsonb,
  date,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// Todos os valores em dinheiro são inteiros em centavos.

export type ConfigFrete = {
  retirada: { ativo: boolean; endereco: string };
  entrega: {
    ativo: boolean;
    valorPadraoCentavos: number;
    /** valor por UF; a UF que não estiver aqui usa o valor padrão */
    porUF: Record<string, number>;
    gratisAcimaCentavos: number | null;
    prazo: string;
  };
};

export const FRETE_PADRAO: ConfigFrete = {
  retirada: { ativo: true, endereco: "" },
  entrega: { ativo: true, valorPadraoCentavos: 2500, porUF: {}, gratisAcimaCentavos: null, prazo: "3 a 10 dias úteis" },
};

export type Endereco = {
  cep: string;
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  uf: string;
};

export type ChaveIcone = "whatsapp" | "instagram" | "busca" | "sacola" | "conta" | "menu" | "qualidade" | "entrega" | "pagamento" | "troca" | "seguro";
/** fotos da página inicial escolhidas no painel (tema escuro); vazias = as fixas do código */
export type PainelVitrine = { titulo: string; frase: string; imagem: string; categoria: string };
export type ConfigVitrine = { abertura?: string; paineis?: PainelVitrine[]; destaque?: PainelVitrine | null };

export type ConfigIcones = {
  /** cor do desenho */
  cor?: string;
  /** cor do botão */
  fundo?: string;
  borda?: string;
  formato?: "redondo" | "quadrado";
  /** WhatsApp verde e Instagram colorido, nas cores das marcas */
  marcas?: boolean;
  /** bandeiras dos cartões nas cores delas (falso: na cor dos ícones) */
  cartoesColoridos?: boolean;
  /** imagem própria no lugar do desenho padrão */
  imagens?: Partial<Record<ChaveIcone, string>>;
};

export type Entrega = {
  metodo: "retirada" | "entrega";
  descricao: string;
  prazo?: string;
  endereco?: Endereco;
  /** endereço digitado à mão numa venda do painel */
  enderecoTexto?: string;
};

const criadoEm = () => timestamp("criado_em", { withTimezone: true }).notNull().defaultNow();

/**
 * visual da vitrine: "elegante" (serifada, clara), "moderno" (sem serifa, cabeçalho escuro),
 * "relojoaria" (claro, letra fina, abertura com relógio em destaque) ou
 * "joalheria" (escuro com dourado, banners e páginas de src/lib/visual.ts e src/lib/paginas.ts)
 */
export type TemaLoja = "elegante" | "moderno" | "relojoaria" | "joalheria";

export type Especificacao = { nome: string; valor: string };

/** códigos de verificação e de medição de Google, Meta (Instagram/Facebook) e TikTok */
export type Rastreamento = {
  googleVerificacao?: string;
  googleAnalytics?: string;
  metaVerificacao?: string;
  metaPixel?: string;
  tiktokPixel?: string;
};

export const lojas = pgTable("lojas", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  nome: text("nome").notNull(),
  slogan: text("slogan"),
  sobre: text("sobre"),
  logoUrl: text("logo_url"),
  corPrimaria: text("cor_primaria").notNull().default("#111827"),
  corDestaque: text("cor_destaque").notNull().default("#b08d57"),
  whatsapp: text("whatsapp"),
  instagram: text("instagram"),
  email: text("email"),
  pixChave: text("pix_chave"),
  pixNome: text("pix_nome"),
  pixCidade: text("pix_cidade"),
  tema: text("tema").$type<TemaLoja>().notNull().default("elegante"),
  rastreamento: jsonb("rastreamento").$type<Rastreamento>().notNull().default({}),
  frete: jsonb("frete").$type<ConfigFrete>().notNull().default(FRETE_PADRAO),
  /** desconto em % para quem paga com o Pix direto da loja */
  descontoPixPct: integer("desconto_pix_pct").notNull().default(0),
  /** parcelas sem juros mostradas na vitrine (pagas pelo Mercado Pago); 1 = não mostra */
  parcelasSemJuros: integer("parcelas_sem_juros").notNull().default(1),
  estoqueMinimo: integer("estoque_minimo").notNull().default(3),
  /** horas até um pedido não pago ser cancelado e o estoque voltar */
  horasReserva: integer("horas_reserva").notNull().default(48),
  seqPedido: integer("seq_pedido").notNull().default(0),
  /** cores e imagens dos botões de ícone da vitrine (escolhidas no painel) */
  icones: jsonb("icones").$type<ConfigIcones>().notNull().default({}),
  vitrine: jsonb("vitrine").$type<ConfigVitrine>().notNull().default({}),
  criadoEm: criadoEm(),
});

/**
 * Chaves de pagamento colocadas no painel. Ficam fora da tabela "lojas" de propósito:
 * a loja é lida e repassada para as telas da vitrine, e a chave não pode ir junto.
 */
export const lojaPagamentos = pgTable("loja_pagamentos", {
  lojaId: integer("loja_id")
    .primaryKey()
    .references(() => lojas.id, { onDelete: "cascade" }),
  /** Access Token de produção do Mercado Pago (APP_USR-...) */
  mercadopagoToken: text("mercadopago_token"),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Códigos dos aplicativos da plataforma (Mercado Livre, Shopee) colocados pelo painel.
 * Valem para todas as lojas. Uma variável de mesmo nome no servidor vale mais.
 */
/**
 * Custos das vendas usados na DRE (taxas, imposto, embalagem, frete grátis).
 * Percentuais em centésimos de ponto: 498 = 4,98%. Valores em centavos.
 */
export type ConfigCustos = {
  taxaCartaoBp: number;
  taxaPixMpBp: number;
  taxaBoletoBp: number;
  taxaPixDiretoBp: number;
  taxaMarketplaceBp: number;
  impostoBp: number;
  embalagemCentavos: number;
  /** sacola, etiqueta, cartão de garantia, brinde... por peça vendida */
  insumosPorPecaCentavos: number;
  /** comissão das vendedoras sobre a venda */
  comissaoBp: number;
  /** a comissão vale só para as vendas fora do site (WhatsApp, loja física, consignado...) */
  comissaoSoForaDoSite: boolean;
  /** quanto a loja paga, em média, por envio com frete grátis */
  freteGratisCentavos: number;
  /** custos fixos de todo mês (aluguel, luz...): viram despesas do mês no Financeiro com um toque */
  custosFixos: CustoFixo[];
  /** precificação: preço sugerido = custo × markup + acréscimo (markup em centésimos: 400 = 4x; 0 = não sugere) */
  markupPadraoCentesimos: number;
  acrescimoSugeridoCentavos: number;
  /** preço de atacado e de consignado = varejo − desconto (0 = não mostra) */
  descontoAtacadoBp: number;
  descontoConsignadoBp: number;
  /** lucro líquido que a loja quer sobre as vendas; entra na meta de vendas do mês */
  lucroDesejadoBp: number;
};

export type CustoFixo = { nome: string; valorCentavos: number; categoria: string };

export const CUSTOS_PADRAO: ConfigCustos = {
  taxaCartaoBp: 0,
  taxaPixMpBp: 0,
  taxaBoletoBp: 0,
  taxaPixDiretoBp: 0,
  taxaMarketplaceBp: 0,
  impostoBp: 0,
  embalagemCentavos: 0,
  insumosPorPecaCentavos: 0,
  comissaoBp: 0,
  comissaoSoForaDoSite: true,
  freteGratisCentavos: 0,
  custosFixos: [],
  markupPadraoCentesimos: 0,
  acrescimoSugeridoCentavos: 0,
  descontoAtacadoBp: 0,
  descontoConsignadoBp: 0,
  lucroDesejadoBp: 1000,
};

/** fora da tabela "lojas" pelo mesmo motivo do pagamento: a loja vai para a vitrine */
export const lojaCustos = pgTable("loja_custos", {
  lojaId: integer("loja_id")
    .primaryKey()
    .references(() => lojas.id, { onDelete: "cascade" }),
  config: jsonb("config").$type<ConfigCustos>().notNull().default(CUSTOS_PADRAO),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const segredosApp = pgTable("segredos_app", {
  chave: text("chave").primaryKey(),
  valor: text("valor").notNull(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const categorias = pgTable(
  "categorias",
  {
    id: serial("id").primaryKey(),
    lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    nome: text("nome").notNull(),
    slug: text("slug").notNull(),
    ordem: integer("ordem").notNull().default(0),
  },
  (t) => [uniqueIndex("categorias_loja_slug").on(t.lojaId, t.slug)],
);

export const produtos = pgTable(
  "produtos",
  {
    id: serial("id").primaryKey(),
    lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    categoriaId: integer("categoria_id").references(() => categorias.id, { onDelete: "set null" }),
    nome: text("nome").notNull(),
    slug: text("slug").notNull(),
    descricao: text("descricao").notNull().default(""),
    marca: text("marca"),
    /** ficha técnica: caixa, pulseira, mecanismo, resistência à água... */
    especificacoes: jsonb("especificacoes").$type<Especificacao[]>().notNull().default([]),
    garantia: text("garantia"),
    itensInclusos: text("itens_inclusos"),
    ativo: boolean("ativo").notNull().default(true),
    destaque: boolean("destaque").notNull().default(false),
    criadoEm: criadoEm(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("produtos_loja_slug").on(t.lojaId, t.slug), index("produtos_loja").on(t.lojaId)],
);

export const produtoImagens = pgTable("produto_imagens", {
  id: serial("id").primaryKey(),
  produtoId: integer("produto_id").notNull().references(() => produtos.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  ordem: integer("ordem").notNull().default(0),
});

export const variantes = pgTable(
  "variantes",
  {
    id: serial("id").primaryKey(),
    produtoId: integer("produto_id").notNull().references(() => produtos.id, { onDelete: "cascade" }),
    nome: text("nome").notNull().default("Padrão"),
    sku: text("sku"),
    codigoBarras: text("codigo_barras"),
    precoCentavos: integer("preco_centavos").notNull(),
    /** preço "de" riscado na vitrine */
    precoDeCentavos: integer("preco_de_centavos"),
    custoCentavos: integer("custo_centavos").notNull().default(0),
    estoque: integer("estoque").notNull().default(0),
    pesoGramas: integer("peso_gramas"),
    /** foto desta variação (ex.: a cor azul); também fica na galeria do produto */
    imagem: text("imagem"),
    ativo: boolean("ativo").notNull().default(true),
    ordem: integer("ordem").notNull().default(0),
  },
  (t) => [index("variantes_produto").on(t.produtoId)],
);

export const clientes = pgTable(
  "clientes",
  {
    id: serial("id").primaryKey(),
    lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    nome: text("nome").notNull(),
    email: text("email"),
    telefone: text("telefone"),
    documento: text("documento"),
    endereco: jsonb("endereco").$type<Endereco>(),
    observacoes: text("observacoes"),
    /** conta no site: só quem se cadastrou tem senha (hash scrypt, nunca a senha) */
    senhaHash: text("senha_hash"),
    contaCriadaEm: timestamp("conta_criada_em", { withTimezone: true }),
    /** quando aceitou a política de privacidade (LGPD) */
    aceitePrivacidadeEm: timestamp("aceite_privacidade_em", { withTimezone: true }),
    /** endereços guardados na conta (o mais usado primeiro) */
    enderecos: jsonb("enderecos").$type<Endereco[]>().notNull().default([]),
    criadoEm: criadoEm(),
  },
  (t) => [
    index("clientes_loja").on(t.lojaId),
    index("clientes_loja_email").on(t.lojaId, t.email),
    // uma conta por e-mail em cada loja (clientes sem conta podem repetir, como antes)
    uniqueIndex("clientes_conta_email").on(t.lojaId, t.email).where(sql`${t.senhaHash} is not null`),
  ],
);

export type StatusPedido = "aguardando_pagamento" | "pago" | "separacao" | "enviado" | "entregue" | "cancelado";
export type StatusPagamento = "pendente" | "aprovado" | "recusado" | "estornado";
export type CanalVenda = "site" | "whatsapp" | "instagram" | "loja_fisica" | "mercadolivre" | "shopee" | "outro";
export type FormaPagamento = "pix" | "mercadopago" | "whatsapp" | "dinheiro" | "cartao" | "transferencia" | "marketplace" | "outro";

export const pedidos = pgTable(
  "pedidos",
  {
    id: serial("id").primaryKey(),
    lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    numero: integer("numero").notNull(),
    /** código público para o cliente acompanhar o pedido */
    codigo: text("codigo").notNull().unique(),
    clienteId: integer("cliente_id").references(() => clientes.id, { onDelete: "set null" }),
    canal: text("canal").$type<CanalVenda>().notNull().default("site"),
    status: text("status").$type<StatusPedido>().notNull().default("aguardando_pagamento"),
    formaPagamento: text("forma_pagamento").$type<FormaPagamento>().notNull(),
    statusPagamento: text("status_pagamento").$type<StatusPagamento>().notNull().default("pendente"),
    subtotalCentavos: integer("subtotal_centavos").notNull(),
    freteCentavos: integer("frete_centavos").notNull().default(0),
    descontoCentavos: integer("desconto_centavos").notNull().default(0),
    descontoPixCentavos: integer("desconto_pix_centavos").notNull().default(0),
    totalCentavos: integer("total_centavos").notNull(),
    cupomCodigo: text("cupom_codigo"),
    entrega: jsonb("entrega").$type<Entrega>().notNull(),
    codigoRastreio: text("codigo_rastreio"),
    observacoes: text("observacoes"),
    /** número do pedido no marketplace (Mercado Livre, Shopee) */
    canalPedidoId: text("canal_pedido_id"),
    mpPreferenciaId: text("mp_preferencia_id"),
    mpPagamentoId: text("mp_pagamento_id"),
    /** tipo do pagamento no Mercado Pago: credit_card, debit_card, bank_transfer (Pix), ticket (boleto)... */
    mpTipoPagamento: text("mp_tipo_pagamento"),
    /** taxa que o Mercado Pago cobrou de verdade (vem no aviso de pagamento); vazio = usa o % das Configurações */
    taxaPagamentoCentavos: integer("taxa_pagamento_centavos"),
    pagoEm: timestamp("pago_em", { withTimezone: true }),
    criadoEm: criadoEm(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("pedidos_loja_numero").on(t.lojaId, t.numero),
    index("pedidos_loja_status").on(t.lojaId, t.status),
    index("pedidos_loja_criado").on(t.lojaId, t.criadoEm),
    uniqueIndex("pedidos_canal_externo").on(t.lojaId, t.canal, t.canalPedidoId),
  ],
);

export const pedidoItens = pgTable("pedido_itens", {
  id: serial("id").primaryKey(),
  pedidoId: integer("pedido_id").notNull().references(() => pedidos.id, { onDelete: "cascade" }),
  varianteId: integer("variante_id").references(() => variantes.id, { onDelete: "set null" }),
  produtoNome: text("produto_nome").notNull(),
  varianteNome: text("variante_nome").notNull(),
  sku: text("sku"),
  quantidade: integer("quantidade").notNull(),
  precoUnitCentavos: integer("preco_unit_centavos").notNull(),
  custoUnitCentavos: integer("custo_unit_centavos").notNull().default(0),
});

export const pedidoHistorico = pgTable("pedido_historico", {
  id: serial("id").primaryKey(),
  pedidoId: integer("pedido_id").notNull().references(() => pedidos.id, { onDelete: "cascade" }),
  status: text("status").$type<StatusPedido>().notNull(),
  nota: text("nota"),
  criadoEm: criadoEm(),
});

export type OrigemCusto = "kira" | "painel";

/** histórico das mudanças de custo de cada variação */
export const custoHistorico = pgTable(
  "custo_historico",
  {
    id: serial("id").primaryKey(),
    lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    varianteId: integer("variante_id").notNull().references(() => variantes.id, { onDelete: "cascade" }),
    custoAnteriorCentavos: integer("custo_anterior_centavos").notNull(),
    custoNovoCentavos: integer("custo_novo_centavos").notNull(),
    origem: text("origem").$type<OrigemCusto>().notNull(),
    nota: text("nota"),
    criadoEm: criadoEm(),
  },
  (t) => [index("custo_historico_variante").on(t.varianteId, t.criadoEm)],
);

export type TipoMovimento = "entrada" | "saida" | "ajuste" | "venda" | "cancelamento" | "compra";

export const movimentosEstoque = pgTable(
  "movimentos_estoque",
  {
    id: serial("id").primaryKey(),
    lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    varianteId: integer("variante_id").notNull().references(() => variantes.id, { onDelete: "cascade" }),
    /** positivo entra, negativo sai */
    quantidade: integer("quantidade").notNull(),
    tipo: text("tipo").$type<TipoMovimento>().notNull(),
    nota: text("nota"),
    pedidoId: integer("pedido_id").references(() => pedidos.id, { onDelete: "set null" }),
    compraId: integer("compra_id"),
    criadoEm: criadoEm(),
  },
  (t) => [index("movimentos_loja_criado").on(t.lojaId, t.criadoEm)],
);

export const fornecedores = pgTable("fornecedores", {
  id: serial("id").primaryKey(),
  lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
  nome: text("nome").notNull(),
  contato: text("contato"),
  telefone: text("telefone"),
  email: text("email"),
  documento: text("documento"),
  observacoes: text("observacoes"),
  criadoEm: criadoEm(),
});

export type StatusCompra = "rascunho" | "recebida" | "cancelada";

export const compras = pgTable("compras", {
  id: serial("id").primaryKey(),
  lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
  fornecedorId: integer("fornecedor_id").references(() => fornecedores.id, { onDelete: "set null" }),
  status: text("status").$type<StatusCompra>().notNull().default("rascunho"),
  freteCentavos: integer("frete_centavos").notNull().default(0),
  totalCentavos: integer("total_centavos").notNull().default(0),
  vencimento: date("vencimento"),
  observacoes: text("observacoes"),
  recebidaEm: timestamp("recebida_em", { withTimezone: true }),
  criadoEm: criadoEm(),
});

export const compraItens = pgTable("compra_itens", {
  id: serial("id").primaryKey(),
  compraId: integer("compra_id").notNull().references(() => compras.id, { onDelete: "cascade" }),
  varianteId: integer("variante_id").notNull().references(() => variantes.id, { onDelete: "cascade" }),
  quantidade: integer("quantidade").notNull(),
  custoUnitCentavos: integer("custo_unit_centavos").notNull(),
});

export type TipoLancamento = "receita" | "despesa";
export type StatusLancamento = "pendente" | "pago" | "cancelado";

export const lancamentos = pgTable(
  "lancamentos",
  {
    id: serial("id").primaryKey(),
    lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    tipo: text("tipo").$type<TipoLancamento>().notNull(),
    categoria: text("categoria").notNull(),
    descricao: text("descricao").notNull(),
    valorCentavos: integer("valor_centavos").notNull(),
    vencimento: date("vencimento").notNull(),
    pagoEm: timestamp("pago_em", { withTimezone: true }),
    status: text("status").$type<StatusLancamento>().notNull().default("pendente"),
    pedidoId: integer("pedido_id").references(() => pedidos.id, { onDelete: "set null" }),
    compraId: integer("compra_id").references(() => compras.id, { onDelete: "set null" }),
    criadoEm: criadoEm(),
  },
  (t) => [
    index("lancamentos_loja_venc").on(t.lojaId, t.vencimento),
    uniqueIndex("lancamentos_pedido").on(t.pedidoId),
    uniqueIndex("lancamentos_compra").on(t.compraId),
  ],
);

export type TipoCupom = "percentual" | "fixo";

export const cupons = pgTable(
  "cupons",
  {
    id: serial("id").primaryKey(),
    lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    codigo: text("codigo").notNull(),
    tipo: text("tipo").$type<TipoCupom>().notNull(),
    /** percentual: 0–100; fixo: centavos */
    valor: integer("valor").notNull(),
    minimoCentavos: integer("minimo_centavos").notNull().default(0),
    validoAte: date("valido_ate"),
    limiteUsos: integer("limite_usos"),
    usos: integer("usos").notNull().default(0),
    ativo: boolean("ativo").notNull().default(true),
    criadoEm: criadoEm(),
  },
  (t) => [uniqueIndex("cupons_loja_codigo").on(t.lojaId, t.codigo)],
);

export type Marketplace = "mercadolivre" | "shopee";

export type CredenciaisCanal = {
  accessToken: string;
  refreshToken: string;
  /** ISO */
  expiraEm: string;
  /** Mercado Livre: id do vendedor; Shopee: shop_id */
  contaId: string;
  contaNome?: string;
};

export type ConfigCanal = {
  /** manda o preço do site (com o acréscimo) para o marketplace */
  sincronizarPreco: boolean;
  /** % a mais no marketplace para cobrir a comissão */
  acrescimoPct: number;
  /** Mercado Livre: gold_special (Clássico) ou gold_pro (Premium) */
  tipoAnuncio?: "gold_special" | "gold_pro";
};

export const CONFIG_CANAL_PADRAO: ConfigCanal = { sincronizarPreco: true, acrescimoPct: 0, tipoAnuncio: "gold_special" };

/** conta de marketplace ligada a uma loja */
export const canais = pgTable(
  "canais",
  {
    id: serial("id").primaryKey(),
    lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    tipo: text("tipo").$type<Marketplace>().notNull(),
    credenciais: jsonb("credenciais").$type<CredenciaisCanal>(),
    config: jsonb("config").$type<ConfigCanal>().notNull().default(CONFIG_CANAL_PADRAO),
    ativo: boolean("ativo").notNull().default(true),
    ultimoErro: text("ultimo_erro"),
    sincronizadoEm: timestamp("sincronizado_em", { withTimezone: true }),
    criadoEm: criadoEm(),
  },
  (t) => [uniqueIndex("canais_loja_tipo").on(t.lojaId, t.tipo)],
);

/** variação da loja ligada a um anúncio do marketplace */
export const anuncios = pgTable(
  "anuncios",
  {
    id: serial("id").primaryKey(),
    canalId: integer("canal_id").notNull().references(() => canais.id, { onDelete: "cascade" }),
    varianteId: integer("variante_id").notNull().references(() => variantes.id, { onDelete: "cascade" }),
    /** Mercado Livre: MLB...; Shopee: item_id */
    externoId: text("externo_id").notNull(),
    /** variação dentro do anúncio (variation_id / model_id); vazio quando não tem */
    externoVarianteId: text("externo_variante_id").notNull().default(""),
    link: text("link"),
    ultimoEstoqueEnviado: integer("ultimo_estoque_enviado"),
    ultimoPrecoEnviado: integer("ultimo_preco_enviado"),
    erro: text("erro"),
    sincronizadoEm: timestamp("sincronizado_em", { withTimezone: true }),
    criadoEm: criadoEm(),
  },
  (t) => [
    uniqueIndex("anuncios_canal_variante").on(t.canalId, t.varianteId),
    uniqueIndex("anuncios_canal_externo").on(t.canalId, t.externoId, t.externoVarianteId),
  ],
);

export type Canal = typeof canais.$inferSelect;
export type Anuncio = typeof anuncios.$inferSelect;

export const usuarios = pgTable("usuarios", {
  id: serial("id").primaryKey(),
  nome: text("nome").notNull(),
  email: text("email").notNull().unique(),
  senhaHash: text("senha_hash").notNull(),
  criadoEm: criadoEm(),
});

export const sessoes = pgTable("sessoes", {
  /** sha256 do token do cookie */
  id: text("id").primaryKey(),
  usuarioId: integer("usuario_id").notNull().references(() => usuarios.id, { onDelete: "cascade" }),
  expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
});

/** sessões dos clientes da vitrine (separadas das do painel) */
export const sessoesClientes = pgTable(
  "sessoes_clientes",
  {
    /** sha256 do token do cookie */
    id: text("id").primaryKey(),
    clienteId: integer("cliente_id").notNull().references(() => clientes.id, { onDelete: "cascade" }),
    lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
  },
  (t) => [index("sessoes_clientes_cliente").on(t.clienteId)],
);

export type Loja = typeof lojas.$inferSelect;
export type Produto = typeof produtos.$inferSelect;
export type Variante = typeof variantes.$inferSelect;
export type Pedido = typeof pedidos.$inferSelect;
export type Cliente = typeof clientes.$inferSelect;
export type Cupom = typeof cupons.$inferSelect;

export type StatusAvaliacao = "pendente" | "aprovada" | "oculta";
/** de onde veio a avaliação: compra no site (verificada) ou recebida em outro lugar e registrada no painel */
export type OrigemAvaliacao = "site" | "whatsapp" | "instagram" | "pessoalmente" | "outro";

/** avaliações dos clientes; só aparecem no site depois de aprovadas no painel */
export const avaliacoes = pgTable(
  "avaliacoes",
  {
    id: serial("id").primaryKey(),
    lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    /** compra avaliada (uma avaliação por pedido) */
    pedidoId: integer("pedido_id").references(() => pedidos.id, { onDelete: "set null" }).unique(),
    origem: text("origem").$type<OrigemAvaliacao>().notNull().default("site"),
    nome: text("nome").notNull(),
    cidade: text("cidade"),
    /** 1 a 5 estrelas */
    nota: integer("nota").notNull(),
    comentario: text("comentario").notNull(),
    status: text("status").$type<StatusAvaliacao>().notNull().default("pendente"),
    /** resposta da loja, mostrada junto */
    resposta: text("resposta"),
    /** quando a Kira avisou o dono no Telegram (vazio = ainda não avisou) */
    avisadaKiraEm: timestamp("avisada_kira_em", { withTimezone: true }),
    criadoEm: criadoEm(),
  },
  (t) => [index("avaliacoes_loja_status").on(t.lojaId, t.status)],
);

/** vídeos da página inicial (modelos em movimento) */
export const videosVitrine = pgTable(
  "videos_vitrine",
  {
    id: serial("id").primaryKey(),
    lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    titulo: text("titulo"),
    produtoId: integer("produto_id").references(() => produtos.id, { onDelete: "set null" }),
    ordem: integer("ordem").notNull().default(0),
    ativo: boolean("ativo").notNull().default(true),
    criadoEm: criadoEm(),
  },
  (t) => [index("videos_vitrine_loja").on(t.lojaId, t.ordem)],
);

export type Avaliacao = typeof avaliacoes.$inferSelect;
export type VideoVitrine = typeof videosVitrine.$inferSelect;

/** conta do Instagram da loja, atualizada pelo n8n (seguidores mostrados no site) */
export const instagramContas = pgTable("instagram_contas", {
  lojaId: integer("loja_id")
    .primaryKey()
    .references(() => lojas.id, { onDelete: "cascade" }),
  usuario: text("usuario").notNull(),
  seguidores: integer("seguidores"),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
});

export type TipoPostInstagram = "foto" | "carrossel" | "reels" | "video";

/** últimos posts e Reels do Instagram, com a capa guardada na loja (o link do Instagram expira) */
export const instagramPosts = pgTable(
  "instagram_posts",
  {
    id: serial("id").primaryKey(),
    lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    /** id do post no Instagram */
    igId: text("ig_id").notNull(),
    tipo: text("tipo").$type<TipoPostInstagram>().notNull(),
    link: text("link").notNull(),
    imagem: text("imagem").notNull(),
    legenda: text("legenda"),
    curtidas: integer("curtidas"),
    comentarios: integer("comentarios"),
    visualizacoes: integer("visualizacoes"),
    publicadoEm: timestamp("publicado_em", { withTimezone: true }).notNull(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("instagram_posts_loja_ig").on(t.lojaId, t.igId), index("instagram_posts_loja_data").on(t.lojaId, t.publicadoEm)],
);

export type InstagramPost = typeof instagramPosts.$inferSelect;

/** de onde o visitante chegou ao site (pelo link de origem, utm_source ou o navegador do app) */
export type OrigemVisita = "anuncio" | "instagram" | "facebook" | "google" | "whatsapp" | "tiktok" | "outros_sites" | "direto";

/**
 * Acessos do site: uma linha por visitante por dia. O visitante é um número aleatório guardado no navegador
 * (nada de nome, e-mail ou IP). etapa: 0 navegou, 1 viu produto, 2 abriu o carrinho, 3 chegou ao pagamento.
 */
export const visitasDia = pgTable(
  "visitas_dia",
  {
    id: serial("id").primaryKey(),
    lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    dia: date("dia").notNull(),
    visitante: text("visitante").notNull(),
    origem: text("origem").$type<OrigemVisita>().notNull().default("direto"),
    paginas: integer("paginas").notNull().default(1),
    etapa: integer("etapa").notNull().default(0),
    celular: boolean("celular").notNull().default(false),
  },
  (t) => [uniqueIndex("visitas_dia_loja_dia_visitante").on(t.lojaId, t.dia, t.visitante), index("visitas_dia_loja_visitante").on(t.lojaId, t.visitante)],
);

/** quantas vezes cada produto foi aberto no dia */
export const produtoVisualizacoesDia = pgTable(
  "produto_visualizacoes_dia",
  {
    id: serial("id").primaryKey(),
    lojaId: integer("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    dia: date("dia").notNull(),
    produtoSlug: text("produto_slug").notNull(),
    visualizacoes: integer("visualizacoes").notNull().default(1),
  },
  (t) => [uniqueIndex("produto_visualizacoes_loja_dia_produto").on(t.lojaId, t.dia, t.produtoSlug)],
);
