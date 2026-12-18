/**
 * Plataformas de delivery conhecidas e as taxas de referência (dez/2026).
 *
 * Fonte única usada ao CRIAR uma plataforma — seja pela semente inicial
 * (DeliveryPlataformasScreen), seja pelo "Adicionar plataforma" da aba
 * Plataformas do Delivery (DeliveryHubScreen).
 *
 * Auditoria 18/12/2026 (scratchpad/delivery-audit/relatorio.md):
 *  - iFood separado nos dois planos da página oficial (parceiros.ifood.com.br/
 *    restaurante/planos): Entrega 23% e Básico 12%, os dois com 3,2% online.
 *    Antes era um "iFood" de 27% e "iFood Básico" casava com ele pela 1ª palavra.
 *  - 99Food: 8,9% com entrega da 99 (+ custo por km não publicado) ou 10,9%
 *    com entrega própria (imprensa, 07-10/2026).
 *  - Rappi: taxa zero promocional desde 05/2025.
 *  - Keeta não publica as taxas: a comissão fica em branco e a pessoa digita.
 *  - Uber Eats saiu: parou de entregar comida de restaurante no Brasil em 2022.
 *  - Plataforma desconhecida nunca entra com 0% silencioso: comissão em branco
 *    (null) e o app pede para preencher antes de calcular.
 *
 * Semântica das colunas de delivery_config (ver deliveryAdapter.js):
 *   taxa_plataforma   (%)  = Comissão da plataforma (null = ainda não preenchida)
 *   comissao_app      (%)  = Taxa de pagamento online
 *   desconto_promocao (R$) = Cupom que a loja banca, POR PEDIDO
 *   taxa_entrega      (R$) = Entrega que a loja banca, POR PEDIDO
 */

export const TAXAS_REFERENCIA_NOTA = 'Taxas de referência de dez/2026; confira no seu contrato.';

/**
 * Tour 9 (L05b): com fonte grande o Android quebrava "dez/" | "2026". O
 * WORD JOINER (U+2060, invisível) depois da barra impede a quebra dentro da data.
 */
export function semQuebrarData(texto) {
  return String(texto ?? '').replace(/([a-zç]{3})\/(\d{4})/gi, '$1/\u2060$2');
}

// `semente`: entra na lista inicial (tela Plataformas vazia). `aliases`: outros
// nomes (já compactados: sem acento, espaço e maiúscula) que casam com ela.
export const PLATAFORMAS_PADRAO = Object.freeze([
  Object.freeze({
    plataforma: 'iFood Entrega', taxa_plataforma: 23, comissao_app: 3.2, taxa_entrega: 0, desconto_promocao: 0, ativo: 1,
    semente: true, aliases: ['ifood', 'ifoodplanoentrega'],
    aviso: 'Plano Entrega: os entregadores do iFood levam o pedido. Mensalidade de R$ 150 acima de R$ 1.800 por mês no iFood.',
  }),
  Object.freeze({
    plataforma: 'iFood Básico — você entrega', taxa_plataforma: 12, comissao_app: 3.2, taxa_entrega: 0, desconto_promocao: 0, ativo: 1,
    semente: false, aliases: ['ifoodbasico', 'ifoodplanobasico', 'ifoodbasicovoceentrega'],
    aviso: 'Plano Básico: você faz a entrega. Mensalidade de R$ 110 acima de R$ 1.800 por mês no iFood.',
  }),
  Object.freeze({
    plataforma: '99Food — entrega da 99', taxa_plataforma: 8.9, comissao_app: 3.2, taxa_entrega: 0, desconto_promocao: 0, ativo: 1,
    semente: true, aliases: ['99food', '99', '99foodentrega', '99foodentregada99'],
    aviso: 'Com a entrega da 99, ela também cobra um valor por km que não é publicado. Lance esse valor em "Entrega que você banca".',
  }),
  Object.freeze({
    plataforma: '99Food — você entrega', taxa_plataforma: 10.9, comissao_app: 3.2, taxa_entrega: 0, desconto_promocao: 0, ativo: 1,
    semente: false, aliases: ['99foodvoceentrega', '99foodentregapropria'],
    aviso: 'Quem entrou na promoção de 2025 pode ter taxa zero. Confira no seu contrato.',
  }),
  Object.freeze({
    plataforma: 'Rappi', taxa_plataforma: 0, comissao_app: 3.2, taxa_entrega: 0, desconto_promocao: 0, ativo: 1,
    semente: true, aliases: [],
    aviso: 'A Rappi está com taxa zero promocional desde 2025. Confira no seu contrato.',
  }),
  Object.freeze({
    plataforma: 'Keeta', taxa_plataforma: null, comissao_app: 0, taxa_entrega: 0, desconto_promocao: 0, ativo: 1,
    semente: false, aliases: [], comissaoObrigatoria: true,
    aviso: 'A Keeta não publica as taxas. Digite a comissão e a taxa online do seu contrato.',
  }),
  Object.freeze({
    plataforma: 'Site próprio / WhatsApp', taxa_plataforma: 0, comissao_app: 0, taxa_entrega: 0, desconto_promocao: 0, ativo: 1,
    semente: true, aliases: ['siteproprio', 'whatsapp', 'vendadireta', 'deliveryproprio'], usaMaquininha: true,
    aviso: 'Sem comissão. Em "Pagamento" vai a taxa da sua maquininha, Pix ou link de pagamento.',
  }),
]);

const compacto = (s) => String(s || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Plataforma conhecida que casa com o nome digitado (ou null).
 * Casa pelo nome COMPLETO ou por um dos apelidos, ignorando maiúsculas,
 * acentos, espaços e pontuação ("i food" = "iFood"). Não casa pela 1ª palavra:
 * "iFood Loja 2" é desconhecida (a pessoa digita a comissão).
 */
export function plataformaPadraoPorNome(nome) {
  const n = compacto(nome);
  if (!n) return null;
  return PLATAFORMAS_PADRAO.find((p) => n === compacto(p.plataforma) || p.aliases.includes(n)) || null;
}

/** Aviso curto da plataforma conhecida (ou null). */
export function avisoDaPlataforma(nome) {
  return plataformaPadraoPorNome(nome)?.aviso || null;
}

/** Comissão ainda não preenchida (plataforma desconhecida ou Keeta). */
export function comissaoPendente(plat) {
  const v = plat?.taxa_plataforma;
  return v === null || v === undefined || v === '';
}

const arred2 = (x) => Math.round(x * 100) / 100;

/**
 * Taxas para gravar ao criar a plataforma `nome`.
 * Desconhecida → comissão null (obrigatória), sem o 0% silencioso de antes.
 * `maquininhaPerc` (decimal, do Financeiro) vira a taxa de pagamento do
 * "Site Próprio / WhatsApp" (Pix, link ou maquininha na entrega).
 */
export function taxasPadraoDaPlataforma(nome, { maquininhaPerc = 0 } = {}) {
  const p = plataformaPadraoPorNome(nome);
  if (!p) return { taxa_plataforma: null, taxa_entrega: 0, comissao_app: 0, desconto_promocao: 0 };
  const maq = Number(maquininhaPerc);
  return {
    taxa_plataforma: p.taxa_plataforma,
    taxa_entrega: p.taxa_entrega,
    comissao_app: p.usaMaquininha ? (Number.isFinite(maq) && maq > 0 ? arred2(maq * 100) : 0) : p.comissao_app,
    desconto_promocao: p.desconto_promocao,
  };
}
