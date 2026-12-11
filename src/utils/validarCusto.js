/**
 * Validação do valor ao editar um custo na Configuração Financeira.
 *
 * Antes, apagar o campo gravava R$ 0 (ou 0%) sem avisar. Agora só aceita
 * valor > 0 — igual ao faturamento. Para zerar um custo, a pessoa exclui.
 *
 * @param {number} valor  já convertido (parseMoneyBR / parseDecimalBR); NaN se inválido
 * @param {'fixa'|'variavel'} tipo
 */
export function validarValorCusto(valor, tipo) {
  const n = Number(valor);
  if (!Number.isFinite(n) || n <= 0) {
    return {
      ok: false,
      erro: tipo === 'variavel'
        ? 'Digite uma porcentagem maior que zero. Se esse custo não existe mais, use o botão de excluir.'
        : 'Digite um valor maior que zero. Se esse custo não existe mais, use o botão de excluir.',
    };
  }
  if (tipo === 'variavel' && n >= 100) {
    return { ok: false, erro: 'A porcentagem precisa ser menor que 100%.' };
  }
  return { ok: true, valor: n };
}
