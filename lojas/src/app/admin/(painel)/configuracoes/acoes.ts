"use server";

import { cookies } from "next/headers";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { categorias, lojaPagamentos, lojas, usuarios, FRETE_PADRAO, type CustoFixo, type ConfigFrete, type ConfigIcones, type ConfigVitrine, type PainelVitrine } from "@/db/schema";
import { conferirTokenMercadoPago, tokenMercadoPagoValido } from "@/lib/mercadopago";
import { centavos, contexto, executar, inteiro, marcado, texto, textoOuNulo } from "@/lib/painel";
import { conferirSenha, gerarHashSenha } from "@/lib/auth-hash";
import { ErroNegocio } from "@/lib/erros";
import { lerPercentual, lerReais } from "@/lib/dinheiro";
import { salvarCustos } from "@/lib/dre";
import { categoriaDaDespesa } from "@/lib/categorias-financeiro";
import { UFS } from "@/lib/frete";
import { corValida, criarSlug, soDigitos } from "@/lib/texto";
import { apagarImagem, salvarImagem } from "@/lib/uploads";
import { fotosDaVitrine } from "@/lib/vitrine-fotos";
import { CHAVES_ICONE, ICONES_PADRAO, iconesDaLoja } from "@/lib/icones";

const VOLTAR = "/admin/configuracoes";

export async function acaoSalvarLoja(fd: FormData) {
  const { loja } = await contexto();
  await executar(VOLTAR, async () => {
    const nome = texto(fd, "nome");
    if (!nome) throw new ErroNegocio("Informe o nome da loja.");
    const porUF: Record<string, number> = {};
    for (const linha of texto(fd, "porUF").split(/\n|;/)) {
      if (!linha.trim()) continue;
      const [uf, valor] = linha.split(/[=:]/).map((s) => s?.trim());
      const v = lerReais(valor);
      if (!uf || !UFS.includes(uf.toUpperCase()) || v == null) throw new ErroNegocio(`Frete por estado: não entendi "${linha.trim()}". Use SP=15,90.`);
      porUF[uf.toUpperCase()] = v;
    }
    const frete: ConfigFrete = {
      retirada: { ativo: marcado(fd, "retiradaAtivo"), endereco: texto(fd, "retiradaEndereco") },
      entrega: {
        ativo: marcado(fd, "entregaAtivo"),
        valorPadraoCentavos: centavos(fd, "fretePadrao") ?? FRETE_PADRAO.entrega.valorPadraoCentavos,
        porUF,
        gratisAcimaCentavos: centavos(fd, "gratisAcima"),
        prazo: texto(fd, "prazo") || FRETE_PADRAO.entrega.prazo,
      },
    };
    await db
      .update(lojas)
      .set({
        nome,
        slogan: textoOuNulo(fd, "slogan"),
        sobre: textoOuNulo(fd, "sobre"),
        corPrimaria: corValida(texto(fd, "corPrimaria"), loja.corPrimaria),
        corDestaque: corValida(texto(fd, "corDestaque"), loja.corDestaque),
        whatsapp: soDigitos(texto(fd, "whatsapp")) || null,
        instagram: textoOuNulo(fd, "instagram")?.replace(/^@/, "") ?? null,
        email: textoOuNulo(fd, "email"),
        pixChave: textoOuNulo(fd, "pixChave"),
        pixNome: textoOuNulo(fd, "pixNome"),
        pixCidade: textoOuNulo(fd, "pixCidade"),
        tema: (["moderno", "relojoaria", "joalheria"] as const).find((t) => t === texto(fd, "tema")) ?? "elegante",
        descontoPixPct: Math.min(30, Math.max(0, inteiro(fd, "descontoPixPct", 0))),
        parcelasSemJuros: Math.min(12, Math.max(1, inteiro(fd, "parcelasSemJuros", 1))),
        estoqueMinimo: Math.max(0, inteiro(fd, "estoqueMinimo", 3)),
        horasReserva: Math.min(24 * 30, Math.max(1, inteiro(fd, "horasReserva", 48))),
        frete,
      })
      .where(eq(lojas.id, loja.id));
  }, "Configurações salvas.");
}

export async function acaoLogo(fd: FormData) {
  const { loja } = await contexto();
  await executar(VOLTAR, async () => {
    if (marcado(fd, "remover")) {
      if (loja.logoUrl) await apagarImagem(loja.logoUrl);
      await db.update(lojas).set({ logoUrl: null }).where(eq(lojas.id, loja.id));
      return;
    }
    const arquivo = fd.get("logo");
    if (!(arquivo instanceof File) || arquivo.size === 0) throw new ErroNegocio("Escolha a imagem do logo.");
    const url = await salvarImagem(arquivo);
    if (loja.logoUrl) await apagarImagem(loja.logoUrl);
    await db.update(lojas).set({ logoUrl: url }).where(eq(lojas.id, loja.id));
  }, "Logo atualizado.");
}

/** cores e imagens dos botões de ícone da vitrine (WhatsApp, Instagram, topo, vantagens, selos) */
export async function acaoIcones(fd: FormData) {
  const { loja } = await contexto();
  await executar(VOLTAR, async () => {
    const atual = iconesDaLoja(loja.icones);
    const padrao = marcado(fd, "coresPadrao");
    // primeiro confere e guarda as imagens novas; só depois apaga as trocadas
    const imagens = { ...atual.imagens };
    const apagar: string[] = [];
    for (const { chave } of CHAVES_ICONE) {
      const arquivo = fd.get(`img_${chave}`);
      if (marcado(fd, `sem_${chave}`)) {
        if (imagens[chave]) apagar.push(imagens[chave]!);
        delete imagens[chave];
      } else if (arquivo instanceof File && arquivo.size > 0) {
        const url = await salvarImagem(arquivo);
        if (imagens[chave]) apagar.push(imagens[chave]!);
        imagens[chave] = url;
      }
    }
    const icones: ConfigIcones = {
      cor: padrao ? ICONES_PADRAO.cor : corValida(texto(fd, "cor"), atual.cor),
      fundo: padrao ? ICONES_PADRAO.fundo : corValida(texto(fd, "fundo"), atual.fundo),
      borda: padrao ? ICONES_PADRAO.borda : corValida(texto(fd, "borda"), atual.borda),
      formato: texto(fd, "formato") === "quadrado" ? "quadrado" : "redondo",
      marcas: marcado(fd, "marcas"),
      cartoesColoridos: marcado(fd, "cartoesColoridos"),
      imagens,
    };
    await db.update(lojas).set({ icones }).where(eq(lojas.id, loja.id));
    for (const u of apagar) await apagarImagem(u);
  }, "Ícones atualizados. Abra o site para ver.");
}

/**
 * Fotos da página inicial: abertura (foto grande), até 2 painéis de coleção e o painel largo.
 * Cada painel leva à coleção escolhida; sem foto, o painel não aparece.
 */
export async function acaoFotosVitrine(fd: FormData) {
  const { loja } = await contexto();
  await executar(VOLTAR, async () => {
    const atual = fotosDaVitrine(loja.vitrine);
    const novas: string[] = [];
    const apagar: string[] = [];
    // guarda a foto nova (se houver) e marca a antiga para apagar
    const foto = async (campo: string, antiga: string | undefined): Promise<string | undefined> => {
      const arquivo = fd.get(campo);
      if (marcado(fd, `${campo}_remover`)) {
        if (antiga) apagar.push(antiga);
        return undefined;
      }
      if (arquivo instanceof File && arquivo.size > 0) {
        const url = await salvarImagem(arquivo);
        novas.push(url);
        if (antiga) apagar.push(antiga);
        return url;
      }
      return antiga;
    };
    const painel = async (prefixo: string, antigo: PainelVitrine | null | undefined): Promise<PainelVitrine | null> => {
      const imagem = await foto(`${prefixo}_foto`, antigo?.imagem);
      const categoria = texto(fd, `${prefixo}_categoria`);
      if (!imagem) return null;
      if (!categoria) throw new ErroNegocio("Escolha a coleção de cada foto de painel.");
      const [cat] = await db.select({ nome: categorias.nome }).from(categorias).where(and(eq(categorias.lojaId, loja.id), eq(categorias.slug, categoria)));
      if (!cat) throw new ErroNegocio("Coleção não encontrada.");
      return { imagem, categoria, titulo: (texto(fd, `${prefixo}_titulo`) || cat.nome).slice(0, 40), frase: texto(fd, `${prefixo}_frase`).slice(0, 80) };
    };
    try {
      const vitrine: ConfigVitrine = {
        abertura: await foto("abertura", atual.abertura),
        paineis: [await painel("p1", atual.paineis[0]), await painel("p2", atual.paineis[1])].filter((p): p is PainelVitrine => !!p),
        destaque: await painel("destaque", atual.destaque),
      };
      await db.update(lojas).set({ vitrine }).where(eq(lojas.id, loja.id));
    } catch (e) {
      for (const u of novas) await apagarImagem(u);
      throw e;
    }
    for (const u of apagar) await apagarImagem(u);
  }, "Fotos da página inicial atualizadas. Abra o site para ver.");
}

export async function acaoNovaLoja(fd: FormData) {
  await contexto();
  await executar(VOLTAR, async () => {
    const nome = texto(fd, "nome");
    if (!nome) throw new ErroNegocio("Informe o nome da nova loja.");
    const slug = criarSlug(texto(fd, "slug") || nome);
    await db.insert(lojas).values({ nome, slug, frete: FRETE_PADRAO });
    (await cookies()).set("loja_painel", slug, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 365 * 86400 });
  }, "Loja criada. Você já está nela.");
}

export async function acaoTrocarSenha(fd: FormData) {
  const { usuario } = await contexto();
  await executar(VOLTAR, async () => {
    const nova = String(fd.get("nova") ?? "");
    if (nova.length < 10) throw new ErroNegocio("A nova senha precisa ter pelo menos 10 caracteres.");
    if (nova !== String(fd.get("confirmar") ?? "")) throw new ErroNegocio("A confirmação não bate com a nova senha.");
    const [u] = await db.select().from(usuarios).where(eq(usuarios.id, usuario.id));
    if (!(await conferirSenha(String(fd.get("atual") ?? ""), u.senhaHash))) throw new ErroNegocio("Senha atual incorreta.");
    await db.update(usuarios).set({ senhaHash: await gerarHashSenha(nova) }).where(eq(usuarios.id, usuario.id));
  }, "Senha alterada.");
}

export async function acaoNovoUsuario(fd: FormData) {
  await contexto();
  await executar(VOLTAR, async () => {
    const email = texto(fd, "email").toLowerCase();
    const senha = String(fd.get("senha") ?? "");
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new ErroNegocio("E-mail inválido.");
    if (senha.length < 10) throw new ErroNegocio("A senha precisa ter pelo menos 10 caracteres.");
    await db.insert(usuarios).values({ nome: texto(fd, "nome") || email.split("@")[0], email, senhaHash: await gerarHashSenha(senha) });
  }, "Usuário criado.");
}

/** Mercado Pago pelo painel: o dono cola o Access Token; ele é conferido antes de salvar */
export async function acaoMercadoPago(fd: FormData) {
  const { loja } = await contexto();
  await executar(VOLTAR, async () => {
    if (marcado(fd, "remover")) {
      await db.delete(lojaPagamentos).where(eq(lojaPagamentos.lojaId, loja.id));
      return { ok: "Mercado Pago desligado nesta loja." };
    }
    const token = String(fd.get("token") ?? "").replace(/\s/g, "");
    if (!token) throw new ErroNegocio("Cole o Access Token do Mercado Pago.");
    if (!tokenMercadoPagoValido(token)) throw new ErroNegocio("Isso não parece um Access Token do Mercado Pago (começa com APP_USR-).");
    const conferido = await conferirTokenMercadoPago(token);
    if (!conferido.ok) throw new ErroNegocio(conferido.motivo);
    await db
      .insert(lojaPagamentos)
      .values({ lojaId: loja.id, mercadopagoToken: token })
      .onConflictDoUpdate({ target: lojaPagamentos.lojaId, set: { mercadopagoToken: token, atualizadoEm: new Date() } });
    return { ok: `Mercado Pago ligado (conta ${conferido.conta}). O cartão já aparece no checkout.` };
  });
}

/** taxas, imposto, embalagem, comissão e custos fixos usados na DRE */
export async function acaoSalvarCustos(fd: FormData) {
  const { loja } = await contexto();
  await executar(`${VOLTAR}#custos`, async () => {
    const pctCampo = (nome: string, rotulo: string) => {
      const t = texto(fd, nome);
      if (!t) return 0;
      const v = lerPercentual(t);
      if (v == null) throw new ErroNegocio(`${rotulo}: use um percentual de 0 a 100, como 4,98.`);
      return v;
    };
    const reaisCampo = (nome: string, rotulo: string) => {
      const t = texto(fd, nome);
      if (!t) return 0;
      const v = lerReais(t);
      if (v == null || v < 0) throw new ErroNegocio(`${rotulo}: valor inválido.`);
      return v;
    };
    const markupCampo = () => {
      const t = texto(fd, "markup").replace(/x$/i, "").trim();
      if (!t) return 0;
      const v = Number(t.replace(",", "."));
      if (!Number.isFinite(v) || v < 1 || v > 50) throw new ErroNegocio("Markup: use um número como 4 (preço = custo × 4).");
      return Math.round(v * 100);
    };
    const custosFixos: CustoFixo[] = [];
    for (const linha of texto(fd, "custosFixos").split(/\n/)) {
      if (!linha.trim()) continue;
      const [nomeValor, cat] = linha.split(";");
      const i = nomeValor.lastIndexOf("=");
      const nome = (i > 0 ? nomeValor.slice(0, i) : "").trim();
      const valor = lerReais(i > 0 ? nomeValor.slice(i + 1) : "");
      if (!nome || valor == null || valor <= 0) throw new ErroNegocio(`Custos fixos: não entendi "${linha.trim()}". Use: Aluguel = 500,00`);
      custosFixos.push({ nome: nome.slice(0, 80), valorCentavos: valor, categoria: categoriaDaDespesa(cat?.trim() || nome) });
    }
    if (custosFixos.length > 60) throw new ErroNegocio("No máximo 60 custos fixos.");
    await salvarCustos(loja.id, {
      taxaCartaoBp: pctCampo("taxaCartao", "Taxa do cartão"),
      taxaPixMpBp: pctCampo("taxaPixMp", "Taxa do Pix no Mercado Pago"),
      taxaBoletoBp: pctCampo("taxaBoleto", "Taxa do boleto"),
      taxaPixDiretoBp: pctCampo("taxaPixDireto", "Taxa do Pix direto"),
      taxaMarketplaceBp: pctCampo("taxaMarketplace", "Comissão do marketplace"),
      impostoBp: pctCampo("imposto", "Imposto"),
      comissaoBp: pctCampo("comissao", "Comissão"),
      comissaoSoForaDoSite: marcado(fd, "comissaoSoForaDoSite"),
      embalagemCentavos: reaisCampo("embalagem", "Embalagem"),
      insumosPorPecaCentavos: reaisCampo("insumos", "Insumos por peça"),
      freteGratisCentavos: reaisCampo("freteGratis", "Frete grátis"),
      custosFixos,
      markupPadraoCentesimos: markupCampo(),
      acrescimoSugeridoCentavos: reaisCampo("acrescimo", "Acréscimo no preço sugerido"),
      descontoAtacadoBp: pctCampo("descontoAtacado", "Desconto no atacado"),
      descontoConsignadoBp: pctCampo("descontoConsignado", "Desconto no consignado"),
      lucroDesejadoBp: pctCampo("lucroDesejado", "Lucro desejado"),
    });
  }, "Custos salvos. A DRE já usa os valores novos.");
}
