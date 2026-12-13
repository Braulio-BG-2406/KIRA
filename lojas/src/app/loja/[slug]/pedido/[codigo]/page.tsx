/* eslint-disable @next/next/no-img-element */
import { notFound, redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import QRCode from "qrcode";
import { db } from "@/db";
import { pedidoHistorico, pedidoItens, pedidos } from "@/db/schema";
import { baseDaLoja, buscarLoja } from "@/lib/lojas";
import { formatarReais } from "@/lib/dinheiro";
import { formatarDataHora } from "@/lib/datas";
import { gerarPixCopiaECola } from "@/lib/pix";
import { linkWhatsapp } from "@/lib/texto";
import { NOMES_PAGAMENTO, NOMES_STATUS } from "@/lib/rotulos";
import { Copiar } from "@/components/loja/Copiar";
import { EventoCompra } from "@/components/loja/EventoCompra";
import { GuardarPedido } from "@/components/loja/MeusPedidos";
import { FormAvaliacao } from "@/components/loja/FormAvaliacao";
import { avaliacaoDoPedido, avaliarPedido, pedidoPodeSerAvaliado } from "@/lib/avaliacoes";
import { ErroNegocio } from "@/lib/erros";
import { dataDeEntrega, podeDesistir, protocoloArrependimento, registrarArrependimento, PRAZO_ARREPENDIMENTO_DIAS } from "@/lib/arrependimento";

export const metadata = { title: "Seu pedido", robots: { index: false } };

const ETAPAS = ["aguardando_pagamento", "pago", "separacao", "enviado", "entregue"] as const;

export default async function PaginaPedido({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; codigo: string }>;
  searchParams: Promise<{ erro?: string; avaliacao?: string; desistir?: string }>;
}) {
  const { slug, codigo } = await params;
  const sp = await searchParams;
  const loja = await buscarLoja(slug);
  if (!loja) notFound();
  const [pedido] = await db.select().from(pedidos).where(and(eq(pedidos.lojaId, loja.id), eq(pedidos.codigo, codigo.toUpperCase())));
  if (!pedido) notFound();
  const [itens, historico, avaliacao, entregueEm] = await Promise.all([
    db.select().from(pedidoItens).where(eq(pedidoItens.pedidoId, pedido.id)).orderBy(asc(pedidoItens.id)),
    db.select().from(pedidoHistorico).where(eq(pedidoHistorico.pedidoId, pedido.id)).orderBy(asc(pedidoHistorico.id)),
    avaliacaoDoPedido(pedido.id),
    dataDeEntrega(pedido.id),
  ]);
  const desistivel = podeDesistir(pedido, entregueEm);

  async function acaoDesistir(fd: FormData) {
    "use server";
    const loja = await buscarLoja(slug);
    if (!loja) notFound();
    const cod = String(fd.get("codigo") ?? "");
    let resultado = "ok";
    try {
      if (fd.get("confirmo") !== "sim") throw new ErroNegocio("Marque a confirmação para desistir da compra.");
      await registrarArrependimento(loja.id, cod, String(fd.get("motivo") ?? ""));
    } catch (e) {
      if (!(e instanceof ErroNegocio)) throw e;
      resultado = e.message;
    }
    redirect(`${await baseDaLoja(slug)}/pedido/${encodeURIComponent(cod.toUpperCase())}?desistir=${encodeURIComponent(resultado)}#desistir`);
  }
  const base = await baseDaLoja(slug);

  async function acaoAvaliar(fd: FormData) {
    "use server";
    const loja = await buscarLoja(slug);
    if (!loja) notFound();
    const cod = String(fd.get("codigo") ?? "");
    let erro = "";
    try {
      await avaliarPedido(loja, cod, {
        nome: String(fd.get("nome") ?? ""),
        cidade: String(fd.get("cidade") ?? ""),
        nota: Number(fd.get("nota")),
        comentario: String(fd.get("comentario") ?? ""),
      });
    } catch (e) {
      if (!(e instanceof ErroNegocio)) throw e;
      erro = e.message;
    }
    redirect(`${await baseDaLoja(slug)}/pedido/${encodeURIComponent(cod.toUpperCase())}?avaliacao=${encodeURIComponent(erro || "ok")}#avaliar`);
  }
  const aguardando = pedido.status === "aguardando_pagamento";
  const pix =
    aguardando && pedido.formaPagamento === "pix" && loja.pixChave
      ? gerarPixCopiaECola({
          chave: loja.pixChave,
          nome: loja.pixNome || loja.nome,
          cidade: loja.pixCidade || "BRASIL",
          valorCentavos: pedido.totalCentavos,
          txid: `PED${pedido.numero}`,
        })
      : null;
  const qr = pix ? await QRCode.toDataURL(pix, { margin: 1, width: 260 }) : null;
  const etapaAtual = ETAPAS.indexOf(pedido.status as (typeof ETAPAS)[number]);
  const resumo = `Olá! Fiz o pedido #${pedido.numero} (código ${pedido.codigo}) no site, total ${formatarReais(pedido.totalCentavos)}.`;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      {pedido.status !== "cancelado" && <EventoCompra codigo={pedido.codigo} valorCentavos={pedido.totalCentavos} />}
      <GuardarPedido slug={slug} pedido={{ codigo: pedido.codigo, numero: pedido.numero, totalCentavos: pedido.totalCentavos, criadoEm: pedido.criadoEm.toISOString() }} />
      <p className="text-sm text-stone-500">Pedido #{pedido.numero} · código {pedido.codigo}</p>
      <h1 className="mt-1 font-titulo text-4xl text-marca">
        {pedido.status === "cancelado" ? "Pedido cancelado" : aguardando ? "Pedido recebido!" : NOMES_STATUS[pedido.status]}
      </h1>
      <p className="mt-2 text-sm text-stone-600">
        Para acompanhar, volte a este link ou use &quot;Acompanhar pedido&quot; no{" "}
        <a href={`${base}/pedido`} className="underline">
          site
        </a>{" "}
        com o código <strong className="font-mono">{pedido.codigo}</strong>. Pedidos feitos neste aparelho ficam guardados lá.
      </p>

      {sp.erro === "pagamento" && (
        <p className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-800">Não conseguimos abrir o pagamento agora. Tente de novo em instantes.</p>
      )}

      {pedido.status !== "cancelado" && (
        <ol className="mt-8 grid grid-cols-5 gap-1 text-center text-[11px] text-stone-500">
          {ETAPAS.map((e, i) => (
            <li key={e}>
              <div className={`mb-2 h-1.5 rounded-full ${i <= etapaAtual ? "bg-marca" : "bg-stone-200"}`} />
              <span className={i === etapaAtual ? "font-medium text-marca" : ""}>{NOMES_STATUS[e]}</span>
            </li>
          ))}
        </ol>
      )}

      {pix && qr && (
        <section className="mt-8 rounded-xl border border-stone-200 p-6 text-center">
          <h2 className="font-medium">Pague com Pix</h2>
          <p className="mt-1 text-sm text-stone-600">Total: {formatarReais(pedido.totalCentavos)}</p>
          <img src={qr} alt="QR Code do Pix" className="mx-auto mt-4 h-56 w-56" />
          <p className="mt-4 break-all rounded-md bg-stone-50 p-3 text-left font-mono text-xs text-stone-600">{pix}</p>
          <div className="mx-auto mt-3 max-w-xs">
            <Copiar texto={pix} rotulo="Copiar código Pix" />
          </div>
          <p className="mt-4 text-xs text-stone-500">Assim que confirmarmos o pagamento, o status muda aqui.</p>
          {loja.whatsapp && (
            <a className="mt-2 inline-block text-sm underline" href={linkWhatsapp(loja.whatsapp, `${resumo} Segue o comprovante do Pix.`)} target="_blank" rel="noopener">
              Enviar comprovante pelo WhatsApp
            </a>
          )}
        </section>
      )}

      {aguardando && pedido.formaPagamento === "mercadopago" && (
        <form action={`/api/loja/${slug}/pedidos/${pedido.codigo}/pagar`} method="post" className="mt-8 rounded-xl border border-stone-200 p-6 text-center">
          <p className="text-sm text-stone-600">Se você ainda não concluiu o pagamento:</p>
          <button className="mt-3 rounded-md bg-[#009ee3] px-6 py-3 font-medium text-white hover:brightness-95">Pagar com Mercado Pago</button>
        </form>
      )}

      {aguardando && pedido.formaPagamento === "whatsapp" && loja.whatsapp && (
        <section className="mt-8 rounded-xl border border-stone-200 p-6 text-center">
          <p className="text-sm text-stone-600">Vamos combinar o pagamento pelo WhatsApp.</p>
          <a href={linkWhatsapp(loja.whatsapp, resumo)} target="_blank" rel="noopener" className="mt-3 inline-block rounded-md bg-[#25d366] px-6 py-3 font-medium text-white">
            Chamar no WhatsApp
          </a>
        </section>
      )}

      {pedido.codigoRastreio && (
        <p className="mt-8 rounded-md bg-stone-50 p-4 text-sm">
          Código de rastreio: <strong className="font-mono">{pedido.codigoRastreio}</strong>{" "}
          <a className="underline" href={`https://rastreamento.correios.com.br/app/index.php?objeto=${encodeURIComponent(pedido.codigoRastreio)}`} target="_blank" rel="noopener">
            rastrear
          </a>
        </p>
      )}

      {pedidoPodeSerAvaliado(pedido) && (
        <section id="avaliar" className="mt-8 scroll-mt-24 rounded-xl border border-stone-200 p-6">
          {avaliacao ? (
            <>
              <h2 className="font-medium">Obrigado pela sua avaliação!</h2>
              <p className="mt-1 text-sm text-stone-600">
                {"★".repeat(avaliacao.nota)} · {avaliacao.status === "aprovada" ? "Ela já aparece no site." : "Ela aparece no site assim que a loja conferir."}
              </p>
            </>
          ) : (
            <>
              <h2 className="font-medium">Avalie sua compra</h2>
              <p className="mt-1 text-sm text-stone-600">Sua opinião ajuda outros clientes e leva 1 minuto.</p>
              {sp.avaliacao && sp.avaliacao !== "ok" && <p role="alert" className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-800">{sp.avaliacao}</p>}
              <FormAvaliacao acao={acaoAvaliar} codigo={pedido.codigo} />
            </>
          )}
        </section>
      )}

      {pedido.arrependimentoEm ? (
        <section id="desistir" className="mt-8 scroll-mt-24 rounded-xl border border-stone-200 p-6" role="status">
          <h2 className="font-medium">Recebemos seu pedido de desistência</h2>
          <p className="mt-1 text-sm text-stone-600">
            Em {formatarDataHora(pedido.arrependimentoEm)} · protocolo <strong className="font-mono">{protocoloArrependimento(pedido)}</strong>. A loja vai falar com você para combinar a
            devolução, sem custo, e o reembolso integral do valor pago, inclusive o frete.
          </p>
        </section>
      ) : (
        desistivel && (
          <details id="desistir" className="mt-8 scroll-mt-24 rounded-xl border border-stone-200 p-6" open={!!sp.desistir}>
            <summary className="cursor-pointer text-sm font-medium">Desistir da compra (direito de arrependimento)</summary>
            <form action={acaoDesistir} className="mt-4 space-y-3 text-sm">
              <input type="hidden" name="codigo" value={pedido.codigo} />
              <p className="text-stone-600">
                Você pode desistir em até {PRAZO_ARREPENDIMENTO_DIAS} dias depois de receber, sem precisar explicar o motivo (Código de Defesa do Consumidor, art. 49). A devolução não tem custo e
                o valor pago volta inteiro, inclusive o frete.
              </p>
              {sp.desistir && sp.desistir !== "ok" && <p role="alert" className="rounded-md bg-red-50 p-3 text-red-800">{sp.desistir}</p>}
              <label className="block">
                <span className="rotulo">Quer contar o motivo? (opcional)</span>
                <textarea name="motivo" rows={2} maxLength={500} className="campo" />
              </label>
              <label className="flex items-start gap-2 text-stone-600">
                <input type="checkbox" name="confirmo" value="sim" required className="mt-1" />
                Quero desistir desta compra.
              </label>
              <button className="botao-secundario">Enviar pedido de desistência</button>
            </form>
          </details>
        )
      )}

      <section className="mt-10">
        <h2 className="mb-3 font-medium">Itens</h2>
        <ul className="divide-y divide-stone-200 border-y border-stone-200 text-sm">
          {itens.map((i) => (
            <li key={i.id} className="flex justify-between py-3">
              <span>
                {i.quantidade}× {i.produtoNome}
                {i.varianteNome !== "Padrão" && <span className="text-stone-500"> ({i.varianteNome})</span>}
              </span>
              <span>{formatarReais(i.precoUnitCentavos * i.quantidade)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 space-y-1 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatarReais(pedido.subtotalCentavos)}</dd></div>
          {pedido.descontoCentavos > 0 && (
            <div className="flex justify-between text-green-700"><dt>Desconto{pedido.cupomCodigo ? ` (${pedido.cupomCodigo})` : ""}</dt><dd>− {formatarReais(pedido.descontoCentavos)}</dd></div>
          )}
          {pedido.descontoPixCentavos > 0 && (
            <div className="flex justify-between text-green-700"><dt>Desconto no Pix</dt><dd className="tabular-nums">− {formatarReais(pedido.descontoPixCentavos)}</dd></div>
          )}
          <div className="flex justify-between"><dt>{pedido.entrega.descricao}</dt><dd>{pedido.freteCentavos ? formatarReais(pedido.freteCentavos) : "Grátis"}</dd></div>
          <div className="flex justify-between text-base font-semibold"><dt>Total</dt><dd>{formatarReais(pedido.totalCentavos)}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-stone-500">Pagamento: {NOMES_PAGAMENTO[pedido.formaPagamento]}</p>
      </section>

      <section className="mt-10">
        <h2 className="mb-3 font-medium">Histórico</h2>
        <ul className="space-y-2 text-sm">
          {historico.map((h) => (
            <li key={h.id} className="flex gap-3">
              <span className="w-32 shrink-0 text-stone-500">{formatarDataHora(h.criadoEm)}</span>
              <span>
                {NOMES_STATUS[h.status]}
                {/* as outras notas são internas da loja */}
                {h.status === "enviado" && h.nota && <span className="block text-stone-500">{h.nota}</span>}
                {h.nota?.startsWith("Cliente pediu pelo site para desistir") && <span className="block text-stone-500">Pedido de desistência recebido.</span>}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
