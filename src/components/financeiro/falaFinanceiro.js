/**
 * A fala da Precí no Financeiro (Tour v5, comentários 219/220/337): uma Precí
 * só no topo da tela, e a fala dela depende do estado dos números. Ela leva o
 * veredito que antes ficava no selo "Atenção"/"Crítico" e nas legendas cinzas
 * do "Seu resumo".
 *
 * Puro (sem React). Testes: __tests__/falaFinanceiro.test.mjs
 *
 * Ordem: falta preencher → falta o imposto → nenhum preço fecha → custos do
 * mês críticos → em atenção → saudável (aí a tela pode trocar por uma dica da
 * vez; ver FinanceiroConfigScreen).
 *
 * Voz: comadre do ramo, "você", sem jargão, sem travessão, até 96 caracteres,
 * uma frase só (nada de duas frases curtas separadas por ponto).
 */

/** Uma fala por etapa que falta (a 1ª pendente, na ordem do status). */
export const FALA_FALTA = {
  faturamento: 'Me conta quanto o negócio vende por mês, que é por aí que eu começo as contas.',
  fixas: 'Falta colocar os custos do mês, tipo aluguel, luz, gás e o seu salário, que aí o preço fecha.',
  variaveis: 'Falta dizer como você paga imposto e como os clientes pagam, que isso também entra no preço.',
  lucro: 'Falta escolher quanto de lucro você quer em cada venda, que aí eu fecho o seu preço.',
};

export const FALA_FALTA_IMPOSTO = 'Só falta dizer como você paga imposto, MEI, empresa ou sem CNPJ, para o preço sair certo.';
export const FALA_NAO_FECHA = 'Contas, taxas e lucro passaram do que você vende e assim nenhum preço fecha, bora revisar?';

const pct = (p) => String(Math.round((Number(p) || 0) * 100));

/**
 * @param {object} e
 * @param {{completo:boolean, etapas:{key:string,done:boolean}[]}|null} e.status
 * @param {boolean} [e.faltaImposto] completo, mas sem dizer como paga imposto
 * @param {boolean} [e.inviavel]     contas + taxas + lucro ≥ 100% das vendas
 * @param {'saudavel'|'atencao'|'critico'|null} [e.faixa] faixa dos custos do mês
 * @param {number} [e.percCustos]    custos do mês ÷ vendas (0..1)
 * @returns {{texto:string, reacao:string, tipo:'falta'|'imposto'|'naoFecha'|'critico'|'atencao'|'saudavel'}|null}
 */
export function falaFinanceiro({ status, faltaImposto = false, inviavel = false, faixa = null, percCustos = 0 } = {}) {
  if (!status) return null;
  if (!status.completo) {
    const etapa = (status.etapas || []).find((x) => !x.done);
    const texto = etapa && FALA_FALTA[etapa.key];
    return texto ? { texto, reacao: 'lembrete', tipo: 'falta' } : null;
  }
  if (faltaImposto) return { texto: FALA_FALTA_IMPOSTO, reacao: 'lembrete', tipo: 'imposto' };
  if (inviavel) return { texto: FALA_NAO_FECHA, reacao: 'preocupa', tipo: 'naoFecha' };
  const p = pct(percCustos);
  if (faixa === 'critico') {
    return { texto: `Seus custos do mês levam ${p}% do que você vende, e sobra pouco para ingredientes e lucro.`, reacao: 'preocupa', tipo: 'critico' };
  }
  if (faixa === 'atencao') {
    // Tour desktop v6 (058, 067): reação neutra (a 'atencao' tem placa de aviso) e
    // a fala diz com clareza que passou da faixa boa, sem assustar.
    return { texto: `Seus custos do mês são ${p}% do que você vende, um pouco acima dos 45% que eu acho ideal.`, reacao: 'financeiro', tipo: 'atencao' };
  }
  return { texto: `Seus custos do mês são ${p}% do que você vende, tá saudável e o seu preço fecha bem.`, reacao: 'certo', tipo: 'saudavel' };
}

/** Folhas de ajuda (antes os "?" do resumo; comentários 236/237). */
export const AJUDA_FINANCEIRO = {
  custos: {
    titulo: 'Custos do mês: quanto é bom?',
    fala: 'Até 45% do que você vende tá saudável, de 45% a 65% pede atenção e acima disso aperta o preço.',
    detalhes: [
      'Entram as contas do negócio, como aluguel, luz, água, gás, internet, DAS e funcionários, e o seu salário.',
      'É o mesmo número da barra “de cada R$ 100”.',
      'Se só as contas, sem o seu salário, passarem de 25% das vendas, também vale revisar.',
    ],
  },
  vezes: {
    titulo: 'De onde vem esse número',
    fala: 'O preço paga ingredientes, perdas, contas, seu salário, taxas e lucro, por isso passa do custo.',
    detalhes: null,
  },
};

/** A fala da folha "Custos do mês" (antes 2 legendas cinzas; comentário 234). */
export const FALA_FOLHA_CUSTOS = 'Coloque só as contas que você tem, e se produz em casa, só a parte que vai para a produção.';

/**
 * Tour v6 (248/255): a Precí em cada folha do Financeiro, UMA por folha, com
 * uma fala curta e útil (a de "custos" é FALA_FOLHA_CUSTOS, já dentro do corpo).
 * Reaproveita as explicações que já estavam na tela e nas dicas.
 */
export const FALA_FOLHA = {
  vendas: { texto: 'Pegue a média dos últimos 3 meses, que um mês muito bom ou ruim engana a conta.', reacao: 'grafico' },
  imposto: { texto: 'MEI paga o DAS fixo, empresa paga uma parte de cada venda e sem CNPJ fica sem imposto.', reacao: 'anota' },
  pagamento: { texto: 'A maquininha fica com um pedaço de cada venda no cartão, por isso a taxa entra no preço.', reacao: 'maquininha' },
  outros: { texto: 'Serviço, comissão ou franquia saem de toda venda, e a taxa do iFood fica lá no Delivery.', reacao: 'calcula' },
  perdas: { texto: 'Doce que quebra ou sobra entra aqui, que aí o preço já cobre esse prejuízo.', reacao: 'pensa' },
  lucro: { texto: 'Comece com 10% a 20% de lucro em cada venda e ajuste conforme o movimento.', reacao: 'lucro' },
};
