import { chromium } from 'playwright';
const [,, outDir, fps = '30', dur = '26.6', only = ''] = process.argv;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://127.0.0.1:8765/preci3d_scene/video.html');
await p.waitForFunction(() => window.ready === true, null, { timeout: 60000 }).catch(e => errs.push('timeout'));
await p.evaluate(() => document.fonts.ready);
const N = Math.round(+dur * +fps);
const list = only ? only.split(',').map(Number) : [...Array(N).keys()];
for (const i of list) {
  await p.evaluate(t => window.render(t), i / +fps);
  await p.screenshot({ path: `${outDir}/f${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 });
}
console.log(errs.join('\n') || 'ok', list.length);
await b.close();
