import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  aceitarDigitacaoDinheiro, aceitarDigitacaoPercentual, aceitarDigitacaoQuantidade,
  aceitarDigitacaoInteiro, aceitarAjustePercentual, parseMoneyBROrZero, normalizeSearch,
} from '../src/utils/calculations.js';
import { pilhaSemARota } from '../src/utils/navegacaoPersistida.js';

const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('Simulador → Meta: "1.000,50" fica 1000,50 (a vírgula não some) e "50,5" fica 50,5', () => {
  let campo = '';
  for (const c of '1.000,50') campo = aceitarDigitacaoDinheiro(campo, campo + c);
  assert.equal(campo, '1.000,50');
  assert.equal(parseMoneyBROrZero(campo), 1000.5);
  assert.equal(parseMoneyBROrZero(aceitarDigitacaoDinheiro('50', '50,5')), 50.5);
  assert.equal(parseMoneyBROrZero('3000'), 3000);
  const t = ler('src/screens/SimuladorScreen.js');
  assert.doesNotMatch(t, /replace\(\/\[\^0-9\]\/g, ''\)/);
  assert.match(t, /aceitarDigitacaoDinheiro\(metaLucro, text\)/);
  assert.match(t, /const lucro = parseMoneyBROrZero\(valor\)/);
  // Chips de atalho continuam marcando o valor escolhido.
  assert.match(t, /metaLucro === String\(v\)/);
});

test('CurrencyInputModal: com 4000 no campo, ",555,9" não vira 4000555,9', () => {
  let campo = '4000';
  for (const c of ',555,9') campo = aceitarDigitacaoDinheiro(campo, campo + c);
  assert.equal(campo, '4000,55');
  const t = ler('src/components/CurrencyInputModal.js');
  assert.doesNotMatch(t, /sanitizeMoneyTyping/);
  assert.match(t, /aceitarDigitacaoPercentual\(anterior, raw\)/);
  assert.match(t, /aceitarDigitacaoDinheiro\(anterior, raw\)/);
  assert.match(t, /String\(suffix \|\| ''\)\.includes\('%'\)/);
  assert.match(t, /selecionarTudoAoFocarProps/);
});

test('% aceita uma vírgula e 2 casas (lucro não grava 15,0999%)', () => {
  let campo = '15,0';
  for (const c of '99999999') campo = aceitarDigitacaoPercentual(campo, campo + c);
  assert.equal(campo, '15,09');
  assert.equal(aceitarDigitacaoPercentual('15', '15,5,'), '15');
  assert.equal(aceitarDigitacaoPercentual('', '1a2'), '12');
  assert.equal(aceitarDigitacaoPercentual('2', '2.5'), '2,5');
  // Apagar sempre funciona, até num valor antigo com 4 casas.
  assert.equal(aceitarDigitacaoPercentual('15,0999', '15,099'), '15,099');
  assert.equal(aceitarDigitacaoPercentual(null, '1,2,3'), '');
});

test('todos os campos de R$ apontados usam a trava', () => {
  assert.match(ler('src/screens/AtualizarPrecosScreen.js'), /aceitarDigitacaoDinheiro\(prev\.value, text\)/);
  assert.equal((ler('src/components/EntityCreateModal.js').match(/setPrecoVenda\(\(ant\) => aceitarDigitacaoDinheiro\(ant, v\)\)/g) || []).length, 2);
  assert.match(ler('src/screens/DeliveryCombosScreen.js'), /aceitarDigitacaoDinheiro\(prev\.preco_venda, val\)/);
  assert.match(ler('src/screens/DeliveryProdutosScreen.js'), /aceitarDigitacaoDinheiro\(prev\.preco_venda, val\)/);
  assert.match(ler('src/screens/DeliveryHubScreen.js'), /aceitarDigitacaoDinheiro\(valoresRef\.current\[produtoId\] \|\| '', digitado\)/);
  assert.match(ler('src/screens/DeliveryPrecosScreen.js'), /aceitarDigitacaoDinheiro\(valorCampo, val\)/);
  assert.match(ler('src/screens/FluxoCaixaDREScreen.js'), /aceitarDigitacaoDinheiro\(prev\[field\], raw\)/);
  assert.match(ler('src/screens/FluxoCaixaDREScreen.js'), /aceitarDigitacaoDinheiro\(formValor, v\)/);
  assert.match(ler('src/screens/SimulacaoProdutoScreen.js'), /setPrecoEscolhido\(\(ant\) => aceitarDigitacaoDinheiro\(ant, t\)\)/);
  assert.match(ler('src/screens/PrecosPlataformaScreen.js'), /aceitarDigitacaoDinheiro\(precos\[p\.id\] \|\| '', v\)/);
  assert.match(ler('src/screens/EntradaEstoqueScreen.js'), /setValorPago\(\(ant\) => aceitarDigitacaoDinheiro\(ant, t\)\)/);
  assert.match(ler('src/screens/onboarding/EntradaScreen.js'), /ler === lerDin \? aceitarDigitacaoDinheiro\(texto, bruto\)/);
  assert.equal((ler('src/screens/ProdutoFormScreen.js').match(/setEditPrecoValor\(\(ant\) => aceitarDigitacaoDinheiro\(ant, t\)\)/g) || []).length, 2);
  const fin = ler('src/screens/FinanceiroConfigScreen.js');
  assert.match(fin, /setWizardFatInput\(\(ant\) => aceitarDigitacaoDinheiro\(ant, t\)\)/);
  assert.match(fin, /setWizardLucroInput\(\(ant\) => aceitarDigitacaoPercentual\(ant, t\)\)/);
  assert.match(fin, /prev\.tipo === 'fixa' \? aceitarDigitacaoDinheiro\(prev\.valor, v\) : aceitarDigitacaoPercentual\(prev\.valor, v\)/);
  const cn = ler('src/components/CampoNumero.js');
  assert.match(cn, /if \(tipo === 'dinheiro'\) t = aceitarDigitacaoDinheiro\(anterior, bruto\)/);
  assert.match(cn, /else if \(tipo === 'percentual'\) t = aceitarDigitacaoPercentual\(anterior, bruto\)/);
  assert.match(ler('src/components/ValorPercentualEditavel.js'), /aceitarDigitacaoPercentual\(anterior, bruto\)/);
});

test('menu da conta: fundo transparente de tela inteira fecha e engole o clique', () => {
  const t = ler('src/components/web/WebHeader.js');
  const fundo = t.indexOf('data-testid="menu-conta-fundo"');
  assert.ok(fundo > 0 && fundo < t.indexOf('role="menu" aria-label="Menu da conta"'));
  const trecho = t.slice(fundo, fundo + 600);
  assert.match(trecho, /e\.stopPropagation\(\); setShowMenu\(false\)/);
  assert.match(trecho, /position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 99998/);
});

test('Relatórios → Ajustar: a ficha volta para o Relatório', () => {
  assert.match(ler('src/screens/RelatorioSimplesScreen.js'), /navigate\('ProdutoForm', \{ id, returnTo: 'Relatorios' \}\)/);
  assert.match(ler('src/components/web/WebHeader.js'), /const naPilha = \(stackState\?\.routes \|\| \[\]\)\.some\(\(r\) => r\?\.name === returnTo\)/);
});

test('Ajuda: a busca ignora acento ("preco" acha "preço")', () => {
  assert.ok(normalizeSearch('Como mudar o preço?').includes(normalizeSearch('preco')));
  assert.match(ler('src/screens/SuporteScreen.js'), /const term = normalizeSearch\(searchText\)/);
});

test('ingrediente aberto pelo Relatório sai da pilha de Insumos ao voltar', () => {
  const pilha = { key: 'ins', routeNames: ['MateriasPrimas', 'MateriaPrimaForm'], index: 1, routes: [{ key: 'a', name: 'MateriasPrimas' }, { key: 'b', name: 'MateriaPrimaForm' }] };
  assert.deepEqual(pilhaSemARota(pilha, 'b'), { index: 0, routes: [{ key: 'a', name: 'MateriasPrimas' }] });
  // Pilha criada só com o form (aba ainda não montada): volta a raiz.
  const so = { key: 'ins', routeNames: ['MateriasPrimas', 'MateriaPrimaForm'], index: 0, routes: [{ key: 'b', name: 'MateriaPrimaForm' }] };
  assert.deepEqual(pilhaSemARota(so, 'b'), { index: 0, routes: [{ name: 'MateriasPrimas' }] });
  assert.equal(pilhaSemARota(pilha, 'zzz'), null);
  const t = ler('src/screens/MateriaPrimaFormScreen.js');
  assert.match(t, /const podeTirar = allowExit\.current \|\| \(!!editId && !precoPendenteAgora\(\)\)/);
  assert.match(t, /if \(podeTirar\) tirarFormDaPilha\(\)/);
});

test('Pendências no celular web: fundo ocupa a tela, escurece e fecha', () => {
  const t = ler('src/screens/HomeScreen.js');
  assert.match(t, /notifBackdropWeb: \{\s*\.\.\.StyleSheet\.absoluteFillObject, backgroundColor: 'rgba\(0,0,0,0\.4\)'/);
  assert.match(t, /Platform\.OS === 'web' \? styles\.notifBackdropWeb : styles\.notifBackdrop\} activeOpacity=\{1\} onPress=\{\(\) => setShowNotif\(false\)\}/);
});

test('leves: outro custo fecha, ajuste do simulador limitado, quantidades e validade', () => {
  assert.match(ler('src/screens/FinanceiroConfigScreen.js'), /setAberta\(null\); setEdPag\(null\); setEdPerdas\(null\);[\s\S]{0,140}setMostrarNovaVariavel\(false\)/);
  let campo = '';
  for (const c of '-99999999,5abc') campo = aceitarAjustePercentual(campo, campo + c);
  assert.equal(campo, '-99,5');
  assert.equal(aceitarAjustePercentual('10', '1000'), '1000');
  assert.equal(aceitarAjustePercentual('1000', '10000'), '1000');
  assert.equal(aceitarAjustePercentual('-', '-5'), '-5');
  assert.equal(aceitarAjustePercentual('5', '5,5,'), '5');
  assert.equal(aceitarDigitacaoQuantidade('1,5', '1,5,'), '1,5');
  assert.equal(aceitarDigitacaoQuantidade('2', '2a'), '2');
  assert.equal(aceitarDigitacaoQuantidade('1', '1.000'), '1.000');
  assert.equal(aceitarDigitacaoQuantidade('1.000', '1.000,5'), '1.000,5');
  assert.equal(aceitarDigitacaoInteiro('5,5d'), '55');
  assert.match(ler('src/screens/SimuladorScreen.js'), /setAjuste\(\(ant\) => aceitarAjustePercentual\(ant, t\)\)/);
  assert.match(ler('src/screens/MatrizBCGScreen.js'), /aceitarDigitacaoQuantidade\(textoDaVenda\(p\.id\), v\)/);
  assert.match(ler('src/screens/MateriaPrimaFormScreen.js'), /aceitarDigitacaoQuantidade\(formRef\.current\?\.quantidade_bruta, bruto\)/);
  assert.match(ler('src/screens/EmbalagemFormScreen.js'), /aceitarDigitacaoQuantidade\(p\.quantidade, v\)/);
  assert.match(ler('src/screens/ProdutoFormScreen.js'), /mudarCampo\('validade_dias', aceitarDigitacaoInteiro\(v\)\)/);
  assert.match(ler('src/components/EntityCreateModal.js'), /setFicha\('validade_dias'\)\(aceitarDigitacaoInteiro\(v\)\)/);
});

test('título da tela Mais é "Mais"', async () => {
  const t = ler('src/components/web/WebHeader.js');
  assert.match(t, /'Mais': 'Mais',\n\s*'MaisMain': 'Mais',/);
});
