/**
 * Tour 19 (rodada 20): regras puras dos consertos + guardas de texto.
 * Roda via `npm test` (node --test).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { chaveDaConsulta } from '../src/database/chaveConsulta.js';
import { criarLeituraAntecipada } from '../src/utils/leituraAntecipada.js';
import { guardarNomeNegocioSessao, nomeNegocioSessao, limparNomeNegocioSessao } from '../src/utils/nomeNegocioSessao.js';
import { contaMudou, clearLocalAccountData } from '../src/utils/logoutCleanup.js';
import * as C from '../src/utils/cardapio.js';
import { confirmarPrecoAlto, LIMITE_PRECO_KG } from '../src/screens/onboarding/entradaHelpers.js';
import { homeRecarregaAoMudar, TABELAS_QUE_MUDAM_A_HOME } from '../src/utils/recargaHome.js';
import { NOME_DUAS_LINHAS } from '../src/utils/qtdSemQuebra.js';
import { TEXTO_PRODUTOS_OFFLINE } from '../src/utils/cacheProdutos.js';
import { criarSerializador } from '../src/utils/gravacaoSegura.js';

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// ---------- #1: cache de uma conta nunca responde para outra ----------

test('#1 chave da consulta tem a conta: a mesma SQL de A e de B são chaves diferentes', () => {
  const sql = 'SELECT nome_negocio FROM perfil LIMIT 1';
  const a = chaveDaConsulta('user-a', sql, []);
  const b = chaveDaConsulta('user-b', sql, []);
  assert.notEqual(a, b);
  assert.equal(chaveDaConsulta('user-a', sql, []), a, 'mesma conta, mesma chave');
  assert.notEqual(chaveDaConsulta('user-a', sql, [1]), a, 'parâmetros contam');
  assert.ok(a.includes('perfil'), 'invalidação por tabela continua achando a chave');
});

test('#1 cache e leituras em voo do supabaseDb usam a chave por conta e saem no clearQueryCache', () => {
  const t = src('src/database/supabaseDb.js');
  assert.match(t, /const key = getCacheKey\(userId, sql, params\);/);
  assert.match(t, /const key = 'first\|' \+ getCacheKey\(userId, sql, params\);/);
  assert.match(t, /export function clearQueryCache\(\) \{\n\s+writeVersion \+= 1;\n\s+queryCache\.clear\(\);\n\s+inflight\.clear\(\);\n\s+inflightFirst\.clear\(\);/);
});

test('#1 leitura antecipada (Jornada) da conta A não serve para a conta B', async () => {
  let lidas = 0;
  const l = criarLeituraAntecipada({ ler: async () => { lidas += 1; return `dados-${lidas}`; } });
  l.iniciar('A');
  assert.equal(l.tomar('B'), null, 'B nunca recebe a leitura de A');
  assert.equal(l.pendente, false, 'e ela é descartada');
  const p = l.iniciar('A');
  assert.equal(await l.tomar('A'), await p);
  // Reaproveitar só para a mesma conta.
  const pa = l.iniciar('A');
  const pb = l.iniciar('B');
  assert.notEqual(pa, pb);
  assert.equal(l.tomar('A'), null);
});

test('#1 nome do negócio da sessão: o de A não aparece para B', () => {
  limparNomeNegocioSessao();
  guardarNomeNegocioSessao('A', 'Bolos da Bia');
  assert.equal(nomeNegocioSessao('B'), '');
  assert.equal(nomeNegocioSessao('A'), 'Bolos da Bia');
  limparNomeNegocioSessao();
  assert.equal(nomeNegocioSessao('A'), '');
});

test('#1 contaMudou: só quando havia outra conta gravada', () => {
  assert.equal(contaMudou('A', 'B'), true);
  assert.equal(contaMudou('A', 'A'), false);
  assert.equal(contaMudou(null, 'B'), false, '1ª vez / versão antiga: as flags ficam');
  assert.equal(contaMudou('A', null), false);
});

test('#1 limpeza da conta roda os caches de memória (um que falha não para os outros)', async () => {
  const rodou = [];
  await clearLocalAccountData({
    clearMemoryCaches: [() => rodou.push('jornada'), () => { throw new Error('x'); }, () => rodou.push('nome')],
    clearQueryCache: () => rodou.push('query'),
  });
  assert.deepEqual(rodou.sort(), ['jornada', 'nome', 'query']);
});

test('#1 troca de conta sem "Sair" (link mágico, abertura a frio) faz a limpeza toda; Jornada e conferência por conta', () => {
  const a = src('src/contexts/AuthContext.js');
  assert.match(a, /if \(contaMudou\(dono, userId\)\) \{\n\s+try \{ await limparDadosLocaisDaConta\(\); \} catch/);
  assert.match(a, /limparNomeNegocioSessao/);
  assert.match(a, /descartarJornadaAntecipada/);
  assert.match(a, /reiniciarEntradaConferida/);
  const j = src('src/components/Jornada.js');
  assert.match(j, /antecipada\.tomar\(uidRef\.current\)/);
  assert.match(j, /export function anteciparJornada\(uid = null\)/);
  const ir = src('src/utils/initialRoute.js');
  assert.match(ir, /if \(geracao !== geracaoConta\) return false;/);
  assert.match(ir, /geracaoConta \+= 1;\n\s+conferindoEntrada = null;/);
});

// ---------- #2: componentes do cardápio ----------

test('#2 componente com demonstrativo/artigo/possessivo não vale', () => {
  for (const n of ['Este molho', 'Esse recheio', 'Nosso pão', 'Seu molho', 'A massa', 'O molho', 'Essa calda']) {
    assert.equal(C.componenteValido(n), false, n);
  }
  for (const n of ['Molho de alho', 'Pão de hambúrguer', 'Mandioca', 'Massa de pizza']) {
    assert.equal(C.componenteValido(n), true, n);
  }
});

test('#2 "Você faz este molho aqui...?" no "Molho para bolinho" não cria a receita "Este molho"', () => {
  const out = C.normalizarItensCardapio([
    { nome: 'Molho para bolinho', tipo: 'produto', preco: 5, duvida: 'Você faz este molho aqui ou compra pronto?' },
    { nome: 'Bolinho de bacalhau', preco: 30 },
  ]);
  assert.ok(!out.some((it) => /este/i.test(it.nome)), JSON.stringify(out.map((i) => i.nome)));
  assert.ok(!out.some((it) => /este molho/i.test(it.duvida || '')));
  assert.equal(C.alvoDaPergunta('Você faz este molho aqui ou compra pronto?'), 'molho');
});

test('#2 componente com o nome de um produto vendido não vira item novo', () => {
  const out = C.normalizarItensCardapio([
    { nome: 'Pizza Calabresa', preco: 50, duvida: 'Você faz a massa de pizza aqui ou compra pronta?' },
    { nome: 'Massa de pizza', preco: 15 },
  ]);
  assert.equal(out.filter((it) => C.chaveComponente(it.nome) === C.chaveComponente('Massa de pizza')).length, 1);
});

test('#2 pergunta do componente: nome primeiro, sem artigo adivinhado', () => {
  assert.equal(C.perguntaDoComponente('mandioca'), 'Mandioca: você faz aqui ou compra pronto?');
  const out = C.normalizarItensCardapio([
    { nome: 'Porção de carne de sol', preco: 60, duvida: 'Você faz a mandioca aqui ou compra pronta?' },
  ]);
  const comp = out.find((it) => it.nome === 'Mandioca');
  assert.ok(comp, JSON.stringify(out.map((i) => i.nome)));
  assert.equal(comp.duvida, 'Mandioca: você faz aqui ou compra pronto?');
});

test('#2 "Vegetais", "Temperos" não viram ingrediente', () => {
  assert.equal(C.nomeGenericoDeIngrediente('Vegetais'), true);
  assert.equal(C.nomeGenericoDeIngrediente('Temperos'), true);
  assert.equal(C.nomeGenericoDeIngrediente('Alface'), false);
  assert.equal(C.nomeGenericoDeIngrediente('Carne seca'), false);
  const out = C.normalizarItensCardapio([
    { nome: 'X-Salada', preco: 20 },
    { nome: 'Vegetais', tipo: 'ingrediente' },
    { nome: 'Alface', tipo: 'ingrediente' },
  ]);
  assert.deepEqual(out.map((i) => i.nome), ['X-Salada', 'Alface']);
});

test('#2 prompt do ler-cardapio pede nome concreto, sem demonstrativo', () => {
  const t = src('supabase/functions/ler-cardapio/index.ts');
  assert.match(t, /nunca começa com "este", "esse", "o", "a", "seu" ou "nosso"/);
  assert.match(t, /nunca "este molho" ou "esse recheio"/);
});

// ---------- #3/#4: Calcular e Montando ----------

test('#3 "Calcular" com os dados ainda chegando já mostra "Procurando a receita…"', () => {
  const t = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(t, /if \(itemCardapio\) \{\n\s+setEstado\(\(e\) => \(\{ \.\.\.e, produto: [^\n]+\n\s+setPasso\('buscando'\);/);
  assert.match(t, /if \(passo === 'buscando'\) \{ buscaRef\.current \+= 1; setIntencao\(null\); \}/);
});

test('#4 progresso parcial coalescido e descartado no "Montando"; "Entrar no app" espera no máximo 0,6 s', () => {
  const t = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(t, /const jaNaFila = !!parcialPendenteRef\.current;/);
  assert.match(t, /if \(modo === 'completo'\) parcialPendenteRef\.current = null;/);
  // Rodada 21: só a flag local, teto de 250 ms (ver rodada21 #5).
  assert.match(t, /setTimeout\(uma, 250\);/);
  assert.doesNotMatch(t, /setTimeout\(uma, 1200\);/);
});

// ---------- #5: Home relê depois da gravação de saída ----------

test('#5 Home relê com o aviso de produto só quando está na tela', () => {
  assert.equal(homeRecarregaAoMudar('produtos', { focada: true }), true);
  assert.equal(homeRecarregaAoMudar('produtos', { focada: false }), false);
  assert.equal(homeRecarregaAoMudar('jornada_missoes', { focada: true }), false);
  assert.ok(TABELAS_QUE_MUDAM_A_HOME.includes('produto_ingredientes'));
  const h = src('src/screens/HomeScreen.js');
  assert.match(h, /subscribeDataChanged\(\(tabela\) => \{/);
  assert.match(h, /homeRecarregaAoMudar\(tabela, \{ focada \}\)/);
  const f = src('src/screens/ProdutoFormScreen.js');
  assert.match(f, /aguardarSalvamento\(`produto:\$\{editId\}`\)\n\s+\.then\(\(\) => import\('\.\.\/utils\/dataSync'\)\)\n\s+\.then\(\(\{ notifyDataChanged \}\) => notifyDataChanged\('produtos'\)\)/);
});

test('#5 a fila do produto avisa depois que a gravação de saída termina', async () => {
  const s = criarSerializador();
  const ordem = [];
  let soltar;
  s.serializar('produto:1', () => new Promise((ok) => { soltar = () => { ordem.push('gravou'); ok(); }; }));
  assert.equal(s.ocupado('produto:1'), true);
  const aviso = s.aguardar('produto:1').then(() => ordem.push('avisou'));
  await Promise.resolve();
  soltar();
  await aviso;
  assert.deepEqual(ordem, ['gravou', 'avisou']);
  assert.equal(s.ocupado('produto:1'), false);
});

// ---------- #6: preço muito alto pergunta ----------

test('#6 R$ 1.500 o kg da farofa pergunta "Confere?"', () => {
  assert.equal(confirmarPrecoAlto({ porKg: 1500, unidade: 'g', medio: 18 }), 'R$ 1.500,00 o kg? Confere?');
  assert.equal(confirmarPrecoAlto({ porKg: 1500, unidade: 'g' }), 'R$ 1.500,00 o kg? Confere?', 'sem média: teto absoluto');
  assert.equal(confirmarPrecoAlto({ porKg: 25, unidade: 'g', medio: 18 }), null);
  assert.equal(confirmarPrecoAlto({ porKg: 150, unidade: 'g', medio: 18 }), null, 'até 10× a média passa');
  assert.equal(confirmarPrecoAlto({ porKg: 181, unidade: 'g', medio: 18 }), 'R$ 181,00 o kg? Confere?');
  assert.equal(confirmarPrecoAlto({ porKg: LIMITE_PRECO_KG, unidade: 'ml' }), null);
  assert.equal(confirmarPrecoAlto({ porKg: 600, unidade: 'ml' }), 'R$ 600,00 o litro? Confere?');
  assert.equal(confirmarPrecoAlto({ porKg: 900, unidade: 'un' }), null, 'por unidade sem média: sem teto');
  assert.equal(confirmarPrecoAlto({ porKg: 9, unidade: 'un', medio: 0.8 }), 'R$ 9,00 a unidade? Confere?');
  assert.equal(confirmarPrecoAlto({ porKg: 0, unidade: 'g', medio: 18 }), null);
});

test('#6 Entrada: "Sim, é isso" / "Corrigir" antes de gravar o preço alto', () => {
  const t = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(t, /const pergunta = confirmarPrecoAlto\(\{ porKg: porKgEd, unidade: unBase, medio: item\.medio \}\);/);
  assert.match(t, /texto="Sim, é isso" onPress=\{\(\) => gravarEdicao\(\{ conferido: true \}\)\}/);
  assert.match(t, /texto="Corrigir"/);
});

// ---------- #7/#8/#9/#10/#11 ----------

test('#7 nome do ingrediente na tabela: 2 linhas por palavra, sem hifenização', () => {
  assert.equal(NOME_DUAS_LINHAS.numberOfLines, 2);
  assert.equal(NOME_DUAS_LINHAS.textBreakStrategy, 'simple');
  assert.equal(NOME_DUAS_LINHAS.android_hyphenationFrequency, 'none');
  assert.equal(NOME_DUAS_LINHAS.ellipsizeMode, 'tail');
  const f = src('src/screens/ProdutoFormScreen.js');
  // Rodada 21: as mesmas props, com 3 linhas na fonte grande (propsNomeIngrediente).
  // 22/12/2026: no modo empilhado (celular) somam-se as de NOME_EMPILHADO (propsNomeItem).
  assert.match(f, /const propsNome = propsNomeIngrediente\(escalaFonte\);/);
  assert.match(f, /const propsNomeItem = empilharItens \? \{ \.\.\.propsNome, \.\.\.NOME_EMPILHADO \} : propsNome;/);
  assert.match(f, /<Text style=\{styles\.tableCell\} \{\.\.\.propsNomeItem\}>\{ing\.mp_nome\}<\/Text>/);
});

test('#8 aviso offline de Produtos curto e sem corte de linhas', () => {
  assert.ok(TEXTO_PRODUTOS_OFFLINE.length <= 40, TEXTO_PRODUTOS_OFFLINE);
  const t = src('src/screens/ProdutosListScreen.js');
  assert.match(t, /<Text style=\{styles\.errorBannerDesc\}>\{mostrandoCache \? TEXTO_PRODUTOS_OFFLINE : loadError\}<\/Text>/);
});

test('#9 Financeiro vazio, Ingredientes e Editar receita base leem em paralelo', () => {
  const f = src('src/screens/FinanceiroConfigScreen.js');
  assert.match(f, /await inserirVarios\(db, 'INSERT INTO faturamento_mensal \(mes, valor\) VALUES \(\?, \?\)', mesesCurtos\.map/);
  assert.doesNotMatch(f, /for \(const mes of mesesCurtos\) \{\n\s+await db\.runAsync/);
  assert.match(f, /const status = montarStatusFinanceiro\(\{/);
  const m = src('src/screens/MateriasPrimasScreen.js');
  assert.match(m, /const \[catsRaw, materiasRaw\] = await Promise\.all\(\[/);
  const e = src('src/components/EntityCreateModal.js');
  assert.match(e, /const \[rows, ingsRaw, embsRaw, subsRaw\] = await Promise\.all\(\[/);
  assert.match(e, /const \[rows, ingsRaw, prepsRaw, embsRaw\] = await Promise\.all\(\[/);
  assert.match(e, /const \[materias, preparosGravados, embalagens, catsLidas\] = await Promise\.all\(\[/);
  // Tour v6 (Frente A, item 1): PreparoForm só abre o EntityCreateModal (um editor só).
  const p = src('src/screens/PreparoFormScreen.js');
  assert.match(p, /<EntityCreateModal[\s\S]*mode="preparo"/);
});

test('#10 descartar a lista lida volta ao topo', () => {
  const t = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(t, /setCardapio\(null\);\n\s+\/\/ Tour 19[^\n]*\n\s+setTimeout\(\(\) => \{ try \{ scrollRef\.current\?\.scrollTo\?\.\(\{ y: 0, animated: false \}\); \} catch/);
});

test('#11 Delivery: fechar o teclado tira o cursor do campo', () => {
  const c = src('src/components/CampoNumero.js');
  assert.match(c, /export function useSoltarAoFecharTeclado\(inputRef, ativo = true\)/);
  const d = src('src/screens/DeliveryHubScreen.js');
  assert.match(d, /useSoltarAoFecharTeclado\(inputRef, foco\);/);
  assert.match(d, /useSoltarAoFecharTeclado\(novaPlatRef\);/);
});
