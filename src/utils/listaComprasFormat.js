/**
 * Quantidade da lista de compras em PT-BR: inteiro sem casas ("810"), fração
 * com 2 casas e vírgula ("1,27", "3,70"). Antes saía `toFixed(2)` com ponto
 * ("1.27 kg") na tela e no PDF.
 */
import { formatDecimalBR } from './insumoFormHelpers';

export function formatQtdLista(qtd) {
  const n = Number(qtd);
  if (!Number.isFinite(n)) return '0';
  if (Number.isInteger(n)) return String(n);
  return formatDecimalBR(n, 2);
}

/**
 * Título da lista gerada (tour 9): "6 ingredientes e 1 embalagem". Antes a
 * forminha entrava na conta como "7 ingredientes". Embalagem = mp_id "emb-…".
 */
export function contagemDaLista(items) {
  const lista = Array.isArray(items) ? items : [];
  const emb = lista.filter((i) => String(i?.mp_id || '').startsWith('emb-')).length;
  const ing = lista.length - emb;
  const parte = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  if (ing && emb) return `${parte(ing, 'ingrediente', 'ingredientes')} e ${parte(emb, 'embalagem', 'embalagens')}`;
  if (emb) return parte(emb, 'embalagem', 'embalagens');
  return parte(ing, 'ingrediente', 'ingredientes');
}

function centavosLista(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Linha da lista de compras de um ingrediente (tour v7 desktop, 067).
 *
 * Antes: ovo por unidade aparecia "1 un · R$ 0,37" — a quantidade era
 * arredondada para cima (ninguém compra 0,58 ovo), mas o custo era o de 0,58
 * ovo. Agora o que é comprado por unidade vai inteiro E custa o que se leva
 * (1 ovo = preço de 1 ovo). Peso e volume seguem o total (ao grama / ao mL;
 * acima de 1 kg ou 1 L, a 10 g / 10 mL), com o custo do total.
 *
 * @param {{ tipo: 'peso'|'volume'|'unidade', totalBase: number,
 *           quantidadeLiquidaBase: number, valorPago: number }} p
 *   totalBase / quantidadeLiquidaBase na unidade base (g, mL ou un).
 * @returns {{ displayQty: number, displayUnit: string, custoEstimado: number, arredondou: boolean }}
 *   `arredondou`: comprado por unidade e a receita usa uma fração (explicar na tela).
 */
export function linhaDeCompraIngrediente({ tipo, totalBase, quantidadeLiquidaBase, valorPago } = {}) {
  const total = Math.max(0, Number(totalBase) || 0);
  const liq = Number(quantidadeLiquidaBase) || 0;
  const pago = Number(valorPago) || 0;
  const precoBase = liq > 0 ? pago / liq : 0; // R$ por g / mL / un
  if (tipo === 'unidade') {
    // 1e-9: 3,0000000001 un (soma de frações) não vira 4.
    const qtd = Math.ceil(total - 1e-9);
    return {
      displayQty: qtd,
      displayUnit: 'un',
      custoEstimado: centavosLista(qtd * precoBase),
      arredondou: qtd - total > 1e-9,
    };
  }
  const volume = tipo === 'volume';
  if (total >= 1000) {
    return {
      // 1e-9: 375,00000000006 g (conta com frações) não vira 376 g.
      displayQty: Math.ceil(total / 10 - 1e-9) / 100,
      displayUnit: volume ? 'L' : 'kg',
      custoEstimado: centavosLista(total * precoBase),
      arredondou: false,
    };
  }
  return {
    displayQty: Math.ceil(total - 1e-9),
    displayUnit: volume ? 'mL' : 'g',
    custoEstimado: centavosLista(total * precoBase),
    arredondou: false,
  };
}

/** Embalagem: por unidade/rolo vai inteira e custa o que se leva; metro, ao centímetro. */
export function linhaDeCompraEmbalagem({ unidadeEmbalagem, total, precoUnitario } = {}) {
  const t = Math.max(0, Number(total) || 0);
  const preco = Number(precoUnitario) || 0;
  const displayUnit = unidadeEmbalagem === 'Metros' ? 'm' : unidadeEmbalagem === 'Rolos' ? 'rolo' : 'un';
  if (displayUnit === 'm') {
    const qtd = Math.ceil(t * 100 - 1e-9) / 100;
    return { displayQty: qtd, displayUnit, custoEstimado: centavosLista(qtd * preco), arredondou: false };
  }
  const qtd = Math.ceil(t - 1e-9);
  return { displayQty: qtd, displayUnit, custoEstimado: centavosLista(qtd * preco), arredondou: qtd - t > 1e-9 };
}
