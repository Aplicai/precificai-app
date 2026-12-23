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
    assert.match(chave, /^(entrada\.(receita|custos|vendas)\.\w+|jornada\.\w+|trilha\.\w+|vazio\.\w+|comemora\.\w+|fraco\.\w+|lembrete\.\w+|dica\.\w+)$/, chave);
  }
});

// ── Regras da voz ────────────────────────────────────────────────────────

test('2 ou 3 variações por fala (dica.*: 2 a 4), sem repetir', () => {
  for (const [chave, lista] of todas()) {
    const max = chave.startsWith('dica.') ? 4 : 3;
    assert.ok(Array.isArray(lista) && lista.length >= 2 && lista.length <= max, `${chave}: ${lista.length} variações`);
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

test('"Opa, prejuízo!" só no título do balão de alerta; o antigo "TÔ FRACO!" não volta', () => {
  assert.equal(F.TITULO_FRACO, 'Opa, prejuízo!');
  for (const [chave, lista] of todas()) {
    for (const t of lista) assert.ok(!/t[oô] fraco|opa, preju/i.test(t), `${chave}: "${t}"`);
  }
});

test('falas com valor: só fraco.* e lembrete.* têm {chave}, e com o valor cabem no balão', () => {
  const valores = { produto: 'x'.repeat(F.NOME_MAX_FALA), qtd: '999 ingredientes', dias: '999' };
  for (const [chave, lista] of todas()) {
    for (const t of lista) {
      const tem = /\{\w+\}/.test(t);
      if (!chave.startsWith('fraco.') && !chave.startsWith('lembrete.')) {
        assert.ok(!tem, `${chave}: valor solto em "${t}"`);
        continue;
      }
      assert.ok(tem, `${chave}: fala sem o valor em "${t}"`);
      const cheia = t.replace(/\{(\w+)\}/g, (_, k) => valores[k]);
      assert.ok(!/\{/.test(cheia), `${chave}: valor desconhecido em "${t}"`);
      assert.ok(cheia.length <= F.MAX_BALAO, `${chave}: ${cheia.length} caracteres com o valor`);
    }
  }
});

test('fraco.*: o alvo é o preço, nunca a pessoa', () => {
  for (const t of F.FALAS['fraco.produto']) {
    assert.match(t, /\{produto\}/);
    assert.match(t, /pre[çc]o/i, `"${t}" fala do preço`);
    assert.ok(!/voc[eê] (errou|erra|est[aá] errad)|culpa|burr/i.test(t), `"${t}" culpa a pessoa`);
  }
});

test('falaCom troca os valores; faltou valor → fala vazia', () => {
  const t = F.falaCom('fraco.produto', 1, { produto: 'Coxinha' });
  assert.ok(t.includes('Coxinha') && !t.includes('{'));
  assert.equal(F.falaCom('fraco.produto', 1, {}), '');
  assert.equal(F.falaCom('fraco.produto', 1, { produto: '  ' }), '');
  assert.equal(F.falaCom('nao.existe', 1, { produto: 'x' }), '');
  const q = F.falaCom('lembrete.precos', 0, { qtd: '3 ingredientes' });
  assert.ok(q.startsWith('3 ingredientes'));
});

test('nomeCurto corta nomes longos com reticências', () => {
  assert.equal(F.nomeCurto('Bolo'), 'Bolo');
  assert.equal(F.nomeCurto('  Bolo   de  pote '), 'Bolo de pote');
  const longo = F.nomeCurto('Bolo de cenoura com cobertura de chocolate meio amargo');
  assert.ok(longo.length <= F.NOME_MAX_FALA && longo.endsWith('…'));
  assert.equal(F.nomeCurto(null), '');
});

// ── Chaves usadas no código ──────────────────────────────────────────────

const fs = await import('node:fs');
const path = await import('node:path');
function arquivosJs(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...arquivosJs(p));
    else if (/\.js$/.test(e.name)) out.push(p);
  }
  return out;
}
const codigo = arquivosJs('src').map((p) => [p, fs.readFileSync(p, 'utf8')]);

test('toda chave literal de fala usada no código existe em preciFalas', () => {
  const usadas = [];
  const re = /\bfala(?:Com)?\(\s*'([\w.]+)'/g;
  for (const [p, t] of codigo) {
    let m;
    while ((m = re.exec(t))) usadas.push([p, m[1]]);
  }
  assert.ok(usadas.length >= 4, 'achou as chamadas');
  for (const [p, k] of usadas) assert.ok(F.FALAS[k], `${p}: chave ${k} não existe`);
});

test('todo comPreci do código é tela vazia com fala', () => {
  const usadas = new Set();
  const re = /comPreci(?:=|:\s*)(?:\{)?([^\n}]*)/g;
  for (const [p, t] of codigo) {
    if (p.endsWith('EmptyState.js') || p.includes(`${path.sep}trilha${path.sep}`) || p.endsWith('EntradaScreen.js')) continue;
    let m;
    while ((m = re.exec(t))) for (const q of m[1].matchAll(/'(\w+)'|"(\w+)"/g)) usadas.add(q[1] || q[2]);
  }
  // Tour v6 (316/318): o vazio "sem conexão" mora no PreciSemConexao (aviso único).
  if (codigo.some(([p, t]) => p.endsWith('PreciSemConexao.js') && /vazio\.sem_conexao/.test(t))) usadas.add('sem_conexao');
  assert.ok(usadas.size >= 15, `achou ${usadas.size} telas`);
  for (const tela of usadas) {
    assert.ok(F.TELAS_VAZIAS.includes(tela), `${tela} fora de TELAS_VAZIAS`);
    assert.ok(F.FALAS[`vazio.${tela}`], `falta vazio.${tela}`);
  }
  for (const tela of F.TELAS_VAZIAS) assert.ok(usadas.has(tela), `TELAS_VAZIAS tem ${tela} sem uso`);
});

test('Precí fora de pagamento e de erro técnico', () => {
  // Tour v5 (298, regra 6 do Erick): agora a Precí APARECE no Plano/Assinar
  // (UpgradeModal), explicando as vantagens. O resto do pagamento segue sem ela.
  const proibidas = /(Paywall|Assinatura|Checkout|Upgrade|Pagamento|Plano)\w*\.js$/;
  for (const [p, t] of codigo) {
    if (!proibidas.test(p) || p.endsWith('UpgradeModal.js')) continue;
    assert.ok(!/Preci(Svg|Inline|Balao|ToFraco|Companheira|Faixa)|comPreci/.test(t), `${p} tem a Precí`);
  }
  // Tour v6 (323/324, Erick): sem internet não é erro do servidor, então o
  // "Sem conexão agora" de Atualizar preços tem a Precí explicando.
  // Tour v6 (316/318): agora pelo aviso único PreciSemConexao.
  const ap = codigo.find(([p]) => p.endsWith('AtualizarPrecosScreen.js'))[1];
  const semConexao = ap.slice(ap.indexOf('const semConexaoVazio'), ap.indexOf('const semConexaoVazio') + 400);
  assert.ok(/<PreciSemConexao\b/.test(semConexao));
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

test('companheira aparece na Entrada completa sem o 1º preço e no Próximo produto', () => {
  assert.equal(R.companheiraVisivel(base), true);
  assert.equal(R.companheiraVisivel({ ...base, entradaFeita: true }), false, 'conta que já tem preço');
  assert.equal(R.companheiraVisivel({ ...base, modo: 'proximo', entradaFeita: true }), true, '2º/3º produto (tour v6 133–135)');
  assert.equal(R.companheiraVisivel({ ...base, modo: 'proximo', cardapio: true }), false, 'cardápio no próximo produto');
  assert.equal(R.companheiraVisivel({ ...base, modo: 'outro' }), false);
  assert.equal(R.companheiraVisivel({ ...base, entradaFeita: null }), false, 'ainda não sabe: não aparece');
  assert.equal(R.companheiraVisivel({ ...base, pronto: false }), false);
  assert.equal(R.companheiraVisivel({ ...base, leitura: true }), false, 'conta só leitura');
  assert.equal(R.companheiraVisivel({ ...base, cardapio: true }), false, 'telas do cardápio');
  assert.equal(R.companheiraVisivel({ ...base, base: true }), false, 'tela de receita base');
  assert.equal(R.companheiraVisivel(), false);
});

test('reação depois de comparar com o preço de hoje (tour v6 086)', () => {
  assert.equal(R.reacaoDaComparacao({ cobrado: 0, certo: 10 }), null);
  assert.equal(R.reacaoDaComparacao({ cobrado: 12, certo: 10, lucro: 3 }), 'ganha');
  assert.equal(R.reacaoDaComparacao({ cobrado: 10, certo: 10, lucro: 1 }), 'ganha');
  assert.equal(R.reacaoDaComparacao({ cobrado: 8, certo: 10, lucro: 0.5 }), 'apertado');
  assert.equal(R.reacaoDaComparacao({ cobrado: 6, certo: 10, lucro: -1 }), 'perde');
  assert.equal(R.reacaoDaComparacao({ cobrado: 6, certo: 10 }), 'apertado', 'sem saber o lucro: não acusa prejuízo');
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

test('tour desktop final (109–111): decide pela área ao lado da coluna, não pela janela', () => {
  // Dentro da sidebar (CascaDesktopRaiz) a área da tela é a janela − 260 e a
  // coluna é 760: em 1280 (área 1020) não sobra lugar → na faixa, no fluxo.
  assert.equal(R.lugarDaCompanheira(1020, 760), 'base');
  assert.equal(R.lugarDaCompanheira(1180, 760), 'base');
  // Tela bem larga: sobra de verdade ao lado da coluna de 760.
  assert.equal(R.lugarDaCompanheira(1660, 760), 'lado');
  // Nunca cobre a coluna: no 'lado' a sobra comporta a largura dela + folga.
  for (const area of [1000, 1200, 1300, 1400, 1500, 1660, 2000]) {
    if (R.lugarDaCompanheira(area, 760) === 'lado') {
      assert.ok((area - 760) / 2 >= R.LARGURA_LATERAL + 24 + 12, `área ${area}`);
    }
  }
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

test('poses da Precí cabaça (22/12): as 5 da fase A + pensando e fraco, todas desenhadas', async () => {
  const { readFileSync } = await import('node:fs');
  for (const p of ['parada', 'acenando', 'pulando', 'comemorando', 'falando', 'pensando', 'fraco']) {
    assert.ok(R.POSES.includes(p), p);
  }
  // Cada pose tem o visual parado no PreciSvg (sem cair na 'parada' por engano).
  const svg = readFileSync(new URL('../src/components/preci/PreciSvg.js', import.meta.url), 'utf8');
  const visual = svg.slice(svg.indexOf('const VISUAL = {'), svg.indexOf('};', svg.indexOf('const VISUAL = {')));
  for (const p of R.POSES) assert.match(visual, new RegExp(`\\n  ${p}: \\{`), p);
  // Pintas: nada no pescoço (só de y 142 para baixo) nem lá embaixo perto dos pés.
  const pintas = svg.slice(svg.indexOf('const PINTAS = ['), svg.indexOf('];', svg.indexOf('const PINTAS = [')));
  const ys = [...pintas.matchAll(/\[([\d.]+), ([\d.]+), [\d.]+, -?\d+\]/g)].map((m) => Number(m[2]));
  assert.equal(ys.length, 22);
  for (const y of ys) assert.ok(y >= 142 && y <= 275, String(y));
});

test('pulinho quando uma camada entra no preço', () => {
  assert.equal(R.deuPulinho(0, 4.2), true, 'primeira camada');
  assert.equal(R.deuPulinho(4.2, 5.1), true);
  assert.equal(R.deuPulinho(5.1, 4.9), true, 'vendas dividem as contas: o preço também muda');
  assert.equal(R.deuPulinho(5.1, 5.101), false, 'menos de 1 centavo');
  assert.equal(R.deuPulinho(5, 0), false, 'preço bloqueado/zerado não comemora');
  assert.equal(R.deuPulinho(NaN, 3), false);
});

// ── Fase B: TÔ FRACO! ────────────────────────────────────────────────────

const prod = (id, nome, lucro, extra = {}) => ({ id, nome, lucro, precoVenda: 10, semReceita: false, ...extra });

test('prejuízo: com receita, com preço e lucro por venda negativo', () => {
  assert.equal(R.produtoNoPrejuizo(prod(1, 'Bolo', -1)), true);
  assert.equal(R.produtoNoPrejuizo(prod(1, 'Bolo', -0.004)), false, 'meio centavo não conta');
  assert.equal(R.produtoNoPrejuizo(prod(1, 'Bolo', 2)), false);
  assert.equal(R.produtoNoPrejuizo(prod(1, 'Bolo', -1, { precoVenda: 0 })), false, 'sem preço é pendência, não prejuízo');
  assert.equal(R.produtoNoPrejuizo(prod(1, 'Bolo', null, { semReceita: true })), false, 'sem receita');
  assert.equal(R.produtoNoPrejuizo({ id: 1, nome: 'x', preco_venda: 5, lucro: -2 }), true, 'aceita preco_venda');
  assert.equal(R.produtoNoPrejuizo(null), false);
});

test('o mais fraco é o que mais perde por venda', () => {
  const lista = [prod(1, 'Bolo', -1), prod(2, 'Coxinha', -3), prod(3, 'Pudim', 4), prod(4, '', -9)];
  assert.deepEqual(R.produtoMaisFraco(lista), { id: 2, nome: 'Coxinha', lucro: -3 });
  assert.equal(R.produtoMaisFraco([prod(3, 'Pudim', 4)]), null);
  assert.equal(R.produtoMaisFraco(null), null);
});

test('TÔ FRACO! só com a lista pronta e a pessoa fora de uma tarefa', () => {
  const produtos = [prod(1, 'Bolo', -1)];
  assert.equal(R.toFracoAgora({ produtos }).id, 1);
  for (const k of ['jaMostrou', 'carregando', 'erro', 'offline', 'selecionando', 'buscando', 'filtrando', 'leitura']) {
    assert.equal(R.toFracoAgora({ produtos, [k]: true }), null, k);
  }
  assert.equal(R.toFracoAgora({ produtos: [prod(1, 'Bolo', 1)] }), null);
  assert.equal(R.toFracoAgora(), null);
});

test('TÔ FRACO! no máximo 1 vez por sessão', () => {
  R._zerarToFraco();
  assert.equal(R.toFracoJaMostrado(), false);
  R.marcarToFracoMostrado();
  assert.equal(R.toFracoJaMostrado(), true);
  assert.equal(R.toFracoAgora({ jaMostrou: R.toFracoJaMostrado(), produtos: [prod(1, 'Bolo', -1)] }), null);
  R._zerarToFraco();
});

test('a lista de Produtos usa a regra e o marcador de sessão', async () => {
  const fs2 = await import('node:fs');
  const t = fs2.readFileSync('src/screens/ProdutosListScreen.js', 'utf8');
  assert.match(t, /toFracoAgora\(/);
  assert.match(t, /toFracoJaMostrado\(\)/);
  assert.match(t, /marcarToFracoMostrado\(\)/);
  assert.match(t, /<PreciToFraco/);
  const c = fs2.readFileSync('src/components/preci/PreciToFraco.js', 'utf8');
  assert.match(c, /pose="fraco"/);
  assert.ok(R.POSES.includes('fraco'), 'pose fraco desenhada');
  assert.match(c, /tom="alerta"/);
  // Vermelho só no balão do alerta: nenhum outro uso de tom="alerta".
  const outros = fs2.readdirSync('src', { recursive: true }).filter((f) => String(f).endsWith('.js'))
    .filter((f) => !String(f).endsWith('PreciToFraco.js') && fs2.readFileSync(`src/${f}`, 'utf8').includes('tom="alerta"'));
  assert.deepEqual(outros, []);
});
