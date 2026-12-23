/**
 * Regras puras da faixa com dica da Precí (decisão do Erick, 22/12/2026: a
 * Precí sempre presente nas telas principais, não só na tela vazia).
 * .specs/plans/preci-interacoes.md, seção "Faixa com dica".
 *
 * Cada tela (lista) mostra no topo do conteúdo a Precí pequena + UMA linha.
 * A linha sai dos dados da tela quando há algo a resolver (lembrete.*, com
 * {qtd}/{dias}); senão, uma dica que varia (dica.<tela>). Minimizável: vira o
 * rostinho, lembrado por tela no aparelho.
 * Sem React/RN: __tests__/preciFaixa.test.mjs.
 */

/** Telas com a faixa. Fora: pagamento/assinatura, erro técnico, Home (já tem a trilha). */
export const TELAS_FAIXA = ['ingredientes', 'receitas', 'produtos', 'embalagens', 'combos', 'lista_compras'];

/** Último preço de ingrediente mexido há esse tanto de dias ou mais: hora de conferir. */
export const DIAS_PRECO_VELHO = 30;

/** Fala da faixa (com os valores) cabe em ~2 linhas no celular de 360 px. */
export const MAX_FAIXA = 72;

/** Prefixo da chave no AsyncStorage: uma por tela. */
export const PREFIXO_MINIMIZADA = 'preci_faixa_minimizada_';

export function chaveFaixaMinimizada(tela) {
  return `${PREFIXO_MINIMIZADA}${tela}`;
}

const n = (v) => {
  const x = Number(v);
  return Number.isFinite(x) && x > 0 ? Math.floor(x) : 0;
};

/** "1 produto" / "3 produtos". */
export function qtdDe(qtd, singular, plural) {
  const q = n(qtd);
  return `${q} ${q === 1 ? singular : plural}`;
}

/** Data do banco (ISO ou "AAAA-MM-DD HH:MM:SS") → ms; inválida → NaN. */
function ms(d) {
  if (d instanceof Date) return d.getTime();
  if (d == null || d === '') return NaN;
  if (typeof d === 'number') return d;
  const t = String(d).trim().replace(' ', 'T');
  return new Date(t).getTime();
}

/**
 * Dias desde a data mais recente da lista (o último preço mexido). Nenhuma
 * data válida → null (não sabe: não fala de preço velho).
 */
export function diasDesdeUltima(datas, agora = Date.now()) {
  let max = NaN;
  for (const d of Array.isArray(datas) ? datas : []) {
    const t = ms(d);
    if (Number.isFinite(t) && !(t <= max)) max = t;
  }
  if (!Number.isFinite(max)) return null;
  const dias = Math.floor((Number(agora) - max) / 86400000);
  return dias < 0 ? 0 : dias;
}

/**
 * A faixa aparece agora? Nunca: carregando, erro de carga ou lista do cache
 * (erro técnico), buscando, filtrando ou selecionando em massa (a pessoa está
 * no meio de uma tarefa), tela vazia (o EmptyState já tem a Precí) ou outro
 * aviso da Precí na mesma tela (ex.: o "Opa, prejuízo!" em Produtos).
 */
export function faixaVisivel({
  carregando = false, erro = false, offline = false, buscando = false, filtrando = false,
  selecionando = false, vazio = false, outroAviso = false,
} = {}) {
  return !(carregando || erro || offline || buscando || filtrando || selecionando || vazio || outroAviso);
}

const dica = (tela) => ({ chave: `dica.${tela}`, valores: {}, acao: null });

/**
 * A linha da tela: { chave, valores, acao } (acao = o que o botão do balão
 * faz, a tela liga ao seu handler; null = sem botão). Uma pendência por vez,
 * a mais importante primeiro; sem pendência, a dica da tela.
 *
 * resumo por tela (contagens da lista inteira, sem busca/filtro):
 * - ingredientes: { semPreco, estimados, diasUltimoPreco }
 *   semPreco = sem preço OU com o preço estimado do kit ("sem o seu preço",
 *   mesmo critério do antigo PrecosZeradosBanner, que a faixa substituiu).
 * - produtos: { abaixo, semPreco, podeFiltrar } (abaixo = lucro na faixa
 *   vermelha, prejuízo incluído). Falta a receita já tem o chip da lista: não repete.
 * - receitas: { semRendimento, semCusto }
 * - embalagens: { semPreco }
 * - combos: { abaixoDoCusto, semPreco }
 * - lista_compras: só dica.
 */
export function dicaDaTela(tela, resumo = {}) {
  const r = resumo || {};
  switch (tela) {
    case 'ingredientes': {
      if (n(r.semPreco) > 0) {
        return {
          chave: 'lembrete.precos',
          valores: { qtd: qtdDe(r.semPreco, 'ingrediente', 'ingredientes') },
          acao: n(r.estimados) > 0 ? 'so_estimados' : null,
        };
      }
      const dias = r.diasUltimoPreco == null ? null : Number(r.diasUltimoPreco);
      if (Number.isFinite(dias) && dias >= DIAS_PRECO_VELHO) {
        return { chave: 'lembrete.preco_velho', valores: { dias: String(Math.floor(dias)) }, acao: 'importar_nota' };
      }
      return dica(tela);
    }
    case 'produtos': {
      // Tour v6 (146/218): prejuízo (margem < 0) é mais grave que "preço baixo".
      if (n(r.prejuizo) > 0) {
        return {
          chave: 'lembrete.produtos_prejuizo',
          valores: { qtd: qtdDe(r.prejuizo, 'produto', 'produtos') },
          acao: r.podeFiltrar ? 'filtro_abaixo' : null,
        };
      }
      if (n(r.abaixo) > 0) {
        return {
          chave: 'lembrete.produtos_abaixo',
          valores: { qtd: qtdDe(r.abaixo, 'produto', 'produtos') },
          acao: r.podeFiltrar ? 'filtro_abaixo' : null,
        };
      }
      if (n(r.semPreco) > 0) {
        return {
          chave: 'lembrete.produtos_sem_preco',
          valores: { qtd: qtdDe(r.semPreco, 'produto', 'produtos') },
          acao: r.podeFiltrar ? 'filtro_sem_preco' : null,
        };
      }
      return dica(tela);
    }
    case 'receitas': {
      if (n(r.semRendimento) > 0) {
        return { chave: 'lembrete.receitas_sem_rendimento', valores: { qtd: qtdDe(r.semRendimento, 'receita base', 'receitas base') }, acao: null };
      }
      if (n(r.semCusto) > 0) {
        return { chave: 'lembrete.receitas_sem_custo', valores: { qtd: qtdDe(r.semCusto, 'receita base', 'receitas base') }, acao: null };
      }
      return dica(tela);
    }
    case 'embalagens': {
      if (n(r.semPreco) > 0) {
        return { chave: 'lembrete.embalagens_sem_preco', valores: { qtd: qtdDe(r.semPreco, 'embalagem', 'embalagens') }, acao: null };
      }
      return dica(tela);
    }
    case 'combos': {
      if (n(r.abaixoDoCusto) > 0) {
        return { chave: 'lembrete.combos_abaixo_custo', valores: { qtd: qtdDe(r.abaixoDoCusto, 'combo', 'combos') }, acao: null };
      }
      if (n(r.semPreco) > 0) {
        return { chave: 'lembrete.combos_sem_preco', valores: { qtd: qtdDe(r.semPreco, 'combo', 'combos') }, acao: null };
      }
      return dica(tela);
    }
    case 'lista_compras':
      return dica(tela);
    default:
      return null;
  }
}

/** Texto do botão de cada ação (link no balão). */
export const ROTULO_ACAO = {
  so_estimados: 'Ver quais são',
  importar_nota: 'Subir uma nota',
  filtro_abaixo: 'Ver quais são',
  filtro_sem_preco: 'Ver quais são',
};

// ── Resumos a partir das linhas da tela (puros, testados) ───────────────────

const MARCA_ESTIMADA = '__VALOR_ESTIMADO_KIT__';

/** Ingredientes: linhas de materias_primas (todas, antes de busca/filtro). */
export function resumoIngredientes(linhas, agora = Date.now()) {
  const l = Array.isArray(linhas) ? linhas : [];
  let semPreco = 0;
  let estimados = 0;
  for (const m of l) {
    const estimado = m && m.marca === MARCA_ESTIMADA;
    if (estimado) estimados++;
    if (estimado || !(Number(m && m.preco_por_kg) > 0)) semPreco++;
  }
  return { semPreco, estimados, diasUltimoPreco: diasDesdeUltima(l.map((m) => m && m.updated_at), agora) };
}

/** Receitas base: sem rendimento (não dá para dividir o custo) e sem custo (sem ingrediente com preço). */
export function resumoReceitas(linhas) {
  let semRendimento = 0;
  let semCusto = 0;
  for (const p of Array.isArray(linhas) ? linhas : []) {
    if (!(Number(p && p.rendimento_total) > 0)) semRendimento++;
    else if (!(Number(p && p.custo_por_kg) > 0)) semCusto++;
  }
  return { semRendimento, semCusto };
}

export function resumoEmbalagens(linhas) {
  let semPreco = 0;
  for (const e of Array.isArray(linhas) ? linhas : []) if (!(Number(e && e.preco_unitario) > 0)) semPreco++;
  return { semPreco };
}

/** Combos: com itens e preço abaixo do custo dos itens, ou com itens e sem preço. */
export function resumoCombos(combos) {
  let abaixoDoCusto = 0;
  let semPreco = 0;
  for (const c of Array.isArray(combos) ? combos : []) {
    if (!c || !Array.isArray(c.itens) || c.itens.length === 0) continue;
    const preco = Number(c.preco_venda);
    const custo = Number(c.custo);
    if (!(preco > 0)) semPreco++;
    else if (Number.isFinite(custo) && custo - preco >= 0.005) abaixoDoCusto++;
  }
  return { abaixoDoCusto, semPreco };
}

// ── Minimizada (por tela, no aparelho) ──────────────────────────────────────

export async function lerFaixaMinimizada(storage, tela) {
  try {
    if (!storage || !tela) return false;
    return (await storage.getItem(chaveFaixaMinimizada(tela))) === '1';
  } catch (_) {
    return false;
  }
}

export async function salvarFaixaMinimizada(storage, tela, valor) {
  try {
    if (storage && tela) await storage.setItem(chaveFaixaMinimizada(tela), valor ? '1' : '0');
  } catch (_) { /* fica só nesta sessão */ }
}
