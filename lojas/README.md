# Lojas: site de vendas + ERP

Uma plataforma só para as duas lojas, **Infinite Semijoias** (semijoias) e **BG Imports** (relógios e acessórios masculinos). Cada loja tem a própria vitrine, com nome, cores, logo, estilo e domínio dela, e o mesmo painel de gestão cuida das duas. Dá para criar mais lojas pelo painel.

O estoque é um só para o site, o Mercado Livre e a Shopee: vendeu em um canal, baixa em todos.

## O que já funciona

**Vitrine (o que o cliente vê)**
- Quatro estilos: **joalheria** (Infinite), **elegante**, **moderno** e **relojoaria** (BG, inspirado nas grandes relojoarias):
  - **joalheria** (Infinite, trazida do site antigo infinitesemijoias.store): fundo quase preto, dourado e marfim, Cormorant Garamond e DM Sans;
    abertura "Um detalhe. Outra presença.", coleções em painéis com foto, novidades, linha masculina, catálogo em páginas de 36 peças,
    página de produto com "Adicionar à sacola" e "Comprar agora", páginas institucionais (quem somos, onde comprar, contato,
    seja revendedora, entregas, compra e troca, disposições legais, termos, privacidade) e app para instalar na tela inicial.
    Banners, logos e dados da empresa ficam em `src/lib/visual.ts` e `public/lojas/<slug>/`; os textos das páginas, em `src/lib/paginas.ts`.
    Os endereços do site antigo continuam funcionando (`/catalogo/brincos`, `/produto/...`, `/conta`, `/catalogo?q=`);
  - **relojoaria** (BG):
- As fontes ficam dentro do projeto, sem depender do Google Fonts.
- Página de produto com variações (aro, cor, pulseira…), fotos, marca, ficha técnica, garantia e "vem com"
- Preço no Pix com desconto e parcelas sem juros (configuráveis por loja), filtro por marca e ordenação por preço
- Carrinho e checkout com CEP automático (ViaCEP), frete por estado, frete grátis acima de um valor, retirada e cupom de desconto
- Pagamento por **Pix** (QR Code e copia e cola gerados com o valor do pedido, sem taxa), **Mercado Pago** (cartão, Pix e boleto, com confirmação automática) ou **combinar pelo WhatsApp**
- Página do pedido para o cliente acompanhar o andamento e o rastreio
- Botão de WhatsApp em todas as páginas
- Funciona bem no celular

**Painel (ERP), em `/admin`**: 7 seções (Início, Vendas, Produtos, Compras, Financeiro, Canais e Ajustes), com abas dentro de cada uma. No celular, tem barra fixa embaixo com o botão + de nova venda.
- Início: vendas do dia e do mês, lucro bruto, o que enviar e estoque baixo
- Pedidos: confirmar pagamento, separar, enviar com código de rastreio, entregar, cancelar (o estoque volta sozinho), imprimir, chamar o cliente no WhatsApp
- Nova venda: registra as vendas do WhatsApp, do Instagram e do balcão, com baixa no estoque. Aceita leitor de código de barras.
- Produtos: cadastro simples por padrão (preço e estoque na mesma tela, fotos junto). As variações aparecem só quando você marca "tem variações". Também tem código de barras, marca, ficha técnica, garantia, legenda pronta para Instagram e WhatsApp, e importação por planilha.
- Estoque: entradas, saídas, contagem, histórico de cada movimento e valor parado em estoque
- Clientes: cadastro automático pela compra e histórico de pedidos
- Compras e fornecedores: a entrada da mercadoria soma ao estoque, recalcula o custo médio (com o frete rateado) e lança a conta a pagar
- Financeiro: contas a pagar e a receber por mês, atrasadas em vermelho. As vendas pagas entram sozinhas.
- Cupons de desconto (% ou R$), com validade, mínimo e limite de usos
- Relatórios por período (por dia, por canal, por forma de pagamento, produtos mais vendidos com margem) e exportação em CSV, que abre no Excel
- Configurações: dados da loja, cores, logo, Pix, frete, equipe, troca de senha e criação de lojas novas
- Pedido do site não pago em 48 h (configurável) é cancelado e o estoque volta

**Canais de venda** (Painel → Canais)
- **Mercado Livre**: conecta a conta da loja, publica produtos (com fotos, ficha, marca e código de barras) ou vincula anúncios que já existem. O estoque e o preço (com acréscimo opcional para a comissão) vão sozinhos, e as vendas de lá entram como pedido na loja.
- **Shopee**: conecta a loja, vincula os anúncios, sincroniza estoque e preço e importa as vendas. Publicar pela plataforma fica para depois: os anúncios são criados no Seller Center e vinculados aqui.
- **Google**: feed de produtos para o Merchant Center (aparece de graça na aba Shopping e serve de base para o Google Ads), mapa do site, dados estruturados nos produtos, verificação do Search Console e Google Analytics.
- **Instagram e Facebook**: o mesmo feed vira o catálogo do Commerce Manager (para marcar produtos nos posts), além do Pixel da Meta e da verificação de domínio. A Kira posta no Instagram com foto, link e legenda da loja.

**Para a Kira**: uma API só de leitura (veja abaixo) para ela responder "quanto vendi hoje?", "tem pedido para enviar?" ou "o que está acabando?", e para montar posts.

## Catálogo trazido do site antigo da Infinite

A pasta `migracao-infinite/` (na raiz do repositório) tem as 469 peças do site antigo, com opções, códigos, preços,
estoque e 424 fotos. Para colocar na loja:

```bash
npx tsx scripts/importar-catalogo.ts infinite ../migracao-infinite          # no computador
bash scripts/vps-importar-catalogo.sh                                      # na VPS (depois do instalador)
```

Pode rodar de novo: peça que já existe é pulada (com `--atualizar`, recebe preço e estoque do arquivo).

## Rodar no computador

Precisa de Node 20+ e PostgreSQL.

```bash
cd lojas
cp .env.example .env            # ajuste DATABASE_URL, ADMIN_EMAIL e ADMIN_SENHA
npm install
npm run db:migrate              # cria as tabelas
npm run db:demo                 # cria as 2 lojas, o seu usuário e um catálogo de EXEMPLO
npm run dev
```

- Vitrines: http://localhost:3000/loja/infinite e http://localhost:3000/loja/bg-imports
- Painel: http://localhost:3000/admin

Para começar sem produtos de exemplo, use `npm run db:seed` no lugar de `db:demo`.

## Colocar na VPS (Docker)

### Instalação automática (VPS da Kira, com Caddy)

Na VPS que já roda o n8n com Caddy, um comando instala tudo, como root:

```bash
curl -fsSL https://raw.githubusercontent.com/Braulio-BG-2406/KIRA/refs/heads/claude/trusting-davinci-9g9zzb/lojas/scripts/instalar-vps.sh -o instalar-lojas.sh
bash instalar-lojas.sh
```

O instalador:
- pede o e-mail e a senha do painel (a senha não fica gravada no servidor);
- cria 2 GB de swap, se faltar memória para montar a loja;
- baixa o código em `/opt/kira-lojas`, gera o `.env` com senhas aleatórias e sobe banco e lojas;
- acrescenta um bloco no Caddyfile do n8n, sem mexer no que já existe. Se o Caddy recusar, ele volta o arquivo como estava.

Sem domínio próprio, as lojas ficam em endereços gratuitos com o IP da VPS, como `https://bgimports.177-153-67-118.sslip.io`. Rodar o instalador de novo atualiza o código sem perder dados.

Depois de instalado, dois comandos ajudam no dia a dia (também como root, na VPS):
- `bash scripts/vps-dominio.sh bgimports.com.br bg-imports` liga um domínio próprio a uma loja (ou `painel.seudominio.com.br painel` para o painel). Confere o DNS, acrescenta os nomes no Caddy e reinicia só as lojas.
- `bash scripts/vps-senha-painel.sh` troca a senha de quem esqueceu ou cria um acesso ao painel para outra pessoa.

Os dois estão em `/opt/kira-lojas/lojas/scripts/` depois da próxima atualização, ou podem ser baixados direto do GitHub (veja o começo de cada arquivo).

### Instalação manual

Na VPS (a mesma do n8n serve):

```bash
git clone <este repositório> && cd KIRA/lojas
cp .env.example .env
nano .env        # DB_SENHA, ADMIN_EMAIL, ADMIN_SENHA, APP_URL, LOJA_DOMINIOS, KIRA_API_TOKEN
docker compose up -d --build
```

A plataforma sobe só para dentro da VPS (`127.0.0.1:3000`). Para publicar com HTTPS, aponte os domínios no proxy que você já usa. Exemplo com **Caddy**:

```
infinitesemijoias.com.br, www.infinitesemijoias.com.br, bgimports.com.br, www.bgimports.com.br, painel.seudominio.com.br {
    reverse_proxy 127.0.0.1:3000
}
```

No `.env`, diga qual domínio é de qual loja:

```
APP_URL=https://painel.seudominio.com.br
LOJA_DOMINIOS=infinitesemijoias.com.br=infinite,www.infinitesemijoias.com.br=infinite,bgimports.com.br=bg-imports,www.bgimports.com.br=bg-imports
```

No DNS de cada domínio, crie um registro **A** apontando para o IP da VPS. Enquanto o domínio não estiver pronto, as lojas já funcionam em `https://<APP_URL>/loja/infinite`.

Para atualizar depois: `git pull && docker compose up -d --build`. As migrações rodam sozinhas.

### Backup

Os dados ficam no volume `banco` (PostgreSQL) e as fotos no volume `fotos`. Exemplo de backup diário do banco:

```bash
docker compose exec -T db pg_dump -U lojas lojas | gzip > backup-lojas-$(date +%F).sql.gz
```

Esse comando pode entrar no backup de domingo que a Kira já faz no n8n.

## Pagamentos

**Pix**: em Configurações → Pagamento, informe a chave, o nome do recebedor e a cidade. O cliente recebe QR Code e copia e cola com o valor exato e o número do pedido. Quando o dinheiro cair, clique em **Confirmar pagamento** no pedido. Não tem taxa.

**Mercado Pago**: pegue o *Access Token* de produção em mercadopago.com.br/developers (Suas integrações → crie uma aplicação Checkout Pro → Credenciais de produção) e cole em **Configurações → Mercado Pago** no painel. O painel confere o token no Mercado Pago antes de salvar e nunca o mostra de volta (só os 4 últimos caracteres). Ele fica na tabela `loja_pagamentos`, fora da tabela `lojas`, para não ir junto com os dados da loja para as telas.

Também dá para deixar no servidor, no `.env` (vale mais que o do painel):

```
MERCADOPAGO_TOKEN_INFINITE=APP_USR-...
MERCADOPAGO_TOKEN_BG_IMPORTS=APP_USR-...
```

A opção aparece sozinha no checkout. O aviso de pagamento chega em `APP_URL/api/pagamentos/mercadopago/<loja>`, e o pedido vira "Pago" sozinho. A plataforma sempre confere o pagamento direto na API do Mercado Pago antes de aceitar. O `APP_URL` precisa ser público e com https.

## Mercado Livre e Shopee

**Mercado Livre** (uma vez, vale para as duas lojas):
1. Em [developers.mercadolivre.com.br/devcenter](https://developers.mercadolivre.com.br/devcenter), crie um aplicativo.
2. URI de redirect: `APP_URL/api/canais/mercadolivre/retorno`. Notificações: `APP_URL/api/canais/mercadolivre/notificacoes`, tópico **orders_v2**.
3. Coloque `ML_CLIENT_ID` e `ML_CLIENT_SECRET` no `.env` e reinicie.
4. No painel, em cada loja: Canais → Mercado Livre → **Conectar**.

**Shopee**:
1. Cadastre-se em [open.shopee.com](https://open.shopee.com) e crie o app. A Shopee precisa aprovar.
2. Redirect: `APP_URL/api/canais/shopee/retorno`. Push: `APP_URL/api/canais/shopee/notificacoes` (status de pedido).
3. Coloque `SHOPEE_PARTNER_ID` e `SHOPEE_PARTNER_KEY` no `.env` e reinicie. Depois, Canais → Shopee → **Conectar**.

Os pedidos chegam pelos avisos dos marketplaces e, como rede de segurança, pela manutenção de 15 em 15 minutos. Venda de produto sem vínculo cai no produto da loja com o mesmo **SKU**. Se nada casar, o painel avisa.

O código das integrações segue a documentação oficial e foi testado com as APIs simuladas. A primeira conexão com a conta real é o teste de verdade: se o Mercado Livre exigir algum dado da categoria ao publicar, o erro aparece na tela.

## Google e Instagram

Tudo fica em Canais, com o passo a passo:
- **Feed**: `https://seu-dominio/feed.xml`. Use no Merchant Center (Google) e no Commerce Manager (Meta). Produto sem foto fica fora, porque Google e Meta recusam.
- **Mapa do site**: `https://seu-dominio/sitemap.xml`, para o Search Console.
- **Códigos**: verificação do Search Console, Google Analytics (G-…), Pixel da Meta e verificação de domínio da Meta. A compra concluída é avisada ao Google e à Meta, para medir os anúncios.

## Trazer o catálogo do MarketUP

Exporte os produtos do MarketUP (ou de qualquer planilha) em CSV e use **Produtos → Importar**. As colunas aceitas são `nome, marca, categoria, variacao, sku, codigo_barras, preco, preco_de, custo, estoque, descricao, ficha, garantia, vem_com, ativo`, e só `nome` e `preco` são obrigatórias. Peça ainda sem preço entra com `ativo` = `nao` e fica como rascunho. A coluna `ficha` vira a ficha técnica, no formato `Caixa: aço | Vidro: mineral`. Linhas com o mesmo nome viram variações do mesmo produto, e um SKU que já existe atualiza preço e estoque. Em Relatórios, "Produtos e estoque (CSV)" sai nesse mesmo formato, então dá para editar no Excel e importar de volta.

## Coleção própria (BG)

A BG vende relógios com nome e linha próprios, inspirados na alta relojoaria. O sistema ajuda a manter isso dentro da lei e das regras das plataformas:
- **Trava de marcas**: produto cujo nome, descrição, ficha ou variação cita marca ou modelo de outra empresa (Rolex, Omega, Citizen, TAG Heuer, Tiffany, Snoopy, Formula 1, Submariner, Speedmaster etc.) ou "réplica" ganha um aviso no painel, fica fora do feed do Google e do Instagram e não pode ser publicado no Mercado Livre. A lista está em `src/lib/marcas.ts`.
- **Planilha da coleção**: `dados/colecao-bg.csv` traz BG Atlântico, BG Clássico (Verde Esmeralda, Azul Celeste, Prata Champanhe e Preto Clássico), BG Pista Cronógrafo e BG Lunar Cronógrafo. Complete preço e estoque que faltam e importe em **Produtos → Importar**. As duas últimas entram como rascunho até ganharem preço.

Para a coleção própria não virar problema:
- a peça não pode ter nome, logotipo ou coroa de outra marca no mostrador, na caixa, no fecho ou na embalagem;
- título, descrição, cores e hashtags também não ("Azul Tiffany" vira "Azul Celeste"; nada de "inspirado no X" ou #rolex);
- registre o nome BG no INPI para proteger a sua marca.

## Ligar na Kira (n8n)

Defina `KIRA_API_TOKEN` no `.env` (um texto longo e aleatório) e, no n8n, use um nó **HTTP Request** com o cabeçalho `Authorization: Bearer <token>`:

| Chamada | O que devolve |
| --- | --- |
| `GET /api/kira/resumo` | vendas de hoje e do mês, ticket médio, lucro bruto, pedidos aguardando pagamento e para enviar, estoque baixo e financeiro do mês, por loja |
| `GET /api/kira/pedidos?status=aguardando_pagamento,pago,separacao` | pedidos em aberto, com cliente, telefone e link do painel |
| `GET /api/kira/estoque-baixo` | o que está acabando |
| `GET /api/kira/produtos?q=anel` | busca no catálogo, com preço e estoque |
| `GET /api/kira/divulgar?q=relogio` | produto com fotos (endereço público), link e legenda pronta para o Instagram; sem `q`, vêm os destaques |
| `GET /api/kira/clientes?q=maria` | busca de clientes |
| `POST /api/kira/produtos?loja=bg-imports` | cadastra um produto à venda com foto (ver abaixo) |
| `POST /api/kira/manutencao` | cancela pedidos vencidos, busca vendas do Mercado Livre e da Shopee que algum aviso não trouxe e acerta o estoque nos marketplaces. Rode a cada 15 minutos no n8n. |

As leituras aceitam `?loja=infinite` ou `?loja=bg-imports`; sem esse parâmetro, trazem as duas. Os valores vêm em centavos. A API só lê e não altera nada, fora a manutenção e o cadastro de produto.

### Cadastro de produto pela Kira

`POST /api/kira/produtos?loja=bg-imports`, cabeçalhos `Authorization: Bearer <KIRA_API_TOKEN>` e `Content-Type: application/json`:

```json
{
  "nome": "Relógio Aviador Preto",
  "precoCentavos": 49990,
  "estoque": 3,
  "descricao": "Caixa de 42 mm em aço...",
  "categoria": "Relógios",
  "imagemBase64": "<foto em base64, ou data:image/jpeg;base64,...>",
  "mimeType": "image/jpeg"
}
```

- Obrigatórios: `nome` (2 a 120 letras), `precoCentavos` (inteiro, R$ 499,90 = 49990), `estoque` (inteiro, 0 ou mais), `descricao` (até 5000) e a foto: `imagemBase64` **ou** `imagemUrl` (endereço público https, por exemplo o arquivo do Telegram). JPG, PNG, WEBP ou GIF, até 8 MB.
- Opcionais: `categoria` (nome ou endereço da coleção, sem ligar para acento; se não existir, o produto fica sem coleção e vem um aviso) e `mimeType` (se vier, tem de bater com a foto).
- Cria o produto à venda com uma variação "Padrão", o estoque inicial (com o movimento de entrada) e a foto, gravada como o painel grava (pasta `UPLOAD_DIR`, volume `lojas_fotos`, servida em `/uploads/...`).
- Resposta `201`: `{ "ok": true, "id": 12, "slug": "relogio-aviador-preto", "link": "https://.../produto/relogio-aviador-preto", "imagem": "https://.../uploads/...jpg", "jaExistia": false, "avisos": [] }`. O `link` é o endereço público do produto (domínio próprio, se houver).
- Mesmo nome e preço de novo em menos de 10 minutos (dois toques em "Publicar") devolve o produto que já existe, com `200` e `jaExistia: true`.
- Erro: `{ "ok": false, "erro": "...", "campo": "precoCentavos" }` com `400` (campo ou foto), `401` (token), `404` (loja) ou `413` (corpo grande demais).
- `avisos` lembra o que não impede o cadastro: coleção que não existe, estoque 0 ou nome de marca de terceiros (o produto fica no site, mas não vai para o feed do Google nem para os marketplaces).

## Testes

```bash
npm test               # testes de regra: pedidos, estoque, cupom, frete, Pix, compras, financeiro, Mercado Pago, Mercado Livre, Shopee, feed, cadastro pela Kira (precisa de um PostgreSQL de teste)
npm run build && npm run test:e2e   # testes no navegador: compra no site, painel, foto, BG Imports com Pix e compra direta, Mercado Pago no painel, canais, API da Kira
```

## Conta do cliente na vitrine

O cliente pode comprar sem cadastro (como sempre) ou criar uma conta com e-mail e senha, uma por loja.

- **Páginas**: `/conta/entrar`, `/conta/criar` e `/conta` (Minha conta: pedidos com o link de cada um, dados, endereços salvos, troca de senha e exclusão da conta). O ícone de conta fica no cabeçalho de todos os estilos, ao lado da busca e da sacola, e "Minha conta" aparece no menu do celular e no rodapé.
- **Checkout**: logado, nome, telefone, CPF e endereços salvos já vêm preenchidos (o endereço usado fica salvo). Visitante pode marcar "Criar uma conta com estes dados" e só digita a senha. Sem conta, o aparelho lembra os dados da última compra (localStorage, com opção de desmarcar).
- **Pedidos antigos**: ao criar a conta com o mesmo e-mail **e** o mesmo WhatsApp ou CPF de compras anteriores, esses pedidos aparecem na conta. Só o e-mail não basta, porque o site ainda não confirma e-mail: assim ninguém vê os pedidos de outra pessoa só sabendo o e-mail dela.
- **Segurança**: senha guardada só como hash scrypt; sessão em cookie `httpOnly` próprio de cada loja (`conta_<loja>`), separado do login do painel; limite de tentativas; troca de senha derruba os outros aparelhos.
- **LGPD**: aceite da política de privacidade no cadastro (data gravada) e exclusão da conta em Minha conta. A exclusão apaga nome, e-mail, telefone, CPF e endereços do cadastro e mantém o registro das vendas. Com pedido em andamento, a exclusão espera a entrega.
- **Painel**: em Clientes aparece "conta no site". Na ficha do cliente, **Gerar senha provisória** resolve o "esqueci a senha": a loja manda a senha pelo WhatsApp e o cliente troca em Minha conta.
- **Banco**: migração `drizzle/0012_conta_do_cliente.sql` (campos novos em `clientes` e tabela `sessoes_clientes`). Roda sozinha ao subir o serviço `migrar`.

### Atualizar a VPS para esta versão (conta do cliente e leis brasileiras)

Como root, um comando por vez:

```bash
cd /opt/kira-lojas/lojas
```

```bash
docker compose exec -T db pg_dump -U lojas lojas | gzip > /root/backup-lojas-antes-da-conta-$(date +%F).sql.gz
```

```bash
git fetch --depth 1 origin claude/lojas-leis-brasileiras && git reset --hard FETCH_HEAD
```

```bash
docker compose build app migrar && docker compose up -d
```

```bash
docker compose logs --tail 20 migrar
```

O último mostra as migrações aplicadas. O `.env` (tokens do Mercado Pago, senhas) não é mexido.

## Leis brasileiras (consumidor e LGPD)

O que o site faz para cumprir a lei:

- **Quem vende** (Decreto 7.962/2013, art. 2º): razão social, CNPJ ou CPF, endereço e e-mail no rodapé de todas as páginas. São preenchidos em **Configurações → Loja → Quem vende**. Enquanto faltar algum dado, o Início e as Configurações do painel avisam.
- **Direito de arrependimento** (CDC art. 49 e Decreto 7.962, art. 5º): na página do pedido, o cliente usa **Desistir da compra**, até 7 dias depois de receber, em compra pelo site, WhatsApp ou Instagram. Ele recebe um protocolo na hora. A loja vê o aviso no Início, na lista e no pedido, e a Kira recebe `querDesistir: true` em `/api/kira/pedidos`. Quando a peça voltar, a loja cancela o pedido (o estoque volta) e faz o reembolso integral, inclusive do frete.
- **Antes de fechar o pedido** (Decreto 7.962, art. 4º): o checkout mostra o resumo com valores, frete e prazo, os termos de compra e o prazo de 7 dias para desistir.
- **Preço parcelado** (Decreto 5.903/2006): onde aparece o parcelamento, mostra o valor de cada parcela e o total. Só use "sem juros" se o Mercado Pago estiver configurado para a loja pagar os juros.
- **Cookies** (LGPD e guia de cookies da ANPD): Google Analytics e Pixel da Meta só carregam depois que o visitante aceita. A escolha muda pelo link "Cookies" no rodapé.
- **Conta e dados pessoais**: aceite da política de privacidade, exclusão da conta pelo cliente e senha protegida (veja "Conta do cliente").

Fica a cargo da loja: emitir a nota fiscal, responder pedidos de dados pessoais em até 15 dias e manter os textos das páginas de termos, troca e privacidade de acordo com o que a loja pratica. Vale uma revisão de um advogado ou contador.

## Ainda não faz (próximos passos)

- **Nota fiscal (NF-e/NFC-e)**: precisa do certificado digital A1 da empresa e de um emissor (Focus NFe, NFE.io, eNotas…)
- **Frete calculado pelos Correios/Melhor Envio**: hoje o frete é por tabela de estado
- **Publicar na Shopee pela plataforma**: hoje cria no Seller Center e vincula aqui
- **Variações num anúncio só do Mercado Livre**: hoje cada variação publicada vira um anúncio (vincular um anúncio com variações já funciona)
- **E-mail automático** de confirmação para o cliente (hoje o aviso é pela página do pedido e pelo WhatsApp)
- **"Esqueci a senha" por e-mail e confirmação do e-mail da conta**: dependem do envio de e-mail. Hoje a loja gera uma senha provisória no painel
- Avisos da Kira no Telegram a cada pedido novo (dá para fazer no n8n consultando `/api/kira/pedidos`)

## Como é feito

Next.js 15 (React 19) com Tailwind, PostgreSQL via Drizzle ORM, testes com Vitest e Playwright. Os valores em dinheiro são guardados em centavos. O código está em `src/`: `lib/` tem as regras de negócio, `app/loja` a vitrine, `app/admin` o painel e `app/api` as rotas.

## Avaliações, vídeos e selos do rodapé

- **Avaliações**: depois do pagamento confirmado, o cliente avalia na página do pedido (estrelas e comentário, uma vez por pedido). Nada aparece no site sem aprovação em *Vendas → Avaliações*, onde também dá para responder, esconder e registrar elogios recebidos no WhatsApp/Instagram (aparecem com a origem). No site: média e cartões na página inicial e na de produto, só com primeiro nome e inicial.
- **Vídeos**: *Produtos → Vídeos* recebe MP4/MOV/WEBM de até 60 MB (rota `POST /api/painel/videos`, fora das server actions). Aparecem em "Veja no pulso" na página inicial, sem som, tocando quando estão na tela; cada um pode levar a um produto. `/uploads` atende Range (Safari).
- **Rodapé**: selo "Site seguro" e bandeiras ilustrativas. Cartões e boleto só aparecem com o Mercado Pago ligado; Pix com chave Pix ou Mercado Pago.
- **Pessoas vendo agora**: cada aba aberta avisa `POST /api/loja/<slug>/presenca` a cada 25 s (número aleatório, sem dado pessoal); o site mostra o número real só quando há mais de uma pessoa (início e página do produto). Fica na memória do container.
- **Instagram na página inicial**: o workflow do n8n "Kira — Instagram no site (a cada hora)" manda conta, seguidores e os últimos posts/Reels (curtidas, comentários, visualizações) para `POST /api/kira/instagram?loja=bg-imports`; a loja guarda a capa de cada post (o link do Instagram expira) e tira do site o que saiu da lista.
- **Ícones e botões**: em Ajustes → Configurações → "Ícones e botões do site" o dono escolhe a cor do desenho, do fundo e da borda, o formato (redondo/quadrado), se WhatsApp e Instagram usam as cores das marcas e se as bandeiras dos cartões ficam coloridas; cada botão (WhatsApp, Instagram, busca, sacola, menu, qualidade, entrega, pagamento, troca, site seguro) pode receber uma imagem própria. Fica em `lojas.icones` (tema escuro).
- **Fotos da página inicial**: em Ajustes → Configurações → "Fotos da página inicial" o dono envia a foto da abertura, duas fotos de coleção e o painel largo (cada uma leva à coleção escolhida). Ficam em `lojas.vitrine` e valem mais que as fixas de `src/lib/visual.ts`. Textos para gerar as fotos da BG no Gemini: `docs/fotos-bg-gemini.md`.
- **Variações com foto (grade de cores)**: `POST /api/kira/produtos` aceita `variacoes: [{ nome, estoque, precoCentavos?, imagemBase64? }]` (até 12); cada cor vira uma variação com estoque e foto próprios (a foto também entra na galeria) e, na página do produto, escolher a cor troca a foto. No painel, cada foto do produto tem "usar" para ligá-la a uma variação.
