/**
 * Trilha da Home (.specs/plans/trilha-home.design.md, aprovada em 22/12/2026).
 *
 * Regras puras (sem React, sem banco): etapas e paradas, a parada da vez,
 * pulos, o fechamento do mês e o resumo de cada parada. Testado em
 * __tests__/trilha.test.mjs.
 *
 * Entrada: um "retrato" simples da conta (ver lerRetrato em
 * src/services/trilha.js), as linhas da jornada (lerJornada) e a data de hoje.
 * A conclusão vem SEMPRE dos dados: não existe "marcar como feito". O que a
 * pessoa fez fora da trilha também conta.
 *
 * Leitura com erro: campo do retrato `null` = não deu para ler. Nunca vira
 * "não feito": juntarRetrato completa com o último retrato bom da conta, e
 * montarTrilha devolve null quando ainda falta o essencial (quem chama mostra
 * o último estado guardado).
 */
import { MARCA_VALOR_ESTIMADO } from './insumoDisplay';
import { categoriaFixa } from './onboardingV2';

// ── Datas ────────────────────────────────────────────────────────────────

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function dataValida(d) {
  const x = d instanceof Date ? d : new Date(d);
  return Number.isFinite(x.getTime()) ? x : new Date();
}

/** 'AAAA-MM' do mês da data (hora local). */
export function chaveMes(data) {
  const d = dataValida(data);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** 'AAAA-MM' do mês anterior ao da data. */
export function chaveMesAnterior(data) {
  const d = dataValida(data);
  const a = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  return chaveMes(a);
}

/** 'AAAA-MM' → 'novembro'. */
export function nomeDoMes(chave) {
  const m = Number(String(chave || '').slice(5, 7));
  return MESES[m - 1] || '';
}

// ── Formatação curta (resumos) ───────────────────────────────────────────

function milhar(n) {
  return String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** 12000 → 'R$ 12.000'; 3.27 → 'R$ 3,27' (centavos só abaixo de R$ 100). */
export function reais(v) {
  const n = Number(v) || 0;
  if (Math.abs(n) >= 100) return `R$ ${milhar(n)}`;
  return `R$ ${Math.abs(n).toFixed(2).replace('.', ',')}`;
}

/**
 * Passada final web 1.0.1 (print 007): com o olho fechado na Home, os R$ da
 * trilha aberta também somem ("R$ ••", o mesmo do resumo do mês).
 */
export function mascararReais(texto) {
  if (typeof texto !== 'string') return texto;
  return texto.replace(/R\$\s?-?[\d.,]*\d/g, 'R$ ••');
}

/** Cópia da trilha com os R$ dos resumos (etapas e paradas) escondidos. Pura. */
export function trilhaSemValores(trilha) {
  if (!trilha || !Array.isArray(trilha.etapas)) return trilha;
  return {
    ...trilha,
    etapas: trilha.etapas.map((e) => ({
      ...e,
      resumo: mascararReais(e.resumo),
      paradas: Array.isArray(e.paradas) ? e.paradas.map((p) => ({ ...p, resumo: mascararReais(p.resumo) })) : e.paradas,
    })),
  };
}

/** 0.15 → '15%'; 0.175 → '17,5%'. */
export function pct(frac) {
  const v = Math.round((Number(frac) || 0) * 1000) / 10;
  return `${String(v).replace('.', ',')}%`;
}

function plural(n, um, varios) {
  return `${n} ${n === 1 ? um : varios}`;
}

/** ['Aluguel', 'Luz', 'Gás', 'Internet'] → 'Aluguel, luz, gás e mais 1'. */
export function listaCurta(nomes, max = 3) {
  const limpos = (nomes || []).map((s) => String(s || '').trim()).filter(Boolean);
  if (!limpos.length) return '';
  const mostra = limpos.slice(0, max).map((s, i) => (i === 0 ? s.charAt(0).toUpperCase() + s.slice(1) : (/^[A-ZÀ-Ú]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1))));
  const resto = limpos.length - mostra.length;
  return resto > 0 ? `${mostra.join(', ')} e mais ${resto}` : mostra.join(', ');
}

// ── Etapas e paradas (ordem aprovada) ────────────────────────────────────

/**
 * acao: { rota, params?, via } — via 'ferramenta' (abrirFerramenta da Home),
 * 'pilha' (navigate na pilha do Início), 'raiz' (rota do RootStack) ou
 * 'aba' (outra aba). marca/missao: o que a Home grava ao abrir.
 */
export const PARADAS = {
  primeiro_preco: {
    titulo: 'Primeiro preço', icon: 'tag', podePular: false,
    botao: 'Calcular meu primeiro preço', porque: 'Com ele você descobre se o preço de hoje paga tudo.',
    pendente: 'Leva poucos minutos',
    acao: { rota: 'Entrada', via: 'pilha' },
  },
  faturamento: {
    titulo: 'Faturamento do mês', icon: 'trending-up', podePular: false,
    botao: 'Colocar quanto eu vendo', porque: 'É o que divide as contas entre tudo o que você vende.',
    pendente: 'Quanto você vende num mês',
    acao: { rota: 'FinanceiroMain', params: { secao: 'vendas' }, via: 'ferramenta' },
  },
  contas: {
    titulo: 'Contas fixas', icon: 'home', podePular: false,
    botao: 'Colocar minhas contas', porque: 'Cada conta entra um pouquinho em cada coisa que você vende.',
    pendente: 'Aluguel, luz, gás',
    acao: { rota: 'FinanceiroMain', params: { secao: 'custos' }, via: 'ferramenta' },
  },
  salario: {
    titulo: 'Seu salário', icon: 'dollar-sign', podePular: false,
    botao: 'Definir meu salário', porque: 'É ele que garante que o preço paga você também.',
    pendente: 'Quanto você quer tirar',
    acao: { rota: 'FinanceiroMain', params: { secao: 'custos' }, via: 'ferramenta' },
  },
  taxas: {
    titulo: 'Taxas', icon: 'percent', podePular: false,
    botao: 'Ver minhas taxas', porque: 'Maquininha e imposto saem de cada venda. Sem taxa, é só dizer.',
    pendente: 'Maquininha e apps',
    acao: { rota: 'FinanceiroMain', params: { secao: 'pagamento' }, via: 'ferramenta' },
  },
  lucro: {
    titulo: 'Lucro que você quer', icon: 'target', podePular: false,
    botao: 'Definir meu lucro', porque: 'É o que sobra para o negócio crescer, além do seu salário.',
    pendente: 'O que sobra para o negócio',
    acao: { rota: 'FinanceiroMain', params: { secao: 'lucro' }, via: 'ferramenta' },
  },
  conferir: {
    titulo: 'Conferir preços', icon: 'check-square', podePular: false,
    botao: 'Conferir os preços', porque: 'Alguns preços vieram da média do mercado. O seu pode ser outro.',
    pendente: 'Do seu primeiro produto',
    acao: { rota: 'Insumos', params: { screen: 'MateriasPrimas' }, via: 'aba' },
  },
  sem_preco: {
    titulo: 'Ingredientes sem preço', icon: 'shopping-bag', podePular: false,
    botao: 'Pôr os preços que faltam', porque: 'Ingrediente sem preço deixa o custo menor do que é.',
    pendente: 'Todos com o preço que você paga',
    acao: { rota: 'Insumos', params: { screen: 'MateriasPrimas' }, via: 'aba' },
  },
  // Tour v5 (110): meta de quantidade, "cadastrar uns 5 ingredientes".
  cinco_ingredientes: {
    titulo: 'Cadastrar 5 ingredientes', icon: 'apple', podePular: false,
    botao: 'Cadastrar um ingrediente', porque: 'Com os ingredientes que você mais usa, o próximo produto sai rapidinho.',
    pendente: 'Os que você mais usa',
    acao: { rota: 'MateriaPrimaForm', via: 'pilha' },
  },
  nota: {
    titulo: 'Subir uma nota fiscal', icon: 'file-text', podePular: true,
    botao: 'Subir uma nota', porque: 'Uma nota atualiza vários preços de uma vez.',
    pendente: 'Vários preços de uma vez',
    acao: { rota: 'ImportarNota', via: 'raiz' },
  },
  receita_base: {
    titulo: 'Criar a 1ª receita base', icon: 'pot', podePular: true,
    botao: 'Criar minha receita base', porque: 'Massa, recheio e calda feitos uma vez servem para vários produtos.',
    pendente: 'Massa, recheio, calda',
    acao: { rota: 'PreparoForm', via: 'pilha' },
  },
  cardapio: {
    titulo: 'Importar o cardápio pela foto', icon: 'camera', podePular: true,
    botao: 'Tirar foto do cardápio', porque: 'Seus produtos entram todos de uma vez, com o preço de hoje.',
    pendente: 'Seus produtos de uma vez',
    acao: { rota: 'Entrada', params: { modo: 'proximo', abrirCardapio: true }, via: 'pilha', novo: true },
  },
  tres_precos: {
    titulo: '3 produtos com preço', icon: 'list', podePular: false,
    botao: 'Calcular o próximo produto', porque: 'Com 3 preços sua tabela para o WhatsApp fica completa.',
    pendente: 'Seus campeões de venda',
    acao: { rota: 'Entrada', params: { modo: 'proximo' }, via: 'pilha', novo: true },
  },
  embalagens: {
    titulo: 'Embalagens', icon: 'package', podePular: true,
    botao: 'Cadastrar uma embalagem', porque: 'Caixinha e pote também custam. Entram no preço.',
    pendente: 'Caixinha, pote, sacola',
    acao: { rota: 'EmbalagemForm', via: 'pilha' },
  },
  delivery: {
    titulo: 'Delivery', icon: 'moped', podePular: true,
    botao: 'Configurar o delivery', porque: 'No app de entrega o preço precisa cobrir a taxa dele.',
    pendente: 'iFood e outros apps',
    acao: { rota: 'DeliveryHub', via: 'ferramenta' },
  },
  whatsapp: {
    titulo: 'Tabela no WhatsApp', icon: 'whatsapp', podePular: false,
    botao: 'Pôr nome e WhatsApp', porque: 'Sua tabela de preços sai com o nome do seu negócio.',
    pendente: 'Sua tabela com o seu nome',
    acao: { rota: 'Perfil', via: 'pilha' },
  },
  combos: {
    titulo: 'Combos e kits', icon: 'gift', podePular: true,
    botao: 'Montar um combo', porque: 'Combo bem montado vende mais sem perder lucro.',
    pendente: 'Junte produtos num kit',
    acao: { rota: 'CombosScreen', via: 'pilha' },
  },
  lista_compras: {
    titulo: 'Lista de compras', icon: 'shopping-cart', podePular: false,
    botao: 'Ver minha lista de compras', porque: 'Você vê quanto comprar e quanto vai gastar.',
    pendente: 'Quanto comprar e gastar',
    acao: { rota: 'ListaCompras', via: 'ferramenta', missao: 'lista_compras' },
  },
  vendas: {
    titulo: 'Vendas do mês', icon: 'clipboard', podePular: false,
    botao: 'Anotar as vendas', porque: 'Com as vendas, o app mostra quem mais dá lucro.',
    pendente: 'Quanto saiu de cada produto',
    acao: { rota: 'MatrizBCG', via: 'ferramenta' },
  },
  ranking: {
    titulo: 'Ver o ranking', icon: 'award', podePular: false,
    botao: 'Ver meu ranking', porque: 'Você vê o que vale empurrar e o que vale rever.',
    pendente: 'Quem mais dá lucro',
    acao: { rota: 'MatrizBCG', via: 'ferramenta', marca: 'ranking' },
  },
  fechamento: {
    titulo: 'Fechamento do mês', icon: 'calendar', podePular: false,
    botao: 'Fazer o fechamento', porque: 'Todo dia 1º você confere o mês que passou.',
    pendente: 'Todo dia 1º',
    acao: null, // o cartão do fechamento tem a lista própria
  },
};

export const ETAPAS = [
  { n: 0, key: 'primeiro_preco', titulo: 'Primeiro preço', comeca: 'O começo de tudo', paradas: ['primeiro_preco'],
    oQue: 'O preço do produto que você mais vende, com tudo dentro' },
  { n: 1, key: 'financeiro', titulo: 'Seu Financeiro', comeca: 'Começa depois do primeiro preço', paradas: ['faturamento', 'contas', 'salario', 'taxas', 'lucro'],
    oQue: 'Quanto entra e quanto sai no mês, para o preço pagar tudo' },
  { n: 2, key: 'ingredientes', titulo: 'Seus ingredientes', comeca: 'Começa depois do Financeiro', paradas: ['conferir', 'sem_preco', 'cinco_ingredientes', 'nota'],
    oQue: 'Os preços que você paga de verdade nas compras' },
  { n: 3, key: 'receitas', titulo: 'Suas receitas base', comeca: 'Começa depois dos ingredientes', paradas: ['receita_base'],
    oQue: 'Massa, recheio e calda que entram em vários produtos' },
  { n: 4, key: 'cardapio', titulo: 'Seu cardápio', comeca: 'Começa depois das receitas base', paradas: ['cardapio', 'tres_precos', 'embalagens', 'delivery'],
    oQue: 'Todos os seus produtos com preço, embalagem e delivery' },
  { n: 5, key: 'vender', titulo: 'Vender', comeca: 'Começa depois do cardápio', paradas: ['whatsapp', 'combos', 'lista_compras'],
    oQue: 'Tabela no WhatsApp, combos e a lista do mercado' },
  { n: 6, key: 'acompanhar', titulo: 'Acompanhar', comeca: 'Começa depois de vender', paradas: ['vendas', 'ranking', 'fechamento'],
    oQue: 'As vendas do mês, o que mais dá lucro e o fechamento' },
];

/** Quantos ingredientes a parada "Cadastrar 5 ingredientes" pede. */
export const META_INGREDIENTES = 5;

/** Chaves das paradas, na ordem da trilha. */
export const ORDEM = ETAPAS.flatMap((e) => e.paradas);

/** Etapas que contam no "etapa X de 6" (a 0 é o onboarding). */
export const TOTAL_ETAPAS = ETAPAS.length - 1;

// ── Fechamento do mês ────────────────────────────────────────────────────

export const ITENS_FECHAMENTO = [
  { key: 'vendas', titulo: (mesPassado) => `Vendas de ${mesPassado}`, icon: 'trending-up', acao: { rota: 'FinanceiroMain', params: { secao: 'vendas' }, via: 'ferramenta' } },
  { key: 'contas', titulo: () => 'Contas do mês', icon: 'home', acao: { rota: 'FinanceiroMain', params: { secao: 'custos' }, via: 'ferramenta' } },
  { key: 'salario', titulo: () => 'Seu salário', icon: 'dollar-sign', acao: { rota: 'FinanceiroMain', params: { secao: 'custos' }, via: 'ferramenta' } },
  { key: 'precos', titulo: () => 'Preços dos ingredientes que mais pesam', icon: 'refresh-cw', acao: { rota: 'AtualizarPrecos', via: 'atualizar' } },
];

// ── Retrato da conta ─────────────────────────────────────────────────────

/**
 * Campos do retrato (todos opcionais; null = leitura com erro):
 *   produtos: [{ id, nome, preco_venda, temReceita }]
 *   fixas: [{ descricao, valor }]   variaveis: [{ descricao, percentual }]
 *   faturamento: [{ mes, valor }]   config: { lucro_desejado } | null (sem linha)
 *   insumos: [{ id, valor_pago, preco_por_kg, marca, updated_at }]
 *   insumosDoPrimeiro: [materia_prima_id] (ingredientes do 1º produto com preço)
 *   preparos, embalagens, combos, plataformas: número
 *   perfil: { nome_negocio, telefone }
 *   vendasMesFechado: número (unidades anotadas no Ranking do mês que fechou)
 */
export const CAMPOS_RETRATO = [
  'produtos', 'fixas', 'variaveis', 'faturamento', 'config', 'insumos', 'insumosDoPrimeiro',
  'preparos', 'embalagens', 'combos', 'plataformas', 'perfil', 'vendasMesFechado',
];
// Sem estes a trilha não sabe nem a etapa 0/1: sem retrato anterior, não desenha.
const ESSENCIAIS = ['produtos', 'fixas', 'variaveis', 'faturamento'];

/**
 * Leitura nova com campos `null` (erro) completada pelo último retrato bom.
 * Nunca regride por causa de rede: o que não deu para ler fica como estava.
 */
export function juntarRetrato(novo, anterior) {
  const out = {};
  const n = novo && typeof novo === 'object' ? novo : {};
  const a = anterior && typeof anterior === 'object' ? anterior : {};
  for (const k of CAMPOS_RETRATO) {
    const temNovo = Object.prototype.hasOwnProperty.call(n, k) && n[k] !== null && n[k] !== undefined;
    // config: null legítimo (sem linha) vem como `false` do serviço.
    out[k] = temNovo ? n[k] : (Object.prototype.hasOwnProperty.call(a, k) ? a[k] : null);
  }
  return out;
}

/** O retrato tem o mínimo para desenhar a trilha? */
export function retratoUtil(r) {
  return !!r && ESSENCIAIS.every((k) => Array.isArray(r[k]));
}

function arr(v) { return Array.isArray(v) ? v : []; }
function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
function objeto(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function conjunto(v) {
  if (v instanceof Set) return v;
  return new Set(Array.isArray(v) ? v : []);
}

function produtosComPreco(r) {
  return arr(r.produtos).filter((p) => num(p?.preco_venda) > 0 && p?.temReceita)
    .sort((a, b) => num(a.id) - num(b.id));
}

function fixasDoNegocio(r) {
  return arr(r.fixas).filter((f) => num(f?.valor) > 0 && !['salario', 'estimativa'].includes(categoriaFixa(f?.descricao)));
}

function salarioTotal(r) {
  return arr(r.fixas).filter((f) => num(f?.valor) > 0 && categoriaFixa(f?.descricao) === 'salario')
    .reduce((s, f) => s + num(f.valor), 0);
}

function faturamentoMedio(r) {
  const meses = arr(r.faturamento).filter((f) => num(f?.valor) > 0);
  return meses.length ? meses.reduce((s, f) => s + num(f.valor), 0) / meses.length : 0;
}

function insumoEstimado(i) {
  return i?.marca === MARCA_VALOR_ESTIMADO;
}
function insumoSemPreco(i) {
  return !(num(i?.valor_pago) > 0) || !(num(i?.preco_por_kg) > 0);
}

/** Linhas da jornada (lerJornada) → { concluidas: Set, dados, erro }. */
function jornadaNormal(j) {
  const o = objeto(j);
  return { concluidas: conjunto(o.concluidas), dados: objeto(o.dados), erro: !!o.erro };
}

/** Pulos gravados na linha 'trilha' (só chaves de paradas que podem ser puladas). */
export function pulosDa(jornada) {
  const t = objeto(jornadaNormal(jornada).dados.trilha);
  return new Set(arr(t.pulos).filter((k) => PARADAS[k]?.podePular));
}

/** Dados da linha 'fechamento' do mês: { ultimo, mes, itens: Set }. */
export function fechamentoDados(jornada, hoje) {
  const f = objeto(jornadaNormal(jornada).dados.fechamento);
  const mes = chaveMes(hoje);
  const itens = f.mes === mes ? new Set(arr(f.itens)) : new Set();
  return { ultimo: typeof f.ultimo === 'string' ? f.ultimo : null, mes, itens };
}

/**
 * Cada parada: { feita, resumo, pend? } (resumo = feita; pend = o que falta). `feita` vem só dos dados (o pulo é tratado
 * em montarTrilha). `ciclo` = a trilha já virou o ciclo do mês (etapa 6 refeita
 * todo mês).
 */
export function avaliarParadas(r, jornada, hoje, { ciclo = false } = {}) {
  const j = jornadaNormal(jornada);
  const t = objeto(j.dados.trilha);
  const marcas = objeto(t.marcas);
  const mes = chaveMes(hoje);
  const mesFechado = chaveMesAnterior(hoje);
  const out = {};

  const comPreco = produtosComPreco(r);
  const primeiro = comPreco[0] || null;
  // Tour v6 (093): quem mantém o preço que já cobra tem esse preço gravado no
  // produto (R$ 30,00); a parada mostra o preço CERTO do 1º preço (R$ 36,79),
  // guardado nos dados da missão 'entrada' (EntradaScreen.finalizar).
  const ent = objeto(j.dados.entrada);
  const precoCerto = primeiro && num(ent.preco_certo) > 0 && String(ent.produto_id) === String(primeiro.id) ? num(ent.preco_certo) : null;
  out.primeiro_preco = {
    feita: comPreco.length >= 1 || j.concluidas.has('entrada'),
    // Tour v8 re-check (Android 46): o preço certo diferente do salvo vem
    // rotulado ("a R$ 1,40" parecia o preço gravado, que era R$ 1,30).
    resumo: !primeiro ? null
      : precoCerto && Math.round(precoCerto * 100) !== Math.round(num(primeiro.preco_venda) * 100)
        ? `${primeiro.nome}, preço certo ${reais(precoCerto)}`
        : `${primeiro.nome} a ${reais(primeiro.preco_venda)}`,
  };

  const fat = faturamentoMedio(r);
  out.faturamento = { feita: fat > 0, resumo: fat > 0 ? reais(fat) : null };

  const contas = fixasDoNegocio(r);
  out.contas = { feita: contas.length >= 1, resumo: contas.length ? listaCurta(contas.map((c) => c.descricao)) : null };

  const sal = salarioTotal(r);
  out.salario = { feita: sal > 0, resumo: sal > 0 ? `${reais(sal)} por mês` : null };

  // Taxas: qualquer linha de custo por venda conta, inclusive 0% (= "não uso").
  const vars = arr(r.variaveis);
  const totalVar = vars.reduce((s, v) => s + num(v?.percentual), 0);
  out.taxas = { feita: vars.length >= 1, resumo: vars.length ? (totalVar > 0 ? `${pct(totalVar)} de cada venda` : 'Sem taxa') : null };

  const lucro = num(r.config?.lucro_desejado);
  out.lucro = { feita: lucro > 0, resumo: lucro > 0 ? `${pct(lucro)} de cada venda` : null };

  // Etapa 2. Conferir: nenhum ingrediente do 1º produto com o valor estimado
  // da média do mercado (ou a missão "Já conferi" da Jornada).
  const insumos = arr(r.insumos);
  const doPrimeiro = new Set(arr(r.insumosDoPrimeiro).map(String));
  const estimadosDoPrimeiro = insumos.filter((i) => doPrimeiro.has(String(i?.id)) && insumoEstimado(i));
  const conferiu = j.concluidas.has('conferir_precos');
  out.conferir = {
    feita: conferiu || (!!primeiro && Array.isArray(r.insumos) && Array.isArray(r.insumosDoPrimeiro) && estimadosDoPrimeiro.length === 0),
    resumo: 'Preços conferidos',
    pend: estimadosDoPrimeiro.length ? plural(estimadosDoPrimeiro.length, 'com preço da média', 'com preço da média') : null,
  };
  const semPreco = insumos.filter(insumoSemPreco);
  out.sem_preco = {
    feita: Array.isArray(r.insumos) && semPreco.length === 0,
    resumo: 'Nenhum sem preço',
    pend: semPreco.length ? plural(semPreco.length, 'sem preço', 'sem preço') : null,
  };
  // Meta de quantidade (Tour v5, 110): 5 ingredientes cadastrados.
  const nIng = insumos.length;
  out.cinco_ingredientes = {
    feita: Array.isArray(r.insumos) && nIng >= META_INGREDIENTES,
    resumo: plural(nIng, 'ingrediente', 'ingredientes'),
    pend: `${Math.min(nIng, META_INGREDIENTES)} de ${META_INGREDIENTES}`,
  };
  out.nota = { feita: !!marcas.nota, resumo: marcas.nota ? 'Nota importada' : null };

  const preps = num(r.preparos);
  out.receita_base = { feita: preps >= 1, resumo: preps >= 1 ? plural(preps, 'receita base', 'receitas base') : null };

  // Etapa 4. Cardápio: importado pela foto (marca gravada ao salvar) ou a fila
  // antiga do cardápio na jornada (contas de antes da trilha).
  const filaAntiga = arr(objeto(j.dados.cardapio).itens).length > 0;
  out.cardapio = { feita: !!marcas.cardapio || filaAntiga, resumo: (marcas.cardapio || filaAntiga) ? 'Cardápio importado' : null };
  const n3 = comPreco.length;
  out.tres_precos = {
    feita: n3 >= 3 || j.concluidas.has('tres_precos'),
    resumo: plural(n3, 'produto com preço', 'produtos com preço'),
    pend: `${n3} de 3`,
  };
  const embs = num(r.embalagens);
  out.embalagens = { feita: embs >= 1, resumo: embs >= 1 ? plural(embs, 'embalagem', 'embalagens') : null };
  const plats = num(r.plataformas);
  out.delivery = { feita: plats >= 1, resumo: plats >= 1 ? plural(plats, 'app de entrega', 'apps de entrega') : null };

  // Etapa 5.
  const nome = String(r.perfil?.nome_negocio || '').trim();
  const fone = String(r.perfil?.telefone || '').replace(/\D/g, '');
  out.whatsapp = {
    feita: j.concluidas.has('negocio_whatsapp') || (!!nome && fone.length >= 10),
    resumo: nome || null,
  };
  const combos = num(r.combos);
  out.combos = { feita: combos >= 1, resumo: combos >= 1 ? plural(combos, 'combo', 'combos') : null };
  out.lista_compras = { feita: j.concluidas.has('lista_compras'), resumo: j.concluidas.has('lista_compras') ? 'Lista conferida' : null };

  // Etapa 6. Vendas: anotadas no Ranking para o mês que fechou (o Ranking
  // anota sempre o último mês fechado).
  const vendas = num(r.vendasMesFechado);
  out.vendas = {
    feita: vendas > 0,
    resumo: vendas > 0 ? `${plural(Math.round(vendas), 'venda', 'vendas')} em ${nomeDoMes(mesFechado)}` : null,
    pend: `As de ${nomeDoMes(mesFechado)}`,
  };
  const ranking = typeof t.ranking === 'string' ? t.ranking : null;
  const rankingOk = ciclo ? ranking === mes : !!ranking;
  out.ranking = { feita: rankingOk, resumo: rankingOk ? 'Ranking visto' : null };
  const fech = fechamentoDados(jornada, hoje);
  out.fechamento = { feita: fech.ultimo === mes, resumo: fech.ultimo === mes ? `${nomeDoMes(mesFechado).replace(/^./, (c) => c.toUpperCase())} fechado` : null };

  return out;
}

/**
 * A trilha inteira. → null se não dá para saber (retrato sem o essencial ou
 * jornada com erro): quem chama mostra o último estado guardado.
 *
 * → {
 *   etapas: [{ n, key, titulo, estado: 'done'|'cur'|'andamento'|'lock', feitas, total, resumo,
 *              paradas: [{ key, titulo, resumo, estado: 'done'|'pulada'|'cur'|'lock',
 *                          icon, acao, botao, porque, podePular }] }],
 *   atual: { etapa, parada } | null,   (a parada da vez no mapa)
 *   fechamento: { devido, mes, mesPassado, nomeMes, itens, feitos, completo },
 *   foco: 'fechamento' | 'parada' | 'em_dia',
 *   ciclo, completa, etapaAtual, total: TOTAL_ETAPAS, progresso: { feitas, total },
 * }
 */
export function montarTrilha({ retrato, jornada, hoje = new Date() } = {}) {
  const j = jornadaNormal(jornada);
  if (j.erro || !retratoUtil(retrato)) return null;
  const r = retrato;
  const pulos = pulosDa(jornada);
  const mes = chaveMes(hoje);
  const mesPassado = chaveMesAnterior(hoje);
  const fech = fechamentoDados(jornada, hoje);

  // 1ª passada: sem o ciclo, para saber se as etapas 0-5 estão feitas.
  const base = avaliarParadas(r, jornada, hoje, { ciclo: false });
  const ok = (k, av) => av[k].feita || pulos.has(k);
  const ate5 = ETAPAS.filter((e) => e.n <= 5).every((e) => e.paradas.every((k) => ok(k, base)));
  // Ciclo do mês: a etapa 6 já foi fechada uma vez (o fechamento só existe
  // depois de passar por ela ou de furar a fila) e as etapas 0-5 estão feitas.
  const ciclo = ate5 && !!fech.ultimo;
  const av = ciclo ? avaliarParadas(r, jornada, hoje, { ciclo: true }) : base;

  // Financeiro feito = a etapa 1 inteira (o fechamento revisa esses números).
  const financeiroFeito = ETAPAS[1].paradas.every((k) => ok(k, av));
  const inicio = typeof objeto(j.dados.trilha).inicio === 'string' ? objeto(j.dados.trilha).inicio : null;
  // Pendência fura a fila: do dia 1º até concluir. Conta que começou a trilha
  // neste mês não fecha o mês (ela acabou de pôr os números).
  let devido = av.fechamento.feita
    ? false
    : ciclo
      ? true
      : financeiroFeito && !!inicio && inicio < mes;

  // Parada da vez: a 1ª não feita (nem pulada) na ordem. No ciclo, só a etapa 6.
  const ordem = ciclo ? ETAPAS[6].paradas : ORDEM;
  let atualKey = ordem.find((k) => !ok(k, av)) || null;
  if (ciclo && devido) atualKey = 'fechamento';
  // Chegou ao fechamento pela trilha: ele é feito pelo cartão do fechamento.
  if (atualKey === 'fechamento') devido = true;

  const etapas = ETAPAS.map((e) => {
    const paradas = e.paradas.map((k) => {
      const def = PARADAS[k];
      const a = av[k];
      let estado = 'lock';
      if (a.feita) estado = 'done';
      else if (pulos.has(k)) estado = 'pulada';
      else if (k === atualKey) estado = 'cur';
      return {
        key: k, titulo: def.titulo, icon: def.icon, acao: def.acao, botao: def.botao, porque: def.porque,
        podePular: !!def.podePular, estado,
        resumo: estado === 'done' ? (a.resumo || '') : estado === 'pulada' ? 'Você não usa' : (a.pend || def.pendente),
      };
    });
    // Tour desktop v6 (002): na estradinha a parada da vez aparecia à
    // esquerda das já feitas (parecia que a pessoa voltou). Ordem de leitura:
    // feitas/puladas, a da vez, as que faltam; dentro de cada grupo, a de sempre.
    const RANK = { done: 0, pulada: 0, cur: 1, lock: 2 };
    const posicao = new Map(paradas.map((p, i) => [p.key, i]));
    paradas.sort((a, b) => (RANK[a.estado] - RANK[b.estado]) || (posicao.get(a.key) - posicao.get(b.key)));
    const feitas = paradas.filter((p) => p.estado === 'done' || p.estado === 'pulada').length;
    const total = paradas.length;
    const temAtual = paradas.some((p) => p.estado === 'cur');
    // Tour desktop v6 (007, 008): etapa com parada já feita não "começa
    // depois": está em andamento (cor de etapa ativa e "2 de 3 paradas").
    const estado = temAtual ? 'cur' : feitas === total ? 'done' : feitas > 0 ? 'andamento' : 'lock';
    let resumo;
    if (e.n === 0 && estado === 'done') resumo = av.primeiro_preco.resumo || 'Feito';
    else if (e.n === 6 && ciclo) resumo = `Todo mês · ${feitas} de ${total}`;
    // Tour desktop v6 (004): "Feito" destoava das outras ("4 de 4 paradas").
    else if (estado === 'done') resumo = `${total} de ${total} ${total === 1 ? 'parada' : 'paradas'}`;
    else if (estado === 'cur' || estado === 'andamento') resumo = `${feitas} de ${total} ${total === 1 ? 'parada' : 'paradas'}`;
    else resumo = e.comeca;
    return { n: e.n, key: e.key, titulo: e.titulo, oQue: e.oQue, estado, feitas, total, resumo, paradas };
  });

  const etapaDoAtual = atualKey ? ETAPAS.find((e) => e.paradas.includes(atualKey)).n : null;
  const itens = ITENS_FECHAMENTO.map((it) => {
    let feito = fech.itens.has(it.key);
    // Preços: algum ingrediente com o preço mexido neste mês também conta.
    if (!feito && it.key === 'precos') {
      feito = arr(r.insumos).some((i) => typeof i?.updated_at === 'string' && chaveMes(new Date(i.updated_at)) === mes);
    }
    return { key: it.key, titulo: it.titulo(nomeDoMes(mesPassado)), icon: it.icon, acao: it.acao, feito };
  });
  const feitosFech = itens.filter((i) => i.feito).length;

  const todas = etapas.flatMap((e) => e.paradas);
  const prog = { feitas: todas.filter((p) => p.estado === 'done' || p.estado === 'pulada').length, total: todas.length };

  return {
    etapas,
    atual: atualKey ? { etapa: etapaDoAtual, parada: atualKey } : null,
    fechamento: {
      devido, mes, mesPassado, nomeMes: nomeDoMes(mesPassado), itens, feitos: feitosFech, total: itens.length,
      completo: devido && feitosFech === itens.length,
    },
    foco: devido ? 'fechamento' : atualKey ? 'parada' : 'em_dia',
    ciclo,
    // Trilha percorrida inteira uma vez (etapas 0 a 5 e o 1º fechamento): sai
    // da Home e vira o cartão "Tudo em dia" (decisão de 22/12/2026).
    completa: ciclo,
    etapaAtual: ciclo ? 6 : (etapaDoAtual ?? 6),
    total: TOTAL_ETAPAS,
    progresso: prog,
  };
}

/**
 * Que etapas o mapa mostra. Fechado: a anterior (só o marco), a atual (com as
 * paradas) e a próxima (só o marco). Aberto: todas, com todas as paradas.
 * → [{ tipo: 'marco', etapa } | { tipo: 'parada', etapa, parada }]
 */
export function linhasDoMapa(trilha, { aberta = false } = {}) {
  if (!trilha) return [];
  const atual = trilha.etapaAtual;
  const out = [];
  for (const e of trilha.etapas) {
    const visivel = aberta || (e.n >= atual - 1 && e.n <= atual + 1);
    if (!visivel) continue;
    out.push({ tipo: 'marco', etapa: e });
    const comParadas = aberta || e.n === atual;
    // Etapa 0 tem uma parada só, igual ao marco: feita, o marco basta.
    const soOMarco = e.n === 0 && e.estado === 'done';
    if (comParadas && !soOMarco) for (const p of e.paradas) out.push({ tipo: 'parada', etapa: e, parada: p });
  }
  return out;
}

/**
 * O que a Home mostra da trilha (decisão de 22/12/2026, o mapa inteiro tomava
 * a tela):
 * - 'fechamento': do dia 1º até concluir, o cartão do fechamento fura a fila;
 * - 'em_dia': trilha completa, só o cartão pequeno "Tudo em dia";
 * - 'faixa': a faixa baixa com a etapa atual e o cartão da parada da vez.
 */
export function modoNaHome(trilha) {
  if (!trilha) return null;
  if (trilha.foco === 'fechamento') return 'fechamento';
  if (trilha.completa || !trilha.atual) return 'em_dia';
  return 'faixa';
}

/**
 * A faixa baixa da Home: só a etapa atual, as paradas dela (discos na
 * estradinha) e a parada da vez.
 * → { etapa: { n, titulo }, rotulo: 'Etapa 1 de 6', progresso: '2 de 5 paradas',
 *     paradas: [{ key, titulo, icon, estado }], atual: parada | null } | null
 */
export function faixaDaTrilha(trilha) {
  if (!trilha || !Array.isArray(trilha.etapas)) return null;
  const e = trilha.etapas.find((x) => x.n === trilha.etapaAtual) || trilha.etapas[trilha.etapas.length - 1];
  if (!e) return null;
  const paradas = e.paradas.map((p) => ({ key: p.key, titulo: p.titulo, icon: p.icon, estado: p.estado }));
  const atual = trilha.atual && trilha.atual.etapa === e.n ? e.paradas.find((p) => p.key === trilha.atual.parada) || null : null;
  return {
    etapa: { n: e.n, titulo: e.titulo },
    rotulo: e.n === 0 ? 'O começo de tudo' : `Etapa ${e.n} de ${trilha.total}`,
    // Tour v6 (322/339): etapa de uma parada só ("0 de 1 parada") não diz
    // nada e cortava a linha ("0 de 1 par…"): sem contagem.
    progresso: e.total > 1 ? `${e.feitas} de ${e.total} paradas` : '',
    paradas,
    atual,
  };
}

/** Texto do topo: "Sua trilha, etapa 1 de 6" / "Seu mês, fechamento de novembro". */
export function textoDoTopo(trilha) {
  if (!trilha) return '';
  if (trilha.ciclo) {
    if (trilha.foco === 'fechamento') return `Seu mês, fechamento de ${trilha.fechamento.nomeMes}`;
    // Trilha completa: fora do dia do fechamento, a Home mostra "Tudo em dia".
    return 'Seu mês está em dia';
  }
  // Tour v6 (326): na etapa 0 o topo dizia "etapa 1 de 6" com o cartão na 0.
  if (!(Number(trilha.etapaAtual) > 0)) return 'Sua trilha, o começo de tudo';
  return `Sua trilha, etapa ${trilha.etapaAtual} de ${trilha.total}`;
}

/**
 * O que mudou de um estado para o outro (para a Precí pular e a estrada
 * pintar). → { concluiu: chave da parada que saiu da vez | null, fechouEtapa: bool }
 */
export function mudancaDaTrilha(antes, depois) {
  const a = antes?.atual?.parada || null;
  if (!antes || !depois || !a) return { concluiu: null, fechouEtapa: false };
  const p = depois.etapas.flatMap((e) => e.paradas).find((x) => x.key === a);
  const concluiu = p && (p.estado === 'done' || p.estado === 'pulada') ? a : null;
  if (!concluiu) return { concluiu: null, fechouEtapa: false };
  const etapa = depois.etapas.find((e) => e.paradas.some((x) => x.key === a));
  return { concluiu, fechouEtapa: !!etapa && etapa.estado === 'done' };
}

/** Grava um pulo (dados da linha 'trilha'). Parada que não pode ser pulada: sem mudança. */
export function comPulo(dadosTrilha, parada) {
  const d = objeto(dadosTrilha);
  if (!PARADAS[parada]?.podePular) return d;
  const pulos = new Set(arr(d.pulos));
  pulos.add(parada);
  return { ...d, pulos: [...pulos] };
}

/** Marca um item do fechamento do mês (dados da linha 'fechamento'). */
export function comItemFechamento(dadosFechamento, item, hoje = new Date()) {
  const d = objeto(dadosFechamento);
  const mes = chaveMes(hoje);
  const itens = new Set(d.mes === mes ? arr(d.itens) : []);
  if (ITENS_FECHAMENTO.some((i) => i.key === item)) itens.add(item);
  return { ...d, mes, itens: [...itens] };
}

/**
 * Tour v5 (316 "não entendi as etapas", 117 "senti falta da Precí"): a fala da
 * Precí no topo da trilha inteira. `chegou` = acabou de sair da Entrada com o
 * 1º preço (a Home abre a trilha sozinha uma vez). → { texto, reacao } | null
 */
export function falaDoMapa(trilha, { chegou = false } = {}) {
  if (!trilha) return null;
  if (chegou) return { texto: 'Seu primeiro preço tá pronto e agora a trilha mostra, passo a passo, o resto do app', reacao: 'bora' };
  if (trilha.foco === 'fechamento') return { texto: 'O mês virou e antes de seguir a gente fecha o mês que passou, são 4 coisinhas', reacao: 'calendario' };
  if (trilha.foco === 'em_dia' || !trilha.atual) return { texto: 'Trilha feita de ponta a ponta, agora todo dia 1º a gente fecha o mês junto', reacao: 'trofeu' };
  if (trilha.etapaAtual === 0) return { texto: 'Tudo começa pelo primeiro preço, toque na parada amarela que eu vou junto', reacao: 'bora' };
  return { texto: `Cada etapa é um pedaço do app e você está na ${trilha.etapaAtual}, toque na parada amarela para seguir`, reacao: 'aponta' };
}

/**
 * Onde a parada da vez fica.
 * Tour v6 (313): o cartão da etapa dizia "3 de 4 paradas" (feitas) e logo
 * abaixo "parada 1 de 4" (posição), duas contagens que pareciam brigar. Agora
 * o texto conta o mesmo que o cartão: quantas faltam ("Etapa 2, seus
 * ingredientes · faltam 2 paradas" / "· última parada").
 * → { etapa, titulo, posicao, total, faltam, texto } | null
 */
export function posicaoDaParada(trilha) {
  if (!trilha || !trilha.atual) return null;
  const e = trilha.etapas.find((x) => x.n === trilha.atual.etapa);
  if (!e) return null;
  const i = e.paradas.findIndex((p) => p.key === trilha.atual.parada);
  if (i < 0) return null;
  const total = e.paradas.length;
  const feitas = Number.isFinite(e.feitas) ? e.feitas
    : e.paradas.filter((p) => p.estado === 'done' || p.estado === 'pulada').length;
  const faltam = Math.max(1, total - feitas);
  const quanto = faltam === 1 ? 'última parada' : `faltam ${faltam} paradas`;
  const texto = e.n === 0 ? 'O começo de tudo' : `Etapa ${e.n}, ${e.titulo.charAt(0).toLowerCase()}${e.titulo.slice(1)} · ${quanto}`;
  return { etapa: e.n, titulo: e.titulo, posicao: i + 1, total, faltam, texto };
}

/**
 * Tour v7 desktop (006): ao abrir a trilha inteira no navegador, para onde rolar.
 * A parada da vez (amarela) é o que a Precí manda tocar: se ela cabe na tela
 * junto com o começo da trilha, mostra a trilha do começo ('caixa'); senão,
 * centraliza a parada ('atual'). null = já está tudo à vista, não rola.
 * Medidas em px relativas à janela (getBoundingClientRect).
 * @param {{ topoCaixa:number, topoAtual?:number|null, baseAtual?:number|null, alturaJanela:number, barra?:number }} m
 */
export function alvoDaRolagemDaTrilha({ topoCaixa, topoAtual = null, baseAtual = null, alturaJanela, barra = 84 } = {}) {
  const alto = Number(alturaJanela) || 0;
  if (!alto || !Number.isFinite(topoCaixa)) return null;
  const temAtual = Number.isFinite(topoAtual) && Number.isFinite(baseAtual);
  if (temAtual) {
    const atualVisivel = topoAtual >= barra && baseAtual <= alto - 16;
    if (atualVisivel) return null;
    // Cabe do começo da trilha até a parada da vez: mostra os dois.
    if (baseAtual - topoCaixa <= alto - barra - 16) return 'caixa';
    return 'atual';
  }
  // Sem parada da vez medida: o comportamento de antes (só o começo).
  if (topoCaixa < 64 || topoCaixa > alto - 120) return 'caixa';
  return null;
}

// ── Foco na trilha (Rodada UX 1.0.1, 24/12/2026) ─────────────────────────

/** Quantas etapas estão feitas (estado 'done'). Trilha ausente → null. */
export function etapasConcluidas(trilha) {
  if (!trilha || !Array.isArray(trilha.etapas)) return null;
  return trilha.etapas.filter((e) => e && e.estado === 'done').length;
}

/** Conta nova o bastante para o foco na trilha (dias desde a criação). */
export const FOCO_DIAS_CONTA_NOVA = 14;

/**
 * Quem está começando de verdade vê a Home com o resto escurecido e o
 * próximo passo destacado, até tocar em "Ver tudo". "Começando" = menos de
 * 3 etapas feitas E no máximo 1 produto com preço de venda E (se a data de
 * criação da conta for conhecida) conta com menos de 14 dias. Etapa só fica
 * 'done' com todas as paradas, então conta antiga com dezenas de produtos
 * precificados ainda teria < 3 etapas: sem esses dois filtros, a Home de
 * quem já usa o app ficava escurecida (revisão UX 1.0.1, #1).
 */
export function deveFocarTrilha({ etapasConcluidas: n, focoDispensado, prodsComPreco, contaCriadaEm, agora } = {}) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return false;
  if (n >= 3 || focoDispensado) return false;
  if ((Number(prodsComPreco) || 0) > 1) return false;
  const criada = contaCriadaEm ? Date.parse(contaCriadaEm) : NaN;
  if (Number.isFinite(criada)) {
    const ref = Number.isFinite(agora) ? agora : Date.now();
    if (ref - criada >= FOCO_DIAS_CONTA_NOVA * 24 * 60 * 60 * 1000) return false;
  }
  return true;
}

/** AsyncStorage: "Ver tudo" tocado nesta conta. */
export function chaveFocoDispensado(uid) {
  return `trilha:foco-dispensado:${uid || '-'}`;
}
