/**
 * Tour 15 (rodada 16): regras puras dos consertos + guardas de texto.
 * Roda via `npm test` (node --test).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { saudacaoPorHora } from '../src/utils/saudacao.js';
import { mensagemSemConexao, MSG_SEM_CONEXAO, MSG_SEM_CONEXAO_SEM_DADOS } from '../src/utils/cargaSegura.js';
import { resultadoConferenciaEntrada } from '../src/utils/perfilSetup.js';
import { contagemPrecosLeitura, leituraComPoucosPrecos, melhorLeitura } from '../src/utils/cardapio.js';
import { converterUsosDoInsumo } from '../src/utils/conversaoUnidadeUso.js';
import { salvarEntrada, lerEstadoFinanceiro, estadoDoFinanceiro } from '../src/services/onboardingV2Service.js';
import { valoresPadrao } from '../src/utils/onboardingV2.js';

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// ---------- #6: saudação pela hora ----------

test('saudacaoPorHora: madrugada é Boa noite; 5h–11h59 Bom dia; 12h–17h59 Boa tarde', () => {
  assert.equal(saudacaoPorHora(2), 'Boa noite'); // o "Bom dia!" das 2h39
  assert.equal(saudacaoPorHora(0), 'Boa noite');
  assert.equal(saudacaoPorHora(4), 'Boa noite');
  assert.equal(saudacaoPorHora(5), 'Bom dia');
  assert.equal(saudacaoPorHora(11), 'Bom dia');
  assert.equal(saudacaoPorHora(12), 'Boa tarde');
  assert.equal(saudacaoPorHora(17), 'Boa tarde');
  assert.equal(saudacaoPorHora(18), 'Boa noite');
  assert.equal(saudacaoPorHora(23), 'Boa noite');
  assert.equal(saudacaoPorHora(NaN), 'Olá');
  assert.match(src('src/screens/HomeScreen.js'), /saudacaoPorHora\(new Date\(\)\.getHours\(\)\)/);
});

// ---------- #1: offline nunca é "onboarding feito" ----------

test('resultadoConferenciaEntrada: leitura com erro não conta como conferida', () => {
  assert.deepEqual(resultadoConferenciaEntrada(null), { conferida: false, rota: false });
  assert.deepEqual(resultadoConferenciaEntrada(undefined), { conferida: false, rota: false });
  assert.deepEqual(resultadoConferenciaEntrada('ProfileSetup'), { conferida: true, rota: 'ProfileSetup' });
  assert.deepEqual(resultadoConferenciaEntrada('Entrada'), { conferida: true, rota: 'Entrada' });
  assert.deepEqual(resultadoConferenciaEntrada('MainTabs'), { conferida: true, rota: false });
});

test('initialRoute: perfil com erro é desconhecido; a Home confere de novo depois de uma carga boa', () => {
  const ir = src('src/utils/initialRoute.js');
  assert.match(ir, /\[fixas, vars, fat, comPreco, perfil\]\.some\(\(r\) => isDbErrorResult\(r\)\)\) return null/);
  assert.doesNotMatch(ir, /isDbErrorResult\(perfil\) \? true/);
  assert.match(ir, /resultadoConferenciaEntrada\(r\)/);
  const home = src('src/screens/HomeScreen.js');
  // Depois de setCarregouOk(true) da carga boa, a conferência roda de novo.
  assert.match(home, /setCarregouOk\(true\);\s*setEscolheuPainel\(painelEscolhido\);[\s\S]{0,200}conferirEntrada\(\);/);
  // Sem conexão, tenta de novo sozinha (intervalo, voltar ao app, "online").
  assert.match(home, /setInterval\(tentar, PRAZO_NOVA_TENTATIVA_MS\)/);
  assert.match(home, /addEventListener\('online', tentar\)/);
});

test('mensagemSemConexao: sem dados na tela não diz "Seus dados estão salvos"', () => {
  assert.equal(mensagemSemConexao({ temDados: true }), MSG_SEM_CONEXAO);
  assert.equal(mensagemSemConexao({ temDados: false }), MSG_SEM_CONEXAO_SEM_DADOS);
  assert.doesNotMatch(MSG_SEM_CONEXAO_SEM_DADOS, /salvos/);
  assert.match(MSG_SEM_CONEXAO_SEM_DADOS, /Assim que voltar, seus dados aparecem aqui/);
  assert.match(src('src/screens/HomeScreen.js'), /mensagemSemConexao\(\{ temDados: carregouOk \}\)/);
});

// ---------- #2b: troca g→kg grava em paralelo ----------

test('converterUsosDoInsumo: leituras e gravações vão juntas (não uma atrás da outra)', async () => {
  const state = {
    produto_ingredientes: [{ id: 1, produto_id: 10, materia_prima_id: 7, quantidade_utilizada: 395 }, { id: 2, produto_id: 11, materia_prima_id: 7, quantidade_utilizada: 100 }],
    preparo_ingredientes: [{ id: 3, preparo_id: 20, materia_prima_id: 7, quantidade_utilizada: 250 }],
    delivery_produto_itens: [],
    delivery_combo_itens: [],
  };
  let emVoo = 0; let maxLeitura = 0; let maxEscrita = 0;
  const espera = () => new Promise((r) => setTimeout(r, 5));
  const db = {
    async getAllAsync(sql, params) {
      emVoo++; maxLeitura = Math.max(maxLeitura, emVoo);
      await espera(); emVoo--;
      const t = sql.match(/FROM (\w+)/)[1];
      return state[t].filter((r) => (r.materia_prima_id ?? r.item_id) === params[0]);
    },
    async runAsync(sql, params) {
      emVoo++; maxEscrita = Math.max(maxEscrita, emVoo);
      await espera(); emVoo--;
      const [, t, col] = sql.match(/^UPDATE (\w+) SET (\w+) = \? WHERE id = \?$/);
      const row = state[t].find((r) => r.id === params[1]);
      row[col] = params[0];
      return { changes: 1 };
    },
  };
  const r = await converterUsosDoInsumo(db, 7, 0.001);
  assert.equal(maxLeitura, 4);
  assert.equal(maxEscrita, 3);
  assert.equal(r.linhas, 3);
  assert.equal(state.produto_ingredientes[0].quantidade_utilizada, 0.395);
  assert.equal(state.preparo_ingredientes[0].quantidade_utilizada, 0.25);
  await r.reverter();
  assert.equal(state.produto_ingredientes[0].quantidade_utilizada, 395);
  assert.equal(state.preparo_ingredientes[0].quantidade_utilizada, 250);
});

// ---------- #2a: resultado da Entrada sem reler o Financeiro ----------

function bancoFalso() {
  const t = {};
  let id = 100;
  const tab = (n) => (t[n] = t[n] || []);
  const valor = (tok, params) => (tok === '?' ? params.shift() : Number(tok));
  return {
    t,
    async getAllAsync(sql) {
      const m = sql.match(/FROM\s+(\w+)/i);
      let rows = tab(m[1]).map((r) => ({ ...r }));
      const lim = sql.match(/LIMIT\s+(\d+)/i);
      if (lim) rows = rows.slice(0, Number(lim[1]));
      return rows;
    },
    async getFirstAsync(sql) { return (await this.getAllAsync(sql))[0] || null; },
    async runAsync(sql, args = []) {
      const params = [...args];
      const s = sql.replace(/\s+/g, ' ').trim();
      let m = s.match(/^INSERT INTO (\w+) \(([^)]+)\) VALUES (.+)$/i);
      if (m) {
        const cols = m[2].split(',').map((c) => c.trim());
        const grupos = m[3].match(/\(([^)]+)\)/g);
        let ultimo = null;
        for (const g of grupos) {
          const vals = g.slice(1, -1).split(',').map((v) => valor(v.trim(), params));
          const row = { id: ++id };
          cols.forEach((c, i) => { row[c] = vals[i]; });
          tab(m[1]).push(row);
          ultimo = row.id;
        }
        return { lastInsertRowId: ultimo, changes: grupos.length };
      }
      m = s.match(/^UPDATE (\w+) SET (.+) WHERE id = \?$/i);
      if (m) {
        const sets = m[2].split(',').map((x) => x.split('=')[0].trim());
        const vals = sets.map(() => params.shift());
        const alvo = params.shift();
        const row = tab(m[1]).find((r) => r.id === alvo);
        if (row) sets.forEach((c, i) => { row[c] = vals[i]; });
        return { changes: row ? 1 : 0 };
      }
      throw new Error(`SQL não suportado: ${s}`);
    },
  };
}

function estadoBase(extra = {}) {
  const v = valoresPadrao('confeitaria');
  return {
    pedido: 'brigadeiro de 25 g', nicho: 'confeitaria', produto: 'Brigadeiro',
    receita: {
      rende: 25,
      ingredientes: [
        { nome: 'Leite condensado', quantidade: 395, unidade: 'g', precoCompra: 7.5, qtdCompra: 395, unidadeCompra: 'g', fonte: 'mercado' },
        { nome: 'Chocolate em pó 50%', quantidade: 40, unidade: 'g', precoCompra: 10, qtdCompra: 200, unidadeCompra: 'g', fonte: 'mercado' },
      ],
      embalagem: { nome: 'Forminha nº 5', preco: 0.05, quantidade: 1 },
    },
    salario: 2000, contas: { ...v.contas }, mei: true, das: v.das,
    faturamento: 6000, taxaCartao: 0.035, impostoPerc: 0, perdas: 0.05, lucro: 0.15,
    ...extra,
  };
}

test('salvarEntrada: o Financeiro gravado volta junto e dá o mesmo estado que reler as tabelas', async () => {
  const db = bancoFalso();
  const r = await salvarEntrada(db, estadoBase(), { financeiroJaFeito: false });
  assert.ok(r.financeiro, 'Financeiro completo: volta o plano final');
  assert.deepEqual(estadoDoFinanceiro(r.financeiro), await lerEstadoFinanceiro(db));
});

test('salvarEntrada: Financeiro incompleto (garantirFinanceiro cria linha) não devolve o plano', async () => {
  const db = bancoFalso();
  const r = await salvarEntrada(db, estadoBase({ taxaCartao: 0 }), {});
  assert.equal(r.financeiro, null);
  assert.match(src('src/screens/onboarding/EntradaScreen.js'), /res\?\.financeiro \? Promise\.resolve\(\)\.then\(\(\) => estadoDoFinanceiro\(res\.financeiro\)\) : lerEstadoFinanceiro\(db\)/);
});

// ---------- #7: 2ª leitura do cardápio com poucos preços ----------

const prod = (nome, preco) => ({ nome, tipo: 'produto', preco });

test('contagemPrecosLeitura: só produtos vendidos contam (componentes vêm sem preço)', () => {
  const itens = [prod('A', 10), prod('B', null), { nome: 'Pão', tipo: 'base', preco: null }, { nome: 'Queijo', tipo: 'ingrediente' }];
  assert.deepEqual(contagemPrecosLeitura(itens), { produtos: 2, comPreco: 1 });
  assert.deepEqual(contagemPrecosLeitura(null), { produtos: 0, comPreco: 0 });
});

test('leituraComPoucosPrecos: menos da metade dos produtos com preço (5+) pede outra leitura', () => {
  const quatroDeDez = [...Array(4)].map((_, i) => prod(`P${i}`, 10)).concat([...Array(6)].map((_, i) => prod(`S${i}`, null)));
  assert.equal(leituraComPoucosPrecos(quatroDeDez), true); // o caso do tour: 4 preços
  const zero = [...Array(6)].map((_, i) => prod(`S${i}`, null));
  assert.equal(leituraComPoucosPrecos(zero), true); // o caso antigo (nenhum preço) continua
  const metade = [...Array(5)].map((_, i) => prod(`P${i}`, 10)).concat([...Array(5)].map((_, i) => prod(`S${i}`, null)));
  assert.equal(leituraComPoucosPrecos(metade), false);
  assert.equal(leituraComPoucosPrecos([prod('A', null), prod('B', null), prod('C', null)]), false); // cardápio pequeno
  // Componentes sem preço não derrubam a razão.
  const comComponentes = [...Array(6)].map((_, i) => prod(`P${i}`, 10)).concat([...Array(8)].map((_, i) => ({ nome: `C${i}`, tipo: 'base' })));
  assert.equal(leituraComPoucosPrecos(comComponentes), false);
});

test('melhorLeitura: fica a com mais preços; empate, a com mais itens; empate de novo, a guardada', () => {
  const a = { itens: [prod('A', 10), prod('B', null)], nicho: 'x' };
  const b = { itens: [prod('A', 10), prod('B', 12)], nicho: 'y' };
  assert.equal(melhorLeitura(a, b), b);
  assert.equal(melhorLeitura(b, a), b);
  const c = { itens: [prod('A', 10), prod('B', null), prod('C', null)], nicho: 'z' };
  assert.equal(melhorLeitura(a, c), c);
  assert.equal(melhorLeitura(a, { itens: [prod('Z', 9), prod('Y', null)] }), a);
  assert.equal(melhorLeitura(null, a), a);
  assert.equal(melhorLeitura(a, null), a);
});

test('ler-cardapio: o servidor usa a mesma regra (razão de preços dos produtos)', () => {
  const ts = src('supabase/functions/ler-cardapio/index.ts');
  assert.match(ts, /const LEITURA_RAZAO_MIN_PRECOS = 0\.5;/);
  assert.match(ts, /const LEITURA_MIN_PRODUTOS = 5;/);
  assert.match(ts, /comPreco \/ produtos < LEITURA_RAZAO_MIN_PRECOS/);
  assert.match(ts, /melhorLeitura\(semPrecoGuardado, \{ itens, nicho \}\)/);
  assert.match(ts, /t !== 'base' && t !== 'ingrediente'/);
});

// ---------- guardas de texto e de layout ----------

test('textos: crase, Financeiro e Atualizar preços sem mensagem repetida', () => {
  const entrada = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(entrada, /'Responda à pergunta acima'/);
  assert.match(entrada, /`Responda às \$\{perguntas\.length\} perguntas acima`/);
  const fin = src('src/screens/FinanceiroConfigScreen.js');
  assert.doesNotMatch(fin, /Ingredientes \(no máximo\)/);
  assert.match(fin, /\{ label: 'Ingredientes', value: custoMaxPerc/);
  assert.match(fin, /\{ label: 'Contas do mês e seu salário', value: despFixasPerc/);
  const ap = src('src/screens/AtualizarPrecosScreen.js');
  // Tour v6 (324): com a lista guardada quem avisa é a Precí (sem a faixa vermelha).
  assert.match(ap, /\{loadError && !\(items\.length === 0 && !loading\) && !\(items\.length > 0 && !busca\.trim\(\)\) \? \(/);
  const tp = src('src/screens/TabelaPrecosScreen.js');
  // Rodada 17: o "Copiado" saiu do toast e foi para o botão (ver rodada17.test.mjs).
  assert.match(tp, /export const COPIADO_MS = 1500;/);
});

test('Entrada: comemoração sem fade separado; ‹ com "Outro valor" volta a tela; faixa guardada ao sair', () => {
  const entrada = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(entrada, /const PASSOS_COMEMORACAO = \['receitaPronta', 'resultado'\];/);
  assert.match(entrada, /PASSOS_COMEMORACAO\.includes\(passo\) \? tela\.corpo : <Entra>\{tela\.corpo\}<\/Entra>/);
  assert.match(entrada, /const comOutro = !!edit && edit\.outro !== undefined;/);
  assert.match(entrada, /outroGuardadoRef\.current\[passo\] = edit;/);
  assert.match(entrada, /setEdit\(outroGuardado\);/);
  assert.match(entrada, /if \(origem && origem === passo\) \{/);
  assert.match(entrada, /focusable=\{Platform\.OS !== 'android'\}/);
});

test('Produto: campos de quantidade soltam o arraste para a página no Android', () => {
  const cn = src('src/components/CampoNumero.js');
  assert.match(cn, /export const PROPS_ARRASTE_ROLA_PAGINA = Platform\.OS === 'android'/);
  const pf = src('src/screens/ProdutoFormScreen.js');
  assert.equal((pf.match(/\{\.\.\.PROPS_ARRASTE_ROLA_PAGINA\}/g) || []).length, 3);
});
