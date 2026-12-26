/**
 * Falas da Precí nas telas de gestão (Tour v5, 23/12/2026): Atualizar preços,
 * Tabela de preços / WhatsApp e Fichas técnicas. Regras puras (sem React),
 * testadas em __tests__/preciGestao.test.mjs.
 *
 * Voz: comadre do ramo, "você", sem jargão, sem travessão, até 96 caracteres e
 * nunca duas frases curtas separadas por ponto.
 */

/**
 * Atualizar preços: a Precí do topo (uma por tela; some na busca e na lista
 * vazia, onde o EmptyState já tem a dela). `nota`: mostra "Subir nota fiscal"
 * (comentário 314: a pessoa só confirma o que a nota trouxe).
 * @param {'insumos'|'embalagens'|'produtos'|'combos'} aba
 */
export function falaAtualizarPrecos(aba) {
  switch (aba) {
    case 'insumos':
      return {
        texto: 'Aqui é o jeito mais fácil de atualizar, toque no preço ou suba a nota que eu leio tudo',
        reacao: 'precos',
        nota: true,
      };
    case 'embalagens':
      return {
        texto: 'Se a caixinha ou o pote subiu, toque no preço e digite o que você pagou no pacote',
        reacao: 'embalagens',
        nota: true,
      };
    case 'combos':
      return {
        texto: 'Se o preço do kit mudou, é só tocar nele e digitar o novo que eu refaço a conta do combo',
        reacao: 'combos',
        nota: false,
      };
    default:
      return {
        texto: 'Toque no produto e digite o preço novo que você vai cobrar, que eu confiro o lucro',
        reacao: 'produtos',
        nota: false,
      };
  }
}

/**
 * Rótulo da variação no "Atualizar preço" (comentário 247: "variação do preço
 * de quê?"): sempre em relação ao preço que estava cadastrado.
 */
export const ROTULO_VARIACAO = 'Diferença para o preço cadastrado';

/** Aviso de variação grande (30% ou mais), na voz da Precí. */
export const AVISO_VARIACAO_GRANDE = 'O valor mudou bastante, então confira se digitou certinho antes de salvar';

/**
 * Tabela de preços (comentários 254, 315 e 338): a explicação é a Precí
 * falando do jeito dela.
 */
export function falaTabelaPrecos({ vazia = false, pronta = false } = {}) {
  if (vazia) {
    return {
      texto: 'Ainda não tem produto com preço, calcule o primeiro que ele já entra na sua tabela',
      reacao: 'tabela',
    };
  }
  if (pronta) {
    return {
      texto: 'Sua tabela tá prontinha, manda no WhatsApp que o cliente só vê o nome e o preço',
      reacao: 'festa',
    };
  }
  return {
    texto: 'Essa é a lista que vai para o cliente no WhatsApp, e custo e lucro ficam só com você',
    reacao: 'whatsapp',
  };
}

/** Fichas técnicas (comentário 266): troca a frase cinza do topo. */
export function falaFichas({ aba = 'produtos', vazio = false } = {}) {
  const produtos = aba === 'produtos';
  if (vazio) {
    return {
      texto: produtos
        ? 'Cadastre um produto com a receita e eu monto a ficha técnica dele para imprimir'
        : 'Cadastre uma receita base e eu monto a ficha técnica dela para imprimir',
      reacao: 'fichas',
    };
  }
  return {
    texto: produtos
      ? 'Marque os produtos e eu monto um PDF com a ficha técnica de cada um, com custo e preparo'
      : 'Marque as receitas base e eu monto um PDF com a ficha de cada uma, com custo e preparo',
    reacao: 'fichas',
  };
}
