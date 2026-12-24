// UX 1.0.1: no Financeiro, Salvar do modal, ✓/+ de conta e custo novos e
// "Pronto, voltar" pulsam só depois da gravação confirmada (salvarComPulso).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/screens/FinanceiroConfigScreen.js', import.meta.url), 'utf8');

function corpoDe(nome) {
  const i = src.indexOf(`async function ${nome}()`);
  assert.ok(i >= 0, nome);
  return src.slice(i, src.indexOf('\n  }\n', i));
}

test('gravações devolvem true só no sucesso (false no erro/validação)', () => {
  for (const nome of ['adicionarDespesaFixa', 'adicionarDespesaVariavel', 'salvarEdicao']) {
    const c = corpoDe(nome);
    assert.match(c, /return true;/, `${nome} sem return true`);
    assert.match(c, /catch \(e\) \{[\s\S]*return false;/, `${nome} sem return false no erro`);
    assert.ok(!/return Alert\.alert/.test(c), `${nome} ainda devolve o Alert`);
  }
  assert.ok(!/setEditModal\(null\)/.test(corpoDe('salvarEdicao')), 'salvarEdicao não fecha o modal antes do pulso');
});

test('botões usam salvarComPulso + PressableAnimado e travam durante o "Salvo"', () => {
  assert.match(src, /import \{ salvarComPulso \} from '\.\.\/utils\/pulsoSucesso'/);
  for (const p of ['pulsoEdicao', 'pulsoNovaFixa', 'pulsoNovaVariavel', 'pulsoVoltar']) {
    assert.match(src, new RegExp(`const ${p} = usePulsoSucesso\\(\\)`));
    assert.match(src, new RegExp(`style=\\{\\[s\\.\\w+, ${p}\\.estilo\\]\\}`));
    assert.match(src, new RegExp(`disabled=\\{${p}\\.mostrando\\}`));
  }
  assert.match(src, /onPress=\{salvarEdicaoComPulso\}/);
  assert.match(src, /onPress=\{salvarNovaFixa\}/);
  assert.ok(!/onPress=\{salvarEdicao\}/.test(src));
  assert.ok(!/onPress=\{adicionarDespesaVariavel\}/.test(src));
  assert.ok(!/\}, 600\);/.test(src), '"Pronto, voltar" não espera mais 600 ms fixos');
});
