/**
 * Testes — Precí no app, fase A (.specs/plans/preci-no-app.design.md):
 * falas (src/data/preciFalas.js) e regras de aparecer, sumir e minimizar
 * (src/components/preci/regras.js). Só módulos puros (sem React).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const F = await import('../src/data/preciFalas.js');
const R = await import('../src/components/preci/regras.js');
const { PASSOS_ENTRADA, faseDoPasso, FASES_ENTRADA } = await import('../src/screens/onboarding/entradaHelpers.js');
const { MISSOES } = await import('../src/services/jornada.js');
const { ORDEM: PARADAS_TRILHA } = await import('../src/utils/trilha.js');

const todas = () => Object.entries(F.FALAS);

// ── Cobertura ────────────────────────────────────────────────────────────

test('toda fase/passo da Entrada tem fala própria (não cai na genérica)', () => {
  assert.ok(PASSOS_ENTRADA.length >= 15, 'lista de passos da Entrada exportada');
  for (const passo of PASSOS_ENTRADA) {
    const chave = `entrada.${faseDoPasso(passo)}.${passo}`;
    assert.ok(F.FALAS[chave], `falta fala para ${chave}`);
  }
});

test('toda fase da Entrada tem fala genérica (passo sem fala cai nela)', () => {
  for (const { chave } of FASES_ENTRADA) {
    assert.ok(F.FALAS[`entrada.${chave}.geral`], `falta entrada.${chave}.geral`);
  }
  const t = F.falaDaEntrada('custos', 'passo_que_nao_existe', 0);
  assert.ok(F.FALAS['entrada.custos.geral'].includes(t));
});

test('toda missão da Jornada tem fala', () => {
  for (const m of MISSOES) assert.ok(F.FALAS[`jornada.${m}`], `falta jornada.${m}`);
});

test('toda parada da trilha da Home tem fala, e o fechamento e o "em dia" também', () => {
  assert.ok(PARADAS_TRILHA.length >= 20, 'lista de paradas exportada');
  for (const p of PARADAS_TRILHA) assert.ok(F.FALAS[`trilha.${p}`], `falta trilha.${p}`);
  for (const k of ['trilha.fechamento', 'trilha.em_dia', 'trilha.etapa']) assert.ok(F.FALAS[k], `falta ${k}`);
});

test('falas da trilha não usam "te"/"tu" e falam com a pessoa', () => {
  for (const [chave, lista] of todas()) {
    if (!chave.startsWith('trilha.')) continue;
    for (const t of lista) assert.ok(!/\b(te|ti|contigo)\b/i.test(t), `${chave}: "${t}"`);
  }
});

test('telas vazias principais e comemorações têm fala', () => {
  for (const tela of F.TELAS_VAZIAS) assert.ok(F.FALAS[`vazio.${tela}`], `falta vazio.${tela}`);
  for (const t of ['ingredientes', 'receitas', 'embalagens', 'produtos']) assert.ok(F.TELAS_VAZIAS.includes(t));
  assert.ok(F.FALAS['comemora.missao']);
  assert.ok(F.FALAS['comemora.varias']);
});

test('as chaves seguem os contextos da spec', () => {
  for (const [chave] of todas()) {
    assert.match(chave, /^(entrada\.(receita|custos|vendas)\.\w+|jornada\.\w+|trilha\.\w+|vazio\.\w+|comemora\.\w+)$/, chave);
  }
});

// ── Regras da voz ────────────────────────────────────────────────────────

test('2 ou 3 variações por fala, sem repetir', () => {
  for (const [chave, lista] of todas()) {
    assert.ok(Array.isArray(lista) && lista.length >= 2 && lista.length <= 3, `${chave}: ${lista.length} variações`);
    assert.equal(new Set(lista).size, lista.length, `${chave}: variação repetida`);
  }
});

test('sem travessão nem hífen solto', () => {
  for (const [chave, lista] of todas()) {
    for (const t of lista) {
      assert.ok(!/[—–]/.test(t), `${chave}: travessão em "${t}"`);
      assert.ok(!/\s-\s/.test(t), `${chave}: hífen solto em "${t}"`);
    }
  }
});

test('sem jargão financeiro (CMV, markup, margem...)', () => {
  const jargao = /\b(cmv|markup|mark-up|margem|margens|ebitda|break.?even|ponto de equil[ií]brio|custo vari[aá]vel|precifica[çc][ãa]o)\b/i;
  for (const [chave, lista] of todas()) {
    for (const t of lista) assert.ok(!jargao.test(t), `${chave}: jargão em "${t}"`);
  }
});

test('fala com "você", nunca "tu"/"vocês"/"senhor"', () => {
  for (const [chave, lista] of todas()) {
    for (const t of lista) {
      assert.ok(!/\b(tu|vocês|senhor|senhora)\b/i.test(t), `${chave}: tratamento errado em "${t}"`);
    }
  }
});

test('"TÔ FRACO" não entra na fase A', () => {
  for (const [chave, lista] of todas()) {
    for (const t of lista) assert.ok(!/t[oô] fraco/i.test(t), `${chave}: "${t}"`);
  }
});

test('cabe no balão: frases curtas', () => {
  for (const [chave, lista] of todas()) {
    for (const t of lista) {
      assert.ok(t.length <= F.MAX_BALAO, `${chave}: ${t.length} caracteres em "${t}"`);
      assert.equal(t, t.trim(), `${chave}: espaço sobrando`);
      assert.match(t, /[.!?…]$/, `${chave}: sem pontuação final em "${t}"`);
    }
  }
});

test('escolha da variação é estável pela semente e cobre as variações', () => {
  const chave = 'jornada.entrada';
  const a = F.fala(chave, 7);
  assert.equal(F.fala(chave, 7), a);
  const vistas = new Set();
  for (let s = 0; s < 50; s++) vistas.add(F.fala(chave, s));
  assert.equal(vistas.size, F.FALAS[chave].length);
});

test('chave desconhecida: fala vazia (o componente não desenha balão)', () => {
  assert.equal(F.fala('vazio.nao_existe', 1), '');
  assert.equal(F.fala(undefined, 1), '');
});

test('falaDaEntrada usa a fala do passo', () => {
  const t = F.falaDaEntrada('custos', 'salario', 3);
  assert.ok(F.FALAS['entrada.custos.salario'].includes(t));
});

// ── Aparecer e sumir ─────────────────────────────────────────────────────

const base = { pronto: true, leitura: false, modo: 'completo', entradaFeita: false, cardapio: false, base: false };

test('companheira aparece só na Entrada completa, sem o 1º preço', () => {
  assert.equal(R.companheiraVisivel(base), true);
  assert.equal(R.companheiraVisivel({ ...base, entradaFeita: true }), false, 'conta que já tem preço');
  assert.equal(R.companheiraVisivel({ ...base, modo: 'proximo' }), false, '2º/3º produto');
  assert.equal(R.companheiraVisivel({ ...base, entradaFeita: null }), false, 'ainda não sabe: não aparece');
  assert.equal(R.companheiraVisivel({ ...base, pronto: false }), false);
  assert.equal(R.companheiraVisivel({ ...base, leitura: true }), false, 'conta só leitura');
  assert.equal(R.companheiraVisivel({ ...base, cardapio: true }), false, 'telas do cardápio');
  assert.equal(R.companheiraVisivel({ ...base, base: true }), false, 'tela de receita base');
  assert.equal(R.companheiraVisivel(), false);
});

test('entrada feita = linha concluída OU derivada dos dados (contas antigas)', () => {
  assert.equal(R.entradaFeita({ concluidas: new Set(['entrada']) }, new Set()), true);
  assert.equal(R.entradaFeita({ concluidas: new Set() }, new Set(['entrada'])), true);
  assert.equal(R.entradaFeita({ concluidas: new Set() }, new Set()), false);
  assert.equal(R.entradaFeita({ erro: true, concluidas: new Set() }, new Set()), null, 'leitura com erro: não sabe');
  assert.equal(R.entradaFeita(null, null), null);
});

test('Precí na Jornada só enquanto falta missão', () => {
  assert.equal(R.preciNaJornada('entrada'), true);
  assert.equal(R.preciNaJornada('lista_compras'), true);
  assert.equal(R.preciNaJornada(null), false, 'jornada completa: sai da Home');
});

test('minimizar: rostinho; teclado aberto ou tela baixa também', () => {
  assert.equal(R.formaDaCompanheira({}), 'balao');
  assert.equal(R.formaDaCompanheira({ minimizada: true }), 'rostinho');
  assert.equal(R.formaDaCompanheira({ tecladoAberto: true }), 'rostinho');
  assert.equal(R.formaDaCompanheira({ alturaTela: 520 }), 'rostinho');
  assert.equal(R.formaDaCompanheira({ alturaTela: 700 }), 'balao');
  // No computador, ao lado do formulário, o teclado não cobre nada.
  assert.equal(R.formaDaCompanheira({ tecladoAberto: true, aoLado: true }), 'balao');
  assert.equal(R.formaDaCompanheira({ minimizada: true, aoLado: true }), 'rostinho');
});

test('no computador largo fica ao lado do formulário; no celular, embaixo', () => {
  assert.equal(R.lugarDaCompanheira(390), 'base');
  assert.equal(R.lugarDaCompanheira(1024), 'base');
  assert.equal(R.lugarDaCompanheira(1280), 'lado');
  assert.ok(R.LARGURA_AO_LADO >= 520 + 2 * R.LARGURA_LATERAL, 'cabe na sobra ao lado da coluna');
});

test('minimizado fica salvo no aparelho', async () => {
  const mem = new Map();
  const storage = {
    getItem: async (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: async (k, v) => { mem.set(k, v); },
  };
  assert.equal(await R.lerMinimizada(storage), false);
  await R.salvarMinimizada(storage, true);
  assert.equal(mem.get(R.CHAVE_MINIMIZADA), '1');
  assert.equal(await R.lerMinimizada(storage), true);
  await R.salvarMinimizada(storage, false);
  assert.equal(await R.lerMinimizada(storage), false);
});

test('storage com falha não trava nada', async () => {
  const ruim = { getItem: async () => { throw new Error('x'); }, setItem: async () => { throw new Error('x'); } };
  assert.equal(await R.lerMinimizada(ruim), false);
  await R.salvarMinimizada(ruim, true);
  assert.equal(await R.lerMinimizada(null), false);
});

test('pose por passo da Entrada', () => {
  assert.equal(R.poseDaEntrada('inicio'), 'acenando');
  assert.equal(R.poseDaEntrada('receitaPronta'), 'comemorando');
  assert.equal(R.poseDaEntrada('resultado'), 'comemorando');
  assert.equal(R.poseDaEntrada('buscando'), 'parada');
  assert.equal(R.poseDaEntrada('salario'), 'falando');
  for (const p of PASSOS_ENTRADA) assert.ok(R.POSES.includes(R.poseDaEntrada(p)), p);
});

test('pulinho quando uma camada entra no preço', () => {
  assert.equal(R.deuPulinho(0, 4.2), true, 'primeira camada');
  assert.equal(R.deuPulinho(4.2, 5.1), true);
  assert.equal(R.deuPulinho(5.1, 4.9), true, 'vendas dividem as contas: o preço também muda');
  assert.equal(R.deuPulinho(5.1, 5.101), false, 'menos de 1 centavo');
  assert.equal(R.deuPulinho(5, 0), false, 'preço bloqueado/zerado não comemora');
  assert.equal(R.deuPulinho(NaN, 3), false);
});
