import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ mode: "serial" });

async function entrarNoPainel(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("E-mail").fill("admin@teste.local");
  await page.getByLabel("Senha").fill("senha-de-teste-e2e");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL("**/admin");
}

let codigoPedido = "";

test("cliente compra no site e recebe o Pix", async ({ page }) => {
  // Infinite no tema joalheria: abertura do site antigo, novidades e sacola
  await page.goto("/loja/infinite");
  await expect(page.getByRole("heading", { name: /Um detalhe\.\s*Outra presença\./ })).toBeVisible();
  await page.getByRole("link", { name: /Anel Solitário/ }).first().click();
  await page.getByRole("button", { name: "Aro 18" }).click();
  await page.getByRole("button", { name: "Aumentar quantidade" }).click();
  await page.getByRole("button", { name: "Adicionar à sacola" }).click();
  await expect(page.getByRole("status")).toContainText("Adicionado");
  await page.getByRole("link", { name: "Ver sacola" }).click();
  await expect(page.getByText("Aro 18")).toBeVisible();
  await page.getByRole("link", { name: "Finalizar compra" }).click();

  await page.getByRole("textbox", { name: "Nome completo", exact: true }).fill("Maria Teste");
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill("maria@teste.com");
  await page.getByRole("textbox", { name: "WhatsApp", exact: true }).fill("(11) 98888-7777");
  await page.getByRole("textbox", { name: "CEP", exact: true }).fill("01001-000");
  await page.getByRole("textbox", { name: "Rua", exact: true }).fill("Praça da Sé");
  await page.getByRole("textbox", { name: "Número", exact: true }).fill("100");
  await page.getByRole("textbox", { name: "Bairro", exact: true }).fill("Sé");
  await page.getByRole("textbox", { name: "Cidade", exact: true }).fill("São Paulo");
  await page.getByRole("combobox", { name: "UF" }).selectOption("SP");
  // frete de SP no catálogo de exemplo: R$ 14,90, e a entrega já vem marcada
  await expect(page.getByRole("radio", { name: /^Entrega/ })).toBeChecked();
  await expect(page.getByText("R$ 14,90").first()).toBeVisible();
  await page.getByPlaceholder("Cupom").fill("bemvindo10");
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page.getByText("Cupom BEMVINDO10")).toBeVisible();
  await page.getByRole("button", { name: "Fechar pedido" }).click();

  await page.waitForURL(/\/pedido\/[A-Z0-9]+$/);
  codigoPedido = page.url().split("/").pop()!;
  await expect(page.getByRole("heading", { name: "Pedido recebido!" })).toBeVisible();
  // 2 × 79,90 = 159,80 − 10% (15,98) + 14,90 = 158,72
  await expect(page.getByText("Total: R$ 158,72")).toBeVisible();
  await expect(page.getByAltText("QR Code do Pix")).toBeVisible();
  await expect(page.locator("p.font-mono")).toContainText("br.gov.bcb.pix");
});

test("Infinite: catálogo em páginas, páginas institucionais, endereços antigos e app", async ({ page }) => {
  await page.goto("/loja/infinite/catalogo");
  await expect(page.getByRole("heading", { name: "Todas as peças" })).toBeVisible();
  await page.getByRole("link", { name: "Brincos", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Brincos" })).toBeVisible();
  // endereço antigo de coleção leva à coleção nova
  await page.goto("/loja/infinite/catalogo/colares");
  await expect(page).toHaveURL(/\/loja\/infinite\/categoria\/colares$/);
  await page.goto("/loja/infinite/troca-e-devolucao");
  await expect(page.getByRole("heading", { name: "Compra e troca", level: 1 })).toBeVisible();
  await expect(page.getByText("CNPJ 53.930.694/0001-22").first()).toBeVisible();
  const manifesto = await (await page.request.get("/loja/infinite/manifest.webmanifest")).json();
  expect(manifesto.short_name).toBe("Infinite");
  expect((await page.request.get(manifesto.icons[0].src)).status()).toBe(200);
});

test("BG Imports: catálogo em páginas, páginas de ajuda e app", async ({ page }) => {
  await page.goto("/loja/bg-imports/catalogo");
  await expect(page.getByRole("heading", { name: "Todos os modelos" })).toBeVisible();
  await expect(page.getByText(/\d+ modelos/)).toBeVisible();
  await page.goto("/loja/bg-imports/troca-e-devolucao");
  await expect(page.getByRole("heading", { name: "Troca, devolução e garantia", level: 1 })).toBeVisible();
  // sem CNPJ cadastrado, a linha some em vez de aparecer pela metade
  await expect(page.getByText("CNPJ")).toHaveCount(0);
  // página só da Infinite não existe na BG
  expect((await page.request.get("/loja/bg-imports/seja-revendedora")).status()).toBe(404);
  const manifesto = await (await page.request.get("/loja/bg-imports/manifest.webmanifest")).json();
  expect(manifesto.short_name).toBe("BG Imports");
});

test("loja confirma o pagamento, envia e o cliente acompanha", async ({ page }) => {
  await entrarNoPainel(page);
  await page.goto("/admin/pedidos");
  await page.getByRole("link", { name: "#1" }).click();
  await expect(page.getByText("Maria Teste")).toBeVisible();
  await page.getByRole("button", { name: "Confirmar pagamento" }).click();
  await expect(page.getByText("Pagamento registrado.")).toBeVisible();
  await page.locator("select[name=status]").selectOption("enviado");
  await page.getByPlaceholder("Código de rastreio (opcional)").fill("AA123456789BR");
  await page.getByRole("button", { name: "Atualizar status" }).click();
  await expect(page.getByText("Status atualizado.")).toBeVisible();

  await page.goto("/admin/financeiro");
  await expect(page.getByRole("link", { name: "Pedido #1" })).toBeVisible();

  await page.goto(`/loja/infinite/pedido/${codigoPedido}`);
  await expect(page.getByRole("heading", { name: "Enviado" })).toBeVisible();
  await expect(page.getByText("AA123456789BR").first()).toBeVisible();
});

test("cliente avalia a compra, a loja aprova e a avaliação aparece no site; vídeo na página inicial", async ({ page }) => {
  // pedido #1 (Infinite) já está pago: a página do pedido pede a avaliação
  await page.goto(`/loja/infinite/pedido/${codigoPedido}`);
  await expect(page.getByRole("heading", { name: "Avalie sua compra" })).toBeVisible();
  await page.getByRole("button", { name: "5 estrelas" }).click();
  await page.getByRole("textbox", { name: "Seu nome" }).fill("Maria Teste Souza");
  await page.getByRole("textbox", { name: "Cidade (opcional)" }).fill("São Paulo");
  await page.getByRole("textbox", { name: /Conte como foi/ }).fill("Anel lindo, chegou antes do prazo!");
  await page.getByRole("button", { name: "Enviar avaliação" }).click();
  await expect(page.getByRole("heading", { name: "Obrigado pela sua avaliação!" })).toBeVisible();
  // antes da aprovação, nada no site
  await page.goto("/loja/infinite");
  await expect(page.getByText("Anel lindo, chegou antes do prazo!")).toHaveCount(0);

  await entrarNoPainel(page);
  await page.goto("/admin/avaliacoes");
  await expect(page.getByText("1 avaliação espera sua aprovação")).toBeVisible();
  await page.getByRole("button", { name: "publicar no site" }).click();
  await expect(page.getByText("Avaliação publicada no site.")).toBeVisible();

  // vídeo curto enviado pelo painel
  await page.goto("/admin/videos");
  const mp4 = Buffer.concat([Buffer.from("000000186674797069736f6d", "hex"), Buffer.alloc(2000)]);
  await page.locator("input[name=video]").setInputFiles({ name: "pulso.mov", mimeType: "video/quicktime", buffer: mp4 });
  await page.getByPlaceholder("Ex.: Relógio Aviador no pulso").fill("Anel no dedo");
  await page.getByRole("button", { name: "Enviar vídeo" }).click();
  await expect(page.getByText("Vídeo enviado.")).toBeVisible();

  await page.goto("/loja/infinite");
  await expect(page.getByRole("heading", { name: "O que dizem nossos clientes" })).toBeVisible();
  await expect(page.getByText("Anel lindo, chegou antes do prazo!")).toBeVisible();
  // só o primeiro nome e a inicial
  await expect(page.getByText("Maria S.")).toBeVisible();
  await expect(page.getByText("✓ Compra verificada")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Veja no pulso" })).toBeVisible();
  const video = page.locator("#videos video").first();
  const src = (await video.getAttribute("src"))!.replace(/#.*$/, "");
  const parte = await page.request.get(src, { headers: { Range: "bytes=0-9" } });
  expect(parte.status()).toBe(206);
  expect(parte.headers()["content-type"]).toBe("video/mp4");

  // rodapé: selo de site seguro, formas de pagamento e a nota dos clientes
  const rodape = page.locator("#rodape");
  await expect(rodape.getByText("Site seguro")).toBeVisible();
  await expect(rodape.getByRole("img", { name: "Pix" })).toBeVisible();
  await expect(rodape.getByText(/5 de 5 · 1 avaliação de clientes/)).toBeVisible();
});

test("venda pelo WhatsApp no painel baixa o estoque", async ({ page }) => {
  await entrarNoPainel(page);
  await page.goto("/admin/pedidos/novo");
  await page.getByLabel("Buscar produto").fill("ponto de luz");
  await page.getByRole("button", { name: /Brinco Ponto de Luz/ }).click();
  await page.getByLabel("Quantidade").fill("3");
  await page.locator("section").filter({ hasText: "Cliente" }).getByLabel("Nome").fill("Joana do Zap");
  await page.getByRole("button", { name: "Registrar venda" }).click();
  await expect(page.getByText("Venda registrada.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pedido #2" })).toBeVisible();

  await page.goto("/admin/estoque");
  await expect(page.getByRole("cell", { name: "-3" })).toBeVisible();
});

test("cadastro de produto com foto aparece na vitrine", async ({ page }) => {
  await entrarNoPainel(page);
  await page.goto("/admin/produtos/novo");
  await page.getByLabel("Nome").fill("Tornozeleira Estrela");
  await page.getByLabel("Marca").fill("Infinite");
  await page.getByLabel("Preço (R$)").fill("59,90");
  await page.getByLabel("Estoque").fill("4");
  // PNG 1×1, enviado junto com o cadastro
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.locator("input[name=fotos]").setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Salvar produto" }).click();
  await expect(page.getByText("Produto salvo.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Fotos" })).toBeVisible();

  await page.goto("/loja/infinite/busca?q=tornozeleira");
  const foto = page.getByRole("img", { name: "Tornozeleira Estrela" });
  await expect(foto).toBeVisible();
  const src = await foto.getAttribute("src");
  const resp = await page.request.get(src!);
  expect(resp.headers()["content-type"]).toBe("image/png");

  // com foto, o produto entra no feed do Google/Instagram
  const feed = await page.request.get("/loja/infinite/feed.xml");
  expect(feed.status()).toBe(200);
  expect(await feed.text()).toContain("<g:title>Tornozeleira Estrela</g:title>");
});

test("BG Imports: tema escuro com os textos da BG e desconto no Pix no pedido", async ({ page }) => {
  await page.goto("/loja/bg-imports");
  await expect(page.getByRole("heading", { level: 1, name: /O tempo passa\.\s*A presença fica\./ })).toBeVisible();
  await expect(page.getByText("Seu estilo. Sua presença. Seu tempo.")).toBeVisible();
  // nada de texto de semijoia na BG
  await expect(page.getByText(/banho de ouro|te faz única/i)).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Ver os \d+ modelos/ })).toBeVisible();
  // menu em tela cheia com as coleções
  await page.getByRole("button", { name: "Abrir menu" }).click();
  await expect(page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "Todos os modelos" })).toBeVisible();
  await page.goto("/loja/bg-imports/produto/bg-atlantico");
  await expect(page.getByRole("heading", { level: 1, name: "BG Atlântico" })).toBeVisible();
  await expect(page.getByText("no Pix (5% de desconto)")).toBeVisible();
  await expect(page.getByText("Especificações")).toBeVisible();
  await page.getByRole("button", { name: "Adicionar à sacola" }).click();
  await expect(page.getByText("Adicionado à sacola.")).toBeVisible();
  await page.goto("/loja/bg-imports/checkout");
  await page.getByRole("textbox", { name: "Nome completo", exact: true }).fill("Carlos Teste");
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill("carlos@teste.com");
  await page.getByRole("textbox", { name: "WhatsApp", exact: true }).fill("(11) 97777-6666");
  await page.getByRole("radio", { name: /Retirar/ }).check();
  await page.getByRole("radio", { name: /Pix com 5% de desconto/ }).check();
  await expect(page.getByText("Desconto no Pix (5%)")).toBeVisible();
  await page.getByRole("button", { name: "Fechar pedido" }).click();
  await page.waitForURL(/\/pedido\/[A-Z0-9]+$/);
  // 259,99 − 5% (13,00) = 246,99
  await expect(page.getByText("Total: R$ 246,99")).toBeVisible();
});

test("BG Imports: a Kira cadastra o relógio, o cliente compra direto e acha o pedido sem cadastro", async ({ page, request }) => {
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const corpo = { nome: "BG Navigator Preto", precoCentavos: 38900, estoque: 2, descricao: "Caixa de 44 mm em aço escovado.", categoria: "relogios", imagemBase64: png, mimeType: "image/png" };
  expect((await request.post("/api/kira/produtos?loja=bg-imports", { data: corpo })).status()).toBe(401);
  const r = await request.post("/api/kira/produtos?loja=bg-imports", { data: corpo, headers: { Authorization: "Bearer token-de-teste-da-kira-123" } });
  expect(r.status()).toBe(201);
  const novo = await r.json();
  expect(novo).toMatchObject({ ok: true, slug: "bg-navigator-preto", avisos: [] });
  expect(novo.link).toMatch(/\/loja\/bg-imports\/produto\/bg-navigator-preto$/);
  expect((await request.get(novo.imagem)).headers()["content-type"]).toBe("image/png");

  // o link devolvido abre a página do produto, com a foto
  await page.goto(new URL(novo.link).pathname);
  await expect(page.getByRole("heading", { level: 1, name: "BG Navigator Preto" })).toBeVisible();
  await page.getByRole("button", { name: "Comprar agora" }).click();
  await page.waitForURL(/\/checkout$/);
  await expect(page.getByText("BG Navigator Preto")).toBeVisible();
  await page.getByRole("textbox", { name: "Nome completo", exact: true }).fill("Paulo Teste");
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill("paulo@teste.com");
  await page.getByRole("textbox", { name: "WhatsApp", exact: true }).fill("(11) 96666-5555");
  await page.getByRole("radio", { name: /Retirar/ }).check();
  await page.getByRole("radio", { name: /Pix com 5% de desconto/ }).check();
  await page.getByRole("button", { name: "Fechar pedido" }).click();
  await page.waitForURL(/\/pedido\/[A-Z0-9]+$/);
  const codigo = page.url().split("/").pop()!;
  await expect(page.getByAltText("QR Code do Pix")).toBeVisible();

  // "Acompanhar pedido": sem conta, os pedidos deste aparelho aparecem na lista
  await page.goto("/loja/bg-imports/pedido");
  await expect(page.getByRole("heading", { name: "Seus pedidos neste aparelho" })).toBeVisible();
  await page.getByRole("link", { name: new RegExp(`código ${codigo}`) }).click();
  await expect(page).toHaveURL(new RegExp(`/pedido/${codigo}$`));
  // endereço "minha conta" leva ao acompanhamento
  await page.goto("/loja/bg-imports/conta");
  await expect(page).toHaveURL(/\/loja\/bg-imports\/pedido$/);
});

test("site mostra quantas pessoas estão vendo agora (número real)", async ({ browser }) => {
  const a = await browser.newContext();
  const b = await browser.newContext();
  const pa = await a.newPage();
  const pb = await b.newPage();
  // produto que nenhum outro teste abre
  const presenca = pa.waitForResponse((r) => r.url().includes("/presenca"));
  await pa.goto("/loja/bg-imports/produto/bg-classico");
  await presenca;
  // sozinho, não aparece nada
  await expect(pa.getByText(/pessoas vendo este produto agora/)).toHaveCount(0);
  await pb.goto("/loja/bg-imports/produto/bg-classico");
  await expect(pb.getByText("2 pessoas vendo este produto agora")).toBeVisible();
  await pb.goto("/loja/bg-imports");
  await expect(pb.getByText(/\d+ pessoas no site agora/)).toBeVisible();
  await a.close();
  await b.close();
});

test("painel: Mercado Pago se liga pelo painel", async ({ page }) => {
  await entrarNoPainel(page);
  await page.goto("/admin/configuracoes");
  await expect(page.getByText("Desligado. Ligue para aceitar cartão de crédito no site.")).toBeVisible();
  await page.getByPlaceholder("APP_USR-...").fill("não é um token");
  await page.getByRole("button", { name: "Ligar Mercado Pago" }).click();
  await expect(page.getByText("Isso não parece um Access Token do Mercado Pago")).toBeVisible();
});

test("painel enxuto: canais e abas", async ({ page }) => {
  await entrarNoPainel(page);
  await page.goto("/admin/canais");
  await expect(page.getByRole("heading", { name: "Canais de venda" })).toBeVisible();
  await expect(page.getByText("Feed de produtos (Merchant Center)")).toBeVisible();
  await page.goto("/admin/canais/mercadolivre");
  await expect(page.getByText("ML_CLIENT_ID")).toBeVisible();
  await page.goto("/admin/estoque");
  await expect(page.getByRole("link", { name: "Categorias" })).toBeVisible();
});

test("estoque esgotado não deixa comprar", async ({ page, request }) => {
  const r = await request.post("/api/loja/bg-imports/pedidos", {
    data: {
      cliente: { nome: "Teste", email: "t@t.com", telefone: "11999990000" },
      entrega: { metodo: "retirada" },
      itens: [{ varianteId: 999999, quantidade: 1 }],
      pagamento: "pix",
    },
  });
  expect(r.status()).toBe(409);
  expect((await r.json()).erro).toContain("não existe");
});

test("API da Kira exige token e devolve o resumo", async ({ request }) => {
  expect((await request.get("/api/kira/resumo")).status()).toBe(401);
  const r = await request.get("/api/kira/resumo", { headers: { Authorization: "Bearer token-de-teste-da-kira-123" } });
  expect(r.status()).toBe(200);
  const dados = await r.json();
  const infinite = dados.lojas.find((l: { loja: { slug: string } }) => l.loja.slug === "infinite");
  expect(infinite.mes.pedidos).toBe(2);
});

test("painel exige login", async ({ page }) => {
  await page.goto("/admin/pedidos");
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect((await page.request.get("/admin/exportar?tipo=pedidos")).status()).toBe(401);
});

test("painel: cores dos ícones chegam ao site", async ({ page }) => {
  await entrarNoPainel(page);
  await page.goto("/admin/configuracoes");
  await expect(page.getByText("Ícones e botões do site")).toBeVisible();
  await page.locator('input[name="fundo"]').fill("#123456");
  await page.locator('input[name="cor"]').fill("#ffcc00");
  await page.locator('select[name="formato"]').selectOption("quadrado");
  await page.getByRole("button", { name: "Salvar ícones" }).click();
  await expect(page.getByText("Ícones atualizados")).toBeVisible();

  await page.goto("/loja/infinite");
  const busca = page.locator('header [data-icone="busca"]');
  await expect(busca).toBeVisible();
  await expect(busca).toHaveCSS("background-color", "rgb(18, 52, 86)");
  await expect(busca).toHaveCSS("color", "rgb(255, 204, 0)");
  await expect(busca).toHaveCSS("border-radius", "10px");
  await expect(page.locator('a[aria-label="Falar no WhatsApp"] [data-icone="whatsapp"]')).toBeVisible();
  await expect(page.locator('[data-icone="entrega"]').first()).toBeVisible();
  await expect(page.locator('footer [data-icone="seguro"]')).toBeVisible();

  // volta ao padrão para não mexer nos outros testes
  await page.goto("/admin/configuracoes");
  await page.locator('select[name="formato"]').selectOption("redondo");
  await page.getByLabel("Voltar às cores padrão (dourado)").check();
  await page.getByRole("button", { name: "Salvar ícones" }).click();
  await expect(page.getByText("Ícones atualizados")).toBeVisible();
});

test("painel: fotos da página inicial (abertura e painel da coleção)", async ({ page }) => {
  await entrarNoPainel(page);
  await page.goto("/admin/configuracoes");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.getByLabel("Foto da abertura").setInputFiles({ name: "abertura.png", mimeType: "image/png", buffer: png });
  await page.getByLabel("Foto: Coleção 1").setInputFiles({ name: "painel.png", mimeType: "image/png", buffer: png });
  await page.getByLabel("Coleção: Coleção 1").selectOption("colares");
  await page.locator('input[name="p1_frase"]').fill("Para quem chega primeiro.");
  await page.getByRole("button", { name: "Salvar fotos" }).click();
  await expect(page.getByText("Fotos da página inicial atualizadas")).toBeVisible();

  await page.goto("/loja/infinite");
  await expect(page.locator('section img[src^="/uploads/"]').first()).toBeVisible();
  const painel = page.locator('#colecoes a[href$="/categoria/colares"]').first();
  await expect(painel).toContainText("Para quem chega primeiro.");
  await expect(painel.locator("img")).toHaveAttribute("src", /^\/uploads\//);

  // tira as fotos para não mexer nos outros testes
  await page.goto("/admin/configuracoes");
  await page.locator('input[name="abertura_remover"]').check();
  await page.locator('input[name="p1_foto_remover"]').check();
  await page.getByRole("button", { name: "Salvar fotos" }).click();
  await expect(page.getByText("Fotos da página inicial atualizadas")).toBeVisible();
});

test("Kira cadastra a grade de cores: cada cor com foto, e a foto troca ao escolher a cor", async ({ page, request }) => {
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const r = await request.post("/api/kira/produtos?loja=bg-imports", {
    headers: { Authorization: "Bearer token-de-teste-da-kira-123" },
    data: {
      nome: "Pulseira Couro Cores",
      precoCentavos: 6990,
      descricao: "Couro legítimo.",
      categoria: "pulseiras",
      variacoes: [
        { nome: "Preto", estoque: 2, imagemBase64: png },
        { nome: "Marrom", estoque: 3, imagemBase64: png },
      ],
    },
  });
  expect(r.status()).toBe(201);
  const novo = await r.json();
  const marrom = new URL(novo.variacoes[1].imagem).pathname;

  await page.goto(new URL(novo.link).pathname);
  const principal = page.locator(".aspect-square img").first();
  await expect(principal).toHaveAttribute("src", new URL(novo.variacoes[0].imagem).pathname);
  await page.getByRole("button", { name: "Marrom" }).click();
  await expect(principal).toHaveAttribute("src", marrom);
});
