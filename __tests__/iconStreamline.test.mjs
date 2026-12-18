/**
 * Testes — src/components/icons/streamlineData.js (ícones Streamline Freehand).
 * Garante que todo nome de ícone usado no app tem desenho no mapa do IconStreamline.
 * Rodar: node --import ./__tests__/loader.mjs --test __tests__/iconStreamline.test.mjs
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STREAMLINE_ICONS, STREAMLINE_NAMES } from '../src/components/icons/streamlineData.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(js|jsx|ts|tsx)$/.test(f)) out.push(p);
  }
  return out;
}

// Nomes válidos de ícone: glifos do Feather (API do Icon) + chaves do ICON_MAP atual.
const FEATHER_PATH = join(ROOT, 'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Feather.json');
const feather = existsSync(FEATHER_PATH) ? JSON.parse(readFileSync(FEATHER_PATH, 'utf8')) : {};
const iconSrc = readFileSync(join(ROOT, 'src/components/Icon.js'), 'utf8');
const mapStart = iconSrc.indexOf('ICON_MAP = {');
const mapKeys = new Set(
  mapStart < 0
    ? []
    : [...iconSrc.slice(mapStart, iconSrc.indexOf('};', mapStart)).matchAll(/^\s*'?([a-z0-9-]+)'?\s*:/gm)].map((m) => m[1]),
);
const isIconName = (n) => feather[n] !== undefined || mapKeys.has(n);

function usedIconNames() {
  const used = new Map();
  const add = (n, f) => {
    if (!used.has(n)) used.set(n, f.replace(ROOT + '/', ''));
  };
  const files = [...walk(join(ROOT, 'src')), join(ROOT, 'App.js')].filter(
    (f) => !/components\/(Icon|IconStreamline)\.js$|components\/icons\//.test(f),
  );
  for (const f of files) {
    const s = readFileSync(f, 'utf8');
    // <Icon name="x" .../>, <Feather name={cond ? 'a' : 'b'} .../> (multi-line)
    for (const m of s.matchAll(/<(Icon|Feather|IconStreamline)\b([^>]*?)\/?>/gs)) {
      const nm = m[2].match(/\bname=(?:"([^"]+)"|'([^']+)'|\{([^}]*)\})/s);
      if (!nm) continue;
      if (nm[1] || nm[2]) add(nm[1] || nm[2], f);
      else for (const l of nm[3].matchAll(/['"]([a-z0-9-]+)['"]/g)) if (isIconName(l[1])) add(l[1], f);
    }
    // configs: { icon: 'home' }, icon="box", iconName: 'x', leftIcon="..."
    for (const m of s.matchAll(/\b(icon|iconName|[a-zA-Z]+Icon)\s*(?::|=)\s*\{?\s*([^,;\n}]*)/g)) {
      for (const l of m[2].matchAll(/['"]([a-z0-9-]+)['"]/g)) if (isIconName(l[1])) add(l[1], f);
    }
  }
  return used;
}

test('todo nome de ícone usado no app tem desenho Streamline', () => {
  const used = usedIconNames();
  assert.ok(used.size > 50, `poucos nomes encontrados (${used.size}) — extrator quebrou?`);
  const missing = [...used].filter(([n]) => !STREAMLINE_NAMES[n]).map(([n, f]) => `${n} (${f})`);
  assert.deepEqual(missing, [], `sem ícone Streamline: ${missing.join(', ')}`);
});

test('todas as chaves do ICON_MAP (Icon.js) existem no mapa Streamline', () => {
  const missing = [...mapKeys].filter((n) => !STREAMLINE_NAMES[n]);
  assert.deepEqual(missing, []);
});

test('mapa aponta para desenhos existentes e bem formados', () => {
  for (const [name, key] of Object.entries(STREAMLINE_NAMES)) {
    assert.match(key, /^(fh|c):[a-z0-9-]+$/, name);
    const layers = STREAMLINE_ICONS[key];
    assert.ok(Array.isArray(layers) && layers.length > 0, `${name} → ${key} sem camadas`);
    for (const [t, d] of layers) {
      assert.ok('pPaAdDs'.includes(t) && t.length === 1, `${key}: tipo de camada inválido "${t}"`);
      assert.match(d, /^M[-\d.]/, `${key}: path inválido`);
    }
  }
});
