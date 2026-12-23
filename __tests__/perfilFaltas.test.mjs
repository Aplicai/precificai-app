/**
 * Tour v5 (310): a Precí do Perfil pede para completar o que falta.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { faltasDoPerfil, falaPerfilIncompleto } from '../src/utils/perfilCarga.js';

const completo = {
  perfil: { nome_negocio: 'Doces da Maria', segmento: 'Confeitaria', telefone: '11987654321' },
  pessoa: { dono: 'Maria', cidade: 'São Paulo' },
};

test('perfil completo não tem faltas nem fala de completar', () => {
  assert.deepEqual(faltasDoPerfil(completo), []);
  assert.equal(falaPerfilIncompleto([]), null);
});

test('lista o que falta na ordem da tela, e espaço em branco conta como vazio', () => {
  const f = faltasDoPerfil({ perfil: { ...completo.perfil, telefone: '  ' }, pessoa: { dono: 'Maria', cidade: '' } });
  assert.deepEqual(f, ['o WhatsApp', 'a cidade']);
  assert.equal(faltasDoPerfil({}).length, 5);
});

test('fala na voz da Precí: uma frase, sem travessão, curta', () => {
  const falas = [
    falaPerfilIncompleto(['o WhatsApp']),
    falaPerfilIncompleto(['o WhatsApp', 'a cidade']),
    falaPerfilIncompleto(faltasDoPerfil({})),
  ];
  assert.match(falas[0], /^Falta só o WhatsApp pro app/);
  assert.match(falas[1], /o WhatsApp e a cidade/);
  assert.match(falas[2], /^Preenche tudo/);
  falas.push(falaPerfilIncompleto(['o nome do negócio', 'o que você vende']));
  for (const t of falas) {
    assert.doesNotMatch(t, /—|–|[.!?]\s+\S/);
    assert.ok(t.length <= 96, t);
  }
});

test('Perfil usa a fala de completar e uma Precí só', () => {
  const c = readFileSync(new URL('../src/screens/PerfilScreen.js', import.meta.url), 'utf8');
  assert.match(c, /faltasDoPerfil\(/);
  // Só no Perfil normal (o passo de cadastro inicial tem a dele, em outra tela).
  const normal = c.slice(c.indexOf('function PerfilNormal'));
  assert.equal((normal.match(/<PreciDica\b/g) || []).length, 1);
});
