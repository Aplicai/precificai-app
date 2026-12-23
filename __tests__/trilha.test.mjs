/**
 * Testes — trilha da Home (.specs/plans/trilha-home.design.md):
 * regras puras de src/utils/trilha.js (etapas, ordem, pulos, virada de mês,
 * leitura com erro e resumos).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const T = await import('../src/utils/trilha.js');
const { MARCA_VALOR_ESTIMADO } = await import('../src/utils/insumoDisplay.js');

const DEZ22 = new Date(2026, 11, 22, 10);
const JAN01 = new Date(2027, 0, 1, 9);
const JAN15 = new Date(2027, 0, 15, 9);
const FEV01 = new Date(2027, 1, 1, 9);

// Conta que acabou de sair da Entrada: 1º preço feito, mais nada.
function retratoNovo(extra = {}) {
  return {
    produtos: [{ id: 1, nome: 'Brigadeiro', preco_venda: 3.27, temReceita: true }],
    fixas: [], variaveis: [], faturamento: [], config: { lucro_desejado: 0 },
    insumos: [{ id: 10, valor_pago: 20, preco_por_kg: 5, marca: MARCA_VALOR_ESTIMADO, updated_at: '2026-12-01T10:00:00Z' }],
    insumosDoPrimeiro: [10], preparos: 0, embalagens: 0, combos: 0, plataformas: 0,
    perfil: { nome_negocio: '', telefone: '' }, vendasMesFechado: 0,
    ...extra,
  };
}

// 5 ingredientes com preço (parada "Cadastrar 5 ingredientes", Tour v5 110).
const CINCO = [10, 11, 12, 13, 14].map((id) => ({ id, valor_pago: 20, preco_por_kg: 5, marca: '', updated_at: '2026-12-01T10:00:00Z' }));

// Financeiro completo.
const FIN = {
  faturamento: [{ mes: 'Nov', valor: 12000 }, { mes: 'Out', valor: 0 }],
  fixas: [{ descricao: 'Aluguel', valor: 800 }, { descricao: 'Luz', valor: 120 }, { descricao: 'Gás', valor: 90 }, { descricao: 'Seu salário', valor: 3000 }],
  variaveis: [{ descricao: 'Taxa da maquininha', percentual: 0.03 }, { descricao: 'Imposto', percentual: 0.06 }],
  config: { lucro_desejado: 0.15 },
};

// Tudo das etapas 0 a 5 feito pelos dados.
function retratoCompleto(extra = {}) {
  return retratoNovo({
    ...FIN,
    produtos: [1, 2, 3].map((id) => ({ id, nome: `P${id}`, preco_venda: 10, temReceita: true })),
    insumos: CINCO,
    preparos: 2, embalagens: 1, combos: 1, plataformas: 1,
    perfil: { nome_negocio: 'Doces da Ana', telefone: '(11) 98888-7777' },
    vendasMesFechado: 0,
    ...extra,
  });
}

const jornada = ({ concluidas = ['entrada'], dados = {} } = {}) => ({ concluidas: new Set(concluidas), dados, erro: false });
const marcasTudo = { trilha: { marcas: { nota: '2026-12-02', cardapio: '2026-12-02' }, inicio: '2026-12' } };
const jornadaCompleta = (dados = {}) => jornada({ concluidas: ['entrada', 'lista_compras'], dados: { ...marcasTudo, ...dados } });

const parada = (t, k) => t.etapas.flatMap((e) => e.paradas).find((p) => p.key === k);
const montar = (retrato, j = jornada(), hoje = DEZ22) => T.montarTrilha({ retrato, jornada: j, hoje });

// ── Estrutura ────────────────────────────────────────────────────────────

test('etapas e paradas na ordem aprovada (0 a 6)', () => {
  assert.deepEqual(T.ETAPAS.map((e) => e.titulo), ['Primeiro preço', 'Seu Financeiro', 'Seus ingredientes', 'Suas receitas base', 'Seu cardápio', 'Vender', 'Acompanhar']);
  assert.deepEqual(T.ORDEM, [
    'primeiro_preco', 'faturamento', 'contas', 'salario', 'taxas', 'lucro', 'conferir', 'sem_preco', 'cinco_ingredientes', 'nota',
    'receita_base', 'cardapio', 'tres_precos', 'embalagens', 'delivery', 'whatsapp', 'combos', 'lista_compras',
    'vendas', 'ranking', 'fechamento',
  ]);
  assert.equal(T.TOTAL_ETAPAS, 6);
});

test('só as paradas com * podem ser puladas', () => {
  const puladas = T.ORDEM.filter((k) => T.PARADAS[k].podePular);
  assert.deepEqual(puladas.sort(), ['cardapio', 'combos', 'delivery', 'embalagens', 'nota', 'receita_base'].sort());
});

test('toda parada tem título, ícone Streamline, botão e porquê, sem caixa-alta nem travessão', () => {
  const icones = readFileSync(new URL('../src/components/icons/streamlineData.js', import.meta.url), 'utf8');
  for (const k of T.ORDEM) {
    const p = T.PARADAS[k];
    assert.ok(p.titulo && p.botao && p.porque && p.pendente, k);
    assert.ok(icones.includes(`"${p.icon}":`), `${k}: ícone ${p.icon} fora do Streamline`);
    for (const t of [p.titulo, p.botao, p.porque, p.pendente]) {
      assert.ok(!/[—–]/.test(t), `${k}: travessão em "${t}"`);
      assert.notEqual(t, t.toUpperCase(), `${k}: caixa-alta em "${t}"`);
      assert.ok(!/\b(cmv|markup|margem)\b/i.test(t), `${k}: jargão em "${t}"`);
    }
  }
  for (const it of T.ITENS_FECHAMENTO) assert.ok(icones.includes(`"${it.icon}":`), it.key);
});

test('toda ação abre uma rota que existe (navegador) e tem título no WebHeader', () => {
  const nav = readFileSync(new URL('../src/navigation/AppNavigator.js', import.meta.url), 'utf8');
  const web = readFileSync(new URL('../src/components/web/WebHeader.js', import.meta.url), 'utf8');
  const acoes = [...T.ORDEM.map((k) => T.PARADAS[k].acao).filter(Boolean), ...T.ITENS_FECHAMENTO.map((i) => i.acao)];
  for (const a of acoes) {
    const rota = a.via === 'aba' ? a.params.screen : a.rota;
    assert.ok(new RegExp(`name="${rota}"`).test(nav) || new RegExp(`'${rota}'`).test(nav), `rota ${rota} não existe`);
    assert.ok(web.includes(`'${rota}':`), `WebHeader.ROUTE_TITLES sem ${rota}`);
  }
});

// ── Conclusão pelos dados, etapa por etapa ───────────────────────────────

test('etapa 0: 1º preço vem do produto com preço e receita (ou da missão entrada)', () => {
  const semPreco = retratoNovo({ produtos: [{ id: 1, nome: 'Bolo', preco_venda: 30, temReceita: false }] });
  let t = montar(semPreco, jornada({ concluidas: [] }));
  assert.equal(t.atual.parada, 'primeiro_preco');
  assert.equal(t.etapaAtual, 0);
  t = montar(semPreco, jornada({ concluidas: ['entrada'] }));
  assert.equal(parada(t, 'primeiro_preco').estado, 'done');
  t = montar(retratoNovo(), jornada({ concluidas: [] }));
  assert.equal(parada(t, 'primeiro_preco').estado, 'done');
  assert.equal(parada(t, 'primeiro_preco').resumo, 'Brigadeiro a R$ 3,27');
  assert.equal(t.etapas[0].resumo, 'Brigadeiro a R$ 3,27');
});

test('etapa 1: faturamento, contas fixas, salário, taxas (ou "não uso") e lucro', () => {
  let t = montar(retratoNovo());
  assert.equal(t.atual.parada, 'faturamento');
  assert.equal(t.etapaAtual, 1);
  t = montar(retratoNovo({ faturamento: FIN.faturamento }));
  assert.equal(t.atual.parada, 'contas');
  // Só o salário não conta como conta fixa; a estimativa do Preço rápido também não.
  t = montar(retratoNovo({ faturamento: FIN.faturamento, fixas: [{ descricao: 'Seu salário', valor: 3000 }, { descricao: 'Gastos do mês (estimativa)', valor: 500 }] }));
  assert.equal(t.atual.parada, 'contas');
  assert.equal(parada(t, 'salario').estado, 'done');
  t = montar(retratoNovo({ faturamento: FIN.faturamento, fixas: FIN.fixas }));
  assert.equal(t.atual.parada, 'taxas');
  // Linha de 0% = disse que não tem taxa: conta como feita.
  t = montar(retratoNovo({ faturamento: FIN.faturamento, fixas: FIN.fixas, variaveis: [{ descricao: 'Taxas por venda (ajuste depois)', percentual: 0 }] }));
  assert.equal(parada(t, 'taxas').estado, 'done');
  assert.equal(parada(t, 'taxas').resumo, 'Sem taxa');
  assert.equal(t.atual.parada, 'lucro');
  t = montar(retratoNovo(FIN));
  assert.equal(t.etapas[1].estado, 'done');
  assert.equal(t.atual.parada, 'conferir');
  assert.equal(t.etapaAtual, 2);
});

test('etapa 2: conferir (sem valor estimado no 1º produto), sem preço, 5 ingredientes, nota fiscal', () => {
  let t = montar(retratoNovo(FIN));
  assert.equal(t.atual.parada, 'conferir');
  assert.equal(parada(t, 'conferir').resumo, '1 com preço da média');
  // "Já conferi" da Jornada também vale.
  t = montar(retratoNovo(FIN), jornada({ concluidas: ['entrada', 'conferir_precos'] }));
  assert.equal(parada(t, 'conferir').estado, 'done');
  const insumos = [
    { id: 10, valor_pago: 20, preco_por_kg: 5, marca: '' },
    { id: 11, valor_pago: 0, preco_por_kg: 0, marca: '' },
  ];
  t = montar(retratoNovo({ ...FIN, insumos }));
  assert.equal(parada(t, 'conferir').estado, 'done');
  assert.equal(t.atual.parada, 'sem_preco');
  assert.equal(parada(t, 'sem_preco').resumo, '1 sem preço');
  t = montar(retratoNovo({ ...FIN, insumos: [insumos[0]] }));
  assert.equal(t.atual.parada, 'cinco_ingredientes');
  assert.equal(parada(t, 'cinco_ingredientes').resumo, '1 de 5');
  t = montar(retratoNovo({ ...FIN, insumos: CINCO }));
  assert.equal(parada(t, 'cinco_ingredientes').estado, 'done');
  assert.equal(parada(t, 'cinco_ingredientes').resumo, '5 ingredientes');
  assert.equal(t.atual.parada, 'nota');
  t = montar(retratoNovo({ ...FIN, insumos: CINCO }), jornada({ dados: { trilha: { marcas: { nota: '2026-12-20' } } } }));
  assert.equal(parada(t, 'nota').estado, 'done');
  assert.equal(parada(t, 'nota').resumo, 'Nota importada');
  assert.equal(t.atual.parada, 'receita_base');
});

test('etapas 3 e 4: receita base, cardápio, 3 preços, embalagens, delivery', () => {
  const base = { ...FIN, insumos: CINCO };
  const j = jornada({ dados: { trilha: { marcas: { nota: 'x' } } } });
  let t = montar(retratoNovo({ ...base, preparos: 2 }), j);
  assert.equal(parada(t, 'receita_base').resumo, '2 receitas base');
  assert.equal(t.atual.parada, 'cardapio');
  // A fila antiga do cardápio (contas de antes da trilha) também prova a importação.
  t = montar(retratoNovo({ ...base, preparos: 1 }), jornada({ dados: { trilha: { marcas: { nota: 'x' } }, cardapio: { itens: [{ id: 'a', pedido: 'Bolo' }] } } }));
  assert.equal(parada(t, 'cardapio').estado, 'done');
  assert.equal(t.atual.parada, 'tres_precos');
  assert.equal(parada(t, 'tres_precos').resumo, '1 de 3');
  const tres = [1, 2, 3].map((id) => ({ id, nome: `P${id}`, preco_venda: 10, temReceita: true }));
  const semReceita = { id: 9, nome: 'Do cardápio', preco_venda: 25, temReceita: false };
  t = montar(retratoNovo({ ...base, preparos: 1, produtos: [tres[0], tres[1], semReceita] }), jornada({ dados: { trilha: { marcas: { nota: 'x', cardapio: 'x' } } } }));
  assert.equal(t.atual.parada, 'tres_precos', 'produto sem receita não conta como preço');
  t = montar(retratoNovo({ ...base, preparos: 1, produtos: tres, embalagens: 3 }), jornada({ dados: { trilha: { marcas: { nota: 'x', cardapio: 'x' } } } }));
  assert.equal(parada(t, 'embalagens').resumo, '3 embalagens');
  assert.equal(t.atual.parada, 'delivery');
  t = montar(retratoNovo({ ...base, preparos: 1, produtos: tres, embalagens: 3, plataformas: 2 }), jornada({ dados: { trilha: { marcas: { nota: 'x', cardapio: 'x' } } } }));
  assert.equal(parada(t, 'delivery').resumo, '2 apps de entrega');
  assert.equal(t.etapas[4].estado, 'done');
  assert.equal(t.atual.parada, 'whatsapp');
});

test('etapa 5: WhatsApp (nome + telefone ou missão), combos e lista de compras (missão)', () => {
  const r = retratoCompleto({ perfil: { nome_negocio: 'Doces', telefone: '1199' }, combos: 0 });
  let t = montar(r, jornada({ dados: marcasTudo }));
  assert.equal(t.atual.parada, 'whatsapp');
  t = montar(r, jornada({ concluidas: ['entrada', 'negocio_whatsapp'], dados: marcasTudo }));
  assert.equal(parada(t, 'whatsapp').estado, 'done');
  assert.equal(t.atual.parada, 'combos');
  t = montar(retratoCompleto(), jornada({ dados: marcasTudo }));
  assert.equal(parada(t, 'whatsapp').resumo, 'Doces da Ana');
  assert.equal(t.atual.parada, 'lista_compras');
  assert.equal(T.PARADAS.lista_compras.acao.missao, 'lista_compras');
});

test('etapa 6: vendas do mês que fechou, ranking aberto pela trilha, fechamento', () => {
  let t = montar(retratoCompleto(), jornadaCompleta());
  assert.equal(t.atual.parada, 'vendas');
  assert.equal(t.etapaAtual, 6);
  assert.equal(parada(t, 'vendas').resumo, 'As de novembro');
  t = montar(retratoCompleto({ vendasMesFechado: 120 }), jornadaCompleta());
  assert.equal(parada(t, 'vendas').resumo, '120 vendas em novembro');
  assert.equal(t.atual.parada, 'ranking');
  assert.equal(T.PARADAS.ranking.acao.marca, 'ranking');
  t = montar(retratoCompleto({ vendasMesFechado: 120 }), jornadaCompleta({ trilha: { ...marcasTudo.trilha, ranking: '2026-12' } }));
  assert.equal(t.atual.parada, 'fechamento');
  assert.equal(t.ciclo, false);
  // Chegar ao fechamento pela trilha abre o cartão do fechamento (mesmo no mês em que começou).
  assert.equal(t.foco, 'fechamento');
  assert.equal(t.fechamento.devido, true);
});

// ── Ordem, uma parada da vez ─────────────────────────────────────────────

test('a parada da vez é a 1ª não feita; as seguintes ficam bloqueadas; feitas lá na frente aparecem feitas', () => {
  const t = montar(retratoNovo({ faturamento: FIN.faturamento, embalagens: 2 }));
  assert.equal(t.atual.parada, 'contas');
  const estados = t.etapas[1].paradas.map((p) => p.estado);
  assert.deepEqual(estados, ['done', 'cur', 'lock', 'lock', 'lock']);
  assert.equal(parada(t, 'embalagens').estado, 'done');
  assert.equal(t.etapas[1].estado, 'cur');
  assert.equal(t.etapas[1].resumo, '1 de 5 paradas');
  // Tour desktop v6 (007/008): etapa sem parada feita "começa depois"; com
  // alguma feita (embalagens, na etapa 4) está em andamento, nunca "começa depois".
  for (const e of t.etapas.slice(2)) {
    if (e.feitas === 0) { assert.equal(e.estado, 'lock'); assert.match(e.resumo, /^Começa depois/); }
    else { assert.equal(e.estado, 'andamento'); assert.equal(e.resumo, `${e.feitas} de ${e.total} ${e.total === 1 ? 'parada' : 'paradas'}`); }
  }
  assert.equal(t.etapas[4].estado, 'andamento');
  assert.equal(t.etapas.filter((e) => e.estado === 'cur').length, 1);
  assert.equal(t.etapas.flatMap((e) => e.paradas).filter((p) => p.estado === 'cur').length, 1);
});

test('tour desktop v6 (002): na etapa, as feitas vêm antes da parada da vez e das que faltam', () => {
  const t = montar(retratoNovo({ faturamento: FIN.faturamento, embalagens: 2 }));
  const ordemEstado = { done: 0, pulada: 0, cur: 1, lock: 2 };
  for (const e of t.etapas) {
    const r = e.paradas.map((p) => ordemEstado[p.estado]);
    assert.deepEqual(r, [...r].sort((a, b) => a - b), `etapa ${e.n}`);
  }
  // Etapa 4: embalagens (feita) vem antes de cardápio (ainda não).
  assert.equal(t.etapas[4].paradas[0].key, 'embalagens');
});

// ── Pulos ────────────────────────────────────────────────────────────────

test('pular: parada com * vira "pulada" (feita, outro ícone) e a trilha anda', () => {
  const base = { ...FIN, insumos: CINCO };
  let dadosTrilha = T.comPulo({}, 'nota');
  dadosTrilha = T.comPulo(dadosTrilha, 'receita_base');
  assert.deepEqual(dadosTrilha.pulos.sort(), ['nota', 'receita_base']);
  const t = montar(retratoNovo(base), jornada({ dados: { trilha: dadosTrilha } }));
  assert.equal(parada(t, 'nota').estado, 'pulada');
  assert.equal(parada(t, 'nota').resumo, 'Você não usa');
  assert.equal(t.etapas[2].estado, 'done');
  assert.equal(t.atual.parada, 'cardapio');
  // Dado de verdade vence o pulo.
  const t2 = montar(retratoNovo({ ...base, preparos: 1 }), jornada({ dados: { trilha: dadosTrilha } }));
  assert.equal(parada(t2, 'receita_base').estado, 'done');
});

test('pular parada sem * não muda nada (nem gravado à mão)', () => {
  assert.deepEqual(T.comPulo({ pulos: [] }, 'salario'), { pulos: [] });
  const t = montar(retratoNovo({ faturamento: FIN.faturamento, fixas: [{ descricao: 'Aluguel', valor: 1 }] }), jornada({ dados: { trilha: { pulos: ['salario', 'taxas'] } } }));
  assert.equal(t.atual.parada, 'salario');
  assert.equal(parada(t, 'taxas').estado, 'lock');
});

// ── Fechamento do mês ────────────────────────────────────────────────────

test('fechamento fura a fila do dia 1º até concluir (Financeiro feito, trilha de mês anterior)', () => {
  const r = retratoNovo(FIN);
  const j = jornada({ dados: { trilha: { inicio: '2026-12' } } });
  // Dezembro: começou a trilha agora, sem fechamento.
  assert.equal(montar(r, j, DEZ22).foco, 'parada');
  // 1º de janeiro: fechamento de dezembro na frente.
  let t = montar(r, j, JAN01);
  assert.equal(t.foco, 'fechamento');
  assert.equal(t.fechamento.devido, true);
  assert.equal(t.fechamento.nomeMes, 'dezembro');
  assert.equal(t.fechamento.itens[0].titulo, 'Vendas de dezembro');
  assert.equal(t.atual.parada, 'conferir', 'a parada da vez no mapa continua a mesma');
  // Dia 15, ainda não fechou: continua na frente.
  assert.equal(montar(r, j, JAN15).foco, 'fechamento');
  // Fechou janeiro: sai da frente.
  const fechado = jornada({ dados: { trilha: { inicio: '2026-12' }, fechamento: { ultimo: '2027-01' } } });
  assert.equal(montar(r, fechado, JAN15).foco, 'parada');
  // Fevereiro: volta.
  assert.equal(montar(r, fechado, FEV01).foco, 'fechamento');
  assert.equal(montar(r, fechado, FEV01).fechamento.nomeMes, 'janeiro');
});

test('sem o Financeiro completo (ou sem início gravado) não tem fechamento', () => {
  const j = jornada({ dados: { trilha: { inicio: '2026-11' } } });
  assert.equal(montar(retratoNovo({ faturamento: FIN.faturamento }), j, JAN01).foco, 'parada');
  assert.equal(montar(retratoNovo(FIN), jornada(), JAN01).foco, 'parada');
});

test('itens do fechamento: marcados ao abrir, valem só no mês; preços contam pelo dado', () => {
  let d = T.comItemFechamento({ ultimo: '2026-12' }, 'vendas', JAN01);
  d = T.comItemFechamento(d, 'contas', JAN01);
  d = T.comItemFechamento(d, 'qualquer', JAN01);
  assert.deepEqual(d, { ultimo: '2026-12', mes: '2027-01', itens: ['vendas', 'contas'] });
  // Mês seguinte: a lista recomeça.
  assert.deepEqual(T.comItemFechamento(d, 'salario', FEV01).itens, ['salario']);

  const r = retratoNovo({ ...FIN, insumos: [{ id: 10, valor_pago: 20, preco_por_kg: 5, marca: '', updated_at: '2027-01-03T12:00:00Z' }] });
  const j = jornada({ dados: { trilha: { inicio: '2026-12' }, fechamento: { mes: '2027-01', itens: ['vendas', 'contas'] } } });
  let t = montar(r, j, JAN15);
  assert.deepEqual(t.fechamento.itens.map((i) => i.feito), [true, true, false, true]);
  assert.equal(t.fechamento.feitos, 3);
  assert.equal(t.fechamento.completo, false);
  const j2 = jornada({ dados: { trilha: { inicio: '2026-12' }, fechamento: { mes: '2027-01', itens: ['vendas', 'contas', 'salario'] } } });
  t = montar(r, j2, JAN15);
  assert.equal(t.fechamento.completo, true, 'os 4 feitos: o serviço grava o mês como fechado');
  // Itens marcados em dezembro não valem em janeiro.
  const velho = jornada({ dados: { trilha: { inicio: '2026-11' }, fechamento: { mes: '2026-12', itens: ['vendas', 'contas', 'salario', 'precos'] } } });
  assert.equal(montar(retratoNovo(FIN), velho, JAN01).fechamento.feitos, 0);
});

test('ciclo do mês: depois da etapa 6, ranking e fechamento voltam todo mês', () => {
  const r = retratoCompleto({ vendasMesFechado: 50 });
  const dados = { trilha: { ...marcasTudo.trilha, ranking: '2026-12' }, fechamento: { ultimo: '2026-12' } };
  let t = montar(r, jornadaCompleta(dados), DEZ22);
  assert.equal(t.ciclo, true);
  assert.equal(t.foco, 'em_dia');
  assert.equal(t.atual, null);
  assert.equal(T.textoDoTopo(t), 'Seu mês está em dia');
  // Janeiro: o fechamento fura a fila; ranking de dezembro não vale mais.
  t = montar(r, jornadaCompleta(dados), JAN01);
  assert.equal(t.foco, 'fechamento');
  assert.equal(t.atual.parada, 'fechamento');
  assert.equal(parada(t, 'ranking').estado, 'lock');
  assert.equal(T.textoDoTopo(t), 'Seu mês, fechamento de dezembro');
  // Fechou janeiro: próximas são as vendas de dezembro (já anotadas) e o ranking.
  t = montar(r, jornadaCompleta({ ...dados, fechamento: { ultimo: '2027-01' } }), JAN15);
  assert.equal(t.atual.parada, 'ranking');
  assert.equal(t.etapas[6].resumo, 'Todo mês · 2 de 3');
});

// ── Na Home: faixa baixa, fechamento e "Tudo em dia" (22/12/2026) ─────────

test('Home: faixa baixa só com a etapa atual, as paradas dela e a parada da vez', () => {
  const t = montar(retratoNovo({ faturamento: FIN.faturamento }));
  assert.equal(T.modoNaHome(t), 'faixa');
  assert.equal(t.completa, false);
  const f = T.faixaDaTrilha(t);
  assert.deepEqual(f.etapa, { n: 1, titulo: 'Seu Financeiro' });
  assert.equal(f.rotulo, 'Etapa 1 de 6');
  assert.equal(f.progresso, '1 de 5 paradas');
  assert.deepEqual(f.paradas.map((p) => p.estado), ['done', 'cur', 'lock', 'lock', 'lock']);
  assert.equal(f.atual.key, 'contas');
  assert.equal(f.atual.botao, 'Colocar minhas contas', 'o cartão da parada da vez continua o mesmo');
  // Etapa 0 (conta sem o 1º preço): uma parada só.
  const zero = T.faixaDaTrilha(montar(retratoNovo({ produtos: [] }), jornada({ concluidas: [] })));
  assert.equal(zero.rotulo, 'O começo de tudo');
  // Tour v6 (322/339): etapa de uma parada só não mostra "0 de 1 parada".
  assert.equal(zero.progresso, '');
  assert.equal(zero.atual.key, 'primeiro_preco');
  assert.equal(T.faixaDaTrilha(null), null);
  assert.equal(T.modoNaHome(null), null);
});

test('Home: etapa 6 ainda andando continua na faixa (a trilha só sai depois do 1º fechamento)', () => {
  const t = montar(retratoCompleto(), jornadaCompleta());
  assert.equal(t.atual.parada, 'vendas');
  assert.equal(t.completa, false);
  assert.equal(T.modoNaHome(t), 'faixa');
  assert.equal(T.faixaDaTrilha(t).progresso, '0 de 3 paradas');
});

test('Home: trilha completa sai da Home ("Tudo em dia"); no dia 1º o fechamento fura a fila', () => {
  const r = retratoCompleto({ vendasMesFechado: 50 });
  const dados = { trilha: { ...marcasTudo.trilha, ranking: '2026-12' }, fechamento: { ultimo: '2026-12' } };
  let t = montar(r, jornadaCompleta(dados), DEZ22);
  assert.equal(t.completa, true);
  assert.equal(T.modoNaHome(t), 'em_dia');
  // 1º de janeiro: o fechamento de dezembro aparece como sempre.
  t = montar(r, jornadaCompleta(dados), JAN01);
  assert.equal(t.completa, true);
  assert.equal(T.modoNaHome(t), 'fechamento');
  // Fechou janeiro, ranking do mês ainda não visto: continua fora da Home
  // (o ranking do mês fica como link no cartão "Tudo em dia").
  t = montar(r, jornadaCompleta({ ...dados, fechamento: { ultimo: '2027-01' } }), JAN15);
  assert.equal(t.atual.parada, 'ranking');
  assert.equal(T.modoNaHome(t), 'em_dia');
  // Fechamento furando a fila antes de completar a trilha: não é "completa".
  const meio = montar(retratoNovo(FIN), jornada({ dados: { trilha: { inicio: '2026-12' } } }), JAN01);
  assert.equal(meio.completa, false);
  assert.equal(T.modoNaHome(meio), 'fechamento');
});

test('abas e menu do computador seguem a ordem da trilha', () => {
  const nav = readFileSync(new URL('../src/navigation/AppNavigator.js', import.meta.url), 'utf8');
  const abas = [...nav.matchAll(/<Tab\.Screen name="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(abas, ['Início', 'Insumos', 'Preparos', 'Embalagens', 'Produtos', 'Mais']);
  const side = readFileSync(new URL('../src/components/web/Sidebar.js', import.meta.url), 'utf8');
  const cadastro = side.slice(side.indexOf("label: 'Cadastro'"), side.indexOf("label: 'Análises'"));
  const itens = [...cadastro.matchAll(/label: '([^']+)', icon/g)].map((m) => m[1]);
  assert.deepEqual(itens, ['Painel geral', 'Ingredientes', 'Receitas base', 'Embalagens', 'Produtos', 'Combos / Kits']);
});

// ── Leitura com erro ─────────────────────────────────────────────────────

test('leitura com erro: jornada com erro ou retrato sem o essencial → null (mostra o guardado)', () => {
  assert.equal(T.montarTrilha({ retrato: retratoNovo(), jornada: { erro: true } }), null);
  assert.equal(T.montarTrilha({ retrato: { ...retratoNovo(), produtos: null }, jornada: jornada() }), null);
  assert.equal(T.montarTrilha({ retrato: null, jornada: jornada() }), null);
});

test('juntarRetrato: campo que não deu para ler fica como no último retrato bom (nunca regride)', () => {
  const bom = retratoCompleto();
  const comErro = { ...retratoNovo(), fixas: null, preparos: null, perfil: null, faturamento: FIN.faturamento };
  const r = T.juntarRetrato(comErro, bom);
  assert.deepEqual(r.fixas, bom.fixas);
  assert.equal(r.preparos, bom.preparos);
  assert.deepEqual(r.perfil, bom.perfil);
  assert.deepEqual(r.produtos, comErro.produtos, 'o que leu de novo vale');
  // Sem retrato anterior, o campo fica null (e o essencial faltando = sem trilha).
  const sozinho = T.juntarRetrato({ produtos: null }, null);
  assert.equal(sozinho.produtos, null);
  assert.equal(T.retratoUtil(sozinho), false);
  // Salário lido com erro não volta a ser parada da vez.
  const antes = montar(retratoNovo(FIN));
  const depois = montar(T.juntarRetrato({ ...retratoNovo(FIN), fixas: null }, retratoNovo(FIN)));
  assert.equal(depois.atual.parada, antes.atual.parada);
});

// ── Mapa, topo e animação ────────────────────────────────────────────────

test('mapa mostra a etapa anterior, a atual (com paradas) e a próxima; aberto mostra tudo', () => {
  const t = montar(retratoNovo({ faturamento: FIN.faturamento, fixas: FIN.fixas.slice(0, 3) }));
  const linhas = T.linhasDoMapa(t);
  assert.deepEqual(linhas.map((l) => (l.tipo === 'marco' ? `#${l.etapa.n}` : l.parada.key)),
    ['#0', '#1', 'faturamento', 'contas', 'salario', 'taxas', 'lucro', '#2']);
  const todas = T.linhasDoMapa(t, { aberta: true });
  assert.equal(todas.filter((l) => l.tipo === 'marco').length, 7);
  // A etapa 0 feita fica só no marco (a parada é a mesma coisa).
  assert.equal(todas.filter((l) => l.tipo === 'parada').length, T.ORDEM.length - 1);
  const semPreco = montar(retratoNovo({ produtos: [] }), jornada({ concluidas: [] }));
  assert.deepEqual(T.linhasDoMapa(semPreco).map((l) => (l.tipo === 'marco' ? `#${l.etapa.n}` : l.parada.key)), ['#0', 'primeiro_preco', '#1']);
  assert.deepEqual(T.linhasDoMapa(null), []);
  assert.equal(T.textoDoTopo(t), 'Sua trilha, etapa 1 de 6');
});

test('mudancaDaTrilha: parada da vez concluída (pulo) e etapa fechada (comemora)', () => {
  const antes = montar(retratoNovo({ faturamento: FIN.faturamento, fixas: FIN.fixas.slice(0, 3) }));
  const depois = montar(retratoNovo({ faturamento: FIN.faturamento, fixas: FIN.fixas }));
  assert.deepEqual(T.mudancaDaTrilha(antes, depois), { concluiu: 'salario', fechouEtapa: false });
  const fim = montar(retratoNovo(FIN));
  const quase = montar(retratoNovo({ ...FIN, config: { lucro_desejado: 0 } }));
  assert.deepEqual(T.mudancaDaTrilha(quase, fim), { concluiu: 'lucro', fechouEtapa: true });
  assert.deepEqual(T.mudancaDaTrilha(antes, antes), { concluiu: null, fechouEtapa: false });
  assert.deepEqual(T.mudancaDaTrilha(null, antes), { concluiu: null, fechouEtapa: false });
});

// ── Resumos ──────────────────────────────────────────────────────────────

test('resumos curtos de quem vende comida', () => {
  const t = montar(retratoNovo(FIN));
  assert.equal(parada(t, 'faturamento').resumo, 'R$ 12.000');
  assert.equal(parada(t, 'contas').resumo, 'Aluguel, luz, gás');
  assert.equal(parada(t, 'salario').resumo, 'R$ 3.000 por mês');
  assert.equal(parada(t, 'taxas').resumo, '9% de cada venda');
  assert.equal(parada(t, 'lucro').resumo, '15% de cada venda');
  assert.equal(t.etapas[1].resumo, '5 de 5 paradas');
  // Pendente: o que falta, com exemplo.
  const novo = montar(retratoNovo());
  assert.equal(parada(novo, 'faturamento').resumo, 'Quanto você vende num mês');
  assert.equal(parada(novo, 'contas').resumo, 'Aluguel, luz, gás');
});

test('formatação: reais, porcentagem, lista e meses', () => {
  assert.equal(T.reais(12000), 'R$ 12.000');
  assert.equal(T.reais(1234567.8), 'R$ 1.234.568');
  assert.equal(T.reais(3.27), 'R$ 3,27');
  assert.equal(T.pct(0.175), '17,5%');
  assert.equal(T.listaCurta(['Aluguel', 'Luz', 'Gás', 'Internet', 'Água']), 'Aluguel, luz, gás e mais 2');
  assert.equal(T.listaCurta([]), '');
  assert.equal(T.chaveMes(DEZ22), '2026-12');
  assert.equal(T.chaveMesAnterior(JAN01), '2026-12');
  assert.equal(T.nomeDoMes('2027-03'), 'março');
});

// ── Tour v5: trilha que se entende (316, 117) ─────────────────────────────

test('cada etapa diz o que se faz nela, sem jargão nem travessão', () => {
  for (const e of T.ETAPAS) {
    assert.ok(e.oQue && e.oQue.length <= 70, e.key);
    assert.doesNotMatch(e.oQue, /[—–]|\bcmv\b|markup|margem/i, e.key);
  }
  const t = montar(retratoNovo(FIN));
  assert.equal(t.etapas[2].oQue, T.ETAPAS[2].oQue);
});

test('falaDoMapa: a Precí explica a trilha (chegada, etapa, fechamento, em dia)', () => {
  const vozOk = (f) => {
    assert.ok(f.texto.length <= 96, f.texto);
    assert.doesNotMatch(f.texto, /[.!?]\s+\S/, f.texto);
  };
  const t = montar(retratoNovo(FIN));
  let f = T.falaDoMapa(t);
  vozOk(f);
  assert.match(f.texto, /na 2,/);
  f = T.falaDoMapa(t, { chegou: true });
  vozOk(f);
  assert.equal(f.reacao, 'bora');
  const zero = montar(retratoNovo({ produtos: [] }), jornada({ concluidas: [] }));
  vozOk(T.falaDoMapa(zero));
  const meio = montar(retratoNovo(FIN), jornada({ dados: { trilha: { inicio: '2026-12' } } }), JAN01);
  assert.equal(T.falaDoMapa(meio).reacao, 'calendario');
  const dados = { trilha: { ...marcasTudo.trilha, ranking: '2026-12' }, fechamento: { ultimo: '2026-12' } };
  const emDia = montar(retratoCompleto({ vendasMesFechado: 50 }), jornadaCompleta(dados), DEZ22);
  assert.equal(T.falaDoMapa(emDia).reacao, 'trofeu');
  vozOk(T.falaDoMapa(emDia));
  assert.equal(T.falaDoMapa(null), null);
});

// Tour v6 (313): uma contagem só, a mesma do cartão da etapa (quantas faltam).
test('posicaoDaParada: "Etapa 2, seus ingredientes · faltam 2 paradas"', () => {
  const t = montar(retratoNovo({ ...FIN, insumos: [{ id: 10, valor_pago: 20, preco_por_kg: 5, marca: '' }] }));
  const p = T.posicaoDaParada(t);
  assert.deepEqual({ etapa: p.etapa, posicao: p.posicao, total: p.total }, { etapa: 2, posicao: 3, total: 4 });
  assert.equal(p.faltam, 2);
  assert.equal(p.texto, 'Etapa 2, seus ingredientes · faltam 2 paradas');
  assert.doesNotMatch(p.texto, /parada \d de \d/);
  const zero = montar(retratoNovo({ produtos: [] }), jornada({ concluidas: [] }));
  assert.equal(T.posicaoDaParada(zero).texto, 'O começo de tudo');
  assert.equal(T.posicaoDaParada(null), null);
});

test('tour desktop v6 (004): etapa de uma parada só, feita, diz "1 de 1 parada" (não "Feito")', () => {
  const t = montar(retratoCompleto(), jornadaCompleta());
  const feitasDeUma = t.etapas.filter((e) => e.n !== 0 && e.estado === 'done' && e.total === 1);
  assert.ok(feitasDeUma.length > 0, 'espera ao menos uma etapa de uma parada feita');
  for (const e of feitasDeUma) assert.equal(e.resumo, '1 de 1 parada');
  for (const e of t.etapas.filter((x) => x.n !== 0 && x.estado === 'done' && x.total > 1 && !/^Todo mês/.test(x.resumo))) {
    assert.equal(e.resumo, `${e.total} de ${e.total} paradas`);
  }
});

test('tour v7 (006): abrir a trilha mira a parada da vez', () => {
  const f = T.alvoDaRolagemDaTrilha;
  // Parada da vez 2 telas abaixo do começo → centraliza a parada.
  assert.equal(f({ topoCaixa: 300, topoAtual: 1900, baseAtual: 1980, alturaJanela: 800 }), 'atual');
  // Começo + parada cabem na tela, mas a parada está fora → mostra do começo.
  assert.equal(f({ topoCaixa: 300, topoAtual: 850, baseAtual: 930, alturaJanela: 800 }), 'caixa');
  // Parada já à vista → não rola.
  assert.equal(f({ topoCaixa: 100, topoAtual: 400, baseAtual: 480, alturaJanela: 800 }), null);
  // Parada embaixo da barra verde do topo → rola.
  assert.notEqual(f({ topoCaixa: -900, topoAtual: 40, baseAtual: 120, alturaJanela: 800 }), null);
  // Sem parada medida: igual a antes (só rola se o começo não está à vista).
  assert.equal(f({ topoCaixa: 20, alturaJanela: 800 }), 'caixa');
  assert.equal(f({ topoCaixa: 200, alturaJanela: 800 }), null);
  assert.equal(f({ topoCaixa: 200, alturaJanela: 0 }), null);
});
