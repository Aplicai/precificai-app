/**
 * Preço de venda fora do normal na ficha do produto.
 *
 * Tour v8 re-check (GRAVE 2): "8,11" + 3 backspaces + "10" virava R$ 810,00 e
 * o autosave gravava em silêncio. Mesma regra da Entrada
 * (precoHojeForaDoNormal: mais de 10× acima ou abaixo de 1/10): compara com o
 * preço certo (sugerido) ou, sem ele, com o preço já salvo. Enquanto a pessoa
 * não confirma, o autosave grava o preço salvo (os outros campos seguem).
 */
import { precoHojeForaDoNormal } from '../screens/onboarding/entradaHelpers';
import { formatCurrency } from './calculations';

const centavos = (n) => Math.round(Number(n) * 100);
const mesmoPreco = (a, b) => Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && a != null && b != null && centavos(a) === centavos(b);

export function avaliarPrecoDaFicha({ preco, sugerido, gravado = null, confirmado = null } = {}) {
  const p = Number(preco);
  const temGravado = gravado != null && Number(gravado) > 0;
  const referenciaEhSugerido = Number(sugerido) > 0;
  // Rodada 2 Android: apagar o preço (ou digitar 0) de quem JÁ tinha preço
  // salvo gravava "Sem preço de venda" na hora. Agora também pede confirmação
  // (comparando com o preço salvo). Produto sem preço salvo segue livre.
  if (!(p > 0) && temGravado) {
    const confirmouSemPreco = confirmado != null && !(Number(confirmado) > 0);
    return {
      foraDoNormal: true,
      semPreco: true,
      precisaConfirmar: !confirmouSemPreco,
      referencia: Number(gravado),
      referenciaEhSugerido: false,
      precoParaGravar: confirmouSemPreco ? 0 : Number(gravado),
    };
  }
  const referencia = referenciaEhSugerido ? Number(sugerido) : (temGravado ? Number(gravado) : null);
  const foraDoNormal = referencia != null && precoHojeForaDoNormal(p, referencia);
  const precisaConfirmar = foraDoNormal && !mesmoPreco(p, gravado) && !mesmoPreco(p, confirmado);
  return {
    foraDoNormal,
    semPreco: false,
    precisaConfirmar,
    referencia,
    referenciaEhSugerido,
    precoParaGravar: precisaConfirmar ? (temGravado ? Number(gravado) : 0) : (Number.isFinite(p) ? p : 0),
  };
}

export function textoPrecoForaDoNormal({ preco, referencia, referenciaEhSugerido }) {
  if (!(Number(preco) > 0)) return `Ficar sem preço de venda? O preço salvo era ${formatCurrency(referencia)}.`;
  return `${formatCurrency(preco)} mesmo? ${referenciaEhSugerido ? 'O preço certo deu' : 'O preço salvo era'} ${formatCurrency(referencia)}.`;
}

/**
 * Re-check v4 (android 13, 16): o aviso amarelo só aparecia ao sair do campo;
 * no Android o voltar fecha o teclado com o campo ainda focado. Teclado
 * fechado conta como "terminou de digitar" para o aviso (o autosave segue
 * bloqueado pela avaliação acima, com ou sem aviso na tela).
 */
export function avisoPrecoVisivel({ pendente, foco, tecladoFechou } = {}) {
  return !!pendente && (!foco || !!tecladoFechou);
}

/** Texto do botão que confirma o preço digitado (ou a falta dele). */
export function rotuloConfirmarPreco(preco) {
  return Number(preco) > 0 ? `É isso mesmo: ${formatCurrency(Number(preco))}` : 'Sim, ficar sem preço';
}
