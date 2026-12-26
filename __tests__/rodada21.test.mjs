/**
 * Tour 20 (rodada 21): regras puras dos consertos + guardas de texto.
 * Roda via `npm test` (node --test).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { comCampo, decidirGravacaoNaSaida } from '../src/utils/ultimoDigitado.js';
import { linkCriaSessaoNoApp, mostrarSessaoDoEvento, dadoEhDaContaAtual, comPrazo } from '../src/utils/linkInicial.js';
import {
  startAuthLinkProcessing, registrarLinkInicialNativo, authLinkPendente, authLinkReady, __resetAuthLinkHandler,
} from '../src/services/authLinkHandler.js';
import { perguntaPrecoAltoInsumo } from '../src/utils/insumoFormHelpers.js';
import { precoParaExemplo, exemploPrecoPago } from '../src/screens/onboarding/entradaHelpers.js';
import { releJornadaAoReconectar } from '../src/utils/recargaHome.js';
import { linhasDoNome, propsNomeIngrediente, NOME_DUAS_LINHAS } from '../src/utils/qtdSemQuebra.js';
import {
  CHAVE_CACHE_PRECOS, CHAVE_CACHE_FINANCEIRO, serializarCachePrecos, listaDoCachePrecos,
  serializarCacheFinanceiro, lerCacheFinanceiro, MAX_ITENS_CACHE_ABA,
} from '../src/utils/cacheTelas.js';
import { LOCAL_KEYS_CLEARED_ON_SIGNOUT } from '../src/utils/logoutCleanup.js';

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// ---------- #1: o último toque vale na saída ----------

test('#1 comCampo: o último texto digitado vale (3,2 → 3,27)', () => {
  let f = { nome: 'Bolo', preco_venda: '3,2' };
  f = comCampo(f, 'preco_venda', '3,27');
  assert.equal(f.preco_venda, '3,27');
  assert.equal(f.nome, 'Bolo');
  // vários toques seguidos antes de um render: o mais novo fica
  const g = comCampo(comCampo(comCampo(f, 'preco_venda', '3'), 'preco_venda', '3,'), 'preco_venda', '3,5');
  assert.equal(g.preco_venda, '3,5');
  const original = { preco_venda: '1' };
  comCampo(original, 'preco_venda', '2');
  assert.equal(original.preco_venda, '1', 'não muda o objeto anterior');
});

test('#1 saída grava pelo pendente mesmo sem timer agendado (efeito do último toque ainda não rodou)', () => {
  assert.deepEqual(decidirGravacaoNaSaida({ pendentes: { registro: true, composicao: false }, timerAgendado: false }), { gravar: true, avisar: true });
  assert.deepEqual(decidirGravacaoNaSaida({ pendentes: { registro: false, composicao: false }, timerAgendado: false }), { gravar: false, avisar: false });
  assert.deepEqual(decidirGravacaoNaSaida({ pendentes: { registro: false, composicao: false }, emVoo: true }), { gravar: false, avisar: true });
  assert.equal(decidirGravacaoNaSaida({ pendentes: null }).gravar, true, 'sem comparar: grava por segurança');
  assert.equal(decidirGravacaoNaSaida({ pendentes: { registro: false }, timerAgendado: true }).gravar, true);
});

test('#1 ProdutoForm: campos escrevem no ref na hora, saída decide pelo ref e o preço gravado avisa a Home', () => {
  const t = src('src/screens/ProdutoFormScreen.js');
  assert.match(t, /function mudarCampo\(campo, v\) \{\n\s+formRef\.current = comCampo\(formRef\.current, campo, v\);/);
  // 26/12: a digitação passa pela trava de R$ (aceitarDigitacaoDinheiro) antes do ref.
  assert.match(t, /aceitarDigitacaoDinheiro\(formRef\.current\?\.preco_venda, texto\); mudarCampo\('preco_venda', v\);/);
  assert.ok(!/setForm\(p => \(\{ \.\.\.p, preco_venda: v \}\)\)/.test(t), 'preço não usa mais só o setState');
  assert.match(t, /decidirGravacaoNaSaida\(\{\n\s+pendentes, timerAgendado, emVoo: ocupadoSalvamento\(`produto:\$\{editId\}`\),/);
  const iUpdate = t.indexOf('embalagem_delivery_id=?, embalagem_delivery_quantidade=?, embalagens_delivery=? WHERE id=?`,\n        params');
  assert.ok(iUpdate > 0);
  const depois = t.slice(iUpdate, iUpdate + 900);
  assert.match(depois, /notifyDataChanged\('produtos'\)/);
});

// ---------- #2: link mágico a frio não mostra a conta anterior ----------

test('#2 só o magic link por token_hash segura a sessão guardada', () => {
  assert.equal(linkCriaSessaoNoApp('precificai://auth?token_hash=abc&type=magiclink'), true);
  assert.equal(linkCriaSessaoNoApp('precificai://auth?token_hash=abc&type=recovery'), false);
  assert.equal(linkCriaSessaoNoApp('precificai://home'), false);
  assert.equal(linkCriaSessaoNoApp(null), false);
  assert.equal(linkCriaSessaoNoApp(''), false);
});

test('#2 evento de sessão com link pendente não aparece; sem link, aparece', () => {
  assert.equal(mostrarSessaoDoEvento({ linkPendente: true }), false);
  assert.equal(mostrarSessaoDoEvento({ linkPendente: false }), true);
  assert.equal(mostrarSessaoDoEvento(), true);
});

test('#2 cache/nome só da conta confirmada', () => {
  assert.equal(dadoEhDaContaAtual('a', 'a'), true);
  assert.equal(dadoEhDaContaAtual('a', 'b'), false);
  assert.equal(dadoEhDaContaAtual(null, 'b'), false);
  assert.equal(dadoEhDaContaAtual('a', null), false);
});

test('#2 comPrazo resolve com o valor ou null no prazo (nunca rejeita)', async () => {
  assert.equal(await comPrazo(Promise.resolve(7), 1000), 7);
  assert.equal(await comPrazo(Promise.reject(new Error('x')), 1000), null);
  assert.equal(await comPrazo(new Promise(() => {}), 5), null);
});

test('#2 link nativo registrado: pendente até terminar e authLinkReady espera por ele', async () => {
  __resetAuthLinkHandler();
  let soltar;
  const p = new Promise((r) => { soltar = r; });
  registrarLinkInicialNativo(p);
  assert.equal(authLinkPendente(), true);
  let pronto = false;
  const espera = authLinkReady().then(() => { pronto = true; });
  await Promise.resolve();
  assert.equal(pronto, false);
  soltar({ ok: true });
  await espera;
  assert.equal(pronto, true);
  assert.equal(authLinkPendente(), false);
  __resetAuthLinkHandler();
  assert.equal(authLinkPendente(), false);
  // sem link nenhum: nada pendente
  startAuthLinkProcessing(null, null, null);
  assert.equal(authLinkPendente(), false);
  __resetAuthLinkHandler();
});

test('#2 AuthContext lê o pendente na chegada do evento e não mostra a sessão; supabase.js registra o link inicial', () => {
  const a = src('src/contexts/AuthContext.js');
  // Tour desktop final (112–113): lido na chegada do evento, antes de o tratamento sair da trava do auth.
  assert.match(a, /onAuthStateChange\(\(_event, s\) => \{[\s\S]{0,300}tratarEvento\(_event, \{ s, linkPendenteNoEvento: authLinkPendente\(\) \}\)/);
  assert.match(a, /if \(!mostrarSessaoDoEvento\(\{ linkPendente: linkPendenteNoEvento \}\)\) \{/);
  const s = src('src/config/supabase.js');
  assert.match(s, /registrarLinkInicialNativo\(comPrazo\(/);
  const h = src('src/screens/HomeScreen.js');
  assert.match(h, /if \(!dadoEhDaContaAtual\(dono, userIdRef\.current\)\) return;/);
  assert.match(h, /if \(vivo && dadoEhDaContaAtual\(dono, userIdRef\.current\) && Array\.isArray\(rows\)/);
});

// ---------- #3: "Confere?" no Editar ingrediente ----------

test('#3 preço implausível do formulário pergunta; preço igual ao gravado não', () => {
  const sp = (x) => (x == null ? x : String(x).replace(/\u00A0/g, ' '));
  assert.equal(sp(perguntaPrecoAltoInsumo({ precoBase: 1500, unidade: 'kg' })), 'R$ 1.500,00 o kg? Confere?');
  assert.equal(sp(perguntaPrecoAltoInsumo({ precoBase: 1500, unidade: 'g' })), 'R$ 1.500,00 o kg? Confere?');
  assert.equal(sp(perguntaPrecoAltoInsumo({ precoBase: 800, unidade: 'mL' })), 'R$ 800,00 o litro? Confere?');
  assert.equal(perguntaPrecoAltoInsumo({ precoBase: 30, unidade: 'kg' }), null);
  assert.equal(perguntaPrecoAltoInsumo({ precoBase: 1500, unidade: 'un' }), null, 'por unidade só com a média');
  assert.equal(perguntaPrecoAltoInsumo({ precoBase: 1500, unidade: 'kg', precoAntes: 1500 }), null, 'já gravado assim');
  assert.equal(perguntaPrecoAltoInsumo({ precoBase: 0, unidade: 'kg' }), null);
});

test('#3 exemplo do campo só com preço conferido ou plausível', () => {
  assert.equal(precoParaExemplo({ precoAtual: 1500, unidade: 'g', medio: null }), null);
  assert.equal(precoParaExemplo({ precoAtual: 1500, unidade: 'g', medio: 40 }), 40);
  assert.equal(precoParaExemplo({ precoAtual: 1500, unidade: 'g', medio: 40, conferido: true }), 1500);
  assert.equal(precoParaExemplo({ precoAtual: 30, unidade: 'g', medio: 28 }), 30);
  assert.match(exemploPrecoPago('Cacau', 'g', precoParaExemplo({ precoAtual: 1500, unidade: 'g' })), /R\$ 10,00/);
});

test('#3 MateriaPrimaForm confere antes de salvar e "Corrigir" foca o valor; Entrada foca o preço', () => {
  const t = src('src/screens/MateriaPrimaFormScreen.js');
  assert.match(t, /if \(!precoConferido && precoPendenteAgora\(\) && conferirPrecoAlto\(\(\) => salvarEVoltar\(\{ precoConferido: true \}\)\)\) return;/);
  assert.match(t, /if \(!precoConferido && conferirPrecoAlto\(\(\) => salvarNovo\(\{ precoConferido: true \}\)\)\) return;/);
  assert.match(t, /valorPagoInputRef\.current\?\.focus\(\)/);
  assert.match(t, /inputRef=\{valorPagoInputRef\}/);
  const e = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(e, /precoCartaoRef\.current\?\.focus\?\.\(\)/);
  assert.match(e, /precoParaExemplo\(\{ precoAtual, unidade: unBase, medio: item\.medio, conferido: !!item\.precoAltoConferido \}\)/);
});

// ---------- #5 / #6 / #7 / #8 ----------

test('#5 "Entrar no app" espera só a flag local (teto 250 ms), não a missão no servidor', () => {
  const e = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(e, /const flag = flagOnboardingRef\.current \|\| Promise\.resolve\(\);\n\s+flag\.then\(uma, uma\);\n\s+setTimeout\(uma, 250\);/);
  assert.ok(!/pendente\.then\(uma, uma\)/.test(e));
});

test('#6 Jornada relida quando a Home volta a ter conexão na tela', () => {
  assert.equal(releJornadaAoReconectar({ semConexaoAntes: true, semConexaoAgora: false, focada: true }), true);
  assert.equal(releJornadaAoReconectar({ semConexaoAntes: true, semConexaoAgora: false, focada: false }), false);
  assert.equal(releJornadaAoReconectar({ semConexaoAntes: false, semConexaoAgora: false, focada: true }), false);
  assert.equal(releJornadaAoReconectar({ semConexaoAntes: false, semConexaoAgora: true, focada: true }), false);
  assert.match(src('src/screens/HomeScreen.js'), /notifyDataChanged\('jornada_missoes'\)/);
});

test('#7 "Montando seu preço…" fica até a Entrada sair para a festa', () => {
  const e = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(e, /saindoComMontandoRef\.current = true;/);
  assert.match(e, /if \(!saindoComMontandoRef\.current\) setSalvando\(false\);/);
  assert.match(e, /if \(jaVista\) \{ irParaApp\(\); return; \}/);
});

test('#8 edição da receita base mostra esqueleto até carregar; lista sai antes do recálculo', () => {
  const m = src('src/components/EntityCreateModal.js');
  assert.match(m, /\) : \(loading && isEditing\) \? \(/);
  const p = src('src/screens/PreparosScreen.js');
  assert.match(p, /const primeira = montarSecoes\(cats, gravados, colorMap\);/);
  assert.ok(p.indexOf('setSections(primeira.secs)') < p.indexOf('await aplicarCustosPreparos(db, gravados)'));
  assert.match(p, /if \(!atual\(\) \|\| preparos === gravados\) return;/);
});

// ---------- #9: nome com 3 linhas na fonte grande ----------

test('#9 nome do ingrediente: 2 linhas até 115% de fonte, 3 acima', () => {
  assert.equal(linhasDoNome(1), 2);
  assert.equal(linhasDoNome(1.15), 2);
  assert.equal(linhasDoNome(1.3), 3);
  assert.equal(linhasDoNome(2), 3);
  assert.equal(linhasDoNome(undefined), 2);
  const p = propsNomeIngrediente(1.5);
  assert.equal(p.numberOfLines, 3);
  assert.equal(p.textBreakStrategy, NOME_DUAS_LINHAS.textBreakStrategy);
  assert.equal(p.android_hyphenationFrequency, 'none');
  assert.equal(NOME_DUAS_LINHAS.numberOfLines, 2, 'constante original intacta');
});

// ---------- #10: cache por conta de Atualizar preços e Financeiro ----------

test('#10 Atualizar preços: lista por aba e por conta, outras abas preservadas', () => {
  const r1 = serializarCachePrecos('u1', null, 'insumos', [{ id: 1, nome: 'Leite' }], 1);
  const r2 = serializarCachePrecos('u1', r1, 'embalagens', [{ id: 9, nome: 'Caixa' }], 2);
  assert.deepEqual(listaDoCachePrecos(r2, 'u1', 'insumos'), [{ id: 1, nome: 'Leite' }]);
  assert.deepEqual(listaDoCachePrecos(r2, 'u1', 'embalagens'), [{ id: 9, nome: 'Caixa' }]);
  assert.deepEqual(listaDoCachePrecos(r2, 'u2', 'insumos'), [], 'outra conta não vê');
  assert.deepEqual(listaDoCachePrecos(r2, 'u1', 'combos'), []);
  // cache de outra conta não é mesclado
  const r3 = serializarCachePrecos('u2', r2, 'insumos', [{ id: 5 }], 3);
  assert.deepEqual(listaDoCachePrecos(r3, 'u2', 'embalagens'), []);
  assert.equal(serializarCachePrecos(null, null, 'insumos', []), null);
  assert.equal(serializarCachePrecos('u1', null, 'insumos', new Array(MAX_ITENS_CACHE_ABA + 1).fill({})), null);
});

test('#10 Financeiro: linhas por conta', () => {
  const linhas = { config: { id: 1, lucro_desejado: 0.2 }, fixas: [{ id: 1 }], variaveis: [], fat: [{ mes: 'Jan', valor: 100 }], segmento: 'doces', ajustes: null };
  const raw = serializarCacheFinanceiro('u1', linhas, 1);
  assert.deepEqual(lerCacheFinanceiro(raw, 'u1'), linhas);
  assert.equal(lerCacheFinanceiro(raw, 'u2'), null);
  assert.equal(serializarCacheFinanceiro('u1', { fixas: [] }), null);
  assert.equal(lerCacheFinanceiro('{quebrado', 'u1'), null);
});

test('#10 caches saem no logout/troca de conta e as telas usam o cache', () => {
  assert.ok(LOCAL_KEYS_CLEARED_ON_SIGNOUT.includes(CHAVE_CACHE_PRECOS));
  assert.ok(LOCAL_KEYS_CLEARED_ON_SIGNOUT.includes(CHAVE_CACHE_FINANCEIRO));
  assert.match(src('src/screens/AtualizarPrecosScreen.js'), /listaDoCachePrecos\(await AsyncStorage\.getItem\(CHAVE_CACHE_PRECOS\), user\.id, aba\)/);
  const f = src('src/screens/FinanceiroConfigScreen.js');
  assert.match(f, /await usarCacheFinanceiro\(seq\)/);
  assert.match(f, /AsyncStorage\.setItem\(CHAVE_CACHE_FINANCEIRO, raw\)/);
});

// ---------- #11: borda de foco em "Seu negócio" ----------

test('#11 campos de "Seu negócio" com a borda de foco da Entrada', () => {
  const t = src('src/screens/PerfilScreen.js');
  assert.match(t, /inputFoco: \{ borderColor: '#00c9a7' \}/);
  assert.match(t, /style=\{\[setupStyles\.input, foco && setupStyles\.inputFoco, erro && \{ borderColor: colors\.error \}\]\}/);
  const bloco = t.slice(t.indexOf('<View style={setupStyles.cartao}>'), t.indexOf('{erro ? <Text style={setupStyles.erro}'));
  assert.equal((bloco.match(/<CampoSetup/g) || []).length, 4);
  assert.ok(!/<TextInput/.test(bloco));
});
