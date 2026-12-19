/**
 * Primeiro acesso: "O que você vende?" (31/10/2026).
 *
 * Auditoria em 326 cadastros: a tela de perfil exigia nome do negócio e
 * segmento em texto livre; 68 pessoas (21%) pararam nela e nenhuma voltou.
 * O segmento virou chips (uma palavra que o `nichoDoSegmento` e o
 * `produtoDoSegmento` já entendem), nada é obrigatório, e quem viu a tela
 * uma vez não é mandado de volta (flag `perfil_setup_visto`).
 *
 * Puro, sem React/RN (testado em __tests__/perfilSetup.test.mjs).
 */

export const SEGMENTO_OUTRO = 'Outro';

/** Chips do setup, na ordem da tela. Cada palavra cai num ramo conhecido. */
export const SEGMENTOS_SETUP = [
  'Confeitaria', 'Salgados', 'Marmitas', 'Lanches', 'Hamburgueria',
  'Pizzaria', 'Padaria', 'Bebidas', SEGMENTO_OUTRO,
];

/**
 * Marcada pela PerfilScreen (setup) em "Continuar" e "Pular por agora".
 * Mesmo padrão global de `preco_rapido_visto` (initialRoute.js).
 */
export const CHAVE_PERFIL_SETUP = 'perfil_setup_visto';

const norm = (s) => String(s ?? '').trim().toLowerCase();

/** Chip que representa o segmento salvo: o próprio, "Outro" para texto livre, null se vazio. */
export function chipDoSegmento(segmento) {
  const t = norm(segmento);
  if (!t) return null;
  return SEGMENTOS_SETUP.find((c) => c !== SEGMENTO_OUTRO && norm(c) === t) || SEGMENTO_OUTRO;
}

/** Valor de `perfil.segmento` para o chip tocado ("Outro" usa o texto digitado). */
export function segmentoDoChip(chip, outroTexto = '') {
  if (!chip) return '';
  if (chip === SEGMENTO_OUTRO) return String(outroTexto ?? '').trim();
  return chip;
}

/**
 * Rota inicial para conta sem `onboarding_done`.
 *  - tem ingrediente → MainTabs (o app já foi usado)
 *  - sem segmento, sem nome e sem ter visto o setup → ProfileSetup
 *  - senão → PrecoRapido uma vez, depois MainTabs (`preco_rapido_visto`)
 *
 * @param {{perfil: object|null, temIngredientes: boolean, setupVisto: boolean, precoRapidoVisto: boolean}} p
 * @returns {'ProfileSetup'|'PrecoRapido'|'MainTabs'}
 */
export function rotaInicialDoPerfil({ perfil, temIngredientes, setupVisto, precoRapidoVisto }) {
  if (temIngredientes) return 'MainTabs';
  const temSegmento = !!norm(perfil?.segmento);
  const temNome = !!norm(perfil?.nome_negocio);
  if (!temSegmento && !temNome && !setupVisto) return 'ProfileSetup';
  return precoRapidoVisto ? 'MainTabs' : 'PrecoRapido';
}

/** AsyncStorage: a pessoa adiou a Entrada ("Sair por agora" ou saiu sem terminar). Data ISO. */
export const CHAVE_ENTRADA_ADIADA = 'entrada_adiada';

/**
 * Financeiro já preenchido? Conta nova já nasce com 1 linha de
 * `configuracao` (trigger handle_new_user), então ela não conta: vale
 * custo fixo, custo por venda ou mês com faturamento.
 */
export function temFinanceiro({ fixas, vars, fat } = {}) {
  return (Array.isArray(fixas) && fixas.length > 0)
    || (Array.isArray(vars) && vars.length > 0)
    || (Array.isArray(fat) && fat.some((f) => Number(f?.valor) > 0));
}

/**
 * Rota inicial do onboarding v2 (10/12/2026, docs/onboarding/contrato-v2.md).
 * Vai sozinha para a Entrada só a conta nova de verdade:
 *  - sem ingrediente, sem produto com preço, sem a missão 'entrada' concluída,
 *  - que não adiou a Entrada ("Sair por agora"),
 *  - sem Financeiro preenchido (quem já tem começa pelo app; a Jornada da
 *    Home abre a Entrada com os valores dela),
 *  - e que não está só para leitura (desconhecido = segue).
 * Senão MainTabs. A tela de perfil e o Preço rápido saem do caminho da conta
 * nova (continuam abertos pelo app). `rotaInicialDoPerfil` fica para quem a usa.
 *
 * Rodada 6 (18/12/2026): a conta nova sem nome do negócio passa antes pela
 * tela "Seu negócio" (ProfileSetup), que grava o perfil e segue para a
 * Entrada. `temNomeNegocio` desconhecido (leitura falhou) = true: não prende
 * ninguém nessa tela.
 *
 * @returns {'Entrada'|'ProfileSetup'|'MainTabs'}
 */
export function rotaInicialEntrada({ temIngredientes, entradaConcluida, adiada = false, financeiro = false, somenteLeitura = false, temProdutoComPreco = false, temNomeNegocio = true }) {
  // Rodada 3 (17/12/2026): quem já tem produto com preço (ex.: cardápio
  // importado) também começa pelo app.
  if (temIngredientes || temProdutoComPreco || entradaConcluida || adiada || financeiro || somenteLeitura) return 'MainTabs';
  return temNomeNegocio === false ? 'ProfileSetup' : 'Entrada';
}

/** Nome do negócio preenchido no perfil? null quando a leitura falhou (desconhecido). */
export function temNomeNoPerfil(rows) {
  if (!Array.isArray(rows)) return null;
  return !!norm(rows[0]?.nome_negocio);
}

/** Campos da tela "Seu negócio": só o nome do negócio é obrigatório. */
export function negocioSetupValido({ nomeNegocio } = {}) {
  return norm(nomeNegocio).length >= 2;
}

/**
 * Tour 15 (rodada 16): resposta da conferência da Entrada na Home
 * (rotaPeloPerfil em initialRoute.js) → { conferida, rota }.
 * Leitura com erro (null: sem internet, servidor fora) NÃO conta como
 * conferida — a Home confere de novo na próxima carga boa. Antes a conta nova
 * aberta sem internet ficava na Home vazia mesmo depois de a conexão voltar.
 */
export function resultadoConferenciaEntrada(r) {
  if (r === null || r === undefined) return { conferida: false, rota: false };
  return { conferida: true, rota: r === 'Entrada' || r === 'ProfileSetup' ? r : false };
}

/**
 * Tour 16 (rodada 17): a conta nova aberta offline ia para "Seu negócio"
 * quando a conexão voltava, mas POR CIMA da Home vazia (seta ‹ e o voltar
 * caía nela). "Seu negócio" vira a raiz, como na 1ª abertura normal (o
 * voltar do Android sai do app). A Entrada continua por cima da Home: ela
 * tem o próprio voltar ("Quer parar agora?") e vai para o app ao sair.
 * rota (de deveAbrirEntradaNaHome) → ação de navegação ou null.
 */
export function acaoDaConferenciaEntrada(rota) {
  if (rota === 'ProfileSetup') return { tipo: 'reset', index: 0, routes: [{ name: 'ProfileSetup' }] };
  if (rota === 'Entrada') return { tipo: 'navigate', name: 'Entrada' };
  return null;
}

/**
 * Tour 17 (rodada 18): cargas de fundo da Home (Jornada antecipada,
 * sincronização das receitas base) só com a Home viva, em foco e sem abrir o
 * onboarding por cima. Antes elas corriam durante "Seu negócio" e a Entrada e
 * disputavam a rede com as gravações de lá.
 */
export function podeRodarCargaDeFundo({ vivo = false, focada = false, abreOnboarding = false } = {}) {
  return !!vivo && !!focada && !abreOnboarding;
}
