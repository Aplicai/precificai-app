/**
 * Falas da Precí nos formulários de cadastro (Tour v5, 23/12/2026): uma
 * PreciDica no topo de cada formulário. Sem erro, ela explica a tela; com
 * campo faltando, vira o aviso de validação ('atencao'). Uma Precí por tela.
 *
 * Voz (ver src/data/preciDicas.js): uma frase só, "você", sem jargão nem
 * travessão, até 96 caracteres. Sem React: __tests__/preciCadastros.test.mjs.
 */

/** Junta "o nome", "o rendimento" → "o nome e o rendimento"; "a, b e c". */
export function juntarFaltas(itens) {
  const l = (Array.isArray(itens) ? itens : []).filter(Boolean);
  if (l.length <= 1) return l[0] || '';
  return `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`;
}

function aviso(faltas, depois) {
  const f = juntarFaltas(faltas);
  if (!f) return null;
  return { texto: `Faltou ${f}, ${depois}`, reacao: 'atencao' };
}

/** Receita base (126, 127). erros = { nome, rendimento_total }. */
export function falaFormReceitaBase({ editando = false, erros = {} } = {}) {
  const e = erros || {};
  const a = aviso([e.nome && 'o nome', e.rendimento_total && 'quanto a receita rende'], 'que sem isso eu não consigo dividir o custo.');
  if (a) return a;
  if (editando) return { texto: 'Se mudar algo aqui, todos os produtos que usam essa receita base se ajustam sozinhos.', reacao: 'cozinha' };
  return { texto: 'Receita base é a que entra em vários produtos, tipo a massa, o recheio ou a calda.', reacao: 'cozinha' };
}

/** Ingrediente (154, 159). faltas = lista de campos em texto ("o nome", "o valor pago"). */
export function falaFormIngrediente({ editando = false, faltas = [] } = {}) {
  const a = aviso(faltas, 'que sem isso eu não sei quanto custa cada grama.');
  if (a) return a;
  if (editando) return { texto: 'Se mudar o preço, é só salvar que eu atualizo as receitas e os produtos que usam ele.', reacao: 'feira' };
  return { texto: 'Coloque o que você comprou e quanto pagou que eu calculo o custo de cada grama.', reacao: 'feira' };
}

/** Embalagem (215, 216). */
export function falaFormEmbalagem({ editando = false, faltas = [] } = {}) {
  const a = aviso(faltas, 'que sem isso eu não sei quanto custa cada uma.');
  if (a) return a;
  if (editando) return { texto: 'Se mudar o preço do pacote, é só salvar que eu atualizo os produtos com essa embalagem.', reacao: 'caixa' };
  return { texto: 'Coloque o preço do pacote inteiro, como está na nota, que eu calculo cada embalagem.', reacao: 'caixa' };
}

/** Combo (261). */
export function falaFormCombo({ editando = false, faltas = [] } = {}) {
  const a = aviso(faltas, 'que sem isso o combo não fecha a conta.');
  if (a) return a;
  if (editando) return { texto: 'Se mudar algum item, eu refaço a conta do kit na hora.', reacao: 'presente' };
  return { texto: 'Junte os produtos do kit e coloque o preço que eu mostro se ainda dá lucro.', reacao: 'presente' };
}

/**
 * Produto (176, 313). prejuizo = o preço digitado não paga o custo e as contas
 * (lucro < 0 com preço > 0). Tour desktop v6 (053): abrir um produto no
 * prejuízo tem que avisar, não dar dica genérica. Só aqui a reação é 'fraco'.
 */
export function falaFormProduto({ editando = false, faltas = [], comIA = false, prejuizo = false } = {}) {
  const a = aviso(faltas, 'que sem isso eu não consigo fazer a conta do preço.');
  if (a) return a;
  if (prejuizo) {
    return { titulo: 'Opa, prejuízo!', tom: 'alerta', texto: 'Do jeito que está, cada venda desse produto tira dinheiro do seu bolso e o preço precisa subir', reacao: 'prejuizo' };
  }
  if (editando) return { texto: 'Se mudar a receita ou o preço, eu refaço a conta do lucro na hora.', reacao: 'calcula' };
  if (comIA) return { texto: 'Se não sabe a receita de cabeça, toque em Montar com a nossa IA que eu faço uma base para você.', reacao: 'calcula' };
  return { texto: 'Coloque o nome e o que vai na receita que eu calculo o preço certo para você.', reacao: 'calcula' };
}

/**
 * Sugerir preço (190): a explicação longa ("Cálculo: CMV + 8,2% de perdas...")
 * virou uma fala curta da Precí; os números ficam em "Ver detalhes".
 * result = resposta do aiPricing (preco_sugerido, preco_atual, margem_resultante, alertas).
 */
export function falaSugestaoPreco(result) {
  const r = result || {};
  const pct = Math.round((Number(r.margem_resultante) || 0) * 100);
  const lucro = pct > 0 ? `${pct}% de lucro` : 'o seu lucro';
  const atual = Number(r.preco_atual) || 0;
  const sugerido = Number(r.preco_sugerido) || 0;
  if (atual > 0 && sugerido > atual * 1.2) {
    return { texto: `O preço de hoje não paga tudo, com esse aqui sobra ${lucro} em cada venda.`, reacao: 'preocupa' };
  }
  if (Array.isArray(r.alertas) && r.alertas.length > 0) {
    return { texto: `Esse preço paga o custo e as contas do mês com ${lucro}, mas veja os avisos nos detalhes.`, reacao: 'atencao' };
  }
  return { texto: `Esse preço paga o custo e as contas do mês e ainda deixa ${lucro} para você.`, reacao: 'dica' };
}

/**
 * Importar nota (124): a Precí fala na tela de escolher. Erro de câmera,
 * arquivo ilegível ou nota vazia é com ela ('ops', dizendo o que fazer); erro
 * técnico (rede, sessão, servidor) fica fora (null = só o texto vermelho).
 */
export const FALA_NOTA_ERRO = {
  permissao: 'Preciso da câmera para ler a nota, libere nas configurações ou escolha uma foto da galeria.',
  arquivo: 'Não consegui ler esse arquivo, tente uma foto mais nítida, um PDF ou o XML da nota.',
  ia: 'Não entendi essa nota, tente uma foto mais nítida com a nota inteira aparecendo.',
  vazia: 'Não achei itens nessa nota, tente outra foto ou o arquivo da nota.',
  limite: 'Você chegou ao limite de notas de hoje e amanhã libera de novo.',
};

/**
 * Importar cardápio (tour v6, 131): igual à nota. Câmera negada, PDF grande ou
 * arquivo ruim é com a Precí ('ops'); sem erro, a explicação de sempre.
 */
export const FALA_CARDAPIO_ERRO = {
  permissao: 'Preciso da câmera para ler o cardápio, libere nas configurações ou escolha da galeria.',
  pdf_grande: 'Esse PDF passou de 4 MB, mande uma foto do cardápio ou um PDF menor.',
  arquivo: 'Não consegui abrir esse arquivo, tente uma foto mais nítida ou o PDF do cardápio.',
};

export function falaImportarCardapio(codigoErro) {
  const t = codigoErro ? FALA_CARDAPIO_ERRO[codigoErro] : null;
  if (t) return { texto: t, reacao: 'erroCamera', erroComPreci: true };
  return { texto: 'Mande foto, print ou o PDF do cardápio que eu leio os produtos e você confere antes de salvar.', reacao: 'anota', erroComPreci: false };
}

export function falaImportarNota(codigoErro) {
  const t = codigoErro ? FALA_NOTA_ERRO[codigoErro] : null;
  if (t) return { texto: t, reacao: 'ops', erroComPreci: true };
  return { texto: 'Tire foto da nota ou do cupom que eu leio os itens e você confere antes de salvar.', reacao: 'nota', erroComPreci: false };
}
