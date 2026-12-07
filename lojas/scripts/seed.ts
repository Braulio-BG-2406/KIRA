// Cria as lojas e o primeiro usuário do painel. Pode rodar mais de uma vez.
// Com --demo, também cadastra um catálogo de exemplo (só para testar).
import { eq } from "drizzle-orm";
import { db, fecharDb } from "../src/db";
import { categorias, cupons, lojaCustos, lojas, produtos, usuarios, variantes, movimentosEstoque, FRETE_PADRAO, type Loja } from "../src/db/schema";
import { gerarHashSenha } from "../src/lib/auth-hash";
import { criarSlug } from "../src/lib/texto";
import { CUSTOS_INFINITE } from "../src/lib/custos-infinite";

const LOJAS = [
  {
    slug: "infinite",
    nome: "Infinite Semijoias",
    slogan: "Semijoias para todos os seus momentos.",
    sobre: "Sofisticação, exclusividade e estilo: semijoias com banho de ouro 18k, coleções limitadas e garantia em cada peça.",
    corPrimaria: "#0b0b0c",
    corDestaque: "#b89a67",
    tema: "joalheria" as "elegante" | "moderno" | "relojoaria" | "joalheria",
    instagram: "infinitesemijoiasoficial" as string | undefined,
    whatsapp: "5531975001789" as string | undefined,
    email: "infinitesemijoiasoficial@gmail.com" as string | undefined,
    categorias: ["Brincos", "Colares", "Linha Masculina", "Conjuntos", "Anéis", "Pulseiras", "Acessórios de Luxo", "Tornozeleiras", "Piercings"],
  },
  {
    slug: "bg-imports",
    nome: "BG Imports",
    slogan: "O tempo passa. A presença fica.",
    sobre: "Relógios que unem elegância, qualidade e personalidade, para homens que valorizam estilo em cada detalhe. Seu estilo. Sua presença. Seu tempo.",
    corPrimaria: "#0b0b0c",
    corDestaque: "#b89a67",
    // tema escuro da Infinite desde 05/12/2026 (antes: "relojoaria", claro)
    tema: "joalheria" as const,
    instagram: "bgimports_brasil",
    categorias: ["Relógios", "Pulseiras", "Carteiras", "Cintos", "Óculos", "Correntes", "Kits presente"],
  },
];

type Demo = {
  categoria: string;
  nome: string;
  descricao: string;
  variantes: [string, number, number, number][];
  precoDe?: number;
  destaque?: boolean;
  marca?: string;
  especificacoes?: [string, string][];
  garantia?: string;
  itensInclusos?: string;
};

const GARANTIA_RELOGIO = "12 meses contra defeito de fabricação";
const ESTOJO = "Estojo, manual e certificado de garantia";

// [nome da variação, preço, custo, estoque] em centavos
const DEMO: Record<string, Demo[]> = {
  infinite: [
    { categoria: "Brincos", nome: "Brinco Argola Lisa", descricao: "Argola lisa banhada a ouro 18k. Leve e confortável para o dia todo.", destaque: true,
      variantes: [["Pequena", 5990, 1800, 12], ["Média", 6990, 2100, 10], ["Grande", 7990, 2500, 6]] },
    { categoria: "Brincos", nome: "Brinco Ponto de Luz", descricao: "Zircônia cravejada em garras, banho de ouro 18k.", variantes: [["Padrão", 4990, 1300, 20]] },
    { categoria: "Brincos", nome: "Brinco Gota Cristal", descricao: "Gota de cristal facetado com acabamento polido.", destaque: true,
      variantes: [["Dourado", 8990, 2700, 8], ["Ródio", 8990, 2700, 4]] },
    { categoria: "Colares", nome: "Choker Veneziana", descricao: "Corrente veneziana 40 cm com extensor de 5 cm.", variantes: [["Padrão", 11990, 3600, 9]] },
    { categoria: "Colares", nome: "Colar Coração Vazado", descricao: "Pingente de coração vazado em corrente cartier 45 cm.", destaque: true, variantes: [["Padrão", 9990, 3000, 7]] },
    { categoria: "Colares", nome: "Colar Riviera Zircônias", descricao: "Riviera cravejada com zircônias brancas, fecho gaveta.", precoDe: 32990, variantes: [["Padrão", 28990, 9500, 3]] },
    { categoria: "Anéis", nome: "Anel Solitário", descricao: "Solitário clássico com zircônia de 6 mm.", destaque: true,
      variantes: [["Aro 14", 7990, 2400, 3], ["Aro 16", 7990, 2400, 5], ["Aro 18", 7990, 2400, 4], ["Aro 20", 7990, 2400, 2]] },
    { categoria: "Anéis", nome: "Anel Aparador Cravejado", descricao: "Aparador fino cravejado, combina com solitário.",
      variantes: [["Aro 14", 6990, 2000, 4], ["Aro 16", 6990, 2000, 6], ["Aro 18", 6990, 2000, 2]] },
    { categoria: "Pulseiras", nome: "Pulseira Elos Português", descricao: "Elos portugueses 19 cm, banho de ouro 18k.", variantes: [["Padrão", 13990, 4200, 6]] },
    { categoria: "Conjuntos", nome: "Conjunto Gota", descricao: "Colar e brinco gota com cristal. Ótimo para presente.", precoDe: 21990, destaque: true,
      variantes: [["Dourado", 17990, 5400, 5]] },
  ],
  "bg-imports": [
    // coleção própria: nome e linha da BG, sem marca ou modelo de terceiros
    { categoria: "Relógios", nome: "BG Atlântico", marca: "BG Collection", destaque: true,
      descricao: "Presença, sofisticação e exclusividade no pulso. Acabamento em aço e mostrador azul-turquesa texturizado, para quem quer se destacar em qualquer ocasião.",
      variantes: [["Padrão", 25999, 0, 1]],
      especificacoes: [["Caixa", "Aço inoxidável"], ["Pulseira", "Aço inoxidável"], ["Mostrador", "Azul-turquesa texturizado"]],
      garantia: GARANTIA_RELOGIO, itensInclusos: ESTOJO },
    { categoria: "Relógios", nome: "BG Clássico", marca: "BG Collection", destaque: true,
      descricao: "Design sofisticado e presença marcante. Caixa e pulseira em aço maciço, mostrador sunburst e data com lente de aumento. Quatro cores de mostrador para escolher a sua.",
      variantes: [["Verde Esmeralda", 22990, 0, 2], ["Azul Celeste", 22990, 0, 2], ["Prata Champanhe", 22990, 0, 2], ["Preto Clássico", 22990, 0, 2]],
      especificacoes: [["Caixa", "Aço inoxidável"], ["Pulseira", "Aço inoxidável maciço"], ["Mostrador", "Sunburst"], ["Data", "Com lente de aumento"]],
      garantia: GARANTIA_RELOGIO, itensInclusos: ESTOJO },
    { categoria: "Carteiras", nome: "Carteira Slim Couro", marca: "BG Collection", destaque: true,
      descricao: "Fina, com 6 divisórias para cartões e espaço para notas. Proteção RFID.",
      variantes: [["Preta", 8990, 2800, 12], ["Café", 8990, 2800, 9]],
      especificacoes: [["Material", "Couro legítimo"], ["Medidas", "11 × 8,5 cm"], ["Divisórias", "6 para cartões + 1 para notas"]],
      garantia: "3 meses" },
    { categoria: "Cintos", nome: "Cinto Couro Reversível", marca: "BG Collection",
      descricao: "Um lado preto e outro marrom, fivela giratória em metal escovado.",
      variantes: [["100 cm", 11990, 4000, 5], ["110 cm", 11990, 4000, 6], ["120 cm", 11990, 4000, 3]],
      especificacoes: [["Material", "Couro legítimo"], ["Largura", "3,5 cm"], ["Fivela", "Giratória, metal escovado"]],
      garantia: "3 meses" },
    { categoria: "Pulseiras", nome: "Pulseira Aço e Couro Trançado", marca: "Linha Sport",
      descricao: "Couro trançado com fecho magnético em aço inoxidável.",
      variantes: [["Preta", 6990, 2000, 14], ["Marrom", 6990, 2000, 10]],
      especificacoes: [["Material", "Couro trançado e aço inoxidável"], ["Comprimento", "21 cm"], ["Fecho", "Magnético"]] },
    { categoria: "Óculos", nome: "Óculos de Sol Aviador", marca: "Linha Sport",
      descricao: "Clássico aviador com proteção UV400.",
      variantes: [["Dourado / lente verde", 14990, 4500, 8], ["Preto / lente cinza", 14990, 4500, 6]],
      especificacoes: [["Proteção", "UV400"], ["Armação", "Metal"], ["Lente", "Policarbonato"]],
      garantia: "3 meses", itensInclusos: "Estojo e flanela" },
    { categoria: "Correntes", nome: "Corrente Grumet Aço 60 cm", marca: "BG Collection",
      descricao: "Corrente grumet em aço inoxidável que não escurece.",
      variantes: [["Prata", 9990, 3000, 10], ["Dourada", 10990, 3400, 6]],
      especificacoes: [["Material", "Aço inoxidável 316L"], ["Comprimento", "60 cm"], ["Espessura", "5 mm"]],
      garantia: "6 meses" },
    { categoria: "Kits presente", nome: "Kit Presente Relógio + Carteira", marca: "BG Collection", destaque: true, precoDe: 33980,
      descricao: "Relógio com pulseira de couro e carteira slim, na caixa de presente.",
      variantes: [["Marrom", 29990, 12300, 4]],
      garantia: GARANTIA_RELOGIO, itensInclusos: "Relógio, carteira e caixa de presente" },
  ],
};

async function garantirLoja({ categorias: cats, ...dados }: (typeof LOJAS)[number]): Promise<Loja> {
  const [existente] = await db.select().from(lojas).where(eq(lojas.slug, dados.slug));
  if (existente) return existente;
  // Infinite: frete grátis a partir de R$ 300 em peças, como no site antigo
  const frete = dados.slug === "infinite" ? { ...FRETE_PADRAO, entrega: { ...FRETE_PADRAO.entrega, gratisAcimaCentavos: 30000 } } : FRETE_PADRAO;
  const [nova] = await db.insert(lojas).values({ ...dados, frete }).returning();
  await db.insert(categorias).values(cats.map((nome, ordem) => ({ lojaId: nova.id, nome, slug: criarSlug(nome), ordem })));
  // custos da planilha da Infinite (insumos por peça, comissão e custos fixos), para a DRE
  if (nova.slug === "infinite") await db.insert(lojaCustos).values({ lojaId: nova.id, config: CUSTOS_INFINITE }).onConflictDoNothing();
  console.log(`Loja criada: ${nova.nome} (/loja/${nova.slug})`);
  return nova;
}

async function catalogoDemo(loja: Loja) {
  const ja = await db.select({ id: produtos.id }).from(produtos).where(eq(produtos.lojaId, loja.id)).limit(1);
  if (ja.length) return console.log(`${loja.nome}: já tem produtos, catálogo de exemplo ignorado.`);
  const itens = DEMO[loja.slug] ?? [];
  const cats = new Map((await db.select().from(categorias).where(eq(categorias.lojaId, loja.id))).map((c) => [c.nome, c.id]));
  for (const nome of new Set(itens.map((i) => i.categoria))) {
    if (cats.has(nome)) continue;
    const [c] = await db.insert(categorias).values({ lojaId: loja.id, nome, slug: criarSlug(nome), ordem: cats.size }).returning();
    cats.set(nome, c.id);
  }
  for (const item of itens) {
    const [p] = await db
      .insert(produtos)
      .values({
        lojaId: loja.id,
        categoriaId: cats.get(item.categoria),
        nome: item.nome,
        slug: criarSlug(item.nome),
        descricao: item.descricao,
        destaque: !!item.destaque,
        marca: item.marca ?? null,
        especificacoes: (item.especificacoes ?? []).map(([nome, valor]) => ({ nome, valor })),
        garantia: item.garantia ?? null,
        itensInclusos: item.itensInclusos ?? null,
      })
      .returning();
    for (const [ordem, [nome, preco, custo, estoque]] of item.variantes.entries()) {
      const [v] = await db
        .insert(variantes)
        .values({ produtoId: p.id, nome, precoCentavos: preco, precoDeCentavos: item.precoDe ?? null, custoCentavos: custo, estoque, ordem, sku: `${criarSlug(item.nome).slice(0, 12)}-${ordem + 1}`.toUpperCase() })
        .returning();
      await db.insert(movimentosEstoque).values({ lojaId: loja.id, varianteId: v.id, quantidade: estoque, tipo: "entrada", nota: "Estoque inicial (exemplo)" });
    }
  }
  await db
    .update(lojas)
    .set({
      whatsapp: "11999999999",
      pixChave: "pix@exemplo.com.br",
      pixNome: loja.nome,
      pixCidade: "Sao Paulo",
      frete: { ...FRETE_PADRAO, entrega: { ...FRETE_PADRAO.entrega, valorPadraoCentavos: 2490, porUF: { SP: 1490 }, gratisAcimaCentavos: 29900 } },
      // a BG mostra preço no Pix e parcelamento, que pesam em produto de valor mais alto
      ...(loja.slug === "bg-imports" ? { descontoPixPct: 5, parcelasSemJuros: 6 } : {}),
    })
    .where(eq(lojas.id, loja.id));
  await db.insert(cupons).values({ lojaId: loja.id, codigo: "BEMVINDO10", tipo: "percentual", valor: 10 }).onConflictDoNothing();
  console.log(`${loja.nome}: catálogo de exemplo cadastrado (${itens.length} produtos).`);
}

async function main() {
  const demo = process.argv.includes("--demo");
  for (const dados of LOJAS) {
    const loja = await garantirLoja(dados);
    if (demo) await catalogoDemo(loja);
  }
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const senha = process.env.ADMIN_SENHA;
  if (email && senha) {
    if (senha.length < 10) throw new Error("ADMIN_SENHA precisa ter pelo menos 10 caracteres.");
    const [existe] = await db.select().from(usuarios).where(eq(usuarios.email, email));
    if (!existe) {
      await db.insert(usuarios).values({ nome: email.split("@")[0], email, senhaHash: await gerarHashSenha(senha) });
      console.log(`Usuário do painel criado: ${email}`);
    }
  } else {
    console.log("Defina ADMIN_EMAIL e ADMIN_SENHA para criar o usuário do painel.");
  }
}

main()
  .then(fecharDb)
  .catch(async (e) => {
    console.error(e);
    await fecharDb();
    process.exit(1);
  });
