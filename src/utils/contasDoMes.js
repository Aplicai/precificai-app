/**
 * contasDoMes — lista do Financeiro > "Custos do mês" (rodada 4, B53).
 *
 * Em vez de ~45 chips de sugestão, a tela já mostra as contas que um negócio
 * de alimentação costuma ter, cada uma com R$ 0,00; a pessoa preenche só as
 * que tem e usa "Adicionar outra conta" para o resto. Puro, testado em
 * __tests__/contasDoMes.test.mjs.
 *
 * Cada conta comum casa com uma linha já gravada em `despesas_fixas` pelo
 * nome (o onboarding grava "Seu salário", "Energia", "Gás"...). O que não casa
 * com nenhuma aparece embaixo, como "outras contas".
 */
import { normTexto } from './montarReceita';

// Tour 9: rótulos iguais aos do onboarding (entradaHelpers CONTAS / CONTAS_SUGERIDAS,
// onboardingV2). Só o rótulo padrão muda; o nome gravado de cada conta fica como está.
export const CONTAS_COMUNS = [
  { chave: 'salario', rotulo: 'Seu salário', re: /^salario$|seu salario|meu salario|salario (da|do) (dona|dono|propriet)|pro ?labore|retirada/ },
  // Tour v5: "Aluguel da maquina de cartao" não é o aluguel do espaço (mesma regra de onboardingV2).
  { chave: 'aluguel', rotulo: 'Aluguel', re: /^(?!.*maquin).*(aluguel|condominio)/ },
  { chave: 'energia', rotulo: 'Energia', re: /energia|\bluz\b/ },
  { chave: 'agua', rotulo: 'Água', re: /\bagua\b/ },
  { chave: 'gas', rotulo: 'Gás', re: /\bgas\b|botijao/ },
  { chave: 'internet', rotulo: 'Internet e celular', re: /internet|telefone|celular|wi ?fi/ },
  { chave: 'ajudante', rotulo: 'Funcionários', re: /funcionari|ajudante|auxiliar|salarios|clt|freelancer|diarista/ },
  { chave: 'contador', rotulo: 'Contador', re: /contador|contabil/ },
  { chave: 'sistema', rotulo: 'Sistema ou aplicativo', re: /sistema|software|aplicativo|\bapp\b|assinatura/ },
  { chave: 'marketing', rotulo: 'Marketing e Instagram', re: /marketing|instagram|anuncio|publicidade|propaganda/ },
  { chave: 'manutencao', rotulo: 'Manutenção de equipamentos', re: /manutencao|conserto/ },
  { chave: 'transporte', rotulo: 'Transporte e combustível', re: /transporte|combustivel|gasolina|uber|frete/ },
  { chave: 'limpeza', rotulo: 'Produtos de limpeza', re: /limpeza|dedetiza/ },
];

/**
 * Junta as contas comuns com o que está gravado.
 * Devolve { comuns: [{ chave, rotulo, despesa|null, valor }], outras: [despesa] }.
 * Cada despesa casa com a primeira conta comum livre que bate com o nome.
 */
export function montarContasDoMes(despesas) {
  const usadas = new Set();
  const comuns = CONTAS_COMUNS.map((c) => {
    const d = (despesas || []).find((x) => !usadas.has(x) && c.re.test(normTexto(x?.descricao)));
    if (d) usadas.add(d);
    const v = Number(d?.valor);
    return { chave: c.chave, rotulo: c.rotulo, despesa: d || null, valor: Number.isFinite(v) ? v : 0 };
  });
  const outras = (despesas || []).filter((d) => !usadas.has(d));
  return { comuns, outras };
}

// Rodada 6 (H05): a taxa de app de delivery saiu daqui (fica na aba Delivery,
// por plataforma). Quem já tinha gravado uma linha assim continua vendo ela em
// "outras", com o valor e a lixeira; nada é apagado nem muda no cálculo.
export const OUTROS_CUSTOS_POR_VENDA = [
  { chave: 'servico', rotulo: 'Taxa de serviço', re: /taxa de servico|^servico$|garcom|gorjeta|10 ?%/ },
  { chave: 'comissao', rotulo: 'Comissão de vendedor', re: /comissao|vendedor|revendedor/ },
  { chave: 'royalties', rotulo: 'Taxa da franquia', re: /royalt|franquia/ },
  { chave: 'antecipacao', rotulo: 'Antecipação do cartão', re: /antecipa/ },
];

/** Linha gravada que parece taxa de app de delivery (aviso na folha). */
export function pareceTaxaDelivery(descricao) {
  return /marketplace|ifood|i food|rappi|aiqfome|99 ?food|plataforma|delivery|aplicativo de entrega/.test(normTexto(descricao));
}

/** Mesma ideia para "Outros custos por venda" (percentuais). */
export function montarOutrosCustosPorVenda(despesas) {
  const usadas = new Set();
  const comuns = OUTROS_CUSTOS_POR_VENDA.map((c) => {
    const d = (despesas || []).find((x) => !usadas.has(x) && c.re.test(normTexto(x?.descricao)));
    if (d) usadas.add(d);
    const v = Number(d?.percentual);
    return { chave: c.chave, rotulo: c.rotulo, despesa: d || null, percentual: Number.isFinite(v) ? v : 0 };
  });
  return { comuns, outras: (despesas || []).filter((d) => !usadas.has(d)) };
}

// 1.0.2: "Gastos do mês (estimativa)" é o valor único que a pessoa deu no
// Preço rápido. Enquanto é a única conta, ele vale (sem ele o preço sairia sem
// custo fixo). Quando ela grava uma conta de verdade, ele vai a 0 (não apaga),
// senão o mesmo gasto conta duas vezes; zerado, some da lista.
const RE_ESTIMATIVA = /^gastos do mes estimativa/;
export const ROTULO_ESTIMATIVA = 'Gastos que você estimou no começo';
export const DETALHE_ESTIMATIVA = 'Some quando você colocar suas contas de verdade';

export function ehEstimativaDoComeco(despesa) {
  return RE_ESTIMATIVA.test(normTexto(despesa?.descricao));
}

/** Ids das estimativas com valor > 0 a zerar quando entra uma conta real (não a própria estimativa). */
export function estimativasParaZerar(despesas, contaGravada) {
  if (contaGravada && ehEstimativaDoComeco(contaGravada)) return [];
  return (despesas || [])
    .filter((d) => ehEstimativaDoComeco(d) && Number(d?.valor) > 0 && d?.id != null)
    .map((d) => d.id);
}
