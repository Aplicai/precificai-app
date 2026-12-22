/**
 * Tour v5 (268/269/272): Exportar PDF no Android ficava em "Gerando PDF…" para
 * sempre quando o WebView do expo-print caía ("Renderer process crash
 * detected"): a promessa do printToFileAsync nunca terminava. Agora há prazo
 * (comPrazoPdf) e o HTML do app não busca a fonte na internet (o @import do
 * Google Fonts segurava/pesava a renderização no WebView).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { comPrazoPdf, prepararHtmlPdfNativo, PDF_DEMOROU, PRAZO_PDF_MS, mensagemErroPdf } from '../src/utils/pdfNativo.js';

test('prazo: promessa que nunca termina vira erro PDF_DEMOROU', async () => {
  const nunca = new Promise(() => {});
  await assert.rejects(comPrazoPdf(nunca, 20), (e) => e.code === PDF_DEMOROU);
});

test('prazo: promessa rápida devolve o valor normalmente', async () => {
  assert.deepEqual(await comPrazoPdf(Promise.resolve({ uri: 'x' }), 1000), { uri: 'x' });
});

test('prazo: erro da promessa sobe como está', async () => {
  await assert.rejects(comPrazoPdf(Promise.reject(new Error('caiu')), 1000), /caiu/);
});

test('prazo padrão fica entre 15 e 30 s', () => {
  assert.ok(PRAZO_PDF_MS >= 15000 && PRAZO_PDF_MS <= 30000);
});

test('HTML do app: remove @import e <link> do Google Fonts, mantém o resto', () => {
  const html = `<html><head><link href="https://fonts.googleapis.com/css2?family=DM+Sans" rel="stylesheet"><style>
  @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap');
  body { font-family: 'DM Sans', sans-serif; }
</style></head><body>Oi</body></html>`;
  const out = prepararHtmlPdfNativo(html);
  assert.doesNotMatch(out, /googleapis/);
  assert.doesNotMatch(out, /@import/);
  assert.match(out, /font-family: 'DM Sans', sans-serif/);
  assert.match(out, /<body>Oi<\/body>/);
});

test('mensagem amigável: prazo esgotado pede para tentar de novo', () => {
  const e = new Error('x'); e.code = PDF_DEMOROU;
  assert.match(mensagemErroPdf(e), /tente de novo/i);
  assert.match(mensagemErroPdf(new Error('outro')), /tente/i);
});
