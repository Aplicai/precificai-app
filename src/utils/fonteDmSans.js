/**
 * Escolha da família DM Sans pelo peso (Android). Puro, sem React Native,
 * para dar para testar no Node. Quem usa: src/utils/textoAndroid.js.
 *
 * No Android, `fontWeight` >= 700 junto com uma família carregada pelo
 * expo-font faz o sistema procurar "DMSans-Bold_bold.ttf", não achar e cair no
 * Roboto Bold. Por isso o peso vai pela família e o fontWeight fica neutro.
 */
export const DM_SANS_POR_PESO = {
  '100': 'DMSans-Regular', '200': 'DMSans-Regular', '300': 'DMSans-Regular',
  '400': 'DMSans-Regular', normal: 'DMSans-Regular',
  '500': 'DMSans-Medium',
  '600': 'DMSans-SemiBold',
  '700': 'DMSans-Bold', bold: 'DMSans-Bold',
  '800': 'DMSans-ExtraBold', '900': 'DMSans-ExtraBold',
};

const PESOS_NEGRITO = new Set(['700', 'bold', '800', '900']);
// Famílias "genéricas" que no Android viram Roboto: tratadas como "sem família".
const FAMILIAS_DO_SISTEMA = new Set(['System', 'system', 'sans-serif', 'Roboto', 'normal']);

/**
 * Recebe o estilo já achatado e devolve o que juntar a ele:
 * - `antes`: vai ANTES do estilo da tela (só preenche o que faltar);
 * - `depois`: vai DEPOIS (sobrescreve; usado para neutralizar o negrito).
 * Devolve `null` quando não há nada a mudar.
 *
 * `aninhado`: Text dentro de Text herda a fonte do pai, então só ganha
 * família quando pede negrito (senão o pai já resolve).
 */
export function ajusteDmSans(plano, { aninhado = false } = {}) {
  const estilo = plano || {};
  const peso = String(estilo.fontWeight == null ? '400' : estilo.fontWeight);
  const familiaBruta = estilo.fontFamily;
  const semFamilia = !familiaBruta || FAMILIAS_DO_SISTEMA.has(String(familiaBruta));
  const dmSans = semFamilia || /^DMSans/.test(String(familiaBruta));
  if (!dmSans) return null; // fonte de ícone ou outra escolhida de propósito

  if (PESOS_NEGRITO.has(peso)) {
    const familia = (semFamilia || familiaBruta === 'DMSans-Regular' || familiaBruta === 'DMSans-Medium')
      ? DM_SANS_POR_PESO[peso] : familiaBruta;
    return { antes: null, depois: { fontFamily: familia, fontWeight: 'normal' } };
  }
  if (semFamilia && familiaBruta) {
    // 'System'/'Roboto' explícito: troca pelo DM Sans do mesmo peso.
    return { antes: null, depois: { fontFamily: DM_SANS_POR_PESO[peso] || 'DMSans-Regular' } };
  }
  if (!familiaBruta && !aninhado) {
    return { antes: { fontFamily: DM_SANS_POR_PESO[peso] || 'DMSans-Regular' }, depois: null };
  }
  return null;
}

/** Junta o ajuste ao estilo original (array de estilos do RN). */
export function aplicarDmSans(style, plano, opcoes) {
  const ajuste = ajusteDmSans(plano, opcoes);
  if (!ajuste) return style;
  const partes = [];
  if (ajuste.antes) partes.push(ajuste.antes);
  partes.push(style);
  if (ajuste.depois) partes.push(ajuste.depois);
  return partes;
}

/**
 * Põe `valor` em `alvo[nome]` mesmo quando a propriedade é um getter (o index
 * do react-native expõe `get Text()`). Tour 8: no bundle do Metro o
 * `export default` do Text.js é getter não configurável, então trocar
 * `mod.default` falhava calado; o getter do index é configurável e é por ele
 * que as telas leem `Text` na hora de renderizar. Devolve true se trocou.
 */
export function trocarNoIndice(alvo, nome, valor) {
  if (!alvo) return false;
  try {
    Object.defineProperty(alvo, nome, { configurable: true, enumerable: true, get: () => valor });
  } catch (_) {
    return false;
  }
  return alvo[nome] === valor;
}
