"use server";

import { contexto, executar, texto } from "@/lib/painel";
import { lancarCustosFixos } from "@/lib/dre";
import { ErroNegocio } from "@/lib/erros";
import { formatarReais } from "@/lib/dinheiro";

export async function acaoLancarCustosFixos(fd: FormData) {
  const { loja } = await contexto();
  const mes = texto(fd, "mes");
  await executar(`/admin/dre?mes=${mes}`, async () => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw new ErroNegocio("Mês inválido.");
    const r = await lancarCustosFixos(loja.id, mes);
    if (r.lancados === 0) throw new ErroNegocio("Os custos fixos deste mês já estão no Financeiro.");
    return { ok: `${r.lancados} custo(s) fixo(s) lançado(s) no Financeiro como "a pagar": ${formatarReais(r.totalCentavos)}.` };
  });
}
