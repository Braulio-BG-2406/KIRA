/**
 * Conteúdo visual fixo de cada loja: banners, frases da abertura, logos e dados da empresa.
 * Fica no código (e não no banco) porque muda pouco e vem junto com as imagens em public/lojas/<slug>/.
 * Loja sem entrada aqui usa só o que está no banco (nome, slogan, sobre, logo).
 */
export type Painel = { titulo: string; frase: string; imagem: string; categoria: string };

export type VisualLoja = {
  logoCabecalho?: string;
  logoRodape?: string;
  /** imagem vazia: a abertura usa a foto do produto mais valioso */
  abertura?: { titulo: string[]; frase: string; imagem: string; botao: string };
  paineis?: Painel[];
  /** painel largo do meio da página (ex.: linha masculina) */
  destaque?: Painel;
  empresa?: { razao: string; cnpj: string; endereco: string };
  /** ícones do site e do app (instalar na tela inicial) */
  app?: { nomeCurto: string; descricao: string; cor: string; favicon: string; apple: string; icone192: string; icone512: string; mascaravel: string };
  /** o que aparece no menu de cima, além das coleções */
  menu?: { nome: string; href: string }[];
  /** como a loja conta os produtos: ["peça", "peças"] (padrão) ou ["modelo", "modelos"] */
  palavra?: [string, string];
  /** título do catálogo completo (padrão "Todas as peças") */
  todas?: string;
  /** frase ao lado de "Coleções" no início (tema joalheria) */
  fraseColecoes?: string;
  /** primeiro quadro de serviços no início (tema joalheria); padrão: banho de ouro da Infinite */
  servicoProduto?: { titulo: string; texto: string };
  /** campanha com data (ex.: Natal): faixa no início do site só entre inicio e fim (AAAA-MM-DD, horário de SP) */
  campanha?: Campanha;
};

export type Campanha = {
  id: string;
  inicio: string;
  fim: string;
  sobrelinha: string;
  titulo: string;
  texto: string;
  /** frase curta sobre o prazo de entrega */
  prazo?: string;
  /** código de cupom: só aparece no site se existir e estiver ativo no painel (Cupons) */
  cupom?: string;
  /** abre o WhatsApp com esta mensagem */
  whatsapp?: string;
};

const INFINITE: VisualLoja = {
  logoCabecalho: "/lojas/infinite/logo-cabecalho.png",
  logoRodape: "/lojas/infinite/logo-text.png",
  abertura: {
    titulo: ["Um detalhe.", "Outra presença."],
    frase: "Semijoias que acompanham os seus próximos capítulos.",
    imagem: "/lojas/infinite/hero.webp",
    botao: "Explorar coleção",
  },
  paineis: [
    { titulo: "Brincos", frase: "Leveza em cada movimento.", imagem: "/lojas/infinite/brincos-panel.webp", categoria: "brincos" },
    { titulo: "Colares", frase: "Histórias que se conectam.", imagem: "/lojas/infinite/colares-panel.webp", categoria: "colares" },
  ],
  destaque: { titulo: "Linha Masculina", frase: "Presença em cada detalhe.", imagem: "/lojas/infinite/masculina.webp", categoria: "linha-masculina" },
  empresa: {
    razao: "JANAINA DE SOUZA OLIVEIRA",
    cnpj: "53.930.694/0001-22",
    endereco: "Rua Vereador Genésio Alves do Couto, 160 - Cidade Nova, Juatuba/MG - CEP 35675-000",
  },
  app: {
    nomeCurto: "Infinite",
    descricao: "Semijoias Infinite: peças, coleções e seus pedidos na tela inicial.",
    cor: "#0b0b0c",
    favicon: "/lojas/infinite/favicon-32.png",
    apple: "/lojas/infinite/apple-touch-icon.png",
    icone192: "/lojas/infinite/icon-192.png",
    icone512: "/lojas/infinite/icon-512.png",
    mascaravel: "/lojas/infinite/icon-maskable-512.png",
  },
  menu: [
    { nome: "Novidades", href: "/catalogo?ordem=novidades" },
    { nome: "Linha Masculina", href: "/categoria/linha-masculina" },
    { nome: "Quem somos", href: "/quem-somos" },
  ],
  fraseColecoes: "Diferentes formas de expressar o que te faz única.",
  servicoProduto: { titulo: "Banho de ouro 18k", texto: "Brilho que dura, com acabamento antialérgico." },
};

// BG Imports: desde 05/12/2026 no tema escuro da Infinite (joalheria), com os textos da BG e só relógios.
// A abertura usa a foto do relógio mais valioso (não há banner próprio). Quando o dono mandar,
// entram os dados da empresa (empresa: { razao, cnpj, endereco }).
const BG: VisualLoja = {
  abertura: { titulo: ["O tempo passa.", "A presença fica."], frase: "Seu estilo. Sua presença. Seu tempo.", imagem: "", botao: "Ver relógios" },
  menu: [
    { nome: "Novidades", href: "/catalogo?ordem=novidades" },
    { nome: "Quem somos", href: "/quem-somos" },
  ],
  palavra: ["modelo", "modelos"],
  todas: "Todos os modelos",
  fraseColecoes: "Relógios para cada momento do seu dia.",
  servicoProduto: { titulo: "Qualidade premium", texto: "Produtos importados, escolhidos a dedo." },
  campanha: {
    id: "natal-2026",
    inicio: "2026-12-08",
    fim: "2026-12-24",
    sobrelinha: "Natal BG Imports",
    titulo: "O presente que fica no pulso o ano inteiro",
    texto: "Relógios a partir de R$ 229, com desconto no Pix e parcelamento no cartão. Escolha o seu e a gente ajuda a acertar no presente.",
    prazo: "Envio no próximo dia útil. Para chegar antes do Natal, peça até 17/12.",
    cupom: "NATAL",
    whatsapp: "Olá! Quero ajuda para escolher um relógio de presente de Natal.",
  },
  app: {
    nomeCurto: "BG Imports",
    descricao: "BG Imports: relógios e acessórios, coleções e seus pedidos na tela inicial.",
    cor: "#0b0b0c",
    favicon: "/lojas/bg-imports/favicon-32.png",
    apple: "/lojas/bg-imports/apple-touch-icon.png",
    icone192: "/lojas/bg-imports/icon-192.png",
    icone512: "/lojas/bg-imports/icon-512.png",
    mascaravel: "/lojas/bg-imports/icon-maskable-512.png",
  },
};

const VISUAIS: Record<string, VisualLoja> = { infinite: INFINITE, "bg-imports": BG };

export function visualDaLoja(slug: string): VisualLoja {
  return VISUAIS[slug] ?? {};
}

/** logo quadrado da loja para o painel: o ícone do app (feito para caber num quadrado) ou o logo enviado em Ajustes */
export function logoDoPainel(loja: { slug: string; logoUrl: string | null }): string | null {
  return visualDaLoja(loja.slug).app?.icone192 ?? loja.logoUrl ?? null;
}
