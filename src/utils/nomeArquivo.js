/**
 * nomeArquivoSeguro — nome de arquivo para PDF/CSV gerados no app (puro).
 *
 * Tira acentos e caracteres que o Android/iOS ou os apps de destino recusam,
 * e garante a extensão. "Ficha técnica: Bolo/Pote" → "Ficha-tecnica-Bolo-Pote.pdf"
 */
export function nomeArquivoSeguro(nome, extensao) {
  const ext = String(extensao || '').replace(/^\./, '').toLowerCase();
  let base = String(nome || '')
    .replace(new RegExp(`\\.${ext}$`, 'i'), '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9._ -]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 80);
  if (!base) base = 'documento';
  return ext ? `${base}.${ext}` : base;
}
