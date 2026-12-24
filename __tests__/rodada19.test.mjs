/**
 * Tour 18 (rodada 19): regras puras dos consertos + guardas de texto.
 * Roda via `npm test` (node --test).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  chaveComposicaoProduto, mudancasPendentesProduto, regravarComposicaoProduto,
} from '../src/utils/composicaoProduto.js';
import { markErrorResult } from '../src/database/dbResult.js';
import { chaveDeGravacao } from '../src/utils/gravacaoSegura.js';
import { esperaAssinaturaAoAbrir, perguntaAntesDeDescartarCardapio } from '../src/screens/onboarding/entradaHelpers.js';
import { layoutCobreAJanela } from '../src/utils/comemoracaoProduto.js';
import {
  publicarStatusFinanceiro, montarStatusFinanceiro, financeiroPendenteAgora, ultimoStatusFinanceiro, esquecerStatusFinanceiro,
} from '../src/utils/financeiroStatus.js';
import * as C from '../src/utils/cardapio.js';
import {
  CHAVE_CACHE_PRODUTOS, podeGuardarCacheProdutos, serializarCacheProdutos, lerCacheProdutos, secoesDoCacheProdutos,
} from '../src/utils/cacheProdutos.js';
import { LOCAL_KEYS_CLEARED_ON_SIGNOUT, clearLocalAccountData } from '../src/utils/logoutCleanup.js';

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// ---------- #1: Qtd da receita no autosave do produto ----------

const COMP = {
  ingredientes: [{ materia_prima_id: 7, mp_nome: 'Farinha', preco_por_kg: 5, quantidade_utilizada: 80, unidade: 'g' }],
  preparos: [{ preparo_id: 3, pr_nome: 'Massa', quantidade_utilizada: 200 }],
  embalagens: [{ embalagem_id: 9, em_nome: 'Caixa', quantidade_utilizada: 1 }],
};

test('#1 chave da composição: só id e quantidade contam (preço do insumo e nome não)', () => {
  const base = chaveComposicaoProduto(COMP);
  assert.equal(typeof base, 'string');
  const mesmoComOutroPreco = { ...COMP, ingredientes: [{ ...COMP.ingredientes[0], preco_por_kg: 9, mp_nome: 'Farinha de trigo' }] };
  assert.equal(chaveComposicaoProduto(mesmoComOutroPreco), base);
  const qtdNova = { ...COMP, ingredientes: [{ ...COMP.ingredientes[0], quantidade_utilizada: 801 }] };
  assert.notEqual(chaveComposicaoProduto(qtdNova), base, '80 → 801 é mudança');
  const semEmb = { ...COMP, embalagens: [] };
  assert.notEqual(chaveComposicaoProduto(semEmb), base, 'tirar um item é mudança');
  // Vazio e indefinido dão a mesma chave; NaN não quebra.
  assert.equal(chaveComposicaoProduto({}), chaveComposicaoProduto({ ingredientes: [], preparos: [], embalagens: [] }));
  assert.equal(typeof chaveComposicaoProduto({ ingredientes: [{ materia_prima_id: 1, quantidade_utilizada: NaN }] }), 'string');
});

test('#1 o que o autosave grava: linha do produto, composição, as duas ou nada', () => {
  const reg = chaveDeGravacao(['Bolo', 3.27]);
  const regNovo = chaveDeGravacao(['Bolo', 3.5]);
  const comp = chaveComposicaoProduto(COMP);
  const compNova = chaveComposicaoProduto({ ...COMP, ingredientes: [{ ...COMP.ingredientes[0], quantidade_utilizada: 801 }] });
  const m = (o) => mudancasPendentesProduto({ baseRegistro: reg, registro: reg, baseComposicao: comp, composicao: comp, ...o });
  assert.deepEqual(m({}), { registro: false, composicao: false }, 'nada mudou: não grava');
  assert.deepEqual(m({ registro: regNovo }), { registro: true, composicao: false }, 'só o preço');
  assert.deepEqual(m({ composicao: compNova }), { registro: false, composicao: true }, 'só a Qtd (antes: perdida)');
  assert.deepEqual(m({ registro: regNovo, composicao: compNova }), { registro: true, composicao: true });
  // Composição que não carregou (erro): nunca regrava (apagaria a verdadeira).
  assert.equal(m({ composicao: compNova, podeComposicao: false }).composicao, false);
  // Sem base (1ª passada logo depois de carregar): não grava a composição.
  assert.equal(m({ baseComposicao: null, composicao: compNova }).composicao, false);
});

function dbFalso({ falharInsertNo = null, erroLeitura = false } = {}) {
  let id = 100;
  const tabelas = {
    produto_ingredientes: [{ id: 1, produto_id: 5, materia_prima_id: 7, quantidade_utilizada: 80 }],
    produto_preparos: [{ id: 2, produto_id: 5, preparo_id: 3, quantidade_utilizada: 200 }],
    produto_embalagens: [{ id: 3, produto_id: 5, embalagem_id: 9, quantidade_utilizada: 1 }],
  };
  let inserts = 0;
  const log = [];
  return {
    tabelas, log,
    async getAllAsync(sql, [pid]) {
      const t = sql.match(/FROM (\w+)/)[1];
      if (erroLeitura && t === 'produto_preparos') return markErrorResult([], 'falhou');
      return tabelas[t].filter((r) => r.produto_id === pid).map((r) => ({ id: r.id }));
    },
    async runAsync(sql, params) {
      log.push(sql.split(' ').slice(0, 3).join(' '));
      if (sql.startsWith('INSERT')) {
        inserts += 1;
        if (falharInsertNo === inserts) throw new Error('rede');
        const [, t, col] = sql.match(/INSERT INTO (\w+) \(produto_id, (\w+),/);
        const novo = { id: ++id, produto_id: params[0], [col]: params[1], quantidade_utilizada: params[2] };
        tabelas[t].push(novo);
        return { lastInsertRowId: novo.id };
      }
      const [, t] = sql.match(/DELETE FROM (\w+)/);
      tabelas[t] = tabelas[t].filter((r) => r.id !== params[0]);
      return {};
    },
  };
}

test('#1 regravar a composição: insere as novas e só depois apaga as antigas', async () => {
  const db = dbFalso();
  await regravarComposicaoProduto(db, 5, { ...COMP, ingredientes: [{ materia_prima_id: 7, quantidade_utilizada: 801 }] });
  assert.deepEqual(db.tabelas.produto_ingredientes.map((r) => r.quantidade_utilizada), [801]);
  assert.equal(db.tabelas.produto_preparos.length, 1);
  assert.equal(db.tabelas.produto_embalagens.length, 1);
  const primeiroDelete = db.log.findIndex((l) => l.startsWith('DELETE'));
  const ultimoInsert = db.log.map((l) => l.startsWith('INSERT')).lastIndexOf(true);
  assert.ok(ultimoInsert < primeiroDelete, 'nenhuma antiga sai antes de todas as novas entrarem');
});

test('#1 regravar a composição: INSERT que falha desfaz as novas e mantém as antigas', async () => {
  const db = dbFalso({ falharInsertNo: 2 });
  await assert.rejects(() => regravarComposicaoProduto(db, 5, COMP));
  assert.deepEqual(db.tabelas.produto_ingredientes.map((r) => r.id), [1]);
  assert.deepEqual(db.tabelas.produto_preparos.map((r) => r.id), [2]);
  assert.deepEqual(db.tabelas.produto_embalagens.map((r) => r.id), [3]);
});

test('#1 regravar a composição: leitura com erro lança antes de qualquer INSERT (não duplica)', async () => {
  const db = dbFalso({ erroLeitura: true });
  await assert.rejects(() => regravarComposicaoProduto(db, 5, COMP));
  assert.equal(db.log.length, 0);
});

test('#1 ProdutoForm: a composição entra no autosave e sair antes do debounce grava', () => {
  const t = src('src/screens/ProdutoFormScreen.js');
  assert.match(t, /\}, \[form, loaded, deliveryOn, embalagensDelivery, ingredientes, produtoPreparos, produtoEmbalagens, somenteLeitura(, precoConfirmado)?\]\);/);
  assert.match(t, /await regravarComposicaoProduto\(db, editId, composicao\);/);
  // "Salvar e voltar" usa o mesmo caminho.
  assert.match(t, /await regravarComposicaoProduto\(db, editId, \{ ingredientes, preparos: produtoPreparos, embalagens: produtoEmbalagens \}\);/);
  // beforeRemove na edição: grava o pendente em vez de cancelar o timer.
  const br = t.slice(t.indexOf("navigation.addListener('beforeRemove'"), t.indexOf('// Auto-save: debounce 600ms'));
  // Rodada 21: decide pelo pendente (ref do último toque), não só pelo timer.
  assert.match(br, /if \(saveTimerRef\.current\) \{ clearTimeout\(saveTimerRef\.current\); saveTimerRef\.current = null; \}/);
  assert.match(br, /if \(gravar && autoSaveRef\.current\) autoSaveRef\.current\(\);/);
  assert.match(t, /autoSaveRef\.current = autoSave;/);
  assert.doesNotMatch(t, /setTimeout\(\(\) => setLoaded\(true\), 100\)/, '#2: sem os 100 ms extras');
});

// ---------- #2 / #4: abertura do produto e da embalagem em paralelo ----------

test('#2 abrir o produto: sincronização das receitas base sai junto com as listas', () => {
  const t = src('src/screens/ProdutoFormScreen.js');
  const ini = t.indexOf('async function loadAuxDataImpl');
  const trecho = t.slice(ini, t.indexOf('await Promise.all([', ini));
  assert.match(trecho, /const custosP = Promise\.resolve\(\)\.then\(\(\) => sincronizarCustosPreparos\(db\)\);/);
  assert.match(t, /aplicarCustosPreparos\(db, prepList, custosP\)/);
  assert.match(src('src/services/cascadeRecalc.js'), /await \(custosEmAndamento \|\| sincronizarCustosPreparos\(db\)\)/);
});

test('#4 abrir a embalagem: item e categorias-padrão juntos, sem import dinâmico no meio', () => {
  const t = src('src/screens/EmbalagemFormScreen.js');
  const ini = t.indexOf('async function carregarItem');
  const trecho = t.slice(ini, t.indexOf('const parseNum', ini));
  assert.ok(trecho.indexOf('const padroesP = Promise.all([') < trecho.indexOf("db.getFirstAsync('SELECT * FROM embalagens WHERE id = ?'"));
  assert.doesNotMatch(trecho, /await import\('\.\.\/services\/embalagemPadrao'\)/);
  assert.doesNotMatch(trecho, /setTimeout\(\(\) => setLoaded\(true\), 100\)/);
});

// ---------- #3: "Seu negócio" → abertura ----------

test('#3 a Entrada só espera a assinatura com o acesso desconhecido', () => {
  assert.equal(esperaAssinaturaAoAbrir({ modo: 'legado' }), true);
  assert.equal(esperaAssinaturaAoAbrir(null), true);
  assert.equal(esperaAssinaturaAoAbrir({}), true);
  assert.equal(esperaAssinaturaAoAbrir({ modo: 'teste' }), false);
  assert.equal(esperaAssinaturaAoAbrir({ modo: 'pago' }), false);
  assert.equal(esperaAssinaturaAoAbrir({ modo: 'leitura' }), false);
});

test('#3 carregando da Entrada: esqueleto com o logo (não a tela branca com só o carregando); Seu negócio grava sem reler o perfil', () => {
  const t = src('src/screens/onboarding/EntradaScreen.js');
  const ini = t.indexOf('if (!pronto && !desenhaCedo) {');
  const trecho = t.slice(ini, t.indexOf('if (leitura) {', ini));
  assert.match(trecho, /<Image source=\{LOGO_P\}/);
  assert.match(trecho, /<Skeleton /);
  assert.doesNotMatch(trecho, /<ActivityIndicator/);
  assert.match(t, /const planoP = esperar \? Promise\.race\(\[syncP, new Promise\(\(ok\) => setTimeout\(ok, 4000\)\)\]\) : null;/);
  const p = src('src/screens/PerfilScreen.js');
  assert.match(p, /const existing = perfilIdRef\.current != null \? \{ id: perfilIdRef\.current \} : await firstOrThrow\(db, 'SELECT id FROM perfil LIMIT 1'\);/);
});

// ---------- #5: comemoração já no lugar no 1º quadro ----------

test('#5 conteúdo da comemoração aparece só com a medida cobrindo a janela', () => {
  assert.equal(layoutCobreAJanela(0, 800), false);
  assert.equal(layoutCobreAJanela(undefined, 800), false);
  assert.equal(layoutCobreAJanela(400, 800), false, 'medida do diálogo ainda pequena');
  assert.equal(layoutCobreAJanela(780, 800), true, 'barras do sistema: tolerância');
  assert.equal(layoutCobreAJanela(850, 800), true);
  assert.equal(layoutCobreAJanela(500, 0), true, 'sem a janela: mostra');
  const t = src('src/components/ComemoracaoProduto.js');
  assert.match(t, /<View style=\{styles\.fundo\} onLayout=\{aoMedir\}>/);
  assert.match(t, /opacity: medido \? 1 : 0/);
  assert.match(t, /fundo: \{ flex: 1, backgroundColor: colors\.background \}/);
});

// ---------- #6: ponto do Mais e "Falta completar" da mesma fonte ----------

test('#6 status do Financeiro: último publicado vale para quem monta depois; sai no logout', async () => {
  esquecerStatusFinanceiro();
  assert.equal(ultimoStatusFinanceiro(), null);
  assert.equal(financeiroPendenteAgora(), false);
  publicarStatusFinanceiro(montarStatusFinanceiro({ lucroOk: false, faturamentoOk: false, fixasOk: false, variaveisOk: false }));
  assert.equal(financeiroPendenteAgora(), true, 'conta vazia: pendente desde a 1ª visita ao Mais');
  publicarStatusFinanceiro(montarStatusFinanceiro({ lucroOk: true, faturamentoOk: true, fixasOk: true, variaveisOk: true }));
  assert.equal(financeiroPendenteAgora(), false);
  publicarStatusFinanceiro(montarStatusFinanceiro({ lucroOk: false, faturamentoOk: true, fixasOk: true, variaveisOk: true }));
  await clearLocalAccountData({ clearStatusFinanceiro: esquecerStatusFinanceiro });
  assert.equal(ultimoStatusFinanceiro(), null, 'a próxima conta não herda o status');
  const mais = src('src/screens/MaisScreen.js');
  const nav = src('src/navigation/AppNavigator.js');
  assert.match(mais, /useState\(financeiroPendenteAgora\)/);
  assert.match(nav, /useState\(financeiroPendenteAgora\)/);
});

// ---------- #7: borda de foco no "Nome da conta" ----------

test('#7 "Nome da conta" (Financeiro e Entrada) com borda de foco', () => {
  const f = src('src/screens/FinanceiroConfigScreen.js');
  assert.match(f, /<CampoAdicionar\s+style=\{\[s\.addInput, \{ flex: 1 \}\]\}[\s\S]{0,200}placeholder="Nome da conta"/);
  assert.match(f, /addInputFoco: \{ borderColor: colors\.primary \}/);
  const e = src('src/screens/onboarding/EntradaScreen.js');
  assert.doesNotMatch(e, /<TextInput style=\{s\.outroInput\}/);
  assert.match(e, /<CampoOutro value=\{nova\.nome \|\| ''\}/);
  assert.match(e, /style=\{\[s\.outroInput, foco && s\.campoFoco, style\]\}/);
});

// ---------- #8: tabela da receita com a fonte máxima ----------

test('#8 títulos da tabela numa linha, espaço no total e custo que não encolhe demais', () => {
  const t = src('src/screens/ProdutoFormScreen.js');
  assert.match(t, /export const CABECALHO_UMA_LINHA = \{ numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0\.8, maxFontSizeMultiplier: ESCALA_MAX_QTD \};/);
  assert.match(t, /export const CUSTO_UMA_LINHA = \{ numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0\.85, maxFontSizeMultiplier: ESCALA_MAX_QTD \};/);
  for (const nome of ['Ingrediente', 'Receita base', 'Embalagem']) {
    assert.match(t, new RegExp(`\\{\\.\\.\\.CABECALHO_UMA_LINHA\\}>${nome}</Text>`), nome);
  }
  assert.match(t, /\{\.\.\.CUSTO_UMA_LINHA\}>\{formatCurrency\(custo\)\}<\/Text>/);
  assert.match(t, /justifyContent: 'space-between', alignItems: 'center', gap: 8,/);
  assert.match(t, /tableFooterLabel: \{ flexShrink: 1,/);
});

// ---------- #10: lista do cardápio pergunta antes de descartar ----------

test('#10 voltar da lista do cardápio com itens lidos pergunta antes', () => {
  assert.equal(perguntaAntesDeDescartarCardapio({ etapa: 'lista', itens: [{ id: 1 }] }), true);
  assert.equal(perguntaAntesDeDescartarCardapio({ etapa: 'lista', itens: [] }), false);
  assert.equal(perguntaAntesDeDescartarCardapio({ etapa: 'escolher' }), false);
  assert.equal(perguntaAntesDeDescartarCardapio({ etapa: 'salvos', itens: [{ id: 1 }] }), false, 'já salvos: nada a perder');
  assert.equal(perguntaAntesDeDescartarCardapio(null), false);
  const t = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(t, /if \(!descartarLidosOkRef\.current && perguntaAntesDeDescartarCardapio\(cardapio\)\) \{ setDescartarLidos\(true\); return; \}/);
  assert.match(t, />Descartar os itens lidos\?</);
  // O voltar do Android passa pelo mesmo voltar() da seta.
  assert.match(t, /setSetaN\(\(n\) => n \+ 1\);\s*voltar\(\);/);
});

// ---------- #11: "Massa de lasanha" só nas lasanhas ----------

test('#11 componente de massa específica só conta para o produto que a cita', () => {
  const r = C.normalizarItensCardapio([
    { nome: 'Lasanha à bolonhesa', tipo: 'produto', preco: 45, categoria: 'Massas' },
    { nome: 'Nhoque ao sugo', tipo: 'produto', preco: 38, categoria: 'Massas' },
    { nome: 'Espaguete alho e óleo', tipo: 'produto', preco: 32, categoria: 'Massas' },
    { nome: 'Ravioli de queijo', tipo: 'produto', preco: 40, categoria: 'Massas' },
    { nome: 'Massa de lasanha', tipo: 'base', duvida: 'Você faz a massa de lasanha aqui ou compra pronta?' },
  ]);
  const m = r.find((it) => it.nome === 'Massa de lasanha');
  assert.ok(m);
  assert.deepEqual(m.usadoEm, ['Lasanha à bolonhesa']);
  assert.equal(C.rotuloDaDuvida(m), 'Massa de lasanha · vai em Lasanha à bolonhesa');
});

test('#11 a palavra geral ("massa") continua valendo por qualquer tipo de massa', () => {
  const r = C.normalizarItensCardapio([
    { nome: 'Nhoque ao sugo', tipo: 'produto', preco: 38, categoria: 'Pratos' },
    { nome: 'Espaguete alho e óleo', tipo: 'produto', preco: 32, categoria: 'Pratos' },
    { nome: 'Molho de massa', tipo: 'base', duvida: 'Você faz o molho de massa aqui ou compra pronto?' },
  ]);
  const m = r.find((it) => it.nome === 'Molho de massa');
  assert.ok(m);
  assert.deepEqual([...m.usadoEm].sort(), ['Espaguete alho e óleo', 'Nhoque ao sugo']);
});

test('#11 prompt do ler-cardapio: perguntas sempre com "você", nunca "vocês"', () => {
  const t = src('supabase/functions/ler-cardapio/index.ts');
  assert.match(t, /fale sempre com UMA pessoa, por "você" \(no singular\): nunca "vocês"/);
});

// ---------- #12: Produtos offline com a última lista desta conta ----------

test('#12 cache da lista de Produtos: por conta, só a lista completa, sai no logout', () => {
  const p = { sections: [{ catId: 1, title: 'Doces', data: [{ id: 1, nome: 'Brigadeiro' }] }, { catId: null, title: 'Sem categoria', data: [{ id: 2, nome: 'Bolo' }] }], totalProdutos: 2 };
  const raw = serializarCacheProdutos('u1', p, 1000);
  assert.deepEqual(lerCacheProdutos(raw, 'u1'), p);
  assert.equal(lerCacheProdutos(raw, 'u2'), null, 'outra conta: ignora');
  assert.equal(lerCacheProdutos('{quebrado', 'u1'), null);
  assert.equal(serializarCacheProdutos('u1', { sections: null }), null);
  assert.equal(serializarCacheProdutos(null, p), null);
  assert.equal(podeGuardarCacheProdutos({ busca: '', filtroCategoria: null, total: 2 }), true);
  assert.equal(podeGuardarCacheProdutos({ busca: 'bri', filtroCategoria: null, total: 1 }), false);
  assert.equal(podeGuardarCacheProdutos({ busca: '', filtroCategoria: 3, total: 1 }), false);
  assert.equal(podeGuardarCacheProdutos({ busca: '', filtroCategoria: null, total: 5000 }), false);
  assert.deepEqual(secoesDoCacheProdutos(p, 1).map((s) => s.title), ['Doces']);
  assert.equal(secoesDoCacheProdutos(p, null).length, 2);
  assert.ok(LOCAL_KEYS_CLEARED_ON_SIGNOUT.includes(CHAVE_CACHE_PRODUTOS));
  const t = src('src/screens/ProdutosListScreen.js');
  assert.match(t, /if \(!carregouOkRef\.current\) \{/);
  assert.match(t, /mostrandoCache \? 'Sem conexão agora'/);
});

// ---------- #13: "O que vai no X?" ----------

test('#13 sugestão da receita: preços da conta lidos junto com a IA', () => {
  const t = src('src/services/montarReceitaService.js');
  const ini = t.indexOf('export async function buscarSugestao');
  const trecho = t.slice(ini, t.indexOf('export async function ingredientesParaReceitaBase'));
  assert.match(trecho, /const precosContaP = db \? carregarPrecosConta\(db\)\.catch\(\(\) => new Map\(\)\) : Promise\.resolve\(new Map\(\)\);/);
  assert.doesNotMatch(trecho, /await carregarPrecosConta\(db\)/);
  assert.ok(trecho.indexOf('const precosContaP') < trecho.indexOf('await pedirReceitaIA('));
});
