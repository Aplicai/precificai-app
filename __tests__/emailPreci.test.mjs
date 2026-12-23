import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { POSES } from '../supabase/functions/email-ciclo-vida/poses.ts';
import { TEMAS, VOZ, montarRegua } from '../supabase/functions/email-ciclo-vida/regua.ts';
import { montarBoasVindas } from '../supabase/functions/email-ciclo-vida/boasvindas.ts';
import { LEVAS, TETO_DIA, montarApresentacao, motivoParaParar, tamanhoDaLeva } from '../supabase/functions/email-ciclo-vida/preci.ts';
import { montarEmailTeste } from '../supabase/functions/email-teste/textos.ts';

const ESTAGIOS = ['sem_perfil', 'sem_ingrediente', 'kit_sem_preco', 'sem_produto', 'produto_sem_preco', 'ativo'];
const sair = 'https://x/#sair';
const D = { negocio: 'Doces da Ana', insumos: 9, insumos_com_preco: 2, produtos: 2, produtos_com_preco: 1, produtos_sem_preco: ['Cupcake'], ultimo_produto: { nome: 'Brigadeiro', preco: 2.5 }, dias_sem_atualizar_precos: 42,
  produto_foco: { nome: 'Bolo', ingredientes: 9, ingredientes_sem_preco: 7, exemplos: ['Leite'] } };

const todos = [];
for (const c of ['d1', 'd3']) for (const e of ESTAGIOS) for (const negocio of ['Doces da Ana', null]) todos.push([`${c}/${e}`, montarBoasVindas({ campanha: c, estagio: e, plano: 'free', negocio, linkSair: sair })]);
for (const t of TEMAS) for (const v of t.variantes) if (!v.requer || v.requer(D)) todos.push([`${t.id}/${v.formato}`, montarRegua({ tema: t, variante: v, campanha: `regua-${t.id}` }, D, t.para === 'mensal' ? 'ativo' : t.para[0], sair)]);
for (const e of ['teste_d5', 'teste_fim', 'aviso-teste-2026-12']) todos.push([e, montarEmailTeste(e, '2026-12-28T03:00:00Z', sair)]);
for (const acesso of ['livre', 'pendente', 'leitura']) todos.push([`preci/${acesso}`, montarApresentacao({ negocio: 'Doces da Ana', acesso, linkSair: sair })]);

test('Precí: está em todos os e-mails, falando, com pose que existe', () => {
  assert.ok(todos.length > 50);
  for (const [n, m] of todos) {
    const poses = [...m.html.matchAll(/assets\/email\/preci\/([a-z]+)\.png/g)].map((x) => x[1]);
    assert.ok(poses.length >= 1, `${n}: sem Precí`);
    if (!n.startsWith('preci/')) assert.equal(poses.length, 1, `${n}: uma Precí por e-mail`);
    for (const p of poses) assert.ok(p in POSES, `${n}: ${p}`);
    assert.match(m.texto, /Precí: "/, n);
    assert.ok(m.html.includes(sair) && m.texto.includes(sair), `${n}: descadastro`);
  }
});

test('Precí: texto sem travessão, sem jargão, sem promessa do plano antigo', () => {
  for (const [n, m] of todos) {
    const t = `${m.assunto}\n${m.html}\n${m.texto}`;
    for (const ruim of ['—', 'RR$', 'undefined', 'null', 'NaN', 'Olá, !', '322,90', '(no Grátis', 'Kit de Início', 'CMV', 'markup', 'TÔ FRACO']) assert.ok(!t.includes(ruim), `${n}: "${ruim}"`);
    assert.ok(!/[^&]nbsp;/.test(t), `${n}: nbsp solto`);
  }
});

test('Precí: toda fala da régua cabe no balão e todo tema tem voz', () => {
  for (const t of TEMAS) {
    const v = VOZ[t.id];
    assert.ok(v && v.pose in POSES, t.id);
    for (const f of v.falas) assert.ok(f.length <= 96, `${t.id}: ${f.length}`);
  }
  assert.equal(Object.keys(VOZ).length, TEMAS.length);
});

test('régua: conta só para leitura recebe o aviso; as outras não', () => {
  const t = TEMAS[0]; const e = { tema: t, variante: t.variantes[0], campanha: 'x' };
  assert.match(montarRegua(e, D, 'sem_perfil', sair, 'leitura').texto, /só para leitura/);
  const pendente = montarRegua(e, D, 'sem_perfil', sair, 'pendente').texto;
  assert.match(pendente, /ganhou 7 dias/);
  assert.doesNotMatch(pendente, /só para leitura/);
  assert.doesNotMatch(montarRegua(e, D, 'sem_perfil', sair).texto, /só para leitura/);
});

test('boas-vindas: campanha desconhecida não manda nada; nome é escapado', () => {
  assert.equal(montarBoasVindas({ campanha: 'reativacao-x', estagio: 'ativo', plano: 'free', linkSair: sair }), null);
  const m = montarBoasVindas({ campanha: 'd1', estagio: 'ativo', plano: 'free', negocio: '<b>x</b>', linkSair: sair });
  assert.ok(!m.html.includes('Olá, <b>x</b>'));
});

test('levas: 15, 25, 40, 50 e nunca passa da cota do dia', () => {
  assert.deepEqual([0, 1, 2, 3, 9].map((d) => tamanhoDaLeva(d, 0)), [15, 25, 40, 50, 50]);
  assert.equal(tamanhoDaLeva(5, 80), TETO_DIA - 80);
  assert.equal(tamanhoDaLeva(5, 200), 0);
  assert.equal(LEVAS[0], 15);
});

test('freio: spam para na hora; devolução e saída só depois de 15 enviados', () => {
  const r = (o) => motivoParaParar({ enviados: 100, devolvidos: 0, spam: 0, sairam: 0, ...o });
  assert.equal(r({}), null);
  assert.match(r({ spam: 1 }), /spam/);
  assert.match(r({ devolvidos: 6 }), /voltaram/);
  assert.match(r({ sairam: 9 }), /sair/);
  assert.equal(r({ devolvidos: 5, sairam: 8 }), null);
  assert.equal(r({ enviados: 10, devolvidos: 3 }), null);
});

test('modelos do Supabase Auth: gerados da mesma moldura e com o link certo', () => {
  for (const [f, tipo] of [['confirmacao', 'signup'], ['recuperar-senha', 'recovery']]) {
    const p = new URL(`../supabase/templates/${f}.html`, import.meta.url);
    assert.ok(existsSync(p), f);
    const h = readFileSync(p, 'utf8');
    assert.ok(h.includes(`token_hash={{ .TokenHash }}&type=${tipo}`));
    assert.match(h, /assets\/email\/preci\//);
    assert.ok(!h.includes('Não quero mais receber'));
  }
});
