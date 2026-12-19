/**
 * Helpers puros do formulário de Ingredientes (MateriaPrimaFormScreen) e
 * Embalagens (EmbalagemFormScreen). Sem React/RN pra poder rodar em `npm test`.
 *
 * Walkthrough 2026-09 (usuário real):
 *  - Edição mostrava "5.9" no lugar de "5,90" → formatDecimalBR / formatMoneyBR
 *  - Sugestão automática "Farinha de trigo" → "Farinha de Trigo Integral"
 *    → escolherSugestao (exato > prefixo, nunca item diferente)
 *  - Aviso de exclusão listava "1 histórico de preços" como dependência
 *    → semHistoricoPrecos
 *  - Chip "FC ?" virou "Aproveitamento NN%" → aproveitamentoPercent
 */

import { parseDecimalBR, parseQuantidadeBR, getTipoUnidade } from './calculations';
import { confirmarPrecoAlto } from '../screens/onboarding/entradaHelpers';

/**
 * Formata número pra input PT-BR (vírgula decimal, sem separador de milhar —
 * o input é editável e o parser aceita "1.000,50", mas "1000" é mais simples
 * de editar). `null`/`undefined`/NaN/'' → ''.
 *
 * - decimals = null (default): sem zeros à direita → 1000, 0,5, 12,25
 * - decimals = 2: sempre 2 casas → 5,90
 */
export function formatDecimalBR(value, decimals = null) {
  if (value === null || value === undefined || value === '') return '';
  const n = typeof value === 'number' ? value : parseDecimalBR(value);
  if (!Number.isFinite(n)) return '';
  if (decimals != null) return n.toFixed(decimals).replace('.', ',');
  // Máx. 4 casas (quantidades como 0,125 kg) e remove zeros à direita.
  const s = n.toFixed(4).replace(/\.?0+$/, '');
  return s.replace('.', ',');
}

/** Dinheiro no input: sempre 2 casas ("5,90"). Vazio/0 → ''. */
export function formatMoneyBR(value) {
  if (value === null || value === undefined || value === '' || value === 0) return '';
  return formatDecimalBR(value, 2);
}

/**
 * Qtd. Líquida efetiva: vazia → igual à bruta (regra do walkthrough).
 * Retorna null quando nenhuma das duas está preenchida/válida.
 */
export function liquidaEfetiva(quantidadeBruta, quantidadeLiquida) {
  // Quantidade de compra: "1.000" g = mil (parseQuantidadeBR), não 1.
  const qb = parseQuantidadeBR(quantidadeBruta);
  const vazia = quantidadeLiquida === null || quantidadeLiquida === undefined
    || String(quantidadeLiquida).trim() === '';
  if (vazia) return Number.isFinite(qb) ? qb : null;
  const ql = parseQuantidadeBR(quantidadeLiquida);
  return Number.isFinite(ql) ? ql : null;
}

/** Aproveitamento (líquida/bruta × 100) inteiro. 0 se bruta inválida. */
export function aproveitamentoPercent(quantidadeBruta, quantidadeLiquida) {
  const qb = Number(quantidadeBruta);
  const ql = Number(quantidadeLiquida);
  if (!Number.isFinite(qb) || qb <= 0 || !Number.isFinite(ql) || ql < 0) return 0;
  return Math.round((ql / qb) * 100);
}

/**
 * Remove "histórico de preços" da lista de dependências exibida no aviso de
 * exclusão — o histórico é apagado junto com o item (não é "uso"). Não mexe
 * em dependenciesService (testado com os labels originais).
 */
export function semHistoricoPrecos(deps) {
  if (!deps || !Array.isArray(deps.porTabela)) return deps;
  const porTabela = deps.porTabela.filter(d => !/hist[oó]rico de pre[cç]o/i.test(String(d.label || '')));
  const total = porTabela.reduce((acc, d) => acc + (Number(d.n) || 0), 0);
  return { ...deps, porTabela, total };
}

/** Normalização igual à do dicionário (sem acento, minúsculo, só [a-z0-9 ]). */
export function normalizeNome(s) {
  if (!s) return '';
  return String(s)
    .replace(/[çÇ]/g, 'c')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Escolhe a sugestão do dicionário pro nome digitado.
 *
 * Ordem:
 *  1. Igualdade normalizada com nome_canonico ou um sinônimo → esse item.
 *  2. Digitado é PREFIXO (por palavra) de um nome_canonico → o mais curto
 *     (ex.: "Farinha de trigo" → "Farinha de Trigo Tipo 1", não "Integral").
 *  3. Um nome_canonico é prefixo (por palavra) do digitado → o mais longo
 *     (ex.: "Farinha de trigo integral orgânica" → "Farinha de Trigo Integral").
 *  4. Nada → null. NUNCA sugere item cujo nome diverge do que o usuário já
 *     escreveu por completo (token-matching parcial foi removido daqui).
 *
 * `entries`: lista do dicionário ({ nome_canonico, sinonimos? }).
 */
export function escolherSugestao(nomeDigitado, entries) {
  const typed = normalizeNome(nomeDigitado);
  if (!typed || !Array.isArray(entries) || entries.length === 0) return null;

  let exato = null;
  let prefixoDoCanonico = null; // typed é prefixo do canônico → mais curto
  let canonicoPrefixoDoTyped = null; // canônico é prefixo do typed → mais longo

  for (const e of entries) {
    const canon = normalizeNome(e && e.nome_canonico);
    if (!canon) continue;
    if (canon === typed) { exato = e; break; }
    const sins = Array.isArray(e.sinonimos) ? e.sinonimos : [];
    if (sins.some(s => normalizeNome(s) === typed)) { exato = e; break; }
    if (canon.startsWith(typed + ' ')) {
      if (!prefixoDoCanonico || canon.length < normalizeNome(prefixoDoCanonico.nome_canonico).length) {
        prefixoDoCanonico = e;
      }
    } else if (typed.startsWith(canon + ' ')) {
      if (!canonicoPrefixoDoTyped || canon.length > normalizeNome(canonicoPrefixoDoTyped.nome_canonico).length) {
        canonicoPrefixoDoTyped = e;
      }
    }
  }
  return exato || prefixoDoCanonico || canonicoPrefixoDoTyped || null;
}

/**
 * Tour 8 (F12): os campos de dinheiro do app são de entrada livre com vírgula
 * ("25,00" ou "25"), não máscara de centavos (só "quanto cobra hoje" usa
 * máscara). Quem digita "2500" querendo R$ 25,00 grava R$ 2.500,00 sem ver.
 * Valor sem vírgula de 4+ dígitos: devolve o aviso com o que foi entendido e
 * como escrever centavos. Senão null.
 *   avisoValorSemVirgula('2500') → 'Entendi R$ 2.500,00. Se foi R$ 25,00, escreva 25,00.'
 * Tour 13 (A14b): valor por mês (salário, contas) → 'Entendi R$ 2.500,00 por mês.'
 */
export function avisoValorSemVirgula(texto, { porMes = false } = {}) {
  const t = String(texto ?? '').trim();
  if (!/^\d{4,}$/.test(t)) return null;
  const n = Number(t);
  if (!(n >= 1000)) return null;
  const br = (v) => { const [i, d] = v.toFixed(2).split('.'); return `${i.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${d}`; };
  if (porMes) return `Entendi R$ ${br(n)} por mês.`;
  return `Entendi R$ ${br(n)}. Se foi R$ ${br(n / 100)}, escreva ${br(n / 100)}.`;
}

/**
 * Tour 12 (F09): "Preços que mudaram" não aparecia logo depois de subir o
 * Leite condensado de 18,99 para 22,99. O relatório compara o preço atual com
 * o registro mais recente do histórico com OUTRO preço — e ingrediente criado
 * pela Entrada/kit não tinha nenhum registro do preço antigo: só o novo ia
 * para o histórico. Agora, ao gravar a mudança, o preço de antes (o que a tela
 * carregou) entra primeiro quando ainda não está no histórico.
 *   ultimo: último registro do histórico ({ valor_pago, preco_por_kg }) ou null
 *   antes:  preço quando a tela abriu (ou da última gravação) ou null
 *   agora:  preço que está sendo gravado
 * → linhas a inserir, em ordem ([] = nada mudou).
 */
export function linhasNovasDoHistorico({ ultimo = null, antes = null, agora } = {}) {
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : NaN);
  const valido = (p) => !!p && num(p.valor_pago) > 0 && num(p.preco_por_kg) > 0;
  const difere = (a, b) => !a
    || !(Math.abs(num(a.valor_pago) - num(b.valor_pago)) <= 0.001)
    || !(Math.abs(num(a.preco_por_kg) - num(b.preco_por_kg)) <= 0.0005);
  if (!valido(agora)) return [];
  if (ultimo && !difere(ultimo, agora)) return [];
  const out = [];
  if (valido(antes) && difere(antes, agora) && (!ultimo || difere(ultimo, antes))) {
    out.push({ valor_pago: num(antes.valor_pago), preco_por_kg: num(antes.preco_por_kg) });
  }
  out.push({ valor_pago: num(agora.valor_pago), preco_por_kg: num(agora.preco_por_kg) });
  return out;
}

/**
 * Tour 20 (rodada 21): "Editar ingrediente" gravava R$ 1.500,00 o kg sem
 * perguntar. Mesma regra da Entrada (confirmarPrecoAlto, rodada 20) sobre o
 * preço calculado do formulário (`precoBase`: por kg, por litro ou por
 * unidade, como calcPrecoBase). → "R$ 1.500,00 o kg? Confere?" ou null.
 * Só pergunta quando o preço mudou em relação ao gravado (`precoAntes`).
 */
export function perguntaPrecoAltoInsumo({ precoBase, unidade, precoAntes = null } = {}) {
  const v = Number(precoBase);
  if (!(v > 0) || !Number.isFinite(v)) return null;
  if (precoAntes != null && Math.abs((Number(precoAntes) || 0) - v) < 0.005) return null;
  const tipo = getTipoUnidade(unidade);
  const un = tipo === 'peso' ? 'g' : tipo === 'volume' ? 'ml' : 'un';
  return confirmarPrecoAlto({ porKg: v, unidade: un });
}
