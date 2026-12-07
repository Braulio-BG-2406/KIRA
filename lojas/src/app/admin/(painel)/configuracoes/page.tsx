/* eslint-disable @next/next/no-img-element */
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { categorias, usuarios, type PainelVitrine } from "@/db/schema";
import { contexto } from "@/lib/painel";
import { percentualParaCampo, reaisParaCampo } from "@/lib/dinheiro";
import { custosDaLoja } from "@/lib/dre";
import { configMercadoPago, variavelMercadoPago } from "@/lib/mercadopago";
import { urlDaLoja } from "@/lib/dominios";
import { Aviso, Cabecalho, Cartao } from "@/components/admin/ui";
import { Enviar } from "@/components/admin/Botoes";
import { BotaoIcone } from "@/components/loja/BotaoIcone";
import { bandeiras } from "@/components/loja/SelosConfianca";
import { CHAVES_ICONE, iconesDaLoja, varsDosIcones } from "@/lib/icones";
import { fotosDaVitrine } from "@/lib/vitrine-fotos";
import { visualDaLoja } from "@/lib/visual";
import { acaoFotosVitrine, acaoIcones, acaoLogo, acaoMercadoPago, acaoNovaLoja, acaoNovoUsuario, acaoSalvarCustos, acaoSalvarLoja, acaoTrocarSenha } from "./acoes";

export default async function Configuracoes({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const { loja } = await contexto();
  const [sp, equipe, mp, custos] = await Promise.all([
    searchParams,
    db.select({ email: usuarios.email, nome: usuarios.nome }).from(usuarios).orderBy(asc(usuarios.id)),
    configMercadoPago(loja),
    custosDaLoja(loja.id),
  ]);
  const cats = await db.select({ nome: categorias.nome, slug: categorias.slug }).from(categorias).where(eq(categorias.lojaId, loja.id)).orderBy(asc(categorias.ordem));
  const fotos = fotosDaVitrine(loja.vitrine);
  const fixo = visualDaLoja(loja.slug);
  const f = loja.frete;
  const ic = iconesDaLoja(loja.icones);
  const b = bandeiras(!ic.cartoesColoridos);
  const porUF = Object.entries(f.entrega.porUF).map(([uf, v]) => `${uf}=${reaisParaCampo(v)}`).join("\n");

  return (
    <>
      <Cabecalho titulo="Configurações" />
      <Aviso ok={sp.ok} erro={sp.erro} />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
        <form action={acaoSalvarLoja} className="space-y-6">
          <Cartao titulo="Loja">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block"><span className="rotulo">Nome</span><input name="nome" defaultValue={loja.nome} className="campo" required /></label>
              <label className="block"><span className="rotulo">Frase de destaque</span><input name="slogan" defaultValue={loja.slogan ?? ""} className="campo" /></label>
              <label className="block sm:col-span-2"><span className="rotulo">Sobre a loja (aparece na vitrine e no rodapé)</span><textarea name="sobre" rows={2} defaultValue={loja.sobre ?? ""} className="campo" /></label>
              <label className="block sm:col-span-2"><span className="rotulo">Estilo da vitrine</span>
                <select name="tema" defaultValue={loja.tema} className="campo">
                  <option value="elegante">Elegante: títulos com serifa e cabeçalho claro</option>
                  <option value="moderno">Moderno: títulos em caixa alta e cabeçalho escuro</option>
                  <option value="relojoaria">Relojoaria: claro, letra fina, abertura com o produto em destaque</option>
                  <option value="joalheria">Joalheria: escuro com dourado, banners e páginas institucionais (Infinite e BG)</option>
                </select>
              </label>
              <label className="block"><span className="rotulo">Cor principal</span><input type="color" name="corPrimaria" defaultValue={loja.corPrimaria} className="h-10 w-full cursor-pointer rounded-md border border-stone-300" /></label>
              <label className="block"><span className="rotulo">Cor de destaque</span><input type="color" name="corDestaque" defaultValue={loja.corDestaque} className="h-10 w-full cursor-pointer rounded-md border border-stone-300" /></label>
              <label className="block"><span className="rotulo">WhatsApp (com DDD)</span><input name="whatsapp" defaultValue={loja.whatsapp ?? ""} className="campo" inputMode="tel" /></label>
              <label className="block"><span className="rotulo">Instagram</span><input name="instagram" defaultValue={loja.instagram ?? ""} placeholder="@sualoja" className="campo" /></label>
              <label className="block sm:col-span-2"><span className="rotulo">E-mail de contato</span><input name="email" type="email" defaultValue={loja.email ?? ""} className="campo" /></label>
            </div>
            <p className="mt-3 text-xs text-stone-500">Endereço da vitrine: <a href={urlDaLoja(loja.slug)} target="_blank" rel="noopener" className="underline">{urlDaLoja(loja.slug)}</a></p>
          </Cartao>

          <Cartao titulo="Pagamento">
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block sm:col-span-3"><span className="rotulo">Chave Pix</span><input name="pixChave" defaultValue={loja.pixChave ?? ""} placeholder="CNPJ, e-mail, telefone ou chave aleatória" className="campo" /></label>
              <label className="block sm:col-span-2"><span className="rotulo">Nome do recebedor</span><input name="pixNome" defaultValue={loja.pixNome ?? ""} className="campo" /></label>
              <label className="block"><span className="rotulo">Cidade</span><input name="pixCidade" defaultValue={loja.pixCidade ?? ""} className="campo" /></label>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block"><span className="rotulo">Desconto no Pix (%)</span><input name="descontoPixPct" type="number" min={0} max={30} defaultValue={loja.descontoPixPct} className="campo" /></label>
              <label className="block"><span className="rotulo">Parcelas sem juros (mostradas na vitrine)</span><input name="parcelasSemJuros" type="number" min={1} max={12} defaultValue={loja.parcelasSemJuros} className="campo" /></label>
            </div>
            <p className="mt-2 text-xs text-stone-500">As parcelas sem juros precisam estar ligadas também na sua conta do Mercado Pago (você assume os juros).</p>
            <p className="mt-3 text-xs text-stone-500">
              Mercado Pago (cartão, Pix e boleto): {mp ? <span className="text-green-700">ligado</span> : "desligado"}. Para ligar ou trocar, use o quadro &quot;Mercado Pago&quot; ao lado.
            </p>
          </Cartao>

          <Cartao titulo="Entrega">
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="retiradaAtivo" defaultChecked={f.retirada.ativo} /> Oferecer retirada</label>
                <input name="retiradaEndereco" defaultValue={f.retirada.endereco} placeholder="Onde retirar (ou: combinar pelo WhatsApp)" className="campo" />
              </div>
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="entregaAtivo" defaultChecked={f.entrega.ativo} /> Oferecer envio</label>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label><span className="rotulo">Frete padrão (R$)</span><input name="fretePadrao" defaultValue={reaisParaCampo(f.entrega.valorPadraoCentavos)} className="campo" inputMode="decimal" /></label>
                  <label><span className="rotulo">Grátis a partir de (R$)</span><input name="gratisAcima" defaultValue={reaisParaCampo(f.entrega.gratisAcimaCentavos)} placeholder="sem frete grátis" className="campo" inputMode="decimal" /></label>
                  <label><span className="rotulo">Prazo</span><input name="prazo" defaultValue={f.entrega.prazo} className="campo" /></label>
                </div>
                <label className="block"><span className="rotulo">Frete por estado (um por linha, ex.: SP=14,90)</span><textarea name="porUF" rows={3} defaultValue={porUF} className="campo font-mono text-xs" /></label>
              </div>
            </div>
          </Cartao>

          <Cartao titulo="Estoque e pedidos">
            <div className="grid gap-3 sm:grid-cols-2">
              <label><span className="rotulo">Avisar estoque baixo a partir de (un.)</span><input name="estoqueMinimo" type="number" min={0} defaultValue={loja.estoqueMinimo} className="campo" /></label>
              <label><span className="rotulo">Cancelar pedido do site não pago após (horas)</span><input name="horasReserva" type="number" min={1} defaultValue={loja.horasReserva} className="campo" /></label>
            </div>
          </Cartao>
          <div className="flex justify-end"><Enviar>Salvar configurações</Enviar></div>
        </form>
          <form action={acaoSalvarCustos} id="custos" className="scroll-mt-6">
            <Cartao titulo="Custos das vendas (para a DRE)">
              <p className="mb-3 text-xs text-stone-500">
                Deixe em branco o que não usa. A taxa do Mercado Pago de cada forma (cartão, Pix, boleto) aparece na sua conta do Mercado Pago, na parte de custos e tarifas. Quando o
                Mercado Pago informa a taxa de um pagamento, a DRE usa a taxa de verdade e não o percentual daqui.
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <label><span className="rotulo">Taxa cartão (%)</span><input name="taxaCartao" inputMode="decimal" defaultValue={percentualParaCampo(custos.taxaCartaoBp)} placeholder="ex.: 4,98" className="campo" /></label>
                <label><span className="rotulo">Taxa Pix Mercado Pago (%)</span><input name="taxaPixMp" inputMode="decimal" defaultValue={percentualParaCampo(custos.taxaPixMpBp)} placeholder="ex.: 0,99" className="campo" /></label>
                <label><span className="rotulo">Taxa boleto (%)</span><input name="taxaBoleto" inputMode="decimal" defaultValue={percentualParaCampo(custos.taxaBoletoBp)} className="campo" /></label>
                <label><span className="rotulo">Taxa Pix direto (%)</span><input name="taxaPixDireto" inputMode="decimal" defaultValue={percentualParaCampo(custos.taxaPixDiretoBp)} placeholder="normalmente 0" className="campo" /></label>
                <label><span className="rotulo">Comissão marketplace (%)</span><input name="taxaMarketplace" inputMode="decimal" defaultValue={percentualParaCampo(custos.taxaMarketplaceBp)} className="campo" /></label>
                <label><span className="rotulo">Imposto sobre a venda (%)</span><input name="imposto" inputMode="decimal" defaultValue={percentualParaCampo(custos.impostoBp)} placeholder="ex.: 4" className="campo" /></label>
                <label><span className="rotulo">Embalagem por pedido (R$)</span><input name="embalagem" inputMode="decimal" defaultValue={reaisParaCampo(custos.embalagemCentavos)} className="campo" /></label>
                <label><span className="rotulo">Insumos por peça (R$)</span><input name="insumos" inputMode="decimal" defaultValue={reaisParaCampo(custos.insumosPorPecaCentavos)} placeholder="sacola, etiqueta, brinde" className="campo" /></label>
                <label><span className="rotulo">Envio com frete grátis (R$)</span><input name="freteGratis" inputMode="decimal" defaultValue={reaisParaCampo(custos.freteGratisCentavos)} className="campo" /></label>
                <label><span className="rotulo">Comissão das vendedoras (%)</span><input name="comissao" inputMode="decimal" defaultValue={percentualParaCampo(custos.comissaoBp)} className="campo" /></label>
                <label className="flex items-center gap-2 self-end pb-2 text-sm sm:col-span-2"><input type="checkbox" name="comissaoSoForaDoSite" defaultChecked={custos.comissaoSoForaDoSite} /> Comissão só nas vendas fora do site (WhatsApp, loja física, consignado)</label>
              </div>
              <label className="mt-4 block">
                <span className="rotulo">Custos fixos de todo mês (um por linha: Nome = valor ; categoria)</span>
                <textarea name="custosFixos" rows={8} defaultValue={custos.custosFixos.map((f) => `${f.nome} = ${reaisParaCampo(f.valorCentavos)} ; ${f.categoria}`).join("\n")} placeholder={"Aluguel = 500,00\nLuz = 150,00 ; Contas (luz, água, internet)"} className="campo font-mono text-xs" />
              </label>
              <p className="mt-1 text-xs text-stone-500">Na DRE aparece um botão para lançar estes custos no Financeiro (a pagar), uma vez por mês, sem repetir.</p>
              <p className="mt-5 text-sm font-medium text-stone-800">Precificação e meta</p>
              <p className="mt-1 text-xs text-stone-500">Usados na tabela de precificação e na meta de vendas (Vendas → Painel). Ex.: preço sugerido = custo × 4 + 8,00.</p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <label><span className="rotulo">Markup (multiplica o custo)</span><input name="markup" inputMode="decimal" defaultValue={custos.markupPadraoCentesimos ? (custos.markupPadraoCentesimos / 100).toLocaleString("pt-BR") : ""} placeholder="ex.: 4" className="campo" /></label>
                <label><span className="rotulo">Acréscimo no preço sugerido (R$)</span><input name="acrescimo" inputMode="decimal" defaultValue={reaisParaCampo(custos.acrescimoSugeridoCentavos)} placeholder="ex.: 8,00" className="campo" /></label>
                <label><span className="rotulo">Desconto no atacado (%)</span><input name="descontoAtacado" inputMode="decimal" defaultValue={percentualParaCampo(custos.descontoAtacadoBp)} placeholder="ex.: 50" className="campo" /></label>
                <label><span className="rotulo">Desconto no consignado (%)</span><input name="descontoConsignado" inputMode="decimal" defaultValue={percentualParaCampo(custos.descontoConsignadoBp)} placeholder="ex.: 20" className="campo" /></label>
                <label><span className="rotulo">Lucro desejado sobre as vendas (%)</span><input name="lucroDesejado" inputMode="decimal" defaultValue={percentualParaCampo(custos.lucroDesejadoBp)} placeholder="ex.: 10" className="campo" /></label>
              </div>
              <div className="mt-4 flex justify-end"><Enviar>Salvar custos</Enviar></div>
            </Cartao>
          </form>
        </div>
        <div className="space-y-6">
          <Cartao titulo="Mercado Pago">
            {mp ? (
              <p className="text-sm">
                <span className="font-medium text-green-700">Ligado.</span> O cliente paga com cartão (com parcelas), Pix ou boleto na página do Mercado Pago, e o pedido muda para
                &quot;pago&quot; sozinho. Token terminado em <code>…{mp.token.slice(-4)}</code>.
              </p>
            ) : (
              <p className="text-sm text-stone-600">Desligado. Ligue para aceitar cartão de crédito no site.</p>
            )}
            {mp?.origem === "servidor" ? (
              <p className="mt-2 text-xs text-stone-500">Este token está no servidor (variável {variavelMercadoPago(loja.slug)}) e vale mais que o do painel.</p>
            ) : (
              <form action={acaoMercadoPago} className="mt-3 space-y-2">
                <label className="block">
                  <span className="rotulo">{mp ? "Trocar o Access Token" : "Access Token de produção"}</span>
                  <input name="token" type="password" placeholder="APP_USR-..." className="campo font-mono text-xs" autoComplete="off" spellCheck={false} />
                </label>
                <div className="flex gap-2">
                  <Enviar className="botao-secundario">{mp ? "Trocar" : "Ligar Mercado Pago"}</Enviar>
                  {mp && <button name="remover" value="on" className="botao-perigo">Desligar</button>}
                </div>
                <p className="text-xs text-stone-500">
                  Onde achar: mercadopago.com.br/developers → Suas integrações → crie uma aplicação (Checkout Pro) → Credenciais de produção → Access Token. Ele é
                  conferido no Mercado Pago antes de salvar e nunca aparece de volta aqui.
                </p>
              </form>
            )}
          </Cartao>
          <Cartao titulo="Logo">
            {loja.logoUrl && <img src={loja.logoUrl} alt="Logo" className="mb-3 max-h-20 w-auto" />}
            <form action={acaoLogo} className="space-y-2">
              <input type="file" name="logo" accept="image/png,image/jpeg,image/webp" className="text-sm" />
              <div className="flex gap-2">
                <Enviar className="botao-secundario">Enviar logo</Enviar>
                {loja.logoUrl && <button name="remover" value="on" className="botao-perigo">Remover</button>}
              </div>
            </form>
          </Cartao>
          <Cartao titulo="Minha senha">
            <form action={acaoTrocarSenha} className="space-y-2">
              <input name="atual" type="password" placeholder="Senha atual" className="campo" autoComplete="current-password" required />
              <input name="nova" type="password" placeholder="Nova senha (mín. 10)" className="campo" autoComplete="new-password" required />
              <input name="confirmar" type="password" placeholder="Repita a nova senha" className="campo" autoComplete="new-password" required />
              <Enviar className="botao-secundario w-full">Trocar senha</Enviar>
            </form>
          </Cartao>
          <Cartao titulo="Equipe">
            <ul className="mb-3 space-y-1 text-sm">
              {equipe.map((u) => <li key={u.email}>{u.nome} <span className="text-stone-500">· {u.email}</span></li>)}
            </ul>
            <details>
              <summary className="cursor-pointer text-sm underline">Adicionar pessoa</summary>
              <form action={acaoNovoUsuario} className="mt-2 space-y-2">
                <input name="nome" placeholder="Nome" className="campo" />
                <input name="email" type="email" placeholder="E-mail" className="campo" required />
                <input name="senha" type="password" placeholder="Senha inicial (mín. 10)" className="campo" autoComplete="new-password" required />
                <Enviar className="botao-secundario w-full">Adicionar</Enviar>
              </form>
            </details>
            <p className="mt-2 text-xs text-stone-500">Toda pessoa da equipe acessa todas as lojas.</p>
          </Cartao>
          <Cartao titulo="Nova loja">
            <form action={acaoNovaLoja} className="space-y-2">
              <input name="nome" placeholder="Nome da loja" className="campo" required />
              <input name="slug" placeholder="Endereço (ex.: minha-loja)" className="campo" />
              <Enviar className="botao-secundario w-full">Criar loja</Enviar>
            </form>
          </Cartao>
        </div>
      </div>
      <section id="fotos" className="mt-6 scroll-mt-6">
        <Cartao titulo="Fotos da página inicial">
          <p className="mb-4 text-sm text-stone-600">
            Fotos grandes que despertam vontade de comprar (pessoa usando o produto, luz bonita, fundo escuro). Use fotos <b>deitadas</b> (mais largas que altas),
            de pelo menos 1600 pixels de largura. Só aparecem no estilo escuro (joalheria).
          </p>
          <form action={acaoFotosVitrine} className="space-y-4">
            <div className="rounded-md border border-stone-200 p-3">
              <p className="font-medium">Abertura (a primeira foto do site)</p>
              <p className="mb-2 text-xs text-stone-500">O texto fica à esquerda: deixe o produto e a pessoa do lado direito da foto.</p>
              {(fotos.abertura ?? fixo.abertura?.imagem) ? <img src={fotos.abertura ?? fixo.abertura?.imagem} alt="" className="mb-2 aspect-[5/2] w-full rounded object-cover" /> : <div className="mb-2 flex aspect-[5/2] w-full items-center justify-center rounded bg-stone-100 text-xs text-stone-500">sem foto: o site usa a foto do produto mais caro</div>}
              <input type="file" name="abertura" accept="image/png,image/jpeg,image/webp" className="w-full text-xs" aria-label="Foto da abertura" />
              {fotos.abertura && <label className="mt-2 flex items-center gap-1 text-xs text-stone-500"><input type="checkbox" name="abertura_remover" /> tirar esta foto</label>}
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <CampoPainel prefixo="p1" nome="Coleção 1" ajuda="Painel logo abaixo da abertura (esquerda)." painel={fotos.paineis[0]} padrao={fixo.paineis?.[0]?.imagem} cats={cats} />
              <CampoPainel prefixo="p2" nome="Coleção 2" ajuda="Painel logo abaixo da abertura (direita)." painel={fotos.paineis[1]} padrao={fixo.paineis?.[1]?.imagem} cats={cats} />
              <CampoPainel prefixo="destaque" nome="Painel largo" ajuda="Faixa grande no meio da página." painel={fotos.destaque} padrao={fixo.destaque?.imagem} cats={cats} />
            </div>
            <Enviar className="botao-primario">Salvar fotos</Enviar>
          </form>
        </Cartao>
      </section>
      <section id="icones" className="mt-6 scroll-mt-6">
        <Cartao titulo="Ícones e botões do site">
          <p className="mb-4 text-sm text-stone-600">
            Escolha as cores dos botões redondos do site (WhatsApp, Instagram, busca, sacola, menu, vantagens da loja e selo de site seguro). Se quiser,
            troque o desenho de qualquer botão por uma imagem sua (PNG ou JPG, de preferência quadrada).
          </p>
          <div className="mb-5 rounded-lg bg-[#0b0b0c] p-5" style={varsDosIcones(ic) as React.CSSProperties} data-teste="previa-icones">
            <p className="mb-3 text-xs uppercase tracking-widest text-[#8a857c]">Como está no site agora</p>
            <div className="flex flex-wrap items-center gap-3">
              {CHAVES_ICONE.map(({ chave, nome }) => (
                <span key={chave} title={nome}>
                  <BotaoIcone chave={chave} imagem={ic.imagens[chave]} marcas={ic.marcas} tamanho="m" />
                </span>
              ))}
              <span className="ml-2 flex gap-1.5">{b.visa}{b.mastercard}{b.pix}</span>
            </div>
          </div>
          <form action={acaoIcones} className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="block"><span className="rotulo">Cor do desenho</span><input type="color" name="cor" defaultValue={ic.cor} className="h-10 w-full cursor-pointer rounded border border-stone-300" /></label>
              <label className="block"><span className="rotulo">Cor de fundo do botão</span><input type="color" name="fundo" defaultValue={ic.fundo} className="h-10 w-full cursor-pointer rounded border border-stone-300" /></label>
              <label className="block"><span className="rotulo">Cor da borda</span><input type="color" name="borda" defaultValue={ic.borda} className="h-10 w-full cursor-pointer rounded border border-stone-300" /></label>
              <label className="block"><span className="rotulo">Formato</span>
                <select name="formato" defaultValue={ic.formato} className="campo">
                  <option value="redondo">Redondo</option>
                  <option value="quadrado">Quadrado com cantos arredondados</option>
                </select>
              </label>
            </div>
            <div className="space-y-1 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" name="marcas" defaultChecked={ic.marcas} /> WhatsApp verde e Instagram colorido (cores das marcas)</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="cartoesColoridos" defaultChecked={ic.cartoesColoridos} /> Bandeiras dos cartões coloridas (desmarcado: nas cores dos ícones)</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="coresPadrao" /> Voltar às cores padrão (dourado)</label>
            </div>
            <div>
              <p className="rotulo mb-2">Imagem de cada botão (opcional)</p>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {CHAVES_ICONE.map(({ chave, nome }) => (
                  <li key={chave} className="flex items-center gap-3 rounded-md border border-stone-200 p-2" style={varsDosIcones(ic) as React.CSSProperties}>
                    <BotaoIcone chave={chave} imagem={ic.imagens[chave]} marcas={ic.marcas} tamanho="m" />
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-medium">{nome}</p>
                      <input type="file" name={`img_${chave}`} accept="image/png,image/jpeg,image/webp" className="w-full text-xs" aria-label={`Imagem do botão ${nome}`} />
                      {ic.imagens[chave] && (
                        <label className="mt-1 flex items-center gap-1 text-xs text-stone-500"><input type="checkbox" name={`sem_${chave}`} /> voltar ao desenho padrão</label>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <Enviar className="botao-primario">Salvar ícones</Enviar>
          </form>
        </Cartao>
      </section>
    </>
  );
}

/** um painel de coleção: foto, coleção, título e frase */
function CampoPainel({ prefixo, nome, ajuda, painel, padrao, cats }: { prefixo: string; nome: string; ajuda: string; painel?: PainelVitrine | null; padrao?: string; cats: { nome: string; slug: string }[] }) {
  const imagem = painel?.imagem ?? padrao;
  return (
    <div className="rounded-md border border-stone-200 p-3">
      <p className="font-medium">{nome}</p>
      <p className="mb-2 text-xs text-stone-500">{ajuda}</p>
      {imagem ? <img src={imagem} alt="" className="mb-2 aspect-[2/1] w-full rounded object-cover" /> : <div className="mb-2 flex aspect-[2/1] w-full items-center justify-center rounded bg-stone-100 text-xs text-stone-500">sem foto: não aparece no site</div>}
      <input type="file" name={`${prefixo}_foto`} accept="image/png,image/jpeg,image/webp" className="mb-2 w-full text-xs" aria-label={`Foto: ${nome}`} />
      <select name={`${prefixo}_categoria`} defaultValue={painel?.categoria ?? ""} className="campo mb-2" aria-label={`Coleção: ${nome}`}>
        <option value="">Leva para qual coleção?</option>
        {cats.map((c) => <option key={c.slug} value={c.slug}>{c.nome}</option>)}
      </select>
      <input name={`${prefixo}_titulo`} defaultValue={painel?.titulo ?? ""} placeholder="Título (vazio = nome da coleção)" className="campo mb-2" maxLength={40} />
      <input name={`${prefixo}_frase`} defaultValue={painel?.frase ?? ""} placeholder="Frase curta (ex.: Presença em cada detalhe.)" className="campo" maxLength={80} />
      {painel && <label className="mt-2 flex items-center gap-1 text-xs text-stone-500"><input type="checkbox" name={`${prefixo}_foto_remover`} /> tirar esta foto</label>}
    </div>
  );
}
