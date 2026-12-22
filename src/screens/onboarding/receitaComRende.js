/**
 * Feedback do dono (Android, 22/12/2026), lógica pura e testada
 * (__tests__/receitaComRende.test.mjs):
 *
 * 1) "Quantos a receita rende" vinha numa tela DEPOIS da receita montada pela
 *    IA. Agora a pergunta fica no topo da própria tela da receita e a lista
 *    vem logo abaixo: uma tela só. O passo 'rende' continua no fluxo para quem
 *    digita o custo da receita inteira (semReceita) e para retomadas antigas.
 * 2) A caixa do "Você paga" é tocável: abre o campo do preço já com o valor
 *    mostrado (selecionado, digitar troca) sem precisar de "Pago outro valor".
 */
import { rendePeloTamanho } from './entradaHelpers';

const LIMITE_RENDE = 1000;

/** Rendimento salvo, sempre um inteiro de 1 a 1000. */
export function rendeSeguro(r) {
  const n = Math.round(Number(r));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(LIMITE_RENDE, n);
}

/**
 * O rendimento que a tela da receita mostra: o que a pessoa escolheu
 * (rendeManual); senão o calculado pelo tamanho do pedido ("fatia de 150 g"),
 * que acompanha as quantidades enquanto ela ajusta; senão o da IA.
 */
export function rendeDaReceita(receita, ui = {}) {
  const base = rendeSeguro(receita?.rende);
  if (ui?.rendeManual || ui?.semReceita) return base;
  const peloTamanho = rendePeloTamanho(receita, ui?.porcaoPedido);
  return peloTamanho ? rendeSeguro(peloTamanho) : base;
}

/**
 * "Parece, sim" / "Pronto, continuar": a receita que segue para os preços.
 * Tira os ingredientes zerados e grava o rendimento mostrado na tela.
 * → { receita, ok } (ok = falso sem nenhum ingrediente com quantidade).
 */
export function receitaParaSeguir(receita, ui = {}) {
  const ingredientes = (Array.isArray(receita?.ingredientes) ? receita.ingredientes : []).filter((x) => Number(x?.quantidade) > 0);
  const limpa = { ...(receita || {}), ingredientes };
  return { receita: { ...limpa, rende: rendeDaReceita(limpa, ui) }, ok: ingredientes.length > 0 };
}

/**
 * O rendimento agora está na tela da receita: o ‹ dos preços volta para ela
 * (não para a tela antiga do "Quanto a receita rende?"). Quem digitou o custo
 * (semReceita) continua passando pela tela do rendimento.
 */
export function anteriorSemRende(anterior, ui = {}) {
  return anterior === 'rende' && !ui?.semReceita ? 'receita' : anterior;
}

/**
 * Toque na caixa do preço ("Você paga"): o campo abre com o preço mostrado,
 * na mesma unidade da caixa (ingrediente: o kg/L/unidade; embalagem: o
 * pacote com as que vêm nele). Sem preço: campo vazio.
 */
export function edicaoDoPrecoMostrado({ emb = false, precoAtual, qtdPacote = 1, opcoesUn = ['un'] } = {}) {
  const p = Number(precoAtual);
  return {
    preco: p > 0 ? Math.round(p * 100) / 100 : null,
    qtd: emb ? Math.max(1, Number(qtdPacote) || 1) : 1,
    un: emb ? 'un' : (Array.isArray(opcoesUn) && opcoesUn[0]) || 'un',
    selecionar: true,
  };
}
