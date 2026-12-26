import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { aceitarDigitacaoQuantidade, aceitarDigitacaoPercentual, formatCurrency } from '../src/utils/calculations.js';
import { avaliarPrecoDaFicha, textoPrecoForaDoNormal, rotuloConfirmarPreco } from '../src/utils/precoFichaPlausivel.js';
import { margemProdutoParaGravar, margemAcimaDoLimite } from '../src/utils/margemMeta.js';
import { mascararReais } from '../src/utils/trilha.js';
import { ehErroDeConexao } from '../src/utils/cargaSegura.js';

const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const nb = (s) => String(s).replace(/\u00a0/g, ' ');
const digitar = (fn, inicial, teclas) => { let c = inicial; for (const t of teclas) c = fn(c, c + t); return c; };

// ── GRAVE 1: preço do combo ─────────────────────────────────────────────

test('combo: 99999999 com preço salvo R$ 25 não é gravado até confirmar', () => {
  const r = avaliarPrecoDaFicha({ preco: 99999999, sugerido: 0, gravado: 25 });
  assert.equal(r.precisaConfirmar, true);
  assert.equal(r.precoParaGravar, 25);
  const ok = avaliarPrecoDaFicha({ preco: 99999999, sugerido: 0, gravado: 25, confirmado: 99999999 });
  assert.equal(ok.precisaConfirmar, false);
  assert.equal(ok.precoParaGravar, 99999999);
});

test('combo: autosave/flush gravam o preço avaliado, "Salvar e voltar" pergunta e o rótulo do Fechar é honesto', () => {
  const t = ler('src/screens/DeliveryCombosScreen.js');
  const salvar = t.slice(t.indexOf('function salvarComboEditado'), t.indexOf('async function reinsertComboItens'));
  assert.match(salvar, /avaliarPrecoCombo\(data\)\.precoParaGravar/);
  assert.match(salvar, /\[data\.nome\.trim\(\), precoParaGravar,/);
  assert.doesNotMatch(salvar, /parsePrecoInput\(data\.preco_venda\), embsDeliveryParaSalvar/);
  assert.doesNotMatch(t, /accessibilityLabel="Fechar sem salvar"/);
  assert.match(t, /precoComboPendente \? 'Fechar sem salvar o preço novo' : 'Fechar'/);
  assert.match(t, /'Confira o preço'/);
  assert.match(t, /precoGravadoComboRef\.current = safeNum\(combo\.preco_venda\) \|\| null/);
});

// ── GRAVE 2: embalagem com preço vazio/0 ────────────────────────────────

test('embalagem: autosave não grava preço vazio/0; voltar com preço/qtd inválido avisa', () => {
  const t = ler('src/screens/EmbalagemFormScreen.js');
  const auto = t.slice(t.indexOf('async function autoSave()'), t.indexOf('// Salvar manual para modo criação'));
  assert.match(auto, /if \(q <= 0\) \{ setSaveStatus\(null\); return SALVAR_INVALIDO; \}/);
  assert.match(auto, /if \(p <= 0\) \{ setSaveStatus\(null\); return SALVAR_INVALIDO; \}/);
  assert.ok(auto.indexOf('p <= 0') < auto.indexOf('UPDATE embalagens'), 'a trava vem antes do UPDATE');
  assert.match(t, /valorInvalidoParaSalvar\(fe\)/);
  assert.match(t, /setShowSairInvalido\(true\)/);
  assert.match(t, /Sair sem salvar/);
  assert.match(t, /Digite o preço do pacote\. Até lá, fica o preço que já estava salvo\./);
});

// ── MÉDIO 3: produto, apagar o preço salvo ──────────────────────────────

test('produto: apagar ou zerar um preço salvo pede confirmação e grava o salvo enquanto isso', () => {
  for (const preco of [0, NaN]) {
    const r = avaliarPrecoDaFicha({ preco, sugerido: 8.2, gravado: 8.11 });
    assert.equal(r.precisaConfirmar, true);
    assert.equal(r.semPreco, true);
    assert.equal(r.precoParaGravar, 8.11);
    assert.equal(r.referencia, 8.11);
  }
  const conf = avaliarPrecoDaFicha({ preco: 0, sugerido: 8.2, gravado: 8.11, confirmado: 0 });
  assert.equal(conf.precisaConfirmar, false);
  assert.equal(conf.precoParaGravar, 0);
  // Produto sem preço salvo: segue livre.
  assert.equal(avaliarPrecoDaFicha({ preco: 0, sugerido: 8.2, gravado: null }).precisaConfirmar, false);
  assert.equal(avaliarPrecoDaFicha({ preco: 0, sugerido: 8.2, gravado: 0 }).precisaConfirmar, false);
});

test('produto: textos do "sem preço"', () => {
  assert.equal(nb(textoPrecoForaDoNormal({ preco: 0, referencia: 8.11, referenciaEhSugerido: false })), 'Ficar sem preço de venda? O preço salvo era R$ 8,11.');
  assert.equal(rotuloConfirmarPreco(0), 'Sim, ficar sem preço');
  assert.equal(rotuloConfirmarPreco(NaN), 'Sim, ficar sem preço');
  assert.equal(nb(rotuloConfirmarPreco(810)), 'É isso mesmo: R$ 810,00');
  const t = ler('src/screens/ProdutoFormScreen.js');
  assert.match(t, /const pv = Number\.isFinite\(lido\) \? lido : 0;/, 'confirmar com o campo vazio confirma 0');
  assert.match(t, /rotuloConfirmarPreco\(parseMoneyBR\(form\.preco_venda\)\)/);
});

// ── MÉDIO 4: Ranking → Abrir produto ────────────────────────────────────

test('Ranking: abrir produto empilha a ficha sobre o Ranking com returnTo', () => {
  const t = ler('src/screens/MatrizBCGScreen.js');
  assert.match(t, /navigation\.navigate\('BCGProdutoForm', \{ id: item\.id, returnTo: 'MatrizBCG' \}\)/);
  assert.doesNotMatch(t, /openProductEdit: item\.id/);
  const nav = ler('src/navigation/AppNavigator.js');
  assert.equal((nav.match(/name="BCGProdutoForm"/g) || []).length, 2, 'as duas pilhas do Ranking têm a ficha');
});

// ── MÉDIO 5: campos de quantidade e % ───────────────────────────────────

test('quantidade: segunda vírgula, letra e sinal mantêm o anterior', () => {
  assert.equal(digitar(aceitarDigitacaoQuantidade, '', '1,2,3'), '1,23');
  assert.equal(digitar(aceitarDigitacaoQuantidade, '', '1,5,5'), '1,55');
  assert.equal(digitar(aceitarDigitacaoQuantidade, '', '0,1,5'), '0,15');
  assert.equal(digitar(aceitarDigitacaoQuantidade, '', '0,2,5-'), '0,25');
  assert.equal(digitar(aceitarDigitacaoQuantidade, '', '500,5,5ab'), '500,55');
});

test('CampoNumero (Qtd da ficha) e EntityCreateModal (receita base, produto novo) usam a trava de quantidade', () => {
  const c = ler('src/components/CampoNumero.js');
  assert.match(c, /else t = aceitarDigitacaoQuantidade\(anterior, bruto\);/);
  const m = ler('src/components/EntityCreateModal.js');
  assert.doesNotMatch(m, /String\(val\)\.replace\(\/\[\^0-9\.,\]\/g, ''\)/);
  assert.match(m, /aceitarDigitacaoQuantidade\(typeof q === 'number' \? formatQtdBR\(q\) : String\(q \?\? ''\), val\)/);
  assert.match(m, /aceitarDigitacaoQuantidade\(anterior, val\)/);
  assert.match(m, /setRendimentoTotalPrep\(\(ant\) => aceitarDigitacaoQuantidade\(ant, v\)\)/);
  assert.match(m, /quantidade: aceitarDigitacaoQuantidade\(e\.quantidade, v\)/);
  // Já travados antes (conferência): embalagem e "Quanto sobra".
  assert.match(ler('src/screens/EmbalagemFormScreen.js'), /quantidade: aceitarDigitacaoQuantidade\(p\.quantidade, v\)/);
  assert.match(ler('src/screens/MateriaPrimaFormScreen.js'), /quantidade_liquida: aceitarDigitacaoQuantidade\(p\.quantidade_liquida, v\)/);
});

test('% de lucro do produto: letras e 2ª vírgula travam; acima de 100 avisa e grava a margem salva', () => {
  assert.equal(digitar(aceitarDigitacaoPercentual, '', '1,2,3'), '1,23');
  assert.equal(digitar(aceitarDigitacaoPercentual, '', '2a0'), '20');
  assert.equal(margemAcimaDoLimite('150'), true);
  assert.equal(margemAcimaDoLimite('99999999'), true);
  assert.equal(margemAcimaDoLimite('100'), false);
  assert.equal(margemAcimaDoLimite('25,5'), false);
  assert.equal(margemAcimaDoLimite(''), false);
  assert.equal(margemProdutoParaGravar('', 0.2), null);
  assert.equal(margemProdutoParaGravar('25', 0.2), 0.25);
  assert.equal(margemProdutoParaGravar('12,5', null), 0.125);
  assert.equal(margemProdutoParaGravar('150', 0.2), 0.2);
  assert.equal(margemProdutoParaGravar('99999999', null), null);
  const t = ler('src/screens/ProdutoFormScreen.js');
  assert.equal((t.match(/margemProdutoParaGravar\([^)]*margemGravadaRef\.current\)/g) || []).length, 2, 'autosave e salvar');
  assert.match(t, /O lucro vai até 100%\. Acima disso não salvamos, fica o que já estava\./);
});

// ── MÉDIO 6: Home "Novo produto" com 1+ produto ─────────────────────────

test('Home: com produto, o atalho "Novo produto" abre o cadastro normal (sem a Entrada do 1º produto)', () => {
  const t = ler('src/screens/HomeScreen.js');
  const comProduto = t.slice(t.indexOf('d.totalProdutos === 0 ? atalhosSemProduto : ['), t.indexOf("label: 'Subir nota'"));
  assert.match(comProduto, /label: 'Novo produto'.*onPress: \(\) => nav\('ProdutoFormHome'\)/);
  assert.doesNotMatch(comProduto, /navigate\('Entrada'/);
});

// ── LEVES ───────────────────────────────────────────────────────────────

test('Simulador: rótulos de custo quebram linha (flexShrink) em vez de empurrar o valor', () => {
  const t = ler('src/screens/SimuladorScreen.js');
  assert.match(t, /\{ flex: 1, flexShrink: 1, marginRight: 8, fontSize: 11, fontFamily: fontFamily\.regular, color: colors\.error \}\}>− Custo dos ingredientes, com perdas/);
});

test('ComoCalculado e Sugestão de preço fecham ao tocar fora; X da sugestão tem rótulo', () => {
  for (const f of ['src/components/ComoCalculadoModal.js', 'src/components/SuggestPriceModal.js']) {
    assert.match(ler(f), /<Pressable style=\{StyleSheet\.absoluteFill\} onPress=\{onClose\} accessibilityRole="button" accessibilityLabel="Fechar" \/>/, f);
  }
  assert.match(ler('src/components/SuggestPriceModal.js'), /onPress=\{onClose\} accessibilityRole="button" accessibilityLabel="Fechar">\s*<Icon name="x"/);
});

test('Home: olho fechado também esconde os valores do leitor de tela em "Seus produtos"', () => {
  const rotulo = `Bolo: preço ${formatCurrency(12.5)}, lucro de ${formatCurrency(3.2)} por venda`;
  const m = mascararReais(rotulo);
  assert.doesNotMatch(m, /12,50|3,20/);
  assert.equal(nb(m), 'Bolo: preço R$ ••, lucro de R$ •• por venda');
  assert.match(ler('src/screens/HomeScreen.js'), /return ocultarValores \? mascararReais\(rotulo\) : rotulo;/);
});

test('Ordenar: o botão (só ícone no celular) tem rótulo', () => {
  assert.match(ler('src/components/SortMenu.js'), /accessibilityLabel=\{current\?\.label \? `\$\{label\}: \$\{current\.label\}` : label\}/);
});

test('Financeiro: erro de rede ao salvar o faturamento fala da internet', () => {
  assert.equal(ehErroDeConexao(new TypeError('Network request failed')), true);
  assert.equal(ehErroDeConexao(new Error('violates check constraint')), false);
  const t = ler('src/screens/FinanceiroConfigScreen.js');
  assert.match(t, /'Sem internet agora\. O valor não foi salvo, tente de novo\.'/);
  assert.equal((t.match(/showError\(erroAoSalvarFaturamento\(e\)\)/g) || []).length, 2);
});

test('verificação final web: modal pergunta antes de tirar o preço salvo; ajuste % com lixo antigo destrava', async () => {
  const { readFileSync } = await import('node:fs');
  const { aceitarAjustePercentual } = await import('../src/utils/calculations.js');
  const src = readFileSync(new URL('../src/components/EntityCreateModal.js', import.meta.url), 'utf8');
  assert.match(src, /precoResolvido\.origem === 'zerado' && Number\(precoGravadoModal\) > 0 && !confirmouSemPrecoRef\.current/);
  assert.match(src, /Ficar sem preço de venda\?/);
  assert.equal(aceitarAjustePercentual('-99999999,5,5abc', '-99999999,5,5ab'), '');
  assert.equal(aceitarAjustePercentual('-99999999,5,5abc', '1'), '1');
  assert.equal(aceitarAjustePercentual('10', '10a'), '10');
});

test('verificação final Android: preço do combo só grava por pedido explícito; fechar com preço novo pergunta', () => {
  const src = readFileSync(new URL('../src/screens/DeliveryCombosScreen.js', import.meta.url), 'utf8');
  assert.match(src, /const explicito = origem === 'explicito';/);
  assert.match(src, /autoSaveImmediate\(undefined, 'explicito'\)/);
  assert.match(src, /'Salvar o preço novo\?'/);
  assert.match(src, /\}, \[novoCombo\.nome, loaded\]\);/);
});
