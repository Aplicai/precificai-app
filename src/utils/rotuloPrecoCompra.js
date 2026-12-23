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
 * Rótulo do preço: "Quanto pagou pelo pacote de 1 kg", "… de 395 g",
 * "Preço do pacote com 100 unidades", "Preço da unidade".
 *
 * Tour desktop v6 (022, 025, 027): "Valor pago por kg" (com 1000 g ou 1 kg)
 * parecia pedir o preço do kg, enquanto a ajuda do "?" manda pôr o valor do
 * pacote. Agora o rótulo diz o que digitar, igual à ajuda; a quantidade segue
 * a do "Comprei" (2000 g vira 2 kg). Embalagem com 1 unidade (082): "Preço da
 * unidade", não "pacote com 1 unidade".
 */
export function rotuloDoPreco(item) {
  const aba = item?.aba;
  const qtd = quantidadeDoPreco(item);
  if (aba === 'insumos') return qtd ? `Quanto pagou pelo pacote de ${qtd}` : 'Quanto pagou pelo pacote';
  if (aba === 'embalagens') {
    if (safeNum(item?.quantidade) === 1) return 'Preço da unidade';
    return qtd ? `Preço do pacote com ${qtd}` : 'Preço da embalagem';
  }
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
