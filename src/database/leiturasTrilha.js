/**
 * Leituras da trilha (services/trilha.js → lerRetrato). Puro, testado em
 * __tests__/leiturasTrilha.test.mjs.
 *
 * Rodada UX 1.0.1: a trilha pedia ~10 das mesmas tabelas do Início com
 * colunas próprias ("SELECT id, nome, preco_venda FROM produtos"…) — chave
 * diferente no cache de leitura do supabaseDb, então nada era reaproveitado.
 * Agora usa o MESMO SQL do Início/Produtos (SQL_RECEITA + os SELECT * do
 * Início) e recorta em memória só os campos que a trilha guarda.
 * Mudou o SQL do Início? Mude aqui também (o teste confere).
 */
import { SQL_RECEITA } from './leiturasReceita';

export const SQL_TRILHA = {
  produtos: 'SELECT * FROM produtos',
  ingredientes: SQL_RECEITA.ingredientes,
  preparosItens: SQL_RECEITA.preparosItens,
  embalagensItens: SQL_RECEITA.embalagensItens,
  fixas: 'SELECT * FROM despesas_fixas',
  variaveis: 'SELECT * FROM despesas_variaveis',
  faturamento: 'SELECT * FROM faturamento_mensal',
  configuracao: 'SELECT * FROM configuracao',
  materias: SQL_RECEITA.materias,
  preparos: SQL_RECEITA.preparos,
  embalagens: SQL_RECEITA.embalagens,
  combos: 'SELECT id FROM delivery_combos',
  plataformas: 'SELECT id, taxa_plataforma, ativo FROM delivery_config',
  perfil: 'SELECT nome_negocio, telefone FROM perfil LIMIT 1',
  vendas: 'SELECT quantidade FROM vendas WHERE data = ?',
  vendasCombos: 'SELECT quantidade FROM vendas_combos WHERE data = ?',
};

/** Só os campos pedidos (o retrato vai para o AsyncStorage: fica enxuto). */
function recortar(rows, campos) {
  if (!rows) return null;
  return rows.map((r) => {
    const o = {};
    for (const c of campos) o[c] = r?.[c];
    return o;
  });
}

/**
 * Linhas lidas (null = leitura falhou) → retrato da trilha, com `null` nos
 * campos que não deu para ler.
 */
export function montarRetrato({ prods, ings, preps, embsProd, fixas, variaveis, fat, configs, insumos, preparos, embalagens, combos, plataformas, perfil, vendas, vendasCombos } = {}) {
  // Produto "com receita" = tem ingrediente, receita base ou embalagem (mesma
  // regra de missoesDerivadas: o cardápio importado entra sem receita).
  let produtos = null;
  if (prods && ings && preps && embsProd) {
    const comReceita = new Set([...ings, ...preps, ...embsProd].map((r) => String(r?.produto_id)));
    produtos = prods.map((p) => ({ id: p.id, nome: p.nome, preco_venda: p.preco_venda, temReceita: comReceita.has(String(p.id)) }));
  }
  let insumosDoPrimeiro = null;
  if (produtos && ings) {
    const primeiro = produtos.filter((p) => Number(p.preco_venda) > 0 && p.temReceita).sort((a, b) => Number(a.id) - Number(b.id))[0];
    insumosDoPrimeiro = primeiro ? ings.filter((i) => String(i?.produto_id) === String(primeiro.id)).map((i) => i.materia_prima_id) : [];
  }
  const soma = (rows) => rows.reduce((s, r) => s + (Number(r?.quantidade) || 0), 0);

  return {
    produtos,
    fixas: recortar(fixas, ['descricao', 'valor']),
    variaveis: recortar(variaveis, ['descricao', 'percentual']),
    faturamento: recortar(fat, ['mes', 'valor']),
    // Sem linha de configuração = sem lucro definido (não é erro).
    config: configs ? (configs[0] ? { lucro_desejado: configs[0].lucro_desejado } : { lucro_desejado: 0 }) : null,
    insumos: recortar(insumos, ['id', 'valor_pago', 'preco_por_kg', 'marca', 'updated_at']),
    insumosDoPrimeiro,
    preparos: preparos ? preparos.length : null,
    embalagens: embalagens ? embalagens.length : null,
    combos: combos ? combos.length : null,
    // App de entrega configurado: ativo e com a comissão preenchida (a
    // plataforma desconhecida nasce com a comissão em branco).
    plataformas: plataformas ? plataformas.filter((p) => Number(p?.ativo ?? 1) !== 0 && p?.taxa_plataforma != null).length : null,
    perfil: perfil ? (perfil[0] || {}) : null,
    // vendas_combos pode não existir em conta antiga: só as vendas bastam.
    vendasMesFechado: vendas ? soma(vendas) + soma(vendasCombos || []) : null,
  };
}
