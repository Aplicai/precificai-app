import { chromium } from 'playwright';
const [,, outDir, size = '900', list = ''] = process.argv;
const views = JSON.parse(list);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: +size, height: +size } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', e => errs.push(String(e)));
await p.goto(`http://127.0.0.1:8765/preci3d_scene/index.html?s=${size}`);
await p.waitForFunction(() => window.ready === true, null, { timeout: 30000 }).catch(e => errs.push('timeout ' + e));
for (const v of views) {
  await p.evaluate(v => { window.pose(v.pose || {}); window.view(v.az, v.el ?? 8, v.d ?? 9.2); }, v);
  await p.locator('canvas').screenshot({ path: `${outDir}/${v.name}.png`, omitBackground: true });
}
console.log(errs.join('\n') || 'ok');
await b.close();
