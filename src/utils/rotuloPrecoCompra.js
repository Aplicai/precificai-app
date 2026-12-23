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
  // Tour 6 (H16): "2000 g" vira "2 kg" e "4740 g", "4,74 kg" (nota fiscal grava em g/ml).
  const u = String(item.unidade_medida || '').trim().toLowerCase();
  if (u === 'g' && qtd >= 1000) return `${formatarNumeroCampo(Math.round(qtd / 10) / 100)} kg`;
  if (u === 'ml' && qtd >= 1000) return `${formatarNumeroCampo(Math.round(qtd / 10) / 100)} L`;
  return `${formatarNumeroCampo(qtd)} ${unidadeCurta(item.unidade_medida, qtd)}`;
}

/**
 * Rodada 5 (D12): "1000 g" / "1 kg" vira "kg"; "1000 ml" / "1 L" vira "litro".
 * Outras quantidades seguem com o número ("395 g").
 */
function quantidadeRedonda(item) {
  const qtd = item.aba === 'embalagens' ? safeNum(item.quantidade) : safeNum(item.quantidade_bruta);
  const u = String(item.unidade_medida || '').trim().toLowerCase();
  if ((u === 'g' && qtd === 1000) || (u === 'kg' && qtd === 1)) return 'kg';
  if ((u === 'ml' && qtd === 1000) || ((u === 'l' || u === 'litro' || u === 'litros') && qtd === 1)) return 'litro';
  return null;
}

/** Rótulo do preço: "Valor pago por kg", "Valor pago por 395 g", "Preço do pacote com 100 unidades". */
export function rotuloDoPreco(item) {
  const aba = item?.aba;
  const redonda = aba === 'insumos' && item ? quantidadeRedonda(item) : null;
  if (redonda) return `Valor pago por ${redonda}`;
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
  if (!Number.isFinite(valor) || valor < 0) return 'Esse valor eu não entendi, digite só o número com vírgula nos centavos, tipo 4,99';
  if ((aba === 'insumos' || aba === 'embalagens') && valor <= 0) {
    return 'O preço precisa ser maior que zero, senão o custo das suas receitas fica errado';
  }
  return null;
}
