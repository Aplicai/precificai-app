import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { scriptsInline, hashScript, cspComHashes, headersDeSeguranca } = require('../scripts/lib/cspHeaders.js');

const html = '<script src="/a.js" defer></script><script>/* boot */\nx=1</script>';

test('só scripts inline entram no hash', () => {
  assert.deepEqual(scriptsInline(html), ['/* boot */\nx=1']);
});

test('script-src troca hash velho pelo atual', () => {
  const csp = "default-src 'self'; script-src 'self' 'sha256-VELHO=' https://x; object-src 'none';";
  const novo = cspComHashes(csp, html);
  assert.ok(novo.includes(hashScript('/* boot */\nx=1')));
  assert.ok(!novo.includes('VELHO'));
  assert.ok(novo.includes("object-src 'none'"));
});

test('headers vêm do vercel.json real, com HSTS e sem unsafe no script-src', () => {
  const vj = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url)));
  const h = headersDeSeguranca(vj, html);
  assert.match(h['Strict-Transport-Security'], /includeSubDomains/);
  const script = h['Content-Security-Policy'].split(';').find((d) => d.trim().startsWith('script-src'));
  assert.doesNotMatch(script, /unsafe-(inline|eval)/);
  assert.ok(script.includes(hashScript('/* boot */\nx=1')));
});

test('recusa CSP com unsafe-inline no script-src', () => {
  const vj = { headers: [{ source: '/(.*)', headers: [{ key: 'Content-Security-Policy', value: "script-src 'self' 'unsafe-inline';" }] }] };
  assert.throws(() => headersDeSeguranca(vj, ''), /unsafe/);
});
