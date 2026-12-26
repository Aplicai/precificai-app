/**
 * navegacaoPersistida — no navegador, F5 volta para a tela em que a pessoa
 * estava (Tour v6, Frente B item 8).
 *
 * Antes a URL era sempre "/" e o recarregar abria no Financeiro / Início.
 * Segue o padrão oficial do React Navigation (state persistence:
 * `initialState` + `onStateChange` no NavigationContainer), com três cuidados:
 *  - só no web e em sessionStorage (some ao fechar a aba);
 *  - só com conta logada e só para a MESMA conta (o estado guarda o id);
 *  - estado inválido ou fora das abas (Entrada, tour, login) é ignorado.
 * O "Sair" e qualquer saída de conta apagam a chave (logoutCleanup).
 *
 * Funções puras + acesso ao sessionStorage isolado (testável em Node).
 */

export const CHAVE_NAVEGACAO = 'precificai_nav_v1';
// A raiz restaurável: só as abas. As outras rotas da raiz (Entrada, "Seu
// negócio", tour, importar nota) são fluxos que a abertura decide sozinha.
export const RAIZ_RESTAURAVEL = 'MainTabs';
const PROFUNDIDADE_MAX = 8;
// Janelas por cima da tela (formulários em modal): o F5 volta para a tela de
// baixo, sem reabrir um formulário vazio ou pela metade.
export const ROTAS_NAO_RESTAURAVEIS = Object.freeze([
  'MateriaPrimaForm', 'PreparoForm', 'EmbalagemForm',
]);

/** Tira das pilhas as rotas que não voltam no F5 (mantém ao menos uma por pilha). */
export function podarRotas(estado, pular = ROTAS_NAO_RESTAURAVEIS) {
  if (!estado || !Array.isArray(estado.routes)) return estado;
  const fora = new Set(pular);
  let routes = estado.routes.map((r) => (r && r.state ? { ...r, state: podarRotas(r.state, pular) } : r));
  const atual = Number.isInteger(estado.index) ? estado.index : routes.length - 1;
  let index = atual;
  // Só pilhas: em abas (type 'tab') a rota é a própria aba, não uma janela.
  if (estado.type !== 'tab') {
    const mantidas = routes.filter((r) => !fora.has(r?.name));
    if (mantidas.length && mantidas.length !== routes.length) {
      const atualFica = !fora.has(routes[atual]?.name);
      const novoIndice = atualFica
        ? mantidas.indexOf(routes[atual])
        : mantidas.indexOf(routes.slice(0, atual).reverse().find((r) => !fora.has(r?.name))) ;
      routes = mantidas;
      index = novoIndice >= 0 ? novoIndice : mantidas.length - 1;
    }
  }
  return { ...estado, routes, index };
}

/**
 * Tela raiz de cada aba (a 1ª do Stack.Navigator da aba em AppNavigator.js).
 * Tour v8 (m-light-77): abrir "Combos / Kits" pela barra lateral com a aba
 * Produtos ainda não montada criava a pilha só com CombosScreen; gravada e
 * restaurada assim, a aba Produtos e o "Ver todos" caíam sempre em Combos,
 * sem voltar. Ao restaurar, toda pilha de aba ganha a raiz por baixo.
 */
export const RAIZ_DAS_ABAS = Object.freeze({
  'Início': 'HomeMain',
  Insumos: 'MateriasPrimas',
  Preparos: 'Preparos',
  Embalagens: 'Embalagens',
  Produtos: 'ProdutosList',
  Mais: 'MaisMain',
});

/** Põe a raiz da aba no fundo de cada pilha de aba que não a tenha (puro). */
export function garantirRaizDasAbas(estado) {
  if (!estado || !Array.isArray(estado.routes)) return estado;
  const routes = estado.routes.map((r) => {
    if (!r || r.name !== RAIZ_RESTAURAVEL || !r.state || !Array.isArray(r.state.routes)) return r;
    const abas = r.state.routes.map((aba) => {
      const raiz = aba && RAIZ_DAS_ABAS[aba.name];
      const pilha = aba && aba.state;
      if (!raiz || !pilha || !Array.isArray(pilha.routes) || !pilha.routes.length) return aba;
      if (pilha.routes[0]?.name === raiz) return aba;
      const indice = Number.isInteger(pilha.index) ? pilha.index : pilha.routes.length - 1;
      // Rota nova sem `key`: `stale: true` faz o React Navigation completar.
      const { stale: _s, ...resto } = pilha;
      return { ...aba, state: { ...resto, stale: true, index: indice + 1, routes: [{ name: raiz }, ...pilha.routes] } };
    });
    return { ...r, state: { ...r.state, routes: abas } };
  });
  return { ...estado, routes };
}

/** Estado de navegação bem formado (rotas com nome, índice dentro da lista). */
export function estadoValido(estado, nivel = 0) {
  if (!estado || typeof estado !== 'object' || nivel > PROFUNDIDADE_MAX) return false;
  const { routes, index } = estado;
  if (!Array.isArray(routes) || routes.length === 0) return false;
  if (index !== undefined && (!Number.isInteger(index) || index < 0 || index >= routes.length)) return false;
  for (const r of routes) {
    if (!r || typeof r !== 'object' || typeof r.name !== 'string' || !r.name) return false;
    if (r.state !== undefined && !estadoValido(r.state, nivel + 1)) return false;
  }
  return true;
}

function rotaAtual(estado) {
  if (!estado?.routes?.length) return null;
  const i = Number.isInteger(estado.index) ? estado.index : estado.routes.length - 1;
  return estado.routes[i] || null;
}

/** Texto a gravar, ou null quando não há o que guardar (sem conta, fora das abas). */
export function serializarNavegacao(userId, estado) {
  if (!userId || !estadoValido(estado)) return null;
  const raiz = rotaAtual(estado);
  if (raiz?.name !== RAIZ_RESTAURAVEL) return null;
  try {
    // Só a rota atual da raiz: o que estava por baixo (tour, Entrada) não volta.
    const s = podarRotas({ ...estado, index: 0, routes: [raiz] });
    return JSON.stringify({ u: String(userId), s });
  } catch {
    return null;
  }
}

/** Estado para `initialState`, ou undefined (conta diferente, inválido, outro formato). */
export function lerNavegacao(texto, userId) {
  if (!texto || !userId || typeof texto !== 'string') return undefined;
  let dado;
  try { dado = JSON.parse(texto); } catch { return undefined; }
  if (!dado || dado.u !== String(userId)) return undefined;
  const estado = dado.s;
  if (!estadoValido(estado)) return undefined;
  if (rotaAtual(estado)?.name !== RAIZ_RESTAURAVEL) return undefined;
  return garantirRaizDasAbas(estado);
}

function sessao(win) {
  try {
    const w = win || (typeof window !== 'undefined' ? window : undefined);
    return w?.sessionStorage || null;
  } catch {
    return null;
  }
}

export function lerNavegacaoDoNavegador(userId, win) {
  try { return lerNavegacao(sessao(win)?.getItem(CHAVE_NAVEGACAO), userId); } catch { return undefined; }
}

export function gravarNavegacaoNoNavegador(userId, estado, win) {
  const s = sessao(win);
  if (!s) return;
  const texto = serializarNavegacao(userId, estado);
  try {
    if (texto) s.setItem(CHAVE_NAVEGACAO, texto);
    // Saiu das abas (Entrada, tour): o F5 deixa a abertura decidir.
    else if (estado) s.removeItem(CHAVE_NAVEGACAO);
  } catch { /* cota cheia / modo privado: segue sem guardar */ }
}

export function esquecerNavegacao(win) {
  try { sessao(win)?.removeItem(CHAVE_NAVEGACAO); } catch {}
}

// Tour v7 (003): depois de entrar, o endereço ficava "/login" em todas as telas
// (o linking só vale nas rotas de entrada; logado, ninguém atualizava a URL).
export const CAMINHOS_DE_ENTRADA = Object.freeze(['/login', '/register', '/forgot-password', '/reset-password']);

/**
 * Endereço sem a rota de entrada ("/login" → "/"), mantendo ?busca e #âncora.
 * null quando não há nada a trocar (já fora das rotas de entrada, ou href inválido).
 */
export function hrefSemRotaDeEntrada(href) {
  if (!href || typeof href !== 'string') return null;
  let u;
  try { u = new URL(href); } catch { return null; }
  const caminho = u.pathname.replace(/\/+$/, '').toLowerCase();
  if (!CAMINHOS_DE_ENTRADA.includes(caminho)) return null;
  return `${u.origin}/${u.search}${u.hash}`;
}

/**
 * Tour v8 re-check (web m-18): no computador a raiz do Mais (MaisMain) é
 * trocada pelo Financeiro, e a barra lateral abre as ferramentas sem a raiz
 * por baixo. Encolhendo a janela para o celular, a aba Mais ficava presa na
 * ferramenta, sem voltar. Devolve a pilha com o MaisMain no fundo (o
 * Financeiro de base do computador vira o MaisMain), ou null se já está certa.
 */
export function pilhaDoMaisParaCelular(pilha) {
  const raiz = RAIZ_DAS_ABAS.Mais;
  if (!pilha || !Array.isArray(pilha.routes) || !pilha.routes.length) return null;
  if (pilha.routes[0]?.name === raiz) return null;
  const indice = Number.isInteger(pilha.index) ? pilha.index : pilha.routes.length - 1;
  const atual = pilha.routes[Math.min(Math.max(indice, 0), pilha.routes.length - 1)];
  let resto = pilha.routes;
  // Base "Financeiro" posta pelo computador, com outra tela por cima: sai.
  if (resto.length > 1 && resto[0]?.name === 'FinanceiroMain') resto = resto.slice(1);
  const routes = [{ name: raiz }, ...resto];
  const novoIndice = routes.indexOf(atual);
  return { index: novoIndice >= 0 ? novoIndice : routes.length - 1, routes };
}

/**
 * Passada final web 1.0.1 (prints 094/099): o 1º clique no menu lateral
 * reaproveitava a pilha velha da aba (Financeiro abria a Privacidade, Produtos
 * abria o Simulador). Devolve o estado do navegador das ABAS com a aba pedida
 * focada e a pilha dela limpa até a tela: só a tela no Mais (no computador a
 * raiz dele vira o Financeiro) e a raiz por baixo nas outras abas. Puro; null
 * se o estado não tem a aba (aí quem chama só navega).
 */
export function abasComPilhaLimpa(abas, aba, tela, params) {
  if (!abas || !Array.isArray(abas.routes) || !tela) return null;
  const indice = abas.routes.findIndex((r) => r && r.name === aba);
  if (indice < 0) return null;
  const raiz = RAIZ_DAS_ABAS[aba];
  const destino = params ? { name: tela, params } : { name: tela };
  const pilha = aba === 'Mais' || !raiz || tela === raiz ? [destino] : [{ name: raiz }, destino];
  const routes = abas.routes.map((r, i) => (i === indice
    ? { ...r, state: { index: pilha.length - 1, routes: pilha } }
    : r));
  return { ...abas, index: indice, routes };
}

/**
 * Nome da tela no topo da pilha da aba `aba` (estado do navegador das abas).
 * null quando a aba não existe ou ainda não tem pilha.
 */
export function telaAtualDaAba(abas, aba) {
  const r = abas?.routes?.find?.((x) => x && x.name === aba);
  const pilha = r?.state;
  if (!pilha || !Array.isArray(pilha.routes) || pilha.routes.length === 0) return null;
  const i = typeof pilha.index === 'number' ? pilha.index : pilha.routes.length - 1;
  return pilha.routes[i]?.name || null;
}

/**
 * 2ª rodada web 26/12 (print 013): o ingrediente aberto pelo Relatório (com
 * returnTo) voltava para a outra aba e deixava o form na pilha de Insumos; a
 * aba Ingredientes do celular abria sempre "Editar ingrediente". Devolve a
 * pilha sem a rota `chave` (a raiz entra se a pilha ficaria vazia), ou null
 * se a rota não está nela. Puro.
 */
export function pilhaSemARota(pilha, chave) {
  if (!pilha || !Array.isArray(pilha.routes) || !chave) return null;
  if (!pilha.routes.some((r) => r && r.key === chave)) return null;
  let routes = pilha.routes.filter((r) => r && r.key !== chave);
  if (!routes.length) {
    const raiz = Array.isArray(pilha.routeNames) ? pilha.routeNames[0] : null;
    if (!raiz) return null;
    routes = [{ name: raiz }];
  }
  return { index: routes.length - 1, routes };
}
