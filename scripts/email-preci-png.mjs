// Precí em PNG para os e-mails (o Gmail não mostra SVG).
//   node scripts/email-preci-png.mjs <pasta de saída>
// Lê docs/marketing/mascote/cabaca-svg (fonte: cabaca.py / reacoes.py), desenha todas na
// MESMA escala, corta as sobras e grava <pose>.png em 2x + tamanhos.json (largura e altura
// de exibição). Copiar os PNGs para precificai-site/assets/email/preci/ e os tamanhos para
// PRECI em supabase/functions/email-ciclo-vida/preci.ts.
import { chromium } from 'playwright';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const FONTE = process.env.PRECI_SVG || join(RAIZ, 'docs/marketing/mascote/cabaca-svg');
const saida = process.argv[2] || 'preci-png';
const LADO = 176; // px de exibição do quadro inteiro (320 unidades do SVG)
mkdirSync(saida, { recursive: true });

const br = await chromium.launch();
const p = await br.newPage({ viewport: { width: LADO, height: LADO }, deviceScaleFactor: 2 });
const tamanhos = {};
for (const f of readdirSync(FONTE).filter((x) => /^preci-frente-[a-z]+\.svg$/.test(x)).sort()) {
  const pose = f.replace(/^preci-frente-|\.svg$/g, '');
  const svg = readFileSync(join(FONTE, f), 'utf8').replace('<svg ', `<svg width="${LADO}" height="${LADO}" `);
  await p.setContent(`<body style="margin:0;background:transparent">${svg}</body>`);
  // Caixa do que está pintado, em px de exibição (corta a sobra transparente).
  const cx = await p.evaluate(async (lado) => {
    const s = new XMLSerializer().serializeToString(document.querySelector('svg'));
    const im = new Image();
    im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`;
    await im.decode();
    const c = document.createElement('canvas'); c.width = lado; c.height = lado;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0, lado, lado);
    const d = g.getImageData(0, 0, lado, lado).data;
    let x0 = lado, y0 = lado, x1 = 0, y1 = 0;
    for (let y = 0; y < lado; y++) for (let x = 0; x < lado; x++) if (d[(y * lado + x) * 4 + 3] > 8) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    return { x: Math.max(0, x0 - 1), y: Math.max(0, y0 - 1), x1: Math.min(lado, x1 + 2), y1: Math.min(lado, y1 + 2) };
  }, LADO);
  const clip = { x: cx.x, y: cx.y, width: cx.x1 - cx.x, height: cx.y1 - cx.y };
  await p.screenshot({ path: join(saida, `${pose}.png`), clip, omitBackground: true });
  tamanhos[pose] = [clip.width, clip.height];
}
await br.close();
writeFileSync(join(saida, 'tamanhos.json'), JSON.stringify(tamanhos));
console.log(Object.keys(tamanhos).length, 'poses');
