/**
 * Distância do rodapé para botões/barras flutuantes (FAB, barra de seleção,
 * rodapé fixo da lista de compras).
 *
 * - Web no celular: a barra de abas fica por cima do fim da tela → sobe 86.
 * - App instalado (Android/iOS): as telas dentro das abas já terminam acima da
 *   barra de abas; subir 86 deixava o botão alto demais e cobria a última linha.
 *   Fica a folga normal (+ recuo do sistema, quando a tela está fora das abas).
 * - Web no computador: folga normal.
 */
export function recuoFlutuante({ plataforma, isMobile, folga = 20, folgaWebCelular = 86, insetBaixo = 0 }) {
  if (plataforma === 'web') return isMobile ? folgaWebCelular : folga;
  return folga + Math.max(0, Number(insetBaixo) || 0);
}

/**
 * Barra fixa encostada no rodapé (ex.: Exportar/Gerar da lista de compras).
 * Diferente do FAB, ela não flutua: no app instalado fica colada no fim da tela
 * (que já termina na barra de abas). Tour v7 mobile: com a folga de 16 uma
 * faixa da lista aparecia entre a barra e o menu de baixo. No web, igual ao
 * recuoFlutuante (a barra de abas do celular fica por cima do fim da tela).
 */
export function recuoBarraFixa({ plataforma, isMobile, folga = 16, folgaWebCelular = 86, insetBaixo = 0 }) {
  if (plataforma === 'web') return recuoFlutuante({ plataforma, isMobile, folga, folgaWebCelular });
  return Math.max(0, Number(insetBaixo) || 0);
}

/** paddingBottom mínimo das listas com FAB (o FAB tem 56 + folga 20 + respiro). */
export const RESPIRO_LISTA_COM_FAB = 96;
