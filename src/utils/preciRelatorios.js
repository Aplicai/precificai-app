/**
 * Falas da Precí nos Relatórios e no Simulador (Tour v5, 23/12/2026: prints
 * 191, 192, 194, 196, 239 e 242). Regras puras, sem React: cada função devolve
 * { texto, reacao } (ou null quando a Precí não tem nada a dizer ali).
 *
 * Voz (preci-em-todo-app.design.md): comadre do ramo, "você", sem jargão,
 * sem travessão, até 96 caracteres e uma frase só (nunca "Frase. Frase.").
 * Prejuízo de verdade é só 'fraco'; lucro apertado é 'preocupa'.
 * Testes: __tests__/preciRelatorios.test.mjs
 */
import { formatCurrency } from './calculations';

export const LIMITE_FALA = 96;

/** "R$ 1.185" (sem centavos), para valores do mês. */
export function reaisInteiros(v) {
  const n = Math.round(Math.abs(Number(v) || 0));
  return formatCurrency(n).replace(/,00$/, '');
}

/** Nome curto para caber na fala (nome de produto pode ser longo). */
export function nomeCurto(nome, max = 22) {
  const s = String(nome || '').trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Relatório Geral (print 239): o veredito do mês numa fala só.
 * @param {object} p
 * @param {{ lucroMes:number, lucro:string|number, lucroPositivo:boolean }|null} p.resumo
 * @param {Array<{ nome:string, lucro:number }>} [p.atencao] produtos abaixo da meta (pior primeiro)
 * @param {number} [p.margemMeta] fração (0,15 = R$ 15 a cada R$ 100)
 */
export function veredictoDoMes({ resumo, atencao = [], margemMeta = 0.15, categoria = null } = {}) {
  if (!resumo) return null;
  const lucroMes = Number(resumo.lucroMes) || 0;
  const lista = Array.isArray(atencao) ? atencao : [];
  const noPrejuizo = lista.filter((p) => Number(p?.lucro) < -0.005);
  // Tour v7 desktop (058): com filtro de categoria, as vendas são as do negócio
  // todo (não há vendas por categoria): a fala vira "se tudo fosse <categoria>".
  const cat = categoria ? String(categoria).trim() : '';
  if (lucroMes < 0) {
    if (cat) return { reacao: 'fraco', texto: `Se todas as vendas fossem de ${cat}, faltariam ${reaisInteiros(lucroMes)} no mês, bora ajustar` };
    return { reacao: 'fraco', texto: `Este mês as vendas não pagam tudo e faltam ${reaisInteiros(lucroMes)}, bora ver o que ajustar aqui embaixo` };
  }
  const noAzul = cat ? `Só com ${cat}, o mês fecharia no azul` : 'O mês fecha no azul';
  if (noPrejuizo.length === 1) {
    return { reacao: 'preocupa', texto: `${noAzul}, mas ${nomeCurto(noPrejuizo[0].nome)} está vendendo no prejuízo` };
  }
  if (noPrejuizo.length > 1) {
    return { reacao: 'preocupa', texto: `${noAzul}, mas ${noPrejuizo.length} produtos estão vendendo no prejuízo` };
  }
  const porCem = resumo.lucroPositivo ? Number(resumo.lucro) || 0 : -(Number(resumo.lucro) || 0);
  const metaCem = Math.round((Number(margemMeta) || 0) * 100);
  if (lucroMes === 0 || porCem < metaCem) {
    return { reacao: 'preocupa', texto: `Sobra R$ ${Math.max(0, porCem)} a cada R$ 100 vendidos, menos que os R$ ${metaCem} que você quer` };
  }
  if (lista.length > 0) {
    if (cat) return { reacao: 'lembrete', texto: `Se todas as vendas fossem de ${cat}, seriam ${reaisInteiros(lucroMes)} de lucro, e tem preço para ajustar` };
    return { reacao: 'lembrete', texto: `Mês no azul com ${reaisInteiros(lucroMes)} de lucro, e tem preço para ajustar aqui embaixo` };
  }
  if (cat) return { reacao: 'lucro', texto: `Se todas as vendas fossem de ${cat}, sobrariam ${reaisInteiros(lucroMes)} de lucro no mês` };
  return { reacao: 'lucro', texto: `Mês no azul, você fica com ${reaisInteiros(lucroMes)} de lucro e seus preços cobrem tudo` };
}

/**
 * Relatório de ingredientes (print 242): uma fala no topo, pelo estado.
 * @param {object} p
 * @param {Array<{ nome:string, delta:number }>} [p.variacoes] preço atual × anterior (fração)
 * @param {number} [p.semPreco]
 * @param {number} [p.estimados] ainda com o preço estimado do kit
 * @param {number} [p.antigos] preço com mais de 60 dias
 * @param {number} [p.semData]
 * @param {{ nome:string, parte:number }} [p.maisPesa] o que mais pesa no custo
 */
export function falaIngredientes({ variacoes = [], semPreco = 0, estimados = 0, antigos = 0, semData = 0, maisPesa = null } = {}) {
  const altas = (variacoes || []).filter((v) => Number(v?.delta) > 0.10).sort((a, b) => b.delta - a.delta);
  if (altas.length) {
    const a = altas[0];
    const pct = Math.round(Number(a.delta) * 100);
    return {
      reacao: pct >= 25 ? 'brava' : 'assustada',
      texto: `${nomeCurto(a.nome)} subiu ${pct}% na última compra, confira se seus preços ainda cobrem`,
    };
  }
  if (semPreco > 0) {
    return { reacao: 'atencao', texto: semPreco === 1
      ? 'Tem 1 ingrediente sem o seu preço, e ele fica fora da conta dos produtos'
      : `Tem ${semPreco} ingredientes sem o seu preço, e eles ficam fora da conta dos produtos` };
  }
  if (estimados > 0) {
    return { reacao: 'lembrete', texto: estimados === 1
      ? '1 ingrediente ainda está com o preço estimado, troque pelo que você paga'
      : `${estimados} ingredientes ainda estão com o preço estimado, troque pelo que você paga` };
  }
  if (antigos > 0) {
    return { reacao: 'calendario', texto: antigos === 1
      ? '1 preço tem mais de 60 dias, confira se mudou na sua próxima compra'
      : `${antigos} preços têm mais de 60 dias, confira se mudaram na sua próxima compra` };
  }
  if (semData > 0) {
    return { reacao: 'pensa', texto: `Não sei quando você atualizou ${semData === 1 ? '1 preço' : `${semData} preços`}, confira na próxima compra` };
  }
  if (maisPesa?.nome) {
    const pct = Math.round((Number(maisPesa.parte) || 0) * 100);
    return { reacao: 'feira', texto: `Tudo em dia, e ${nomeCurto(maisPesa.nome)} pesa ${pct}% no custo, vale pesquisar outro fornecedor` };
  }
  return { reacao: 'certo', texto: 'Seus ingredientes estão em dia, com preço e data certinhos' };
}

/**
 * Simulador de impacto (prints 191 e 192).
 * Sem resultado: a explicação. Com resultado: o que a alta/baixa faz.
 * @param {object} p
 * @param {number} p.ajuste      variação em % (10 = +10%)
 * @param {Array<{ margemNova:number }>|null} p.resultados
 * @param {number} [p.emRisco]   produtos abaixo do lucro desejado depois da variação
 * @param {number} [p.noPrejuizo] produtos que passam a dar prejuízo (davam lucro antes)
 * @param {number} [p.jaNoPrejuizo] produtos que já davam prejuízo e continuam (Tour v6, 215)
 */
export function falaSimulador({ ajuste = 0, resultados = null, emRisco = 0, noPrejuizo = 0, jaNoPrejuizo = 0 } = {}) {
  if (!resultados) {
    return { reacao: 'balanca', texto: 'Escolha quanto o ingrediente sobe ou desce e eu mostro quanto muda o lucro de cada produto' };
  }
  const pct = Number(ajuste) || 0;
  if (!resultados.length) {
    return { reacao: 'pensa', texto: 'Nenhum produto com preço usa esse ingrediente, então nada muda por enquanto' };
  }
  if (pct === 0) {
    return { reacao: 'pensa', texto: 'Com 0% nada muda, escolha quanto o preço sobe ou desce para eu calcular' };
  }
  if (noPrejuizo > 0) {
    return { reacao: 'fraco', texto: noPrejuizo === 1
      ? 'Com essa mudança 1 produto passa a dar prejuízo, toque nele para ajustar o preço'
      : `Com essa mudança ${noPrejuizo} produtos passam a dar prejuízo, toque neles para ajustar o preço` };
  }
  // Tour v6 (215): já estava no prejuízo antes da mudança (não "passa a dar").
  if (jaNoPrejuizo > 0 && pct < 0) {
    return { reacao: 'fraco', texto: jaNoPrejuizo === 1
      ? 'Mesmo com essa baixa 1 produto continua no prejuízo, toque nele para ajustar o preço'
      : `Mesmo com essa baixa ${jaNoPrejuizo} produtos continuam no prejuízo, toque para ajustar o preço` };
  }
  if (jaNoPrejuizo > 0) {
    return { reacao: 'fraco', texto: jaNoPrejuizo === 1
      ? '1 produto já dava prejuízo e com essa mudança perde ainda mais, toque nele para ajustar'
      : `${jaNoPrejuizo} produtos já davam prejuízo e com essa mudança perdem mais, toque para ajustar` };
  }
  if (emRisco > 0) {
    return { reacao: 'preocupa', texto: emRisco === 1
      ? 'Com essa mudança 1 produto fica com lucro abaixo do que você quer, toque para ajustar'
      : `Com essa mudança ${emRisco} produtos ficam com lucro abaixo do que você quer, toque para ajustar` };
  }
  if (pct < 0) {
    return { reacao: 'feliz', texto: 'Se o preço baixar assim, sobra mais lucro em cada venda sem mexer no que você cobra' };
  }
  return { reacao: 'aliviada', texto: 'Seus preços aguentam essa alta e continuam com o lucro que você quer' };
}

/**
 * Meta de faturamento (prints 194 e 196): a fala da aba, por prioridade.
 * onde: 'topo' (antes do resultado) ou 'resultado' (dentro do "como chegamos").
 * @param {object} p
 * @param {{ inviavel?:boolean, faturamentoDiario?:number }|null} p.resultado
 * @param {number} [p.lucro]          meta de lucro digitada
 * @param {string[]} [p.foraDaMedia]  produtos que custam mais do que o preço
 * @param {number} [p.realizado]      vendas registradas no mês
 */
export function falaMeta({ resultado = null, lucro = 0, foraDaMedia = [], realizado = 0 } = {}) {
  if (resultado?.inviavel) {
    return { onde: 'topo', reacao: 'fraco', texto: 'Ingredientes e taxas já levam tudo o que você vende, revise os preços antes da meta' };
  }
  if (!resultado) {
    return { onde: 'topo', reacao: 'meta', texto: 'Me diga quanto quer de lucro limpo no mês e eu calculo quanto você precisa vender' };
  }
  const fora = (foraDaMedia || []).filter(Boolean);
  if (fora.length === 1) {
    return { onde: 'resultado', reacao: 'desconfia', texto: `${nomeCurto(fora[0])} custa mais do que o preço e ficou fora da conta, corrija o preço dele` };
  }
  if (fora.length > 1) {
    return { onde: 'resultado', reacao: 'desconfia', texto: `${fora.length} produtos custam mais do que o preço e ficaram fora da conta, corrija o preço deles` };
  }
  const dia = reaisInteiros(resultado.faturamentoDiario);
  if (!(Number(realizado) > 0)) {
    return { onde: 'resultado', reacao: 'calcula', texto: `Vendendo uns ${dia} por dia sobra ${reaisInteiros(lucro)} limpo, e registrando as vendas eu acompanho` };
  }
  return { onde: 'resultado', reacao: 'calcula', texto: `Vendendo uns ${dia} por dia, sobra ${reaisInteiros(lucro)} limpo depois de pagar tudo` };
}
