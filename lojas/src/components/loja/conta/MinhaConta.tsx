"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Endereco, StatusPedido } from "@/db/schema";
import { formatarReais } from "@/lib/dinheiro";
import { NOMES_STATUS } from "@/lib/rotulos";
import { enderecoEmUmaLinha } from "@/lib/conta-regras";
import { Aviso, Campo, CampoSenha, CamposEndereco, chamarConta, ENDERECO_VAZIO, type EnderecoForm } from "./comum";
import { esquecerDadosLembrados } from "../dadosLembrados";

export type PedidoDaConta = { codigo: string; numero: number; status: StatusPedido; totalCentavos: number; criadoEm: string };

type Props = {
  slug: string;
  base: string;
  conta: { nome: string; email: string; telefone: string | null; documento: string | null; enderecos: Endereco[] };
  pedidos: PedidoDaConta[];
};

const titulo = "font-titulo text-2xl text-marca";

export function MinhaConta({ slug, base, conta, pedidos }: Props) {
  const router = useRouter();
  const [aviso, setAviso] = useState<{ texto: string; tipo: "erro" | "ok" }>({ texto: "", tipo: "ok" });
  const [ocupado, setOcupado] = useState(false);

  async function acao(nome: string, corpo: unknown, ok: string): Promise<boolean> {
    setOcupado(true);
    setAviso({ texto: "", tipo: "ok" });
    const r = await chamarConta(slug, nome, corpo);
    setOcupado(false);
    setAviso({ texto: r.ok ? ok : (r.erro ?? ""), tipo: r.ok ? "ok" : "erro" });
    if (r.ok) router.refresh();
    return r.ok;
  }

  async function sair() {
    await chamarConta(slug, "sair");
    window.location.href = base || "/";
  }

  const [dados, setDados] = useState({ nome: conta.nome, telefone: conta.telefone ?? "", documento: conta.documento ?? "" });
  const [novoEndereco, setNovoEndereco] = useState<EnderecoForm | null>(null);
  const [senhas, setSenhas] = useState({ atual: "", nova: "" });
  const [exclusao, setExclusao] = useState({ senha: "", confirmo: false });

  return (
    <div className="space-y-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-titulo text-4xl text-marca">Olá, {conta.nome.split(" ")[0]}</h1>
          <p className="mt-1 text-sm text-stone-600">{conta.email}</p>
        </div>
        <button type="button" onClick={sair} className="botao-secundario">
          Sair
        </button>
      </div>

      <div className="sticky top-24 z-10">
        <Aviso texto={aviso.texto} tipo={aviso.tipo} />
      </div>

      <section aria-labelledby="meus-pedidos">
        <h2 id="meus-pedidos" className={titulo}>
          Meus pedidos
        </h2>
        {pedidos.length === 0 ? (
          <p className="mt-3 text-sm text-stone-600">
            Nenhum pedido ainda.{" "}
            <Link href={`${base}/catalogo`} className="underline">
              Ver produtos
            </Link>
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-stone-200 border-y border-stone-200 text-sm">
            {pedidos.map((p) => (
              <li key={p.codigo}>
                <Link href={`${base}/pedido/${p.codigo}`} className="flex items-center justify-between gap-4 py-3 hover:bg-stone-50">
                  <span>
                    Pedido #{p.numero}
                    <span className="block text-xs text-stone-500">
                      {new Date(p.criadoEm).toLocaleDateString("pt-BR")} · {NOMES_STATUS[p.status]}
                    </span>
                  </span>
                  <span className="text-right">
                    {formatarReais(p.totalCentavos)}
                    <span className="block text-xs underline">ver pedido</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="seus-dados">
        <h2 id="seus-dados" className={titulo}>
          Seus dados
        </h2>
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void acao("dados", { ...dados, documento: dados.documento || undefined }, "Dados salvos.");
          }}
        >
          <Campo rotulo="Nome completo" value={dados.nome} onChange={(e) => setDados({ ...dados, nome: e.target.value })} required autoComplete="name" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="WhatsApp" type="tel" value={dados.telefone} onChange={(e) => setDados({ ...dados, telefone: e.target.value })} required autoComplete="tel" />
            <Campo rotulo="CPF ou CNPJ (opcional)" value={dados.documento} onChange={(e) => setDados({ ...dados, documento: e.target.value })} inputMode="numeric" />
          </div>
          <p className="text-xs text-stone-500">O e-mail é o seu login e não muda por aqui. Para trocar, fale com a loja.</p>
          <button className="botao-primario" disabled={ocupado}>
            Salvar dados
          </button>
        </form>
      </section>

      <section aria-labelledby="enderecos">
        <h2 id="enderecos" className={titulo}>
          Endereços salvos
        </h2>
        {conta.enderecos.length === 0 && <p className="mt-3 text-sm text-stone-600">Nenhum endereço ainda. O endereço da próxima compra fica salvo aqui.</p>}
        <ul className="mt-4 space-y-2">
          {conta.enderecos.map((e, i) => (
            <li key={`${e.cep}-${e.numero}-${i}`} className="flex items-start justify-between gap-4 rounded-md border border-stone-200 p-3 text-sm">
              <span>
                {enderecoEmUmaLinha(e)}
                <span className="block text-xs text-stone-500">CEP {e.cep}{i === 0 ? " · usado por último" : ""}</span>
              </span>
              <button type="button" className="text-xs text-stone-500 underline" disabled={ocupado} onClick={() => acao("remover-endereco", { indice: i }, "Endereço removido.")}>
                remover
              </button>
            </li>
          ))}
        </ul>
        {novoEndereco ? (
          <form
            className="mt-4 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await acao("endereco", { ...novoEndereco, complemento: novoEndereco.complemento || undefined }, "Endereço salvo.")) setNovoEndereco(null);
            }}
          >
            <CamposEndereco e={novoEndereco} mudar={setNovoEndereco} />
            <div className="flex gap-2">
              <button className="botao-primario" disabled={ocupado}>
                Salvar endereço
              </button>
              <button type="button" className="botao-secundario" onClick={() => setNovoEndereco(null)}>
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <button type="button" className="botao-secundario mt-4" onClick={() => setNovoEndereco(ENDERECO_VAZIO)}>
            Adicionar endereço
          </button>
        )}
      </section>

      <section aria-labelledby="senha">
        <h2 id="senha" className={titulo}>
          Trocar senha
        </h2>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await acao("senha", senhas, "Senha trocada. Os outros aparelhos conectados saíram da conta.")) setSenhas({ atual: "", nova: "" });
          }}
        >
          <CampoSenha rotulo="Senha atual" valor={senhas.atual} mudar={(v) => setSenhas({ ...senhas, atual: v })} nome="senha-atual" />
          <CampoSenha rotulo="Nova senha" valor={senhas.nova} mudar={(v) => setSenhas({ ...senhas, nova: v })} novo nome="nova-senha" />
          <div>
            <button className="botao-primario" disabled={ocupado}>
              Trocar senha
            </button>
          </div>
        </form>
      </section>

      <section aria-labelledby="excluir" className="border-t border-stone-200 pt-8">
        <details>
          <summary id="excluir" className="cursor-pointer text-sm text-stone-600 underline">
            Excluir minha conta
          </summary>
          <form
            className="mt-4 max-w-md space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await acao("excluir", exclusao, "Conta excluída.")) {
                esquecerDadosLembrados(slug);
                window.location.href = base || "/";
              }
            }}
          >
            <p className="text-sm text-stone-600">
              Apagamos seu nome, e-mail, telefone, CPF e endereços. Os registros das compras continuam com a loja pelo prazo que a lei fiscal exige, sem os seus dados no cadastro. Isso não
              tem volta.
            </p>
            <CampoSenha rotulo="Digite sua senha para confirmar" valor={exclusao.senha} mudar={(v) => setExclusao({ ...exclusao, senha: v })} nome="senha-excluir" />
            <label className="flex items-start gap-2 text-sm text-stone-600">
              <input type="checkbox" checked={exclusao.confirmo} onChange={(e) => setExclusao({ ...exclusao, confirmo: e.target.checked })} className="mt-1" required />
              Quero excluir minha conta.
            </label>
            <button className="rounded-md bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50" disabled={ocupado}>
              Excluir conta
            </button>
          </form>
        </details>
      </section>
    </div>
  );
}
