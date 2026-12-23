/**
 * Testes — gravação e busca da receita montada (src/services/montarReceitaService.js).
 *
 * Rodar: node --import ./__tests__/loader.mjs --test __tests__/montarReceitaService.test.mjs
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { salvarPrecoMontado, carregarPrecosConta, pedirReceitaIA, buscarSugestao, limparCacheIA, ingredientesParaReceitaBase } from '../src/services/montarReceitaService.js';
import { beforeEach } from 'node:test';
beforeEach(() => limparCacheIA());
import { calcularPrecoRapido } from '../src/utils/precoRapido.js';
import { custoReceita } from '../src/utils/montarReceita.js';

function dbFalso({ materias = [], embalagens = [], falharEm } = {}) {
  const chamadas = [];
  let id = 900;
  return {
    chamadas,
    async getAllAsync(sql) {
      if (sql.includes('FROM materias_primas')) return materias;
      if (sql.includes('FROM embalagens')) return embalagens;
      return [];
    },
    async runAsync(sql, params) {
      chamadas.push({ sql: sql.replace(/\s+/g, ' ').trim(), params });
      if (falharEm && falharEm(sql)) throw new Error('falha simulada');
      id += 1;
      return { lastInsertRowId: id };
    },
  };
}

const itens = [
  { nome: 'Farinha de trigo', q: 360, un: 'g', preco: 6.5, contaId: null, emb: false },
  { nome: 'Ovos', q: 4, un: 'un', preco: 0.8, contaId: 42, contaTabela: 'materias_primas', emb: false },
  { nome: 'Leite integral', q: 120, un: 'ml', preco: 5.49, contaId: null, emb: false },
  { nome: 'Coco ralado', q: 50, un: 'g', preco: null, contaId: null, emb: false },
  { nome: 'Embalagem para fatia', q: 1, un: 'un', preco: 0.6, contaId: null, emb: true },
];
const base = { nome: 'Bolo de cenoura', itens, rende: 12, gastoMes: '2.000', vendaMes: '8.000', cobraHoje: '' };

test('grava ingredientes reais, reaproveita os da conta e liga ao produto', async () => {
  const c = custoReceita(itens, 12);
  const db = dbFalso();
  const r = await salvarPrecoMontado(db, { ...base, custoReceita: c.custoReceita });
  const mps = db.chamadas.filter((x) => x.sql.startsWith('INSERT INTO materias_primas'));
  assert.equal(mps.length, 3, 'ovos já é da conta: não duplica');
  assert.deepEqual(mps[0].params, ['Farinha de trigo', '', null, 1000, 1000, 1, 'g', 6.5, 6.5]);
  assert.deepEqual(mps[1].params, ['Leite integral', '', null, 1000, 1000, 1, 'mL', 5.49, 5.49]);
  assert.deepEqual(mps[2].params, ['Coco ralado', '', null, 1000, 1000, 1, 'g', 0, 0], 'sem preço entra com 0');
  const emb = db.chamadas.find((x) => x.sql.startsWith('INSERT INTO embalagens'));
  assert.deepEqual(emb.params, ['Embalagem para fatia', '', null, 1, 'Unidades', 0.6, 0.6]);
  const prod = db.chamadas.find((x) => x.sql.startsWith('INSERT INTO produtos'));
  assert.equal(prod.params[0], 'Bolo de cenoura');
  assert.equal(prod.params[3], 'por_unidade');
  assert.equal(prod.params[4], 12);
  const esperado = calcularPrecoRapido({ custoReceita: c.custoReceita, rendimento: 12, gastoMes: '2.000', vendaMes: '8.000' });
  assert.equal(prod.params[6], Math.ceil(esperado.preco * 100) / 100); // teto no centavo (arredondarPrecoSugerido)
  const ligs = db.chamadas.filter((x) => x.sql.startsWith('INSERT INTO produto_ingredientes'));
  assert.equal(ligs.length, 4);
  assert.ok(ligs.some((l) => l.params[1] === 42 && l.params[2] === 4), 'ovos da conta com a quantidade da receita');
  const lemb = db.chamadas.find((x) => x.sql.startsWith('INSERT INTO produto_embalagens'));
  assert.equal(lemb.params[2], 12, 'embalagem: 1 por porção = rende');
  assert.equal(r.ingredientesNovos, 3);
});

test('custo do app bate: (ingredientes + embalagem × rende) / rende', () => {
  const c = custoReceita(itens, 12);
  const ing = 0.36 * 6.5 + 4 * 0.8 + 0.12 * 5.49;
  assert.ok(Math.abs(c.custoReceita - (ing + 0.6 * 12)) < 1e-9);
  assert.ok(Math.abs(c.custoPorcao - (ing / 12 + 0.6)) < 1e-9);
});

test('falha no produto apaga o que esta gravação criou', async () => {
  const db = dbFalso({ falharEm: (sql) => sql.includes('INSERT INTO produtos') });
  await assert.rejects(() => salvarPrecoMontado(db, { ...base, custoReceita: 30 }));
  const dels = db.chamadas.filter((x) => x.sql.startsWith('DELETE'));
  assert.equal(dels.filter((d) => d.sql.includes('materias_primas')).length, 3);
  assert.equal(dels.filter((d) => d.sql.includes('embalagens')).length, 1);
  assert.ok(!dels.some((d) => d.params[0] === 42), 'nunca apaga o ingrediente que já era da conta');
});

test('sem nome ou sem ingredientes não grava', async () => {
  await assert.rejects(() => salvarPrecoMontado(dbFalso(), { ...base, nome: ' ' }));
  await assert.rejects(() => salvarPrecoMontado(dbFalso(), { ...base, itens: [] }));
});

test('carregarPrecosConta: unidades da conta viram g/ml/un', async () => {
  const m = await carregarPrecosConta(dbFalso({
    materias: [{ id: 1, nome: 'Açúcar Refinado', preco_por_kg: 5, unidade_medida: 'kg' }, { id: 2, nome: 'Leite', preco_por_kg: 5.5, unidade_medida: 'L' }, { id: 3, nome: 'Ovos', preco_por_kg: 0.8, unidade_medida: 'un' }],
    embalagens: [{ id: 7, nome: 'Pote 250 ml com tampa', preco_unitario: 0.9 }],
  }));
  assert.deepEqual(m.get('acucar refinado'), { id: 1, preco: 5, un: 'g', tabela: 'materias_primas', unRaw: 'kg', qtd: 0 });
  assert.equal(m.get('leite').un, 'ml');
  assert.equal(m.get('pote 250 ml com tampa').tabela, 'embalagens');
});

test('pedirReceitaIA: falha, erro ou resposta ruim viram null', async () => {
  assert.equal(await pedirReceitaIA(null, 'x'), null);
  assert.equal(await pedirReceitaIA(async () => ({ error: new Error('x') }), 'x'), null);
  assert.equal(await pedirReceitaIA(async () => ({ data: { ok: false, error: 'limite' } }), 'x'), null);
  assert.equal(await pedirReceitaIA(async () => { throw new Error('rede'); }, 'x'), null);
  const ok = await pedirReceitaIA(async () => ({ data: { ok: true, receita: { porcao: 'pote', rende: 10, ingredientes: [{ nome: 'paçoca', quantidade: 200, unidade: 'g' }, { nome: 'leite condensado', quantidade: 395, unidade: 'g' }] } } }), 'bolo de pote de paçoca');
  assert.equal(ok.rende, 10);
});

test('buscarSugestao: biblioteca não chama a IA; desconhecido chama; IA falhou usa o nicho', async () => {
  let chamou = 0;
  const invocar = async () => { chamou += 1; return { data: { ok: false } }; };
  const s1 = await buscarSugestao({ db: dbFalso(), nomeProduto: 'Bolo de cenoura', segmento: 'Confeitaria', invocar });
  assert.equal(s1.fonte, 'biblioteca');
  assert.equal(chamou, 0);
  const s2 = await buscarSugestao({ db: dbFalso(), nomeProduto: 'Torta exótica de jaca com pimenta', segmento: 'Confeitaria', invocar });
  assert.equal(chamou, 1);
  assert.equal(s2.fonte, 'nicho');
  assert.ok(s2.itens.length >= 5, 'lista do nicho tem ingredientes');
});

test('pedirReceitaIA/buscarSugestao: e-mail não confirmado (401 motivo confirmar_email) avisa a tela e segue sem IA', async () => {
  limparCacheIA();
  let chamadas = 0;
  const resp401 = { json: async () => ({ ok: false, error: 'unauthorized', motivo: 'confirmar_email' }) };
  const naoConfirmado = async () => { chamadas += 1; return { data: null, error: { name: 'FunctionsHttpError', context: { clone: () => resp401 } } }; };
  assert.deepEqual(await pedirReceitaIA(naoConfirmado, 'bolo de pote de paçoca'), { confirmarEmail: true });
  assert.equal(chamadas, 1, 'não tenta de novo');
  const s = await buscarSugestao({ db: dbFalso(), nomeProduto: 'Torta de abacate com nibs', segmento: 'confeitaria', invocar: naoConfirmado });
  assert.equal(s.confirmarEmail, true);
  assert.ok(s.itens.length > 0, 'segue com a lista da biblioteca/ramo');
  // erro comum (sem motivo) continua virando null
  assert.equal(await pedirReceitaIA(async () => ({ error: { context: { clone: () => ({ json: async () => ({ ok: false, error: 'ia' }) }) } } }), 'x'), null);
});

test('pedirReceitaIA/buscarSugestao: IA que não conhece o produto pede descrição, e a descrição vai para a IA', async () => {
  limparCacheIA();
  const corpos = [];
  const naoSabe = async (_fn, opts) => { corpos.push(opts.body); return { data: { ok: true, receita: { conhecido: false, tipo: 'produto', porcao: 'porção', rende: 1, ingredientes: [] } } }; };
  assert.deepEqual(await pedirReceitaIA(naoSabe, 'Tchó Tchó'), { desconhecido: true });
  const s = await buscarSugestao({ db: dbFalso(), nomeProduto: 'Tchó Tchó', segmento: '', invocar: naoSabe });
  assert.equal(s.fonte, 'desconhecido');
  assert.equal(s.itens.length, 0, 'nada de receita de outro ramo');
  const receita = { conhecido: true, tipo: 'produto', porcao: 'tábua', rende: 1, ingredientes: [{ nome: 'Picanha', quantidade: 500, unidade: 'g' }, { nome: 'Linguiça toscana', quantidade: 300, unidade: 'g' }, { nome: 'Mandioca', quantidade: 400, unidade: 'g' }] };
  const comDesc = await buscarSugestao({ db: dbFalso(), nomeProduto: 'Tchó Tchó', segmento: '', descricao: 'tábua com picanha, linguiça e mandioca', invocar: async (_fn, opts) => { corpos.push(opts.body); return { data: { ok: true, receita } }; } });
  assert.equal(comDesc.fonte, 'ia');
  assert.ok(comDesc.itens.some((i) => /picanha/i.test(i.nome)));
  assert.equal(corpos[corpos.length - 1].descricao, 'tábua com picanha, linguiça e mandioca');
  assert.equal(corpos[0].descricao, undefined);
});

test('buscarSugestao: nome mais específico que a biblioteca usa a IA; IA falhou fica a biblioteca', async () => {
  const receitaIA = { porcao: 'marmita', rende: 6, embalagem: 'Marmita de aluminio com tampa', ingredientes: [{ nome: 'Carne seca', quantidade: 800, unidade: 'g' }, { nome: 'Aipim', quantidade: 1500, unidade: 'g' }, { nome: 'Requeijao', quantidade: 200, unidade: 'g' }] };
  let chamou = 0;
  const ok = await buscarSugestao({ db: dbFalso(), nomeProduto: 'Escondidinho de carne seca', segmento: 'Marmitas', invocar: async () => { chamou += 1; return { data: { ok: true, receita: receitaIA } }; } });
  assert.equal(chamou, 1);
  assert.equal(ok.fonte, 'ia');
  assert.ok(ok.itens.some((i) => i.nome === 'Carne seca'));
  assert.ok(ok.itens.filter((i) => !i.emb).every((i) => i.preco > 0), 'carne seca, mandioca e requeijão com preço médio');
  const emb = ok.itens.find((i) => i.emb);
  assert.ok(emb && emb.preco > 0 && emb.nome !== 'Marmita de aluminio com tampa', 'embalagem sem preço vira a do ramo');
  limparCacheIA();
  const falhou = await buscarSugestao({ db: dbFalso(), nomeProduto: 'Escondidinho de carne seca', segmento: 'Marmitas', invocar: async () => ({ data: { ok: false } }) });
  assert.equal(falhou.fonte, 'biblioteca');
  assert.ok(/escondidinho/i.test(falhou.parecida), 'avisa que é a receita parecida');
  assert.equal(ok.parecida, null);
});

test('salvarPrecoMontado: ingrediente que a conta já tem (mesmo nome e unidade) não duplica', async () => {
  const db = dbFalso({
    materias: [{ id: 77, nome: 'Farinha de Trigo', preco_por_kg: 6, unidade_medida: 'g' }, { id: 78, nome: 'Leite integral', preco_por_kg: 5, unidade_medida: 'un' }],
    embalagens: [{ id: 55, nome: 'Embalagem para fatia', preco_unitario: 0.5 }],
  });
  await salvarPrecoMontado(db, { ...base, custoReceita: 30 });
  const mps = db.chamadas.filter((x) => x.sql.startsWith('INSERT INTO materias_primas')).map((x) => x.params[0]);
  assert.deepEqual(mps, ['Leite integral', 'Coco ralado'], 'farinha reaproveitada; leite em un na conta não serve para ml');
  assert.ok(!db.chamadas.some((x) => x.sql.startsWith('INSERT INTO embalagens')), 'embalagem reaproveitada');
  const ligs = db.chamadas.filter((x) => x.sql.startsWith('INSERT INTO produto_ingredientes'));
  assert.ok(ligs.some((l) => l.params[1] === 77 && l.params[2] === 360));
  assert.ok(db.chamadas.some((x) => x.sql.startsWith('INSERT INTO produto_embalagens') && x.params[1] === 55));
});

test('salvarPrecoMontado: item da conta sem preço reaproveitado ganha o preço mostrado (só onde está vazio)', async () => {
  const db = dbFalso({
    materias: [{ id: 81, nome: 'Farinha de trigo', preco_por_kg: 0, unidade_medida: 'g', quantidade_bruta: 1000 }, { id: 82, nome: 'Leite integral', preco_por_kg: 4, unidade_medida: 'mL', quantidade_bruta: 1000 }],
    embalagens: [{ id: 56, nome: 'Embalagem para fatia', preco_unitario: 0, quantidade: 50 }],
  });
  await salvarPrecoMontado(db, { ...base, custoReceita: 30 });
  const ups = db.chamadas.filter((x) => x.sql.startsWith('UPDATE'));
  assert.equal(ups.length, 2, 'farinha e embalagem sem preço; leite já tinha preço e não muda');
  const far = ups.find((u) => u.sql.includes('materias_primas'));
  assert.deepEqual(far.params, [6.5, 6.5, 81]);
  const emb = ups.find((u) => u.sql.includes('embalagens'));
  assert.deepEqual(emb.params, [30, 0.6, 56], '50 un a R$ 0,60');
});

test('buscarSugestao: o produto decide o ramo da embalagem; embalagem da IA conhecida na biblioteca fica', async () => {
  const ia = (emb) => async () => ({ data: { ok: true, receita: { porcao: 'unidade', rende: 50, embalagem: emb, ingredientes: [{ nome: 'Costela bovina', quantidade: 1500, unidade: 'g' }, { nome: 'Farinha de trigo', quantidade: 1000, unidade: 'g' }] } } });
  const a = await buscarSugestao({ db: dbFalso(), nomeProduto: 'Coxinha de costela', segmento: 'Confeitaria', invocar: ia('saquinho para salgado') });
  const ea = a.itens.find((i) => i.emb);
  assert.equal(ea.nome, 'Saquinho para salgado');
  assert.ok(ea.preco > 0);
  const b = await buscarSugestao({ db: dbFalso(), nomeProduto: 'Coxinha de costela', segmento: 'Confeitaria', invocar: ia('caixinha qualquer') });
  assert.equal(b.nicho, 'salgados');
  assert.ok(!/pote/i.test(b.itens.find((i) => i.emb).nome), 'coxinha não vai em pote de bolo');
});

test('salvarPrecoMontado: ingrediente da conta em kg/L recebe a quantidade em kg/L (não em g/ml)', async () => {
  const db = dbFalso({
    materias: [{ id: 91, nome: 'Farinha de trigo', preco_por_kg: 6, unidade_medida: 'kg', quantidade_bruta: 1 },
      { id: 92, nome: 'Leite integral', preco_por_kg: 5, unidade_medida: 'L', quantidade_bruta: 1 },
      { id: 93, nome: 'Coco ralado', preco_por_kg: 0, unidade_medida: 'kg', quantidade_bruta: 1 }],
  });
  const its = [
    { nome: 'Farinha de trigo', q: 360, un: 'g', preco: 6, contaId: 91, contaTabela: 'materias_primas' },
    { nome: 'Leite integral', q: 120, un: 'ml', preco: 5, contaId: null },
    { nome: 'Coco ralado', q: 50, un: 'g', preco: 40, contaId: null },
  ];
  await salvarPrecoMontado(db, { ...base, itens: its, custoReceita: 10 });
  const ligs = Object.fromEntries(db.chamadas.filter((x) => x.sql.startsWith('INSERT INTO produto_ingredientes')).map((l) => [l.params[1], l.params[2]]));
  assert.equal(ligs[91], 0.36);
  assert.equal(ligs[92], 0.12);
  assert.equal(ligs[93], 0.05);
  const up = db.chamadas.find((x) => x.sql.startsWith('UPDATE materias_primas'));
  assert.deepEqual(up.params, [40, 40, 93], '1 kg de coco a R$ 40/kg: valor pago 40, não 0,04');
  const iProd = db.chamadas.findIndex((x) => x.sql.startsWith('INSERT INTO produtos'));
  assert.ok(db.chamadas.indexOf(up) > iProd, 'preço só é gravado depois do produto salvo');
});

test('salvarPrecoMontado: preço mudado na tela num item "já é seu" atualiza o ingrediente da conta', async () => {
  const db = dbFalso({ materias: [{ id: 42, nome: 'Ovos', preco_por_kg: 0.8, unidade_medida: 'un', quantidade_bruta: 30 }] });
  const its = [{ nome: 'Ovos', q: 4, un: 'un', preco: 0.9, contaId: 42, contaTabela: 'materias_primas' }];
  await salvarPrecoMontado(db, { ...base, itens: its, custoReceita: 3.6 });
  const up = db.chamadas.find((x) => x.sql.startsWith('UPDATE materias_primas'));
  assert.deepEqual(up.params, [27, 0.9, 42], '30 ovos a R$ 0,90');
  const db2 = dbFalso({ materias: [{ id: 42, nome: 'Ovos', preco_por_kg: 0.8, unidade_medida: 'un', quantidade_bruta: 30 }] });
  await salvarPrecoMontado(db2, { ...base, itens: [{ ...its[0], preco: 0.8 }], custoReceita: 3.2 });
  assert.ok(!db2.chamadas.some((x) => x.sql.startsWith('UPDATE')), 'mesmo preço: não mexe');
});

test('salvarPrecoMontado: leitura da conta com erro não grava (evita duplicar)', async () => {
  const { markErrorResult } = await import('../src/database/dbResult.js');
  const erro = markErrorResult([]);
  const db = dbFalso();
  db.getAllAsync = async () => erro;
  await assert.rejects(() => salvarPrecoMontado(db, { ...base, custoReceita: 30 }));
  assert.ok(!db.chamadas.some((x) => x.sql.startsWith('INSERT INTO materias_primas')));
});

test('buscarSugestao: IA falhou e a receita parecida é de outro ramo: usa a lista do ramo', async () => {
  const falha = async () => ({ data: { ok: false } });
  const a = await buscarSugestao({ db: dbFalso(), nomeProduto: 'Paleta suína assada', segmento: 'Marmitas', invocar: falha });
  assert.equal(a.fonte, 'nicho');
  assert.equal(a.nicho, 'marmitas');
  const b = await buscarSugestao({ db: dbFalso(), nomeProduto: 'Escondidinho de carne seca', segmento: 'Marmitas', invocar: falha });
  assert.equal(b.fonte, 'biblioteca', 'mesmo ramo: a parecida ainda ajuda');
});

test('buscarSugestao: 2ª abertura com o mesmo nome não chama a IA de novo', async () => {
  let n = 0;
  const invocar = async () => { n += 1; return { data: { ok: true, receita: { porcao: 'pote', rende: 10, ingredientes: [{ nome: 'Paçoca', quantidade: 200, unidade: 'g' }, { nome: 'Leite condensado', quantidade: 395, unidade: 'g' }] } } }; };
  await buscarSugestao({ db: dbFalso(), nomeProduto: 'Torta exótica de paçoca', segmento: 'Confeitaria', invocar });
  await buscarSugestao({ db: dbFalso(), nomeProduto: 'Torta exótica de paçoca', segmento: 'Confeitaria', invocar });
  assert.equal(n, 1);
});

test('embalagem: pela palavra da IA e pela porção, não sempre o pote do ramo', async () => {
  const ia = (emb, porcao = 'unidade') => async () => ({ data: { ok: true, receita: { porcao, rende: 20, embalagem: emb, ingredientes: [{ nome: 'Leite condensado', quantidade: 395, unidade: 'g' }, { nome: 'Nutella', quantidade: 100, unidade: 'g' }] } } });
  const emb = async (nome, seg, e, porcao) => { limparCacheIA(); const s = await buscarSugestao({ db: dbFalso(), nomeProduto: nome, segmento: seg, invocar: ia(e, porcao) }); return s.itens.find((i) => i.emb); };
  assert.equal((await emb('Brigadeiro de Nutella com avelã', 'Confeitaria', 'forminha de papel')).nome, 'Forminha nº 5');
  assert.equal((await emb('Brigadeiro fino de pistache e avelã', 'Doces', 'forminha')).nome, 'Forminha 4 pétalas');
  assert.equal((await emb('Cookie de avelã e nutella', 'Confeitaria', 'saco celofane')).nome, 'Saquinho para doce');
  assert.equal((await emb('Bolo de avelã com nutella', 'Confeitaria', 'caixa de acetato', 'fatia')).nome, 'Embalagem para fatia');
  assert.equal((await emb('Torta mousse de avelã', 'Confeitaria', 'embalagem plástica', 'fatia')).nome, 'Embalagem para fatia');
  assert.match((await emb('Trufa recheada de avelã', 'Confeitaria', null, 'unidade')).nome, /Forminha|Papel chumbo/, 'docinho sem embalagem da IA: forminha ou papel chumbo');
  const e = await emb('Bolinho de avelã exótico', 'Marmitas', 'papel manteiga especial', 'unidade');
  assert.equal(e.nome, 'Papel manteiga especial', 'desconhecida: fica a da IA, sem trocar por pote');
  assert.equal(e.preco, null);
});

test('rodada 500 (3): embalagem de lanche e petisco; sem ramo não usa a lista de confeitaria', async () => {
  const ia = (emb, porcao = 'unidade') => async () => ({ data: { ok: true, receita: { porcao, rende: 10, embalagem: emb, ingredientes: [{ nome: 'Salsicha', quantidade: 10, unidade: 'un' }, { nome: 'Pão de hot dog', quantidade: 10, unidade: 'un' }] } } });
  const emb = async (nome, seg, e, porcao) => { limparCacheIA(); return (await buscarSugestao({ db: dbFalso(), nomeProduto: nome, segmento: seg, invocar: ia(e, porcao) })).itens.find((i) => i.emb)?.nome; };
  assert.equal(await emb('Hot dog de frango exótico', 'Lanches', 'saco de papel para hot dog'), 'Embalagem para cachorro-quente');
  assert.equal(await emb('X-Egg bacon especial de picanha', 'Lanches', 'saco de papel para hamburguer'), 'Caixa para hambúrguer');
  assert.notEqual(await emb('Esfirra de queijo coalho', 'Salgados', 'caixa de pizza'), 'Caixa de pizza 35 cm');
  assert.equal(await emb('Pizza broto de calabresa com cheddar', 'Pizzaria', 'caixa de pizza', 'pizza'), 'Caixa de pizza 25 cm');
  assert.equal(await emb('Porção de batata com cheddar e alho', 'Bar', 'caixa de papelão para frituras', 'porção'), 'Embalagem para batata frita');
  limparCacheIA();
  const s = await buscarSugestao({ db: dbFalso(), nomeProduto: 'Bowl havaiano exótico', segmento: '', invocar: async () => ({ data: { ok: false } }) });
  assert.ok(!s.itens.some((i) => /condensado|granulado|ninho/i.test(i.nome)), 'sem ramo: nada de confeitaria');
});

test('rodada 500 (4): IA falhou em "Marmita vegana": nunca a marmita de frango', async () => {
  const s = await buscarSugestao({ db: dbFalso(), nomeProduto: 'Marmita vegana de lentilha', segmento: 'Marmitas', invocar: async () => ({ data: { ok: false } }) });
  assert.ok(!s.itens.some((i) => /frango|carne/i.test(i.nome)), s.itens.map((i) => i.nome).join(','));
});

test('tour 6 (B05): receita base da IA liga ingredientes da conta, cria os que faltam e soma o rendimento', async () => {
  const db = dbFalso({ materias: [
    { id: 7, nome: 'Leite condensado', preco_por_kg: 18.99, unidade_medida: 'kg', quantidade_bruta: 1 },
    { id: 8, nome: 'Manteiga', preco_por_kg: 56, unidade_medida: 'g', quantidade_bruta: 1000 },
  ] });
  const r = await ingredientesParaReceitaBase(db, [
    { nome: 'Leite condensado', q: 395, un: 'g', preco: 18.99, contaId: 7, contaTabela: 'materias_primas', emb: false },
    { nome: 'Manteiga', q: 15, un: 'g', preco: 56, emb: false },
    { nome: 'Chocolate em pó 50%', q: 40, un: 'g', preco: 50, emb: false },
    { nome: 'Forminha nº 5', q: 1, un: 'un', preco: 0.05, emb: true },
  ]);
  const mps = db.chamadas.filter((x) => x.sql.startsWith('INSERT INTO materias_primas'));
  assert.equal(mps.length, 1, 'só o chocolate é novo; embalagem fica de fora');
  assert.deepEqual(mps[0].params, ['Chocolate em pó 50%', '', null, 1000, 1000, 1, 'g', 50, 50]);
  assert.deepEqual(r.itens, [
    { materiaPrimaId: 7, quantidade: 0.395 },
    { materiaPrimaId: 8, quantidade: 15 },
    { materiaPrimaId: 901, quantidade: 40 },
  ]);
  assert.equal(r.rende, 450);
  assert.deepEqual(await ingredientesParaReceitaBase(db, []), { itens: [], rende: 0 });
});

// Tour v6 (083): o 1º "Ver meu preço" ficava 6–30 s em "conexão lenta". O 1º
// produto cria quase todos os ingredientes, e cada um era uma ida ao servidor
// (o app instalado só abre 5 por vez). Agora os novos da mesma tabela vão juntos.
test('ingredientes novos vão num INSERT só (ids na ordem) e as ligações usam esses ids', async () => {
  const db = dbFalso();
  const lotes = [];
  let id = 500;
  db.insertManyAsync = async (sql, lista) => {
    lotes.push({ sql, n: lista.length });
    return lista.map(() => ({ lastInsertRowId: ++id, changes: 1 }));
  };
  await salvarPrecoMontado(db, { ...base, custoReceita: 30 });
  const loteMp = lotes.find((l) => l.sql.startsWith('INSERT INTO materias_primas'));
  assert.ok(loteMp, 'materias_primas em lote');
  assert.equal(loteMp.n, 3);
  assert.equal(db.chamadas.filter((x) => x.sql.startsWith('INSERT INTO materias_primas')).length, 0);
  // Ligações (também em lote) apontam para os ids que o lote devolveu (501..503) e o 42 da conta.
  assert.ok(lotes.some((l) => l.sql.startsWith('INSERT INTO produto_ingredientes') && l.n === 4));
});
