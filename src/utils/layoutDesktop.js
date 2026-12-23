/**
 * Regras puras do layout do computador (web ≥ 1024 px, sidebar).
 * Revisão desktop de 23/12/2026: tamanho da Precí, larguras de conteúdo e a
 * seta de voltar no cabeçalho. O celular (< 1024) não muda nada daqui.
 *
 * Sem import de react-native: testado em __tests__/layoutDesktop.test.mjs.
 */

/**
 * Larguras máximas do conteúdo no computador (um padrão por tipo de tela):
 * - lista: Ingredientes, Receitas base, Embalagens, Produtos, Combos e
 *   Atualizar preços (grade, até 1200);
 * - coluna: o Painel geral (trilha, resumo, atalhos e produtos na mesma
 *   largura), centralizado;
 * - formulario: Configurações, Conta, Perfil, Ajuda, Lista de compras e
 *   Fichas técnicas (grade de 2 colunas), centralizadas.
 */
export const LARGURA_DESKTOP = {
  lista: 1200,
  coluna: 880,
  formulario: 760,
};

/**
 * Coluna das telas cheias da pilha raiz (Novo produto, Importar nota, Tabela
 * de preços, Montar a receita). No celular, a largura de sempre; no computador
 * (dentro da sidebar, ver CascaDesktopRaiz) a largura de formulário.
 * @param {number} base largura do celular (ex.: 520)
 * @param {{ web?: boolean, largura?: number }} janela
 */
export function larguraColunaTelaCheia(base, { web = false, largura = 0 } = {}) {
  const b = Number(base) || 0;
  if (!web || !(Number(largura) >= 1024)) return b;
  return Math.max(b, LARGURA_DESKTOP.formulario);
}

/** Precí na faixa/dica do computador (no celular fica o tamanho de sempre). */
export const PRECI_DESKTOP = { faixa: 76, dica: 76, cima: 112, home: 124, balaoMax: 640 };

/**
 * Tamanho da Precí: no computador nunca menor que o mínimo do lugar.
 * @param {number} base     o tamanho do celular
 * @param {boolean} desktop
 * @param {'faixa'|'dica'|'cima'|'home'} [lugar='dica']
 */
export function tamanhoPreci(base, desktop, lugar = 'dica') {
  const b = Number(base) || 0;
  if (!desktop) return b;
  return Math.max(b, PRECI_DESKTOP[lugar] || PRECI_DESKTOP.dica);
}

/**
 * Telas que a sidebar abre direto (mesma lista do NAV_SECTIONS do Sidebar e
 * os apelidos de rota de cada uma). Chegando por ela, a tela é a "raiz":
 * não tem para onde voltar, então o cabeçalho não mostra a seta.
 */
export const RAIZES_DA_SIDEBAR = new Set([
  'HomeMain',
  'MateriasPrimas', 'MateriasPrimasMain',
  'Preparos', 'PreparosMain',
  'Embalagens', 'EmbalagensMain', 'EmbalagensLista',
  'ProdutosList', 'ProdutosMain',
  'CombosScreen', 'DeliveryCombosScreen',
  'FinanceiroMain',
  'DeliveryHub',
  'MatrizBCG',
  'AtualizarPrecos',
  'Relatorios',
  'ListaCompras',
  'ExportPDF',
  'Configuracoes',
  'Suporte',
  'FluxoCaixaDRE',
]);

export function ehRaizDaSidebar(nomeTela) {
  return !!nomeTela && RAIZES_DA_SIDEBAR.has(nomeTela);
}

/**
 * Seta de voltar no cabeçalho do computador.
 * - Tela raiz da sidebar sem `returnTo`: sem seta (mesmo com o stack embaixo,
 *   ex.: MaisMain → AtualizarPrecos).
 * - Veio de outro lugar com `returnTo` (ex.: atalho da Home): com seta.
 * - Sub-telas (formulário, detalhe): com seta quando há para onde voltar.
 */
export function mostrarVoltar({ nomeTela, podeVoltar = false, temPai = false, returnTo = null } = {}) {
  if (returnTo) return true;
  if (ehRaizDaSidebar(nomeTela)) return false;
  return !!(podeVoltar || temPai);
}
