import { z } from "zod";
import { buscarLoja } from "@/lib/lojas";
import { UFS } from "@/lib/frete";
import { soDigitos } from "@/lib/texto";
import { dentroDoLimite, ipDe } from "@/lib/limite";
import { ErroNegocio } from "@/lib/erros";
import { normalizarEmail } from "@/lib/conta-regras";
import {
  atualizarDados,
  cadastrarConta,
  conferirLogin,
  excluirConta,
  guardarEndereco,
  removerEndereco,
  trocarSenha,
} from "@/lib/conta-cliente";
import { abrirSessaoConta, contaAtual, fecharSessaoConta, origemDoSite } from "@/lib/conta-sessao";

// Conta do cliente na vitrine. Tudo por POST, só vindo do próprio site.

const texto = (max: number) => z.string().trim().min(1).max(max);

const Endereco = z.object({
  cep: z.string().trim().regex(/^\d{5}-?\d{3}$/, "CEP inválido."),
  logradouro: texto(200),
  numero: texto(20),
  complemento: z.string().trim().max(100).optional(),
  bairro: texto(100),
  cidade: texto(100),
  uf: z.enum(UFS as [string, ...string[]]),
});

const limpar = (e: z.infer<typeof Endereco>) => ({ ...e, cep: soDigitos(e.cep), complemento: e.complemento || undefined });

const Cadastro = z.object({
  nome: z.string().trim().min(2, "Informe seu nome.").max(120),
  email: z.string().trim().email("E-mail inválido.").max(200),
  telefone: z.string().trim().max(30),
  documento: z.string().trim().max(20).optional(),
  senha: z.string().max(200),
  aceitePrivacidade: z.boolean(),
  endereco: Endereco.optional(),
});
const Entrar = z.object({ email: z.string().trim().max(200), senha: z.string().max(200) });
const Dados = z.object({ nome: z.string().trim().max(120), telefone: z.string().trim().max(30), documento: z.string().trim().max(20).optional() });
const Senha = z.object({ atual: z.string().max(200), nova: z.string().max(200) });
const Excluir = z.object({ senha: z.string().max(200), confirmo: z.literal(true, { errorMap: () => ({ message: "Marque a confirmação." }) }) });

const erro = (mensagem: string, status = 400) => Response.json({ ok: false, erro: mensagem }, { status });

export async function POST(req: Request, { params }: { params: Promise<{ slug: string; acao: string }> }) {
  const { slug, acao } = await params;
  const loja = await buscarLoja(slug);
  if (!loja) return erro("Loja não encontrada.", 404);
  if (!origemDoSite(req)) return erro("Pedido recusado.", 403);
  const ip = ipDe(req);
  const corpo = await req.json().catch(() => ({}));

  try {
    if (acao === "criar") {
      if (!dentroDoLimite(`conta-criar:${ip}`, 6, 60 * 60_000)) return erro("Muitas tentativas. Tente mais tarde.", 429);
      const d = Cadastro.safeParse(corpo);
      if (!d.success) return erro(d.error.issues[0]?.message ?? "Confira os dados.");
      const r = await cadastrarConta({ lojaId: loja.id, ...d.data, endereco: d.data.endereco ? limpar(d.data.endereco) : null });
      await abrirSessaoConta(loja, r.clienteId);
      return Response.json({ ok: true, pedidosAntigos: r.pedidosAntigos });
    }

    if (acao === "entrar") {
      const d = Entrar.safeParse(corpo);
      if (!d.success) return erro("Informe e-mail e senha.");
      const email = normalizarEmail(d.data.email);
      if (!dentroDoLimite(`conta-entrar:${ip}`, 20, 15 * 60_000) || !dentroDoLimite(`conta-entrar:${loja.id}:${email}`, 6, 15 * 60_000)) {
        return erro("Muitas tentativas. Espere 15 minutos.", 429);
      }
      const id = await conferirLogin(loja.id, email, d.data.senha);
      if (!id) return erro("E-mail ou senha incorretos.", 401);
      await abrirSessaoConta(loja, id);
      return Response.json({ ok: true });
    }

    if (acao === "sair") {
      await fecharSessaoConta(loja);
      return Response.json({ ok: true });
    }

    // daqui para baixo, só logado
    const conta = await contaAtual(loja);
    if (!conta) return erro("Entre na sua conta de novo.", 401);

    if (acao === "dados") {
      const d = Dados.safeParse(corpo);
      if (!d.success) return erro("Confira os dados.");
      await atualizarDados(loja.id, conta.id, d.data);
    } else if (acao === "endereco") {
      const d = Endereco.safeParse(corpo);
      if (!d.success) return erro(d.error.issues[0]?.message ?? "Confira o endereço.");
      await guardarEndereco(loja.id, conta.id, limpar(d.data));
    } else if (acao === "remover-endereco") {
      const d = z.object({ indice: z.number().int().min(0).max(20) }).safeParse(corpo);
      if (!d.success) return erro("Endereço inválido.");
      await removerEndereco(loja.id, conta.id, d.data.indice);
    } else if (acao === "senha") {
      if (!dentroDoLimite(`conta-senha:${conta.id}`, 6, 15 * 60_000)) return erro("Muitas tentativas. Espere 15 minutos.", 429);
      const d = Senha.safeParse(corpo);
      if (!d.success) return erro("Confira as senhas.");
      await trocarSenha(loja.id, conta.id, d.data.atual, d.data.nova);
      // a troca derruba todas as sessões; esta continua aberta
      await abrirSessaoConta(loja, conta.id);
    } else if (acao === "excluir") {
      if (!dentroDoLimite(`conta-excluir:${conta.id}`, 6, 15 * 60_000)) return erro("Muitas tentativas. Espere 15 minutos.", 429);
      const d = Excluir.safeParse(corpo);
      if (!d.success) return erro(d.error.issues[0]?.message ?? "Confira os dados.");
      await excluirConta(loja.id, conta.id, d.data.senha);
      await fecharSessaoConta(loja);
    } else {
      return erro("Ação desconhecida.", 404);
    }
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ErroNegocio) return erro(e.message, 409);
    throw e;
  }
}
