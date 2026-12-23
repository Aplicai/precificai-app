/**
 * Testes — papéis de acessibilidade que o Android aceita. "status" derruba o
 * app no Android (IllegalArgumentException: Invalid accessibility role value),
 * achado no tour v6 em Relatórios ao tocar num chip de categoria.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const INVALIDOS = ['status', 'dialog', 'listitem', 'navigation', 'region', 'article', 'group'];

test('nenhum accessibilityRole/role inválido no Android', () => {
  const arquivos = fs.readdirSync('src', { recursive: true }).filter((f) => String(f).endsWith('.js'));
  const achados = [];
  for (const f of arquivos) {
    const t = fs.readFileSync(`src/${f}`, 'utf8');
    for (const r of INVALIDOS) {
      const re = new RegExp(`(accessibilityRole|\\brole)=["{']+${r}["}']`, 'g');
      if (re.test(t)) achados.push(`${f}: ${r}`);
    }
  }
  assert.deepEqual(achados, []);
});
