/**
 * Rótulos da tela "Atualizar Preços" (auditoria pré-Play 12/2026): "Valor pago"
 * sozinho não dizia DE QUANTO — a pessoa digitava o preço do kg num item
 * cadastrado por 395 g (ou o da unidade numa caixa com 100).
 */
import { safeNum } from './calculations';
import { formatarNumeroCampo } from './campoNumero';

function unidadeCurta(un, qtd) {
  const u = String(un || '').trim();
  if (!u || /^unidades?$/i.test(u) || u === 'un') return qtd === 1 ? 'unidade' : 'unidades';
  return u;
}

/** "1 kg", "395 g", "100 unidades" — ou '' se a quantidade não for válida. */
export function quantidadeDoPreco(item) {
  if (!item) return '';
  const qtd = item.aba === 'embalagens' ? safeNum(item.quantidade) : safeNum(item.quantidade_bruta);
  if (!(qtd > 0)) return '';
  return `${formatarNumeroCampo(qtd)} ${unidadeCurta(item.unidade_medida, qtd)}`;
}

/** Rótulo do preço: "Valor pago por 1 kg", "Preço do pacote com 100 unidades". */
export function rotuloDoPreco(item) {
  const aba = item?.aba;
  const qtd = quantidadeDoPreco(item);
  if (aba === 'insumos') return qtd ? `Valor pago por ${qtd}` : 'Valor pago';
  if (aba === 'embalagens') return qtd ? `Preço do pacote com ${qtd}` : 'Preço da embalagem';
  return 'Preço de venda';
}

/**
 * Valor digitado → erro amigável ou null. Ingrediente/embalagem com preço 0
 * zera o custo de todas as receitas que usam o item.
 */
export function erroDoNovoPreco(valor, aba) {
  if (!Number.isFinite(valor) || valor < 0) return 'Digite um valor válido (use vírgula para os centavos).';
  if ((aba === 'insumos' || aba === 'embalagens') && valor <= 0) {
    return 'O preço precisa ser maior que zero. Com preço zero, o custo das suas receitas ficaria errado.';
  }
  return null;
}
