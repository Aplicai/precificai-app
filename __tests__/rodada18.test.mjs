/**
 * Tour 17 (rodada 18): regras puras dos consertos + guardas de texto.
 * Roda via `npm test` (node --test).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  camadasComLucroDaVenda, lucroCobrando, nomeDaUnidade, somarNoPasso, precoAntesDoPasso,
  somarPasso, linhasQuantoSomou, camadasDoPreco,
} from '../src/screens/onboarding/entradaHelpers.js';
import { pedidoNaTela } from '../src/utils/comemoracaoProduto.js';
import { podeRodarCargaDeFundo } from '../src/utils/perfilSetup.js';

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// ---------- #1: cardápio sem nenhum preço ----------

test('#1 aviso "sem preços" do cardápio: texto em coluna sem flex (não estica até o rodapé)', () => {
  const t = src('src/screens/onboarding/EntradaScreen.js');
  const ini = t.indexOf('Não consegui ler os preços deste cardápio');
  assert.ok(ini > 0);
  const trecho = t.slice(t.lastIndexOf('leituraSemPrecos(itens) ?', ini), t.indexOf('perguntas.length ? (', ini));
  assert.match(trecho, /<View style=\{s\.avisoColuna\}>/);
  assert.match(trecho, /<Text style=\{s\.avisoTextoCol\}>Não consegui ler os preços/);
  assert.match(trecho, /style=\{s\.avisoAcao\}/);
  assert.doesNotMatch(trecho, /(style=\{|\[)s\.avisoTexto[,}]/, 'o avisoTexto (flex: 1, para linha) não entra na coluna');
  // Estilos da coluna sem flex no texto.
  const est = (nome) => (t.match(new RegExp(`\\n  ${nome}: \\{[^}]*\\}`)) || [''])[0];
  assert.doesNotMatch(est('avisoTextoCol'), /flex/);
  assert.doesNotMatch(est('avisoAcao'), /flex:/);
  // A lista e as perguntas continuam depois do aviso, e o botão só depende delas.
  const depois = t.slice(ini);
  assert.ok(depois.indexOf('perguntas.map((it) =>') > 0);
  assert.ok(depois.indexOf("secao('Produtos que você vende'") > 0);
  assert.match(t, /disabled=\{!!perguntas\.length \|\| !total\}/);
});

// ---------- #2: comemoração sem a Home piscando ----------

test('#2 pedido do mesmo número com a festa aberta mantém o que está na tela', () => {
  const aberto = { numero: 2, produto: { nome: 'Beijinho', preco: 2.65, lucro: 0.4 }, imediato: true };
  const daJornada = { numero: 2, produto: { nome: 'Beijinho', preco: 2.65, lucro: 0.41 }, imediato: false };
  assert.equal(pedidoNaTela(aberto, daJornada), aberto, 'mesmo objeto: sem re-render e sem trocar o modo sem fade');
  assert.equal(pedidoNaTela(null, daJornada), daJornada);
  const tres = { numero: 3, produto: null };
  assert.equal(pedidoNaTela(aberto, tres), tres);
  assert.equal(pedidoNaTela(aberto, null), aberto);
  assert.match(src('src/components/ComemoracaoProduto.js'), /setAtual\(\(a\) => pedidoNaTela\(a, pedido\)\);/);
});

// ---------- #3: onboarding sem cargas de fundo da Home ----------

test('#3 cargas de fundo da Home só com a Home viva, em foco e sem onboarding por cima', () => {
  assert.equal(podeRodarCargaDeFundo({ vivo: true, focada: true, abreOnboarding: false }), true);
  assert.equal(podeRodarCargaDeFundo({ vivo: true, focada: true, abreOnboarding: true }), false);
  assert.equal(podeRodarCargaDeFundo({ vivo: true, focada: false }), false);
  assert.equal(podeRodarCargaDeFundo({ vivo: false, focada: true }), false);
  assert.equal(podeRodarCargaDeFundo(), false);
  const h = src('src/screens/HomeScreen.js');
  assert.match(h, /const conferenciaP = conferenciaRef\.current \|\| conferirEntrada\(\);/);
  assert.match(h, /if \(vaiAbrir \|\| !vivoRef\.current\) return null;[\s\S]{0,600}return anteciparJornada\(userIdRef\.current\);/);
  assert.match(h, /if \(!podeRodarCargaDeFundo\(\{ vivo: vivoRef\.current, focada, abreOnboarding: vaiAbrir \}\)\) \{\n\s+\/\/[^\n]*\n\s+syncPreparosFeitoRef\.current = false;/);
  // conferirEntrada devolve se vai abrir o onboarding.
  assert.match(h, /if \(!acao\) return false;/);
});

test('#3 rascunho do produto do cardápio: um só na fila, nada durante o "Montando", apaga só se existe', () => {
  const t = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(t, /const jaNaFila = !!rascunhoPendenteRef\.current;\n\s+rascunhoPendenteRef\.current = \{ id, fase: faseDoPasso\(p\), est \};\n\s+if \(jaNaFila\) return;/);
  assert.match(t, /if \(rascunhoPendenteRef\.current\) \{ temRascunhoRef\.current = true; rascunhoPendenteRef\.current = null; \}\n(?:\s*\/\/[^\n]*\n\s*if \(modo === 'completo'\) parcialPendenteRef\.current = null;\n)?\s+try \{\n\s+const db = dbRef\.current \|\| await getDatabase\(\);/);
  assert.match(t, /const apagarRascunho = itemC\?\.produtoId && \(temRascunhoRef\.current \|\| retomouItemRef\.current\) \? itemC\.produtoId : null;/);
  // O apagar vai depois das leituras do resultado.
  const iLeituras = t.indexOf('const { proximoCardapio, faltamCardapio, semReceitaLista } = proximo;');
  const iApagar = t.indexOf('if (apagarRascunho) enfileirar(() => apagarRascunhoProduto(apagarRascunho));');
  assert.ok(iLeituras > 0 && iApagar > iLeituras);
});

// ---------- #4: "Copiado" sem ✓ duplicado ----------

test('#4 rótulo "Copiado" sem ✓ (o ícone de check já está no botão)', () => {
  const t = src('src/screens/TabelaPrecosScreen.js');
  assert.match(t, /export const ROTULO_COPIADO = 'Copiado';/);
  assert.match(t, /icone=\{copiado === 'tabela' \? 'check' : 'copy'\}/);
  assert.match(t, /icone=\{copiado === 'link' \? 'check' : 'link'\}/);
});

// ---------- #5: tabela da receita com fonte grande ----------

test('#5 células Un/Custo numa linha, com espaço entre a unidade e o custo', () => {
  const t = src('src/screens/ProdutoFormScreen.js');
  assert.match(t, /export const CELULA_UMA_LINHA = \{ numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0\.7, maxFontSizeMultiplier: ESCALA_MAX_QTD \};/);
  assert.equal((t.match(/>Un<\/Text>/g) || []).length, 2);
  assert.equal((t.match(/\{\.\.\.CELULA_UMA_LINHA\}>Un<\/Text>/g) || []).length, 2);
  assert.match(t, /\{\.\.\.CELULA_UMA_LINHA\}>\{ing\.unidade\}<\/Text>/);
  assert.match(t, /\{\.\.\.CELULA_UMA_LINHA\}>\{unidade\}<\/Text>/);
  assert.match(t, /\{\.\.\.CUSTO_UMA_LINHA\}>\{formatCurrency\(custoIng\(ing\)\)\}<\/Text>/); // rodada 19: custo encolhe até 85%
  assert.match(t, /\{\.\.\.CUSTO_UMA_LINHA\}>\{formatCurrency\(custoPreparo\(pp\)\)\}<\/Text>/);
  // Tour desktop v6 (008): `flex: 0` virava `0 1 0%` no navegador (coluna com 0 px).
  assert.match(t, /colUn: \{ width: 28, flexGrow: 0, flexShrink: 0, flexBasis: 'auto' \}/);
  assert.match(t, /colCusto: \{ width: 92, flexGrow: 0, flexShrink: 0, flexBasis: 'auto', marginLeft: 2 \}/); // rodada 19: 80 → 92
});

// ---------- #6: lucro da porção com uma fonte só ----------

test('#6 a camada do lucro é o lucro da venda (mesma conta da Home) e as camadas somam o preço', () => {
  const conta = { custo: 4, fixasPerc: 0.262, variaveisPerc: 0, perdasPerc: 0 };
  const preco = 10;
  // Camadas de uma pilha com o lucro 1 centavo abaixo (o arredondamento caiu nele).
  const camadas = [
    { chave: 'ingredientes', valor: 4.004 },
    { chave: 'salario', valor: 2.6236 },
    { chave: 'lucro', valor: 3.3724 },
  ];
  const r = camadasComLucroDaVenda(camadas, preco, conta);
  const alvo = Math.round(lucroCobrando(preco, conta).lucro * 100) / 100;
  assert.equal(alvo, 3.38);
  assert.equal(r.find((c) => c.chave === 'lucro').valor, 3.38);
  const soma = r.reduce((a, c) => a + Math.round(c.valor * 100), 0);
  assert.equal(soma, 1000, 'continua somando o preço');
  // Sem conta: o de antes.
  assert.deepEqual(camadasComLucroDaVenda(camadas, preco, null), camadasDoPreco(camadas, preco));
  // Conta bem diferente (não é arredondamento): não mexe.
  const longe = camadasComLucroDaVenda(camadas, preco, { custo: 1, fixasPerc: 0, variaveisPerc: 0, perdasPerc: 0 });
  assert.equal(longe.find((c) => c.chave === 'lucro').valor, 3.37);
});

test('#6 "em cada porção" quando vende por porção', () => {
  assert.equal(nomeDaUnidade('porção', 'Tchó Tchó'), 'porção');
  assert.equal(nomeDaUnidade('unidade', 'Brigadeiro'), 'brigadeiro');
  const t = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(t, /em cada \{nomeDaUnidade\(porcao, r\.nome \|\| estado\.produto\)\}, já com o seu salário/);
  assert.doesNotMatch(t, /<\/Text> em cada um, já com o seu salário/);
  assert.match(t, /const camadasFinais = camadasComLucroDaVenda\(pFinal\.camadas, preco, contaDaPilha\(pFinal\)\);/);
});

// ---------- #7: selo da volta = total daquela resposta ----------

test('#7 maquininha duas vezes: o último selo é o que a conta mostra', () => {
  // 1ª visita: chegou com R$ 5,00, saiu com R$ 5,08.
  let somas = {};
  let porPasso = {};
  const sair = (passo, tela, agora) => {
    const d = Math.round((agora - tela) * 100) / 100;
    somas = somarPasso(somas, passo, d);
    porPasso = somarNoPasso(porPasso, passo, d);
  };
  sair('maquininha', 5.0, 5.08);
  // Volta: chega com R$ 5,08 (já tinha somado 0,08); muda para R$ 5,10.
  const antes = precoAntesDoPasso(5.08, porPasso.maquininha);
  assert.equal(antes, 5.0);
  const seloVolta = Math.round((5.10 - antes) * 100) / 100;
  assert.equal(seloVolta, 0.10, 'o selo diz +R$ 0,10, não +R$ 0,02');
  sair('maquininha', 5.08, 5.10);
  const linhas = linhasQuantoSomou(somas, 5.10);
  assert.equal(linhas.find((l) => l.chave === 'pagamento').valor, 0.10);
  assert.equal(precoAntesDoPasso(5.08, undefined), 5.08, '1ª visita: igual ao de antes');
  const t = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(t, /seloDoPasso\(origem, e, pilhaSegura, antesDoPasso\(origem\)\)/);
  assert.match(t, /somasPasso: somarNoPasso\(e\._ui\?\.somasPasso, deixando, delta\)/);
  assert.doesNotMatch(src('src/components/onboarding/PilhaDoPreco.js'), /Esses são os mesmos valores que apareceram no topo de cada resposta\. Eles/);
});

// ---------- #8 / #9: foco ----------

test('#8 campos do delivery com borda de foco', () => {
  const f = src('src/components/InputField.js');
  assert.match(f, /borda && editable && styles\.inputFoco,/);
  assert.match(f, /onFocus=\{\(e\) => \{ enviar\('focus'\); if \(onFocus\) onFocus\(e\); \}\}/);
  assert.match(f, /inputFoco: \{ borderColor: colors\.primary \}/);
  const h = src('src/screens/DeliveryHubScreen.js');
  assert.match(h, /style=\{\[styles\.platInput, foco && \{ borderColor: colors\.primary \}/);
});

test('#9 Qtd do produto sai do foco quando o teclado fecha', () => {
  const c = src('src/components/CampoNumero.js');
  assert.match(c, /Keyboard\.addListener\('keyboardDidHide', \(\) => \{\n\s+if \(!focadoRef\.current\) return;\n\s+try \{ inputRef\.current && inputRef\.current\.blur\(\); \}/);
  assert.match(c, /ref=\{juntarRef\}/);
  const p = src('src/screens/ProdutoFormScreen.js');
  assert.equal((p.match(/\{\.\.\.PROPS_ARRASTE_ROLA_PAGINA\}\n\s+soltarAoFecharTeclado/g) || []).length, 3);
});

// ---------- #10: abertura do produto ----------

test('#10 produto, composições e histórico lidos juntos; carga auxiliar não repete em paralelo', () => {
  const p = src('src/screens/ProdutoFormScreen.js');
  assert.match(p, /const juntas = cargaProdutoEmParalelo\(db, editId, prodHistId\);/);
  for (const k of ['ingredientes', 'preparos', 'embalagens']) assert.match(p, new RegExp(`rowsOrThrow\\(await juntas\\.${k}\\)`));
  assert.match(p, /const hist = await juntas\.historico;/);
  assert.match(p, /if \(auxEmAndamentoRef\.current\) return auxEmAndamentoRef\.current;/);
  const corpo = p.slice(p.indexOf('async function loadProdutoImpl'), p.indexOf('// ========== COST CALCULATIONS'));
  assert.doesNotMatch(corpo, /await db\.getAllAsync/, 'nenhuma leitura em série na abertura');
});
