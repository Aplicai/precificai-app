/**
 * Textos e tempo do desfazer da exclusão.
 *
 * Re-check v3 (web + android 46): o diálogo dizia "Esta ação não pode ser
 * desfeita." e logo depois aparecia o DESFAZER. Onde existe desfazer, o
 * diálogo diz isso; onde não existe, mantém o aviso. O toast de desfazer
 * passou de 5 s para 7 s (dava pouco tempo para achar o botão).
 */
export const DURACAO_DESFAZER_MS = 7000;
export const AVISO_SEM_DESFAZER = 'Esta ação não pode ser desfeita.';
export const AVISO_COM_DESFAZER = 'Você pode desfazer logo depois.';

export function avisoDeExclusao({ comDesfazer = false } = {}) {
  return comDesfazer ? AVISO_COM_DESFAZER : AVISO_SEM_DESFAZER;
}
