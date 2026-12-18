/**
 * Testes — compra do Pro pela Google Play (RevenueCat), lado do app (12/12/2026).
 *   1. canal de venda por plataforma (site / loja / nenhum);
 *   2. escolha dos pacotes e preço da oferta;
 *   3. tradução dos erros da compra;
 *   4. assinatura da loja: renova sozinha, sem lembrete de Pix, cobrança
 *      recusada manda para a Google Play (nunca Pix/cartão/site).
 */
import { test, afterEach } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  canalDaPlataforma, definirVendaNoApp, vendeNoApp, vendePeloSite, vendePelaLoja, canalDeVenda,
  podeVenderNaPlataforma,
} from '../src/utils/vendaNoAppRegras.js';
import {
  planosDaOferta, economiaDoAnual, lerErroDaLoja, urlAssinaturasPlay, assinaturaDaLoja, fraseValorPorDia,
} from '../src/utils/lojaRegras.js';
import { calcAvisoVencimento, textoValidadePlano } from '../src/utils/avisoVencimento.js';
import { montarAviso } from '../src/utils/avisoAcesso.js';

afterEach(() => definirVendaNoApp(true));

test('canal: navegador = site; Android só com a chave da loja; iOS sem venda', () => {
  assert.equal(canalDaPlataforma('web'), 'site');
  assert.equal(canalDaPlataforma('web', true), 'site');
  assert.equal(canalDaPlataforma('android', true), 'loja');
  assert.equal(canalDaPlataforma('android', false), null);
  assert.equal(canalDaPlataforma('ios', true), null);
  // regra antiga intacta
  assert.equal(podeVenderNaPlataforma('android'), false);
});

test('definirVendaNoApp aceita canal ou booleano', () => {
  definirVendaNoApp('loja');
  assert.equal(vendeNoApp(), true);
  assert.equal(vendePelaLoja(), true);
  assert.equal(vendePeloSite(), false);
  assert.equal(canalDeVenda(), 'loja');

  definirVendaNoApp(null);
  assert.equal(vendeNoApp(), false);
  assert.equal(vendePelaLoja(), false);
  assert.equal(vendePeloSite(), false);

  definirVendaNoApp(true);
  assert.equal(vendePeloSite(), true);
  assert.equal(canalDeVenda(), 'site');
  definirVendaNoApp(false);
  assert.equal(canalDeVenda(), null);
});

const pac = (packageType, identifier, price, priceString, pricePerMonthString = null) => ({
  packageType, identifier: `$rc_${packageType.toLowerCase()}`,
  product: { identifier, price, priceString, pricePerMonthString },
});

test('planosDaOferta: acha mensal e anual pelo tipo do pacote', () => {
  const r = planosDaOferta([
    pac('MONTHLY', 'pro:mensal', 29.9, 'R$ 29,90'),
    pac('ANNUAL', 'pro:anual', 299, 'R$ 299,00', 'R$ 24,92'),
  ]);
  assert.equal(r.mensal.preco, 'R$ 29,90');
  assert.equal(r.anual.preco, 'R$ 299,00');
  assert.equal(r.anual.porMes, 'R$ 24,92');
  assert.equal(r.economiaPct, 17);
  assert.equal(r.anual.pacote.product.identifier, 'pro:anual');
});

test('planosDaOferta: pacote CUSTOM cai pelo id do produto; lista vazia/inválida', () => {
  const r = planosDaOferta([
    pac('CUSTOM', 'pro:anual', 299, 'R$ 299,00'),
    pac('CUSTOM', 'pro:mensal', 29.9, 'R$ 29,90'),
  ]);
  assert.equal(r.anual.preco, 'R$ 299,00');
  assert.equal(r.mensal.preco, 'R$ 29,90');
  assert.deepEqual(planosDaOferta(null), { mensal: null, anual: null, economiaPct: null });
  const so = planosDaOferta([pac('MONTHLY', 'pro:mensal', 29.9, 'R$ 29,90')]);
  assert.equal(so.anual, null);
  assert.equal(so.economiaPct, null);
});

test('economiaDoAnual', () => {
  assert.equal(economiaDoAnual(29.9, 299), 17);
  assert.equal(economiaDoAnual(0, 299), null);
  assert.equal(economiaDoAnual(29.9, 400), null); // anual mais caro: sem selo
  assert.equal(economiaDoAnual(undefined, undefined), null);
});

test('lerErroDaLoja: cancelado, pendente, conhecidos e genérico', () => {
  assert.deepEqual(lerErroDaLoja({ userCancelled: true }), { cancelado: true, pendente: false, mensagem: '' });
  assert.equal(lerErroDaLoja({ code: '1' }).cancelado, true);
  const pend = lerErroDaLoja({ code: '20' });
  assert.equal(pend.pendente, true);
  assert.match(pend.mensagem, /Google Play/);
  assert.match(lerErroDaLoja({ code: '6' }).mensagem, /Restaurar compras/);
  assert.match(lerErroDaLoja({ code: '10' }).mensagem, /internet/);
  assert.match(lerErroDaLoja(new Error('x')).mensagem, /Não foi possível/);
  assert.match(lerErroDaLoja(undefined).mensagem, /Não foi possível/);
});

test('urlAssinaturasPlay e assinaturaDaLoja', () => {
  assert.equal(
    urlAssinaturasPlay('com.precificaiapp.app', 'pro'),
    'https://play.google.com/store/account/subscriptions?sku=pro&package=com.precificaiapp.app',
  );
  assert.equal(urlAssinaturasPlay(null), 'https://play.google.com/store/account/subscriptions');
  assert.equal(assinaturaDaLoja('google_play'), true);
  assert.equal(assinaturaDaLoja('app_store'), true);
  assert.equal(assinaturaDaLoja('asaas'), false);
  assert.equal(assinaturaDaLoja(null), false);
});

const DIA = 24 * 60 * 60 * 1000;

test('anual da Google Play renova sozinho: sem lembrete de vencimento e "Renova em"', () => {
  const agora = new Date('2026-12-12T12:00:00Z');
  const expiresAt = new Date(agora.getTime() + 3 * DIA).toISOString();
  assert.ok(calcAvisoVencimento({ ciclo: 'anual', status: 'active', expiresAt, agora }));
  assert.equal(calcAvisoVencimento({ ciclo: 'anual', status: 'active', expiresAt, agora, origem: 'google_play' }), null);
  assert.equal(textoValidadePlano({ ciclo: 'anual', venc: '12/12/2027' }), 'Válido até 12/12/2027');
  assert.equal(textoValidadePlano({ ciclo: 'anual', venc: '12/12/2027', origem: 'google_play' }), 'Renova em 12/12/2027');
  assert.equal(textoValidadePlano({ ciclo: 'mensal', venc: '12/01/2027', origem: 'google_play' }), 'Renova em 12/01/2027');
});

const PROIBIDO_LOJA = /pix|cart[aã]o|site|precificaiapp|R\$/i;

test('cobrança recusada na Google Play: aviso manda para a loja, sem Pix/cartão/site', () => {
  const futuro = new Date(Date.now() + 5 * DIA).toISOString();
  const a = montarAviso({ modo: 'pago' }, 'past_due', futuro, true, 'google_play');
  assert.ok(a);
  assert.equal(a.loja, true);
  assert.equal(a.popupDiario, false);
  assert.match(a.mensagem, /Google Play/);
  assert.doesNotMatch(`${a.faixa} ${a.mensagem} ${a.titulo}`, PROIBIDO_LOJA);

  const b = montarAviso({ modo: 'leitura', motivo: 'pagamento_falhou' }, 'past_due', null, true, 'google_play');
  assert.equal(b.loja, true);
  assert.match(b.faixa, /só para leitura/);
  assert.doesNotMatch(`${b.faixa} ${b.mensagem}`, PROIBIDO_LOJA);

  // assinatura do site continua com os textos de antes
  const c = montarAviso({ modo: 'pago' }, 'past_due', futuro, true, 'asaas');
  assert.ok(c && !c.loja);
});

test('teste grátis acabando no Android com loja: texto de assinar (sem Pix/site)', () => {
  const a = montarAviso({ modo: 'teste', diasRestantes: 1 }, null, null, true, null);
  assert.match(a.mensagem, /Assine o Pro/);
  assert.doesNotMatch(a.mensagem, /pix|site|precificaiapp/i);
});

test('fraseValorPorDia: "menos de R$ 1" só quando o mês / 30 fica abaixo de R$ 1', () => {
  assert.equal(fraseValorPorDia(29.9), 'Menos de R$ 1 por dia para nunca mais vender no prejuízo');
  assert.equal(fraseValorPorDia(30), 'Cerca de R$ 1,00 por dia para nunca mais vender no prejuízo');
  assert.equal(fraseValorPorDia(45), 'Cerca de R$ 1,50 por dia para nunca mais vender no prejuízo');
  assert.equal(fraseValorPorDia(0), null);
  assert.equal(fraseValorPorDia(undefined), null);
});
