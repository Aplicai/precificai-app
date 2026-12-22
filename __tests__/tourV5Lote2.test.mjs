/**
 * Testes — tour v5 (Android 360 dp), lote 2: barra de ações em massa,
 * modal "Nova categoria", cartão do combo, Home desatualizada depois do
 * Financeiro, "Criar senha" para quem entrou sem senha, Perfil carregando,
 * chips da Meta de faturamento e jargão do Sugerir preço / Simulador.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';

import { dividirAcoesBulk } from '../src/utils/bulkBarLayout.js';
import {
  avisarEscrita, assinarEscritas, versaoEscritas, podeReaproveitarLeitura, tabelaDaEscrita,
} from '../src/database/frescorLeitura.js';
import { homeRecarregaAoMudar, TABELAS_QUE_MUDAM_A_HOME, resumoDesatualizado } from '../src/utils/recargaHome.js';
import { metodoLoginDaSessao, pedeSenhaAtual } from '../src/utils/contaProvedor.js';
import { estadoFormPerfil } from '../src/utils/perfilCarga.js';
import { formatReaisCompacto } from '../src/utils/valorCompacto.js';
import { suggestPrice, mostrarBotaoPsicologico } from '../src/services/aiPricing.js';

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

// ── 1. Barra de ações em massa (prints 164, 165, 206) ───────────────────────
test('bulk bar: no celular (360 dp) as ações quebram em linhas que cabem', () => {
  // Ingredientes com 1 selecionado: Visualizar, Mover, Duplicar, Favoritar, Reajustar
  const linhas = dividirAcoesBulk(5, { largura: 360 });
  assert.equal(linhas.reduce((a, l) => a + l, 0), 5, 'nenhuma ação some');
  assert.ok(linhas.every((n) => n <= 3), `no máximo 3 por linha em 360 dp: ${linhas}`);
  assert.deepEqual(dividirAcoesBulk(6, { largura: 360 }), [3, 3]);
  assert.deepEqual(dividirAcoesBulk(4, { largura: 360 }), [2, 2]);
  assert.deepEqual(dividirAcoesBulk(3, { largura: 360 }), [3]);
  assert.deepEqual(dividirAcoesBulk(0, { largura: 360 }), []);
});

test('bulk bar: tela larga mantém uma linha só', () => {
  assert.deepEqual(dividirAcoesBulk(6, { largura: 1024 }), [6]);
});

test('bulk bar: o componente usa as linhas no celular (sem estourar a largura)', () => {
  const c = src('components/BulkActionBar.js');
  assert.match(c, /dividirAcoesBulk/);
});

// ── 2. Modal "Nova categoria" (prints 151, 152, 134) ────────────────────────
test('Nova categoria: o texto digitado some ao fechar o modal (4 listas)', () => {
  for (const f of ['MateriasPrimasScreen', 'PreparosScreen', 'ProdutosListScreen', 'EmbalagensScreen']) {
    const c = src(`screens/${f}.js`);
    assert.match(c, /if \(!modalVisible\) setNovaCategoria\(''\)/, `${f}: limpa ao fechar`);
  }
});

test('Receita base: o modal se chama "Categoria" (não "Subcategoria")', () => {
  const c = src('screens/PreparoFormScreen.js');
  assert.doesNotMatch(c, />Subcategoria</);
  assert.doesNotMatch(c, />Nova Subcategoria</);
  assert.doesNotMatch(c, /Criar nova subcategoria/);
});

// ── 3. Combos: lixeira abria a edição (print 265) ───────────────────────────
test('Combos: aviso de sucesso não empurra a lista (toast flutuante, sem faixa no meio)', () => {
  const c = src('screens/DeliveryCombosScreen.js');
  assert.doesNotMatch(c, /\{saveSuccessMsg && \(/, 'sem faixa de sucesso na lista');
  assert.match(c, /showToast\(/);
});

// ── 4. Home desatualizada depois do Financeiro (prints 239, 312) ────────────
test('escritas: versão por tabela sobe só DEPOIS da gravação e avisa quem assina', () => {
  const ouvidos = [];
  const sair = assinarEscritas((t) => ouvidos.push(t));
  const v0 = versaoEscritas(['despesas_variaveis']);
  avisarEscrita('despesas_variaveis');
  avisarEscrita('produtos');
  sair();
  avisarEscrita('despesas_variaveis');
  assert.deepEqual(ouvidos, ['despesas_variaveis', 'produtos']);
  assert.equal(versaoEscritas(['despesas_variaveis']), v0 + 2);
  assert.ok(versaoEscritas(['configuracao', 'despesas_variaveis']) >= v0 + 2);
});

test('escritas: tabela do SQL de gravação', () => {
  assert.equal(tabelaDaEscrita('UPDATE configuracao SET lucro_desejado = ? WHERE id > 0'), 'configuracao');
  assert.equal(tabelaDaEscrita('INSERT INTO despesas_fixas (descricao, valor) VALUES (?, ?)'), 'despesas_fixas');
  assert.equal(tabelaDaEscrita('INSERT OR REPLACE INTO faturamento_mensal (mes) VALUES (?)'), 'faturamento_mensal');
  assert.equal(tabelaDaEscrita('DELETE FROM despesas_variaveis WHERE id = ?'), 'despesas_variaveis');
  assert.equal(tabelaDaEscrita('SELECT 1'), null);
});

test('leitura em voo que começou antes de uma gravação não é reaproveitada', () => {
  assert.equal(podeReaproveitarLeitura({ version: 3 }, 3), true);
  assert.equal(podeReaproveitarLeitura({ version: 2 }, 3), false);
  assert.equal(podeReaproveitarLeitura(null, 3), false);
});

test('Home relê com mudança no Financeiro (custos, taxas, faturamento, lucro)', () => {
  for (const t of ['configuracao', 'despesas_fixas', 'despesas_variaveis', 'faturamento_mensal']) {
    assert.ok(TABELAS_QUE_MUDAM_A_HOME.includes(t), t);
    assert.equal(homeRecarregaAoMudar(t, { focada: true }), true, t);
    assert.equal(homeRecarregaAoMudar(t, { focada: false }), false, t);
  }
});

test('cartão "Seu negócio no mês": números velhos aparecem como "atualizando"', () => {
  assert.equal(resumoDesatualizado({ versaoAtual: 5, versaoAplicada: 5, veioDoCache: false }), false);
  assert.equal(resumoDesatualizado({ versaoAtual: 6, versaoAplicada: 5, veioDoCache: false }), true);
  // Última Home guardada no aparelho: vale até a carga nova chegar.
  assert.equal(resumoDesatualizado({ versaoAtual: 0, versaoAplicada: 0, veioDoCache: true }), true);
});

test('banco: avisa a gravação concluída e não reaproveita leitura velha', () => {
  const c = src('database/supabaseDb.js');
  assert.match(c, /avisarEscrita\(/);
  assert.match(c, /podeReaproveitarLeitura\(/);
});

// ── 5. "Alterar senha" para quem entrou sem senha (print 296) ───────────────
function jwt(payload) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${b64({ alg: 'HS256' })}.${b64(payload)}.assinatura`;
}

test('método do login da sessão (amr do token): o mais recente vale', () => {
  assert.equal(metodoLoginDaSessao(jwt({ amr: [{ method: 'password', timestamp: 10 }] })), 'password');
  assert.equal(metodoLoginDaSessao(jwt({ amr: [{ method: 'otp', timestamp: 10 }] })), 'otp');
  assert.equal(metodoLoginDaSessao(jwt({ amr: [{ method: 'password', timestamp: 5 }, { method: 'magiclink', timestamp: 9 }] })), 'magiclink');
  assert.equal(metodoLoginDaSessao(jwt({})), null);
  assert.equal(metodoLoginDaSessao('lixo'), null);
  assert.equal(metodoLoginDaSessao(null), null);
});

test('pede "Senha atual" só quando a sessão entrou com senha', () => {
  const email = { identities: [{ provider: 'email' }] };
  const google = { identities: [{ provider: 'google' }] };
  assert.equal(pedeSenhaAtual(email, jwt({ amr: [{ method: 'password', timestamp: 1 }] })), true);
  // Link mágico: identidade "email", mas a pessoa nunca criou senha.
  assert.equal(pedeSenhaAtual(email, jwt({ amr: [{ method: 'otp', timestamp: 1 }] })), false);
  assert.equal(pedeSenhaAtual(email, jwt({ amr: [{ method: 'magiclink', timestamp: 1 }] })), false);
  assert.equal(pedeSenhaAtual(google, jwt({ amr: [{ method: 'oauth', timestamp: 1 }] })), false);
  // Sem o token: cai na regra antiga (identidade e-mail = tem senha).
  assert.equal(pedeSenhaAtual(email, null), true);
  assert.equal(pedeSenhaAtual(google, null), false);
});

// ── 6. Perfil aberto pelo avatar (prints 310, 311) ──────────────────────────
test('Perfil: campos só aparecem (e salvam) depois de carregar', () => {
  assert.equal(estadoFormPerfil({ loaded: false, loadError: null }), 'carregando');
  assert.equal(estadoFormPerfil({ loaded: false, loadError: 'Sem conexão' }), 'erro');
  assert.equal(estadoFormPerfil({ loaded: true, loadError: null }), 'pronto');
});

// ── 7. Meta de faturamento: chips em uma linha (print 194) ──────────────────
test('valores compactos para os chips da meta', () => {
  assert.equal(formatReaisCompacto(3000), 'R$ 3 mil');
  assert.equal(formatReaisCompacto(10000), 'R$ 10 mil');
  assert.equal(formatReaisCompacto(1500), 'R$ 1,5 mil');
  assert.equal(formatReaisCompacto(800), 'R$ 800');
  assert.equal(formatReaisCompacto(1200000), 'R$ 1,2 mi');
  assert.equal(formatReaisCompacto(0), 'R$ 0');
});

test('Simulador: chips usam o valor compacto e o "Personalizado" sem corte', () => {
  const c = src('screens/SimuladorScreen.js');
  assert.match(c, /formatReaisCompacto\(v\)/);
  assert.match(c, /customInput: \{[^}]*paddingVertical: 0/);
});

// ── 8. Jargão e botão "psicológico" repetido (prints 190, 193) ──────────────
test('Sugerir preço: explicação sem "CMV" nem "despesas variáveis"', async () => {
  const r = await suggestPrice({
    produto_nome: 'Brigadeiro', cmv: 0.48, preco_atual: 0.5,
    despesas_fixas_pct: 0.46, despesas_variaveis_pct: 0.127, margem_alvo: 0.15, margem_seguranca: 0.082,
  });
  assert.ok(r.racional, 'tem explicação');
  assert.doesNotMatch(r.racional, /CMV/);
  assert.doesNotMatch(r.racional, /despesas variáveis|despesas fixas|margem alvo/i);
  assert.match(r.racional, /perdas/);
});

test('"Usar psicológico" só quando difere do sugerido', () => {
  assert.equal(mostrarBotaoPsicologico({ preco_sugerido: 1.99, preco_psicologico: 1.99 }), false);
  assert.equal(mostrarBotaoPsicologico({ preco_sugerido: 2.05, preco_psicologico: 1.99 }), true);
  assert.equal(mostrarBotaoPsicologico({ preco_sugerido: 2.05, preco_psicologico: 0 }), false);
  assert.equal(mostrarBotaoPsicologico(null), false);
});

test('Sugerir preço e Simulador: sem jargão na tela', () => {
  const modal = src('components/SuggestPriceModal.js');
  assert.doesNotMatch(modal, />Despesas variáveis</);
  assert.doesNotMatch(modal, />Despesas fixas</);
  assert.doesNotMatch(modal, /despesas variáveis \+ fixas/);
  const sim = src('screens/SimuladorScreen.js');
  assert.doesNotMatch(sim, /CMV: \{/);
  assert.doesNotMatch(sim, /Custos variáveis \(/);
  assert.doesNotMatch(sim, /\(CMV \{/);
});
