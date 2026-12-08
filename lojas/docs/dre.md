# DRE do mês e custos pela Kira

## O que mudou

- **Nova tela "DRE"** no painel, em Financeiro (abas Contas · DRE · Relatórios). Por loja e por mês, com setas para o mês anterior e o próximo, filtro de período livre (De/Até) e comparação com o período anterior. Botão **Baixar CSV** (abre no Excel).
  - **Estoque agora**: valor do estoque a custo e a preço de venda (soma de todas as variações), markup médio (preço ÷ custo), lucro potencial e a lista dos produtos **sem custo cadastrado** (com link para corrigir).
  - **Demonstrativo**: Receita bruta (pedidos pagos, sem cancelados, pela data do pagamento) → (−) descontos e cupons → Receita líquida → (−) custo das peças vendidas (o custo gravado no pedido na hora da venda; se o pedido não gravou, usa o custo de hoje e avisa) → Lucro bruto → (−) custos variáveis (taxa de pagamento por forma, imposto, frete, embalagem por pedido, insumos por peça, comissão das vendedoras) → **Margem de contribuição** (R$ e %) → (−) custos operacionais (despesas do Financeiro do mês, por categoria) → **Lucro líquido** (R$ e %). Também mostra markup realizado, ticket médio e **ponto de equilíbrio** (custos operacionais ÷ margem de contribuição %).
  - Compras de mercadoria **não** entram nos custos operacionais: o custo das peças já entra quando elas são vendidas (senão contaria duas vezes).
  - O frete cobrado do cliente entra na receita e sai como custo (é repassado ao correio). Nos pedidos com frete grátis, a loja paga o valor configurado por envio.
- **Configurações → Custos das vendas (para a DRE)**: taxas em % (cartão, Pix no Mercado Pago, boleto, Pix direto, marketplace), imposto %, embalagem por pedido, **insumos por peça**, custo de um envio com frete grátis, **comissão das vendedoras** (só fora do site ou em tudo) e a lista de **custos fixos de todo mês**. Tudo começa zerado na BG.
  - **Infinite já vem preenchida** com a planilha "Nova BD INFINITE.xlsx" (aba CONFIG.-INSUMOS): insumos de R$ 8,28 por peça (brinde 1,00 · adesivo 0,15 · sacola 4,00 · TEG 0,23 · mão de obra 1,00 · cartão garantia 0,40 · frete 1,50), comissão de 30% nas vendas fora do site e 14 custos fixos (R$ 3.891,90: aluguel, luz, água, telefone, internet, assistente, influencer, tráfego pago, produção de conteúdo, brinde mensal, advogados, treinamentos, Adapta, maletas). Confira e ajuste no painel.
  - **Custos fixos**: na DRE aparece "X custos fixos ainda não lançados neste mês" com o botão **Lançar no Financeiro**. Eles entram como contas a pagar no dia 1º e não se repetem (se já existe uma despesa com o mesmo nome no mês, ela é pulada).
- **Mercado Pago**: quando um pagamento é aprovado, a loja guarda a forma (cartão, Pix, boleto) e **a taxa de verdade** que o Mercado Pago cobrou. A DRE usa essa taxa; o % das Configurações só vale quando ela não veio.
- **Categorias do Financeiro** novas: Plataforma e internet, Contador, Pró-labore (as antigas continuam).
- **Início**: dois cartões novos, **Margem de contribuição no mês** e **Lucro líquido no mês** (tocam e abrem a DRE).
- **Histórico de custo**: toda mudança de custo (pela Kira ou no cadastro do produto) fica registrada; as últimas aparecem na DRE.
- Valor "1.500" (sem vírgula) agora é lido como mil e quinhentos em todo o painel.
- **Vendas → Painel** (nova primeira aba de Vendas; o menu Vendas abre nela), no formato de um painel de gestão:
  - Faixa escura com filtros: **De / Até** e **Tipo de venda** (site, WhatsApp, Instagram, loja física, Mercado Livre, Shopee). A loja é a escolhida no alto do menu (BG Imports ou Infinite).
  - Cartões: **Venda realizada** (com a margem e o projetado para o mês), **Meta do mês**, **Desvio da meta** (quanto falta e % atingido) e **Data prevista da meta** no ritmo atual (com os dias úteis que faltam).
  - Gráficos: **meta x realizado dos últimos 12 meses**, **vendas por dia** com a linha da meta por dia, **carteira de clientes** (cadastrados, compraram, novos, voltaram), **vendas por canal**, **produtos mais vendidos** (valor e quantidade) e **desempenho por pedido** (ticket médio, aguardando pagamento, para enviar, cancelados). Passar o mouse mostra os valores.
  - **Meta de vendas** calculada sozinha a partir do estoque e da estrutura de custos: margem de cada venda = 100% − custo das peças (pelo markup do estoque) − taxa do cartão − imposto − comissão − insumos e embalagem; **meta = custos fixos ÷ (margem − lucro desejado)**; empatar = custos fixos ÷ margem. Pedidos necessários = meta ÷ ticket médio (dos últimos 3 meses; sem vendas, o preço médio do estoque). Mostra também quantos meses o estoque dura nessa meta e quanto repor por mês. O quadro **"Como a meta foi calculada"** mostra a conta inteira.
  - **Decomposição dos custos**: para onde vai cada R$ 100 vendido (custo das peças, taxas, imposto, frete, embalagem e insumos, comissão, despesas por categoria e o lucro).
  - **Tabela de precificação** por peça, no formato da planilha: custo, preço, **sugerido** (custo × markup + acréscimo), **atacado**, **consignado**, insumos, taxa + imposto, comissão, lucro no site e com vendedora, margem e markup. Amarelo = sem custo; vermelho = dá prejuízo. Tem busca.
- **Configurações → Custos das vendas → Precificação e meta**: markup (ex.: 4), acréscimo do preço sugerido (ex.: 8,00), desconto no atacado %, no consignado % e **lucro desejado %** (padrão 10%). A Infinite já vem com os da planilha: × 4 + 8,00, atacado 50%, consignado 20% (a migração 0014 grava isso sem apagar o que já foi ajustado).
- **Avaliações no Painel de vendas**: média de estrelas, quantas estão publicadas, quantas esperam aprovação, a distribuição de 1 a 5 estrelas e as 4 últimas, com link para aprovar. A **Kira avisa no Telegram** cada avaliação nova (veja a API abaixo) e pode aprovar, esconder ou responder. Migração 0015.
- **BG Imports**: o painel funciona igual, mas a meta só aparece depois de cadastrar os custos fixos dela (Ajustes → Custos das vendas). Sem eles o cartão da meta pede o cadastro.

## Atualizar a VPS

Cole **um comando por vez** no SSH (como root). O primeiro guarda uma cópia do banco antes de atualizar.

```bash
cd /opt/kira-lojas/lojas
```

```bash
docker compose exec -T db pg_dump -U lojas lojas | gzip > /root/backup-lojas-antes-da-dre.sql.gz
```

```bash
git fetch -q --depth 1 origin claude/ecstatic-dirac-q0q3y4 && git reset -q --hard FETCH_HEAD
```

```bash
docker compose up -d --build
```

A migração 0013 (tabelas novas `loja_custos` e `custo_historico`, duas colunas em `pedidos` e os custos da Infinite) roda sozinha. Para conferir: abra o painel → Financeiro → DRE.

> Esta branch já inclui a conta do cliente na vitrine (branch `claude/conta-cliente-lojas`): a atualização leva as duas coisas juntas. As migrações 0012 (conta do cliente), 0013 (DRE e custos) 0014 (precificação e meta) e 0015 (aviso das avaliações) rodam sozinhas, nessa ordem.

## Ligar na Kira (n8n)

Mesmo token das outras chamadas: cabeçalho `Authorization: Bearer <KIRA_API_TOKEN>` (o token fica só no `.env` da VPS e na credencial do n8n). Corpo em JSON. A loja vai sempre em `?loja=` (`bg-imports` ou `infinite`). Nada é apagado por estas chamadas. Valores aceitam o jeito brasileiro: `"1.234,56"`, `"149,90"`, `149.9` (número em reais) ou `custoCentavos`/`valorCentavos` em centavos. Valor zero ou negativo é recusado.

### Custo de um produto — `POST /api/kira/custo-produto?loja=bg-imports`

```json
{ "produto": "aviador preto", "custo": "350,00" }
```

Também aceita `"id": 12` ou `"sku": "BG-AV-01"` no lugar do nome, `"variacao": "Prata"` para mudar só uma variação e `"nota"`. Sem variação, o custo vale para todas as variações do produto.

Resposta (200):

```json
{ "ok": true, "loja": "bg-imports", "produto": { "id": 12, "nome": "Relógio Aviador Preto" },
  "variacoes": [{ "nome": "Padrão", "preco": "R$ 899,00", "custoAnterior": "R$ 0,00", "custoNovo": "R$ 350,00",
                  "markup": 2.57, "markupTexto": "2,57x", "margemPct": 61.1, "margemTexto": "61,1%" }] }
```

Se achar **mais de um** produto parecido, nada muda e volta a lista para o dono escolher (409):

```json
{ "ok": false, "erro": "Achei 2 produtos parecidos. Nada foi alterado: diga qual é (pelo id ou nome completo).",
  "opcoes": [{ "id": 12, "nome": "Relógio Aviador Preto", "variacoes": ["Padrão"] }, { "id": 13, "nome": "Relógio Aviador Prata", "variacoes": ["Padrão"] }] }
```

Não achou: 404 com `erro`. Valor errado: 400 com `erro`.

### Despesa — `POST /api/kira/despesa?loja=infinite`

```json
{ "valor": "300,00", "descricao": "Tráfego pago do Instagram", "categoria": "anúncios", "data": "07/12/2026", "pago": true }
```

`categoria`, `data` (padrão: hoje; aceita `07/12/2026`, `07/12` ou `2026-12-07`) e `pago` (padrão: sim) são opcionais. A categoria é ajustada para uma do Financeiro (anúncio → Marketing e anúncios, contador → Contador, sacola → Embalagens, aluguel, luz, pró-labore...); sem pista, vira "Outras despesas". Cada despesa **soma nos custos operacionais do mês**. Resposta (201):

```json
{ "ok": true, "loja": "infinite", "id": 31, "descricao": "Tráfego pago do Instagram", "categoria": "Marketing e anúncios",
  "valor": "R$ 300,00", "data": "2026-12-07", "pago": true, "mes": "2026-12",
  "custosOperacionaisDoMes": "R$ 1.150,00", "avisos": [] }
```

Despesa igual no mesmo dia é lançada assim mesmo, com aviso de possível repetição. "Compra de mercadoria" é lançada com aviso de que não entra nos custos operacionais.

### Custos fixos do mês — `POST /api/kira/custos-fixos?loja=infinite`

```json
{ "mes": "2026-12" }
```

Lança como "a pagar" os custos fixos das Configurações que ainda faltam no mês (sem `mes`, o mês atual). Chamar de novo não repete.

### DRE — `GET /api/kira/dre?loja=infinite&mes=2026-12`

Também aceita `?ano=2026&mes=12` ou `?de=2026-12-01&ate=2026-12-15`; sem nada, o mês atual; sem `loja`, as duas. Devolve por loja: `dre` (todos os números em centavos e %), `anterior` (receita, margem e lucro do mês anterior), `linhas` (a DRE pronta em reais), `estoque` (valor a custo e a venda, markup médio, lucro potencial e `produtosSemCusto`), `avisos` e `resumoTexto`, um texto curto pronto para a Kira mandar no Telegram:

```
Infinite Semijoias, Dezembro de 2026
Vendas: 6 pedido(s), receita líquida R$ 738,50
Margem de contribuição: R$ 325,73 (44,1%)
Custos operacionais: R$ 300,00
Lucro líquido: R$ 25,73 (3,5%); antes: R$ 0,00
Estoque: R$ 2.885,00 a custo, R$ 9.669,30 a preço de venda
```

### Meta do mês — `GET /api/kira/meta?loja=bg-imports`

Sem `loja`, as duas. Devolve `meta` (meta, empatar, margem estimada, ticket, pedidos e peças necessários, meses de estoque, avisos), `progresso` (vendido, % da meta, falta, por dia necessário, projeção) e `resumoTexto`:

```
BG Imports, meta de Dezembro de 2026: R$ 3.986,45 (20 pedidos de R$ 205,65)
Vendido até hoje: R$ 499,40 (12,5% da meta), 4 pedido(s)
Falta: R$ 3.487,05, R$ 140,00 por dia
No ritmo de hoje o mês fecha em R$ 2.211,63
Empatar (lucro zero): R$ 3.292,63
```

### Avaliações — `GET /api/kira/avaliacoes?novas=1` e `POST /api/kira/avaliacao?loja=...`

A cada consulta com `novas=1`, devolve as avaliações que ainda não foram avisadas (de todas as lojas, ou da `?loja=`) e marca como avisadas: cada uma vem uma vez só. Cada item traz `texto`, pronto para o Telegram:

```
⭐ Nova avaliação na BG Imports
★★★★★ (5/5) de Juliana Costa
"Comprei de presente e meu marido amou."
Esperando aprovação (avaliação 4). Responda "aprovar 4" ou "esconder 4".
```

Para publicar: `POST /api/kira/avaliacao?loja=bg-imports` com `{"id": 4, "acao": "aprovar"}`; para esconder, `"acao": "esconder"`; para responder (aparece no site), `"resposta": "Obrigada, Juliana!"`.

No n8n: um fluxo com **Schedule Trigger** (a cada 15 minutos) → **HTTP Request** GET `.../api/kira/avaliacoes?novas=1` (credencial Header Auth da Kira) → se `total` > 0, **Telegram** com `resumoTexto`.

### No n8n

Na ferramenta HTTP Request da Kira: método, URL (`https://painel.177-153-67-118.sslip.io/api/kira/...`), autenticação pela credencial "Header Auth" que já guarda o token, corpo JSON. Sugestão de instrução para a Kira: *"Quando o dono disser o custo de um produto, chame custo-produto; se voltar `opcoes`, pergunte qual é. Quando ele disser um gasto, chame despesa e responda com `custosOperacionaisDoMes`. Para 'como está o mês', chame dre e responda com `resumoTexto`; para 'e a meta?', chame meta. Avise se houver `produtosSemCusto`."*

## Roteiro de teste manual (no painel)

1. **Ajustes → Configurações → Custos das vendas**: na Infinite, confira insumos R$ 8,28, comissão 30% e os 14 custos fixos. Na BG, coloque a taxa do cartão (ex.: 4,98) e o imposto (ex.: 4) e salve. Teste um valor inválido (ex.: 150 no %) e veja a mensagem de erro.
2. **Financeiro → DRE** da BG: o aviso "variações sem custo" lista os relógios com custo R$ 0,00. Peça à Kira "o custo do relógio X é R$ 350" (ou abra o produto e preencha Custo) e veja o valor a custo do estoque subir e o produto sair da lista.
3. Faça uma **venda no painel** (Vendas → Nova venda), marcada como paga, de um produto com custo. Volte à DRE: receita, custo das peças, taxa e imposto aparecem. Faça outra com cupom e veja "(−) Descontos e cupons".
4. **Cancele** uma venda paga: ela sai da DRE.
5. Venda pelo site com **frete grátis** (acima de R$ 299): conta em "Envios com frete grátis"; se em Configurações houver "Envio com frete grátis", o valor entra no frete.
6. Na DRE da Infinite, toque em **Lançar no Financeiro** (custos fixos): eles aparecem em Financeiro → Contas como "a pagar" e o lucro líquido cai. Toque de novo: aparece "já estão no Financeiro".
7. Peça à Kira "gastei R$ 300 de anúncio": a despesa aparece no Financeiro e os custos operacionais da DRE sobem.
8. Mude o mês nas setas e use o período De/Até: a coluna "Antes" mostra o período anterior.
9. **Baixar CSV** e abra no Excel.
10. **Início**: os cartões "Margem de contribuição no mês" e "Lucro líquido no mês" batem com a DRE.
11. **Vendas → Painel**: os cartões do topo (venda realizada, meta, desvio, data prevista) e os gráficos aparecem. Troque a loja no alto do menu para ver a BG Imports. Filtre por De/Até e por Tipo de venda (ex.: WhatsApp): os números mudam.
12. Em **Ajustes → Custos das vendas**, mude o "Lucro desejado" de 10 para 20: a meta do painel sobe. Na BG, cadastre os custos fixos para a meta aparecer.
13. Na **tabela de precificação** da Infinite, uma peça de custo R$ 10,50 mostra sugerido R$ 50,00, atacado metade do preço e consignado 20% a menos.
14. Peça à Kira "como está a meta do mês?" (chama `GET /api/kira/meta`).


## Acessos do site e relatório diário da Kira

O site conta sozinho as visitas (sem Google Analytics): cada navegador ganha um número aleatório, sem nome, e-mail ou IP. Robôs e o dono logado no painel não contam. Os dados ficam 13 meses.

- `POST /api/loja/{slug}/visita` — chamado por cada página da loja (componente `ContadorVisitas`).
- `GET /api/kira/acessos?dia=AAAA-MM-DD` (padrão: ontem) — por loja: visitantes, novos, páginas, celular, de onde vieram (Instagram, Google, WhatsApp, Facebook, TikTok, outros sites, direto), os 5 produtos mais vistos, o caminho da compra (viu produto → carrinho → pagamento → pedido) e as vendas pagas do dia. `resumoTexto` traz o texto pronto para o Telegram.
- No n8n, o fluxo "Kira — Relatório diário (site e Instagram)" junta isso com os números do Instagram e manda às 7h.
