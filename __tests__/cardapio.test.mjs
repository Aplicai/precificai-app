/**
 * Testes: src/utils/cardapio.js (cardápio lido pela IA) e as partes puras de
 * src/services/arquivoIA.js (erros da função, mime pela assinatura).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const C = await import('../src/utils/cardapio.js');
const { entenderPedido } = await import('../src/utils/onboardingV2.js');

test('normalizarItensCardapio: monta pedido com tamanho, mantém preço e categoria', () => {
  const r = C.normalizarItensCardapio([
    { nome: 'Brigadeiro', tamanho: '25g', preco: 2.5, categoria: 'Doces' },
    { nome: 'Marmita', tamanho: '400 G', preco: '18,90', categoria: null },
    { nome: 'Açaí', tamanho: '500ML', preco: 15, categoria: 'Açaí' },
    { nome: 'Pizza', tamanho: 'Grande', preco: 49.9, categoria: 'Pizzas' },
  ]);
  assert.deepEqual(r.map((i) => i.pedido), ['Brigadeiro 25 g', 'Marmita 400 g', 'Açaí 500 ml', 'Pizza Grande']);
  assert.deepEqual(r.map((i) => i.preco), [2.5, 18.9, 15, 49.9]);
  assert.equal(r[0].categoria, 'Doces');
  assert.equal(r[1].categoria, null);
  assert.ok(r.every((i) => typeof i.id === 'string' && i.id.length > 0));
  assert.equal(new Set(r.map((i) => i.id)).size, r.length);
});

test('normalizarItensCardapio: pedido funciona no entenderPedido', () => {
  const [b, m] = C.normalizarItensCardapio([
    { nome: 'Brigadeiro', tamanho: '25 g', preco: 2 },
    { nome: 'Marmita', tamanho: '400g', preco: 20 },
  ]);
  assert.deepEqual(entenderPedido(b.pedido).porcao, { valor: 25, unidade: 'g' });
  assert.equal(entenderPedido(b.pedido).produto, 'Brigadeiro');
  assert.deepEqual(entenderPedido(m.pedido).porcao, { valor: 400, unidade: 'g' });
});

test('normalizarItensCardapio: tamanho dentro do nome vira tamanho', () => {
  const [a] = C.normalizarItensCardapio([{ nome: 'Coxinha 50g', tamanho: null, preco: null }]);
  assert.equal(a.nome, 'Coxinha');
  assert.equal(a.tamanho, '50 g');
  assert.equal(a.pedido, 'Coxinha 50 g');
  assert.equal(a.preco, null);
});

test('normalizarItensCardapio: trims, marcadores, preço no nome e pontilhado', () => {
  const r = C.normalizarItensCardapio([
    { nome: '  1. bolo de pote   ', tamanho: ' ', preco: 'R$ 12,00' },
    { nome: '• Pudim ........ 8,00', preco: 8 },
    { nome: 'Esfiha R$ 5,00', preco: null },
  ]);
  assert.deepEqual(r.map((i) => i.nome), ['Bolo de pote', 'Pudim', 'Esfiha']);
  assert.equal(r[0].preco, 12);
  assert.equal(r[0].tamanho, null);
});

test('normalizarItensCardapio: deduplica (fica o primeiro, ganha o preço do repetido)', () => {
  const r = C.normalizarItensCardapio([
    { nome: 'Brigadeiro', tamanho: '25 g', preco: null },
    { nome: 'brigadeiro', tamanho: '25g', preco: 2.5 },
    { nome: 'Brigadeiro', tamanho: '50 g', preco: 4 },
  ]);
  assert.equal(r.length, 2);
  assert.equal(r[0].preco, 2.5);
  assert.equal(r[1].tamanho, '50 g');
});

test('normalizarItensCardapio: descarta lixo e marca genérico como duvidoso', () => {
  const r = C.normalizarItensCardapio([
    { nome: 'WhatsApp (11) 98888-7777' },
    { nome: '@doces.da.ana' },
    { nome: 'Taxa de entrega', preco: 5 },
    { nome: '---' },
    { nome: '' },
    null,
    'texto solto',
    { nome: 'Combo do dia', preco: null },
    { nome: 'Menu executivo', preco: 25 },
    { nome: 'Brownie', preco: 7 },
  ]);
  assert.deepEqual(r.map((i) => i.nome), ['Combo do dia', 'Menu executivo', 'Brownie']);
  assert.equal(r[0].duvidoso, true);
  assert.equal(r[2].duvidoso, false);
});

test('normalizarItensCardapio: entrada inválida e limite de 80', () => {
  assert.deepEqual(C.normalizarItensCardapio(null), []);
  assert.deepEqual(C.normalizarItensCardapio({}), []);
  const muitos = Array.from({ length: 120 }, (_, i) => ({ nome: `Doce ${String.fromCharCode(65 + (i % 26))}${i}`, preco: 1 }));
  assert.equal(C.normalizarItensCardapio(muitos).length, 80);
});

test('lerPreco: formatos BR e lixo', () => {
  assert.equal(C.lerPreco('R$ 1.234,90'), 1234.9);
  assert.equal(C.lerPreco('2.50'), 2.5);
  assert.equal(C.lerPreco('1.000'), 1000);
  assert.equal(C.lerPreco(0), null);
  assert.equal(C.lerPreco(-3), null);
  assert.equal(C.lerPreco('grátis'), null);
  assert.equal(C.lerPreco(NaN), null);
});

test('textoComparacao: perde, ganha, igual e sem preço', () => {
  assert.equal(C.textoComparacao(1.2, 1.49), 'Hoje você cobra R$ 1,20. O preço certo é R$ 1,49: você perde R$ 0,29 em cada venda.');
  assert.equal(C.textoComparacao(2, 1.49), 'Hoje você cobra R$ 2,00. Pelas suas contas, R$ 1,49 já paga tudo e dá o seu lucro. Se quiser, pode cobrar menos e ainda ganhar.');
  assert.equal(C.textoComparacao(1.49, 1.494), 'Hoje você cobra R$ 1,49. É o preço certo. Continue assim.');
  assert.equal(C.textoComparacao(null, 1.49), '');
  assert.equal(C.textoComparacao(1, 0), '');
  assert.equal(C.textoComparacao(1000, 1234.5), 'Hoje você cobra R$ 1.000,00. O preço certo é R$ 1.234,50: você perde R$ 234,50 em cada venda.');
  assert.ok(!/[—]/.test(C.textoComparacao(1, 2)));
  assert.deepEqual(C.resumoComparacao(1.2, 1.49), { tipo: 'perde', diferenca: 0.29 });
});

test('pacoteDoTamanho e medidaDoTamanho', () => {
  assert.deepEqual(C.pacoteDoTamanho('cento'), { n: 100, rotulo: 'cento' });
  assert.deepEqual(C.pacoteDoTamanho('Dúzia'), { n: 12, rotulo: 'dúzia' });
  assert.deepEqual(C.pacoteDoTamanho('meia dúzia'), { n: 6, rotulo: 'meia dúzia' });
  assert.equal(C.pacoteDoTamanho('c/ 50').n, 50);
  assert.equal(C.pacoteDoTamanho('Kit com 6').n, 6);
  assert.equal(C.pacoteDoTamanho('caixa com 4').n, 4);
  assert.equal(C.pacoteDoTamanho('25 unidades').n, 25);
  assert.equal(C.pacoteDoTamanho('pote 500 ml'), null);
  assert.equal(C.pacoteDoTamanho('500 g'), null);
  assert.equal(C.pacoteDoTamanho('Grande'), null);
  assert.equal(C.pacoteDoTamanho('1 un'), null);
  assert.deepEqual(C.medidaDoTamanho('1 kg'), { valor: 1000, unidade: 'g' });
  assert.deepEqual(C.medidaDoTamanho('1,5 L'), { valor: 1500, unidade: 'ml' });
  assert.deepEqual(C.medidaDoTamanho('Brigadeiro 25 g'), { valor: 25, unidade: 'g' });
  assert.equal(C.medidaDoTamanho('Grande'), null);
});

test('comparacaoDoCardapio: cento vira preço por unidade', () => {
  const c = C.comparacaoDoCardapio({ precoAtual: 90, tamanho: 'cento', nome: 'Coxinha', pedido: 'Coxinha cento' }, 1.49);
  assert.equal(c.tipo, 'perde');
  assert.equal(c.diferenca, 0.59);
  assert.equal(c.texto, 'Hoje você cobra R$ 0,90 por unidade (cento R$ 90,00). O preço certo é R$ 1,49: você perde R$ 0,59 em cada venda.');
  // Nome com o pacote e sem tamanho.
  const d = C.comparacaoDoCardapio({ precoAtual: 30, nome: 'Brigadeiro (dúzia)', pedido: 'Brigadeiro (dúzia)' }, 2);
  assert.equal(d.texto, 'Hoje você cobra R$ 2,50 por unidade (dúzia R$ 30,00). Pelas suas contas, R$ 2,00 já paga tudo e dá o seu lucro. Se quiser, pode cobrar menos e ainda ganhar.');
});

test('comparacaoDoCardapio: peso diferente da porção não compara', () => {
  // Bolo de 1 kg no cardápio, porção calculada de 120 g (fatia).
  assert.equal(C.comparacaoDoCardapio({ precoAtual: 60, tamanho: '1 kg', nome: 'Bolo', pedido: 'Bolo 1 kg' }, 8, null), null);
  assert.equal(C.comparacaoDoCardapio({ precoAtual: 60, tamanho: '1 kg', nome: 'Bolo', pedido: 'Bolo 1 kg', pesoPorcao: { valor: 120, unidade: 'g' } }, 8), null);
  // Peso da porção desconhecido: não arrisca.
  assert.equal(C.comparacaoDoCardapio({ precoAtual: 20, tamanho: '400 g', pedido: 'Marmita 400 g' }, 22), null);
  // Unidade diferente (ml x g): não compara.
  assert.equal(C.comparacaoDoCardapio({ precoAtual: 15, tamanho: '500 ml', pedido: 'Açaí 500 ml', pesoPorcao: { valor: 500, unidade: 'g' } }, 14), null);
  // Porção com o mesmo peso (até 25%): compara.
  const ok = C.comparacaoDoCardapio({ precoAtual: 1.2, tamanho: '25 g', pedido: 'Brigadeiro 25 g', pesoPorcao: { valor: 27, unidade: 'g' } }, 1.49);
  assert.equal(ok.texto, 'Hoje você cobra R$ 1,20. O preço certo é R$ 1,49: você perde R$ 0,29 em cada venda.');
  // Sem medida ("Grande"): compara como está.
  assert.equal(C.comparacaoDoCardapio({ precoAtual: 50, tamanho: 'Grande', pedido: 'Pizza Grande' }, 55).tipo, 'perde');
  assert.equal(C.comparacaoDoCardapio({ precoAtual: null, pedido: 'X' }, 5), null);
  assert.equal(C.comparacaoDoCardapio(null, 5), null);
});

test('mensagemErroCardapio: textos do contrato', () => {
  assert.equal(C.mensagemErroCardapio('limite'), 'A leitura de cardápios chegou ao limite de hoje. Tente amanhã ou escreva o produto.');
  assert.equal(C.mensagemErroCardapio('ia'), 'A leitura não terminou agora: o serviço de leitura está cheio ou a internet está lenta. Espere 1 minuto e toque em “Tentar de novo”.');
  assert.equal(C.mensagemErroCardapio('erro'), 'Não consegui ler este arquivo. Tente uma foto mais nítida ou escreva o produto.');
  assert.equal(C.mensagemErroCardapio('rede'), C.mensagemErroCardapio('ia'));
  assert.equal(C.mensagemErroCardapio('arquivo'), 'Arquivo muito grande ou formato não aceito.');
  assert.equal(C.mensagemErroCardapio('unauthorized', 'confirmar_email'), 'Confirme seu e-mail para usar a leitura do cardápio. Enquanto isso, escreva o produto.');
  assert.equal(C.mensagemErroCardapio('unauthorized'), 'Sua sessão expirou. Entre de novo para ler o cardápio.');
});

test('pendentesDaFila e juntarFila', () => {
  const fila = {
    itens: [
      { id: 'a', nome: 'A', pedido: 'Brigadeiro 25 g', preco: 2 },
      { id: 'b', nome: 'B', pedido: 'Beijinho 25 g', preco: 2 },
      { id: 'c', nome: 'C', pedido: 'Bolo de pote', preco: null },
    ],
    feitos: new Set(['a']),
  };
  assert.deepEqual(C.pendentesDaFila(fila).map((i) => i.id), ['b', 'c']);
  assert.deepEqual(C.pendentesDaFila({ itens: fila.itens, feitos: ['a', 'b'] }).map((i) => i.id), ['c']);
  assert.deepEqual(C.pendentesDaFila(null), []);

  const novos = [
    { id: 'x', nome: 'Coxinha', pedido: 'Coxinha 50 g', preco: 6 },
    { id: 'b2', nome: 'Beijinho', pedido: 'beijinho 25 g', preco: 2.5 },
  ];
  const j = C.juntarFila(fila, novos, [{ pedido: 'Bolo de pote' }]);
  assert.deepEqual(j.map((i) => i.pedido), ['Coxinha 50 g', 'beijinho 25 g']);
  assert.equal(j[1].preco, 2.5);
  assert.ok(j.every((i) => !('duvidoso' in i)));
});

// ── arquivoIA (partes puras) ────────────────────────────────────────────

const A = await import('../src/services/arquivoIA.js');

test('arquivoIA: normalizarErroFuncao usa o corpo antes do status', () => {
  assert.deepEqual(A.normalizarErroFuncao({ status: 429, corpo: { ok: false, error: 'limite' } }), { ok: false, error: 'limite' });
  assert.deepEqual(A.normalizarErroFuncao({ status: 500, corpo: { ok: false, error: 'ia' } }), { ok: false, error: 'ia' });
  assert.deepEqual(A.normalizarErroFuncao({ status: 429 }), { ok: false, error: 'limite' });
  assert.deepEqual(A.normalizarErroFuncao({ status: 401, corpo: { ok: false, error: 'unauthorized', motivo: 'confirmar_email' } }), { ok: false, error: 'unauthorized', motivo: 'confirmar_email' });
  assert.deepEqual(A.normalizarErroFuncao({ status: 401 }), { ok: false, error: 'unauthorized' });
  assert.deepEqual(A.normalizarErroFuncao({ status: 400 }), { ok: false, error: 'arquivo' });
  assert.deepEqual(A.normalizarErroFuncao({ status: 502 }), { ok: false, error: 'ia' });
  assert.deepEqual(A.normalizarErroFuncao({ status: 500 }), { ok: false, error: 'erro' });
  assert.deepEqual(A.normalizarErroFuncao({ tipo: 'FunctionsFetchError' }), { ok: false, error: 'rede' });
  assert.deepEqual(A.normalizarErroFuncao({}), { ok: false, error: 'rede' });
});

test('arquivoIA: normalizarRespostaFuncao', () => {
  assert.deepEqual(A.normalizarRespostaFuncao({ ok: true, itens: [] }), { ok: true, itens: [] });
  assert.deepEqual(A.normalizarRespostaFuncao('{"ok":true,"itens":[1]}'), { ok: true, itens: [1] });
  assert.deepEqual(A.normalizarRespostaFuncao({ ok: false, error: 'xpto' }), { ok: false, error: 'erro' });
  assert.deepEqual(A.normalizarRespostaFuncao({ ok: false, error: 'unauthorized', motivo: 'confirmar_email' }), { ok: false, error: 'unauthorized', motivo: 'confirmar_email' });
  assert.deepEqual(A.normalizarRespostaFuncao('<html>'), { ok: false, error: 'erro' });
  assert.deepEqual(A.normalizarRespostaFuncao(null), { ok: false, error: 'erro' });
});

test('arquivoIA: mime pela assinatura, pelo nome e tipo aceito', () => {
  assert.equal(A.mimePelaAssinatura('/9j/4AAQ'), 'image/jpeg');
  assert.equal(A.mimePelaAssinatura('iVBORw0KGgoAAA'), 'image/png');
  assert.equal(A.mimePelaAssinatura('UklGRiQAAABXRUJQ'), 'image/webp');
  assert.equal(A.mimePelaAssinatura('JVBERi0xLjQ'), 'application/pdf');
  assert.equal(A.mimePelaAssinatura('xxxx'), null);
  assert.equal(A.mimeDoArquivo('NOTA.XML', ''), 'application/xml');
  assert.equal(A.mimeDoArquivo('foto.jpg', 'image/jpg'), 'image/jpeg');
  assert.equal(A.mimeDoArquivo('cardapio.pdf', 'application/octet-stream'), 'application/pdf');
  assert.equal(A.mimeDoArquivo('nota.xml', 'application/octet-stream'), 'application/xml');
  assert.equal(A.mimeDoArquivo('sem-extensao', 'application/octet-stream'), '');
  assert.equal(A.mimeDoArquivo('x.png', ''), 'image/png');
  assert.equal(A.tipoAceito('application/pdf', ['imagem']), null);
  assert.equal(A.tipoAceito('application/pdf', ['imagem', 'pdf']), 'pdf');
  assert.equal(A.tipoAceito('text/xml', ['xml']), 'xml');
  assert.equal(A.tipoAceito('image/heic', ['imagem']), 'imagem');
  assert.equal(A.acceptWeb(['imagem', 'pdf']), 'image/*,application/pdf,.pdf');
  assert.equal(A.semPrefixoDataUrl('data:image/jpeg;base64,/9j/AA'), '/9j/AA');
});

test('arquivoIA: chamarFuncaoIA com o client (stub): ok, erro HTTP com corpo, rede e prazo', async () => {
  const chamadas = [];
  globalThis.__supabaseStub = {
    functions: {
      invoke: async (nome, opts) => {
        chamadas.push([nome, opts]);
        if (opts.body.mime === 'ok') return { data: { ok: true, itens: [{ nome: 'Brigadeiro' }], nicho: null }, error: null };
        if (opts.body.mime === 'limite') {
          const ctx = { status: 429, clone() { return this; }, text: async () => '{"ok":false,"error":"limite"}' };
          return { data: null, error: { name: 'FunctionsHttpError', context: ctx } };
        }
        if (opts.body.mime === 'email') {
          const ctx = { status: 401, clone() { return this; }, text: async () => '{"ok":false,"error":"unauthorized","motivo":"confirmar_email"}' };
          return { data: null, error: { name: 'FunctionsHttpError', context: ctx } };
        }
        if (opts.body.mime === 'rede') return { data: null, error: { name: 'FunctionsFetchError' } };
        if (opts.body.mime === 'lanca') throw new Error('boom');
        return new Promise(() => {}); // nunca responde
      },
    },
  };
  try {
    const ok = await A.chamarFuncaoIA('ler-cardapio', { arquivo: 'AAAA', mime: 'ok' });
    assert.equal(ok.ok, true);
    assert.equal(chamadas[0][0], 'ler-cardapio');
    assert.deepEqual(chamadas[0][1].body, { arquivo: 'AAAA', mime: 'ok' });
    assert.equal(chamadas[0][1].timeout, A.PRAZO_FUNCAO_MS);
    assert.deepEqual(await A.chamarFuncaoIA('ler-cardapio', { arquivo: 'A', mime: 'limite' }), { ok: false, error: 'limite' });
    assert.deepEqual(await A.chamarFuncaoIA('ler-cardapio', { arquivo: 'A', mime: 'rede' }), { ok: false, error: 'rede' });
    assert.deepEqual(await A.chamarFuncaoIA('ler-cardapio', { arquivo: 'A', mime: 'email' }), { ok: false, error: 'unauthorized', motivo: 'confirmar_email' });
    assert.deepEqual(await A.chamarFuncaoIA('ler-cardapio', { arquivo: 'A', mime: 'lanca' }), { ok: false, error: 'rede' });
    assert.deepEqual(await A.chamarFuncaoIA('ler-cardapio', { arquivo: 'A', mime: 'trava' }, { prazoMs: 10 }), { ok: false, error: 'rede' });
  } finally {
    delete globalThis.__supabaseStub;
  }
});

// ── arquivoIA: janela de arquivo da web (DOM falso) ───────────────────────
function domFalso() {
  const ouvintes = (alvo) => {
    const m = new Map();
    alvo.addEventListener = (t, fn) => { if (!m.has(t)) m.set(t, new Set()); m.get(t).add(fn); };
    alvo.removeEventListener = (t, fn) => { m.get(t)?.delete(fn); };
    alvo.disparar = (t) => { [...(m.get(t) || [])].forEach((fn) => fn()); };
    alvo.total = () => [...m.values()].reduce((a, s) => a + s.size, 0);
    return alvo;
  };
  const input = ouvintes({ style: {}, files: null, cliques: 0, removido: false, click() { this.cliques += 1; }, remove() { this.removido = true; } });
  const janela = ouvintes({});
  const doc = ouvintes({ createElement: () => input, body: { appendChild() {} }, visibilityState: 'visible', hasFocus: () => true });
  globalThis.document = doc;
  globalThis.window = janela;
  return { input, janela, doc, limpar() { delete globalThis.document; delete globalThis.window; } };
}

test('arquivoIA web: cancel resolve null uma vez e limpa input e ouvintes', async () => {
  const d = domFalso();
  try {
    const p = A.escolherArquivo({ aceitar: ['imagem', 'pdf'] });
    assert.equal(d.input.cliques, 1);
    assert.equal(d.input.accept, 'image/*,application/pdf,.pdf');
    d.input.disparar('cancel');
    d.input.disparar('cancel');
    assert.equal(await p, null);
    assert.equal(d.input.removido, true);
    assert.equal(d.input.total(), 0);
    assert.equal(d.janela.total(), 0);
  } finally { d.limpar(); }
});

test('arquivoIA web: sem o evento cancel, a volta do foco sem arquivo resolve null', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const d = domFalso();
  try {
    const p = A.escolherArquivo({ aceitar: ['imagem'] });
    d.janela.disparar('focus');
    t.mock.timers.tick(3100);
    assert.equal(await p, null);
    assert.equal(d.input.removido, true);
    assert.equal(d.janela.total(), 0);
    assert.equal(d.doc.total(), 0);
  } finally { d.limpar(); }
});

test('arquivoIA web (Android): foco rápido antes do seletor não cancela; o arquivo chega depois', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const d = domFalso();
  try {
    const p = A.escolherArquivo({ aceitar: ['imagem', 'xml'] });
    // Fecha o pedido de permissão da câmera: a página ganha foco por um instante...
    d.janela.disparar('focus');
    // ...e logo o seletor de arquivos abre por cima (página escondida).
    d.doc.visibilityState = 'hidden';
    d.doc.disparar('visibilitychange');
    d.janela.disparar('blur');
    t.mock.timers.tick(5000);
    // Ainda esperando: não cancelou.
    let resolvido = false;
    p.then(() => { resolvido = true; }, () => { resolvido = true; });
    await Promise.resolve();
    assert.equal(resolvido, false);
    // A pessoa escolhe o arquivo e volta.
    d.doc.visibilityState = 'visible';
    d.input.files = [{ name: 'nota.xml', type: 'text/xml', size: 10, text: async () => '<nfeProc/>', arrayBuffer: async () => new TextEncoder().encode('<nfeProc/>').buffer }];
    d.input.disparar('change');
    const r = await p.catch((e) => ({ erro: e.codigo }));
    assert.ok(r === null || r.erro || r.base64 !== undefined);
    assert.equal(d.doc.total(), 0);
  } finally { d.limpar(); }
});

test('arquivoIA web: formato não aceito rejeita com codigo arquivo', async () => {
  const d = domFalso();
  try {
    const p = A.escolherArquivo({ aceitar: ['imagem'] });
    d.input.files = [{ name: 'planilha.xlsx', type: 'application/octet-stream', size: 10 }];
    d.input.disparar('change');
    await assert.rejects(p, (e) => e.codigo === 'arquivo');
    assert.equal(d.input.total(), 0);
  } finally { d.limpar(); }
});

// ── Rodada 5 (C09): produto vendido × receita base × ingrediente comprado ──
test('normalizarItensCardapio: guarda tipo, pergunta e descrição; sem tipo é produto', () => {
  const r = C.normalizarItensCardapio([
    { nome: 'X-burguer', preco: 25, descricao: 'Pão australiano, hambúrguer e queijo', tipo: 'produto' },
    { nome: 'Pão australiano', tipo: 'base', duvida: 'Você faz o pão ou compra pronto?' },
    { nome: 'Molho especial', tipo: 'base' },
    { nome: 'Queijo prato', tipo: 'ingrediente' },
    { nome: 'Coxinha', preco: 6 }, // função antiga: sem tipo
    { nome: 'Massa de pizza', tipo: 'base', preco: 20 }, // tem preço e sem dúvida: é vendida
    { nome: 'Batata', tipo: 'ingrediente', duvida: 'ok' }, // pergunta sem "?" não vale
  ]);
  assert.deepEqual(r.map((i) => [i.nome, i.tipo, i.duvida]), [
    ['X-burguer', 'produto', null],
    ['Pão australiano', 'base', 'Você faz o pão ou compra pronto?'],
    ['Molho especial', 'base', null],
    ['Queijo prato', 'ingrediente', null],
    ['Coxinha', 'produto', null],
    ['Massa de pizza', 'produto', null],
    ['Batata', 'ingrediente', null],
  ]);
  assert.equal(r[0].descricao, 'Pão australiano, hambúrguer e queijo');
  assert.equal(r[1].duvidoso, false);
});

test('perguntas do cardápio: opções, resposta muda o tipo, pendentes somem', () => {
  const itens = C.normalizarItensCardapio([
    { nome: 'Pão australiano', tipo: 'base', duvida: 'Você faz o pão ou compra pronto?' },
    { nome: 'Tábua da casa', tipo: 'produto', preco: 80, duvida: 'Você vende a tábua ou é só para servir?' },
    { nome: 'Brigadeiro', tipo: 'produto', preco: 2 },
  ]);
  assert.equal(C.perguntasPendentes(itens).length, 2);
  assert.deepEqual(C.opcoesDaDuvida(itens[0]).map((o) => o.tipo), ['base', 'ingrediente']);
  // Tour 11 (C07b): item vendido em dúvida → Vendo assim / Uso dentro de outros.
  assert.deepEqual(C.opcoesDaDuvida(itens[1]).map((o) => o.rotulo), ['Vendo assim', 'Uso dentro de outros']);
  const r1 = C.responderDuvida(itens, itens[0].id, 'ingrediente');
  assert.equal(r1[0].tipo, 'ingrediente');
  assert.equal(C.perguntasPendentes(r1).length, 1);
  assert.equal(C.responderDuvida(r1, itens[1].id, 'xyz'), r1, 'tipo inválido não muda nada');
  const r2 = C.responderDuvida(r1, itens[1].id, 'produto');
  assert.equal(C.perguntasPendentes(r2).length, 0);
  const sep = C.separarPorTipo(r2);
  assert.deepEqual([sep.produtos.length, sep.bases.length, sep.ingredientes.length], [2, 0, 1]);
});

test('resumoDoQueSalva: frase natural com o que tem', () => {
  assert.equal(C.resumoDoQueSalva({ produtos: 3 }), '3 produtos');
  assert.equal(C.resumoDoQueSalva({ produtos: 1, bases: 1 }), '1 produto e 1 receita base');
  assert.equal(C.resumoDoQueSalva({ produtos: 2, bases: 2, ingredientes: 1 }), '2 produtos, 2 receitas base e 1 ingrediente');
  assert.equal(C.resumoDoQueSalva({}), '');
});

// ── Tour 10 (C05/C07): pergunta combina com os botões; capitalização ──
test('tour 10: pergunta de item não vendido vira "Você faz X aqui ou compra pronto?"', () => {
  const r = C.normalizarItensCardapio([
    { nome: 'Catupiry', tipo: 'ingrediente', duvida: 'Você compra o Catupiry original ou requeijão cremoso?' },
    { nome: 'Massa de pizza', tipo: 'base', duvida: 'Qual massa você usa?' },
    { nome: 'Pão australiano', tipo: 'base', duvida: 'Você faz o pão ou compra pronto?' },
    { nome: 'Tábua da casa', tipo: 'produto', preco: 80, duvida: 'Você vende a tábua ou é só para servir?' },
  ]);
  assert.deepEqual(r.map((i) => i.duvida), [
    'Você faz Catupiry aqui ou compra pronto?',
    'Você faz massa de pizza aqui ou compra pronto?',
    'Você faz o pão ou compra pronto?',
    'Você vende a tábua ou é só para servir?',
  ]);
});

test('tour 10: tamanho "G" vira "Tamanho G"; tamanho e categoria com maiúscula', () => {
  const r = C.normalizarItensCardapio([
    { nome: 'Filé com Fritas', tamanho: 'G', categoria: 'Porções de Mesa' },
    { nome: 'Suco', tamanho: 'jarra', categoria: 'bebidas e Drinks' },
    { nome: 'Coxinha', categoria: 'G · Porções de Mesa' },
  ]);
  assert.deepEqual(r.map((i) => [i.tamanho, i.categoria]), [
    ['Tamanho G', 'Porções de Mesa'],
    ['Jarra', 'Bebidas e Drinks'],
    [null, 'Porções de Mesa'],
  ]);
  assert.equal(C.normalizarTamanho('25g'), '25 g');
  assert.equal(C.normalizarTamanho('Grande'), 'Grande');
});

test('tour 10 (B06): Cravo-da-índia com hífen acha o preço de mercado', async () => {
  const { getMarketPrice } = await import('../src/data/marketPrices.js');
  assert.ok(getMarketPrice('Cravo-da-índia', 2, 'g') > 0);
  assert.ok(getMarketPrice('Batata-doce', 1000, 'g') > 0);
});

// ── Tour 11 (C08d/C07): pergunta do pão/massa é sobre o COMPONENTE ──
const PERG_PAO = 'Você faz o pão do hambúrguer ou compra pronto?';
const PERG_MASSA = 'A massa da pizza é feita na casa ou comprada pronta?';
const ARENA = () => [
  ...['Arena Burguer', 'Cheddar Bacon', 'Big Burguer', 'Minas Burguer', 'Kids Burguer']
    .map((nome) => ({ nome, tipo: 'produto', categoria: 'Burguers', duvida: PERG_PAO })),
  ...['Frango com Catupiry', 'Portuguesa', 'Pepperoni', '4 Queijos', 'Calabresa', 'Marguerita', 'Pizza de Chocolate']
    .map((nome) => ({ nome, tipo: 'produto', categoria: 'Pizzas', duvida: PERG_MASSA })),
  { nome: 'Batata com Bacon e Catupiry', tipo: 'produto', preco: 37, duvida: 'Você faz o bacon ou compra pronto?' },
  { nome: 'Picanha na chapa', tipo: 'produto', preco: 150 },
];

test('tour 11: componenteDaPergunta separa componente do próprio item', () => {
  assert.equal(C.componenteDaPergunta('Arena Burguer', PERG_PAO), 'Pão de hambúrguer');
  assert.equal(C.componenteDaPergunta('Portuguesa', PERG_MASSA), 'Massa de pizza');
  assert.equal(C.componenteDaPergunta('Pizza de Chocolate', PERG_MASSA), 'Massa de pizza');
  assert.equal(C.componenteDaPergunta('Massa de pizza', 'Você faz a massa de pizza ou compra pronta?'), null);
  assert.equal(C.componenteDaPergunta('Pão australiano', 'Você faz o pão ou compra pronto?'), null);
  assert.equal(C.componenteDaPergunta('Tábua da casa', 'Você vende a tábua ou é só para servir?'), null);
  assert.equal(C.chaveComponente('pão dos hambúrgueres'), C.chaveComponente('Pão de hambúrguer'));
});

test('tour 11: Arena (5 burguers + 7 pizzas) — produtos ficam produtos, 1 pergunta por componente', () => {
  const r = C.normalizarItensCardapio(ARENA());
  const por = Object.fromEntries(r.map((i) => [i.nome, i]));
  const vendidos = ['Arena Burguer', 'Cheddar Bacon', 'Big Burguer', 'Minas Burguer', 'Kids Burguer', 'Portuguesa', 'Pizza de Chocolate', 'Batata com Bacon e Catupiry'];
  for (const n of vendidos) {
    assert.equal(por[n].tipo, 'produto', n);
    assert.equal(por[n].duvida, null, n);
  }
  const perguntas = C.perguntasPendentes(r);
  assert.deepEqual(perguntas.map((p) => p.nome), ['Pão de hambúrguer', 'Massa de pizza', 'Bacon']);
  assert.equal(por['Pão de hambúrguer'].duvida, 'O pão de hambúrguer: você faz aqui ou compra pronto?');
  assert.equal(por['Massa de pizza'].duvida, 'A massa de pizza: você faz aqui ou compra pronto?');
  assert.equal(por['Pão de hambúrguer'].usadoEm.length, 5);
  assert.equal(por['Massa de pizza'].usadoEm.length, 7);
  assert.equal(C.rotuloDaDuvida(por['Pão de hambúrguer']), 'Pão de hambúrguer · vai em 5 itens');
  // Rodada 17: "vai em" conta todos os produtos que citam o componente (o Cheddar Bacon também leva bacon).
  assert.equal(C.rotuloDaDuvida(por['Bacon']), 'Bacon · vai em Batata com Bacon e Catupiry e Cheddar Bacon');
  assert.deepEqual(C.opcoesDaDuvida(por['Massa de pizza']).map((o) => o.rotulo), ['Faço aqui', 'Compro pronto']);

  // "Faço aqui" na massa e no pão, "Compro pronto" no bacon.
  let it = C.responderDuvida(r, por['Massa de pizza'].id, 'base');
  it = C.responderDuvida(it, por['Pão de hambúrguer'].id, 'base');
  it = C.responderDuvida(it, por['Bacon'].id, 'ingrediente');
  assert.equal(C.perguntasPendentes(it).length, 0);
  const sep = C.separarPorTipo(it);
  assert.equal(sep.produtos.length, 14, 'os 5 burguers, 7 pizzas, batata e picanha continuam em Produtos');
  assert.deepEqual(sep.bases.map((b) => b.nome), ['Pão de hambúrguer', 'Massa de pizza']);
  assert.deepEqual(sep.ingredientes.map((b) => b.nome), ['Bacon']);
});

test('tour 11: componente que já está no cardápio recebe a pergunta (sem duplicar)', () => {
  const r = C.normalizarItensCardapio([
    ...ARENA().slice(5, 8),
    { nome: 'Massa de pizza', tipo: 'base', duvida: 'Você faz a massa ou compra pronta?' },
  ]);
  const massas = r.filter((i) => C.chaveComponente(i.nome) === 'massa pizza');
  assert.equal(massas.length, 1);
  assert.equal(massas[0].tipo, 'base');
  assert.equal(massas[0].usadoEm.length, 3);
  assert.equal(C.perguntasPendentes(r).length, 1);
});

test('tour 11: fazer × comprar no próprio item vendido', () => {
  const r = C.normalizarItensCardapio([
    { nome: 'Pão de queijo', tipo: 'produto', preco: 6, duvida: 'Você faz o pão de queijo ou compra pronto?' },
    { nome: 'Espuma de gengibre', tipo: 'produto', duvida: 'Você faz a espuma de gengibre ou compra pronta?' },
  ]);
  assert.equal(r[0].duvida, null, 'tem preço: é vendido, não pergunta');
  assert.equal(r[1].duvida, 'Você vende espuma de gengibre ou usa dentro de outros produtos?');
  assert.deepEqual(C.opcoesDaDuvida(r[1]).map((o) => o.rotulo), ['Vendo assim', 'Uso dentro de outros']);
});

// ── Tour 12 (C07/C07b/C05b) ──
test('tour 12: nome no meio da pergunta em minúscula (marca fica)', () => {
  const r = C.normalizarItensCardapio([
    { nome: 'Xarope', tipo: 'base', duvida: 'Você faz Xarope aqui ou compra pronto?' },
    { nome: 'Xarope de gengibre', tipo: 'base', duvida: 'Qual xarope?' },
    { nome: 'Catupiry', tipo: 'ingrediente', duvida: 'Qual você usa?' },
  ]);
  assert.deepEqual(r.map((i) => i.duvida), [
    'Você faz xarope aqui ou compra pronto?',
    'Você faz xarope de gengibre aqui ou compra pronto?',
    'Você faz Catupiry aqui ou compra pronto?',
  ]);
  assert.equal(C.nomeEmFrase('BBQ'), 'BBQ');
});

test('tour 12: petisco não ganha "vende ou usa dentro"; base ganha', () => {
  const r = C.normalizarItensCardapio([
    { nome: 'Bolinho de Bacalhau', tipo: 'produto', duvida: 'Você faz o bolinho de bacalhau ou compra pronto?' },
    { nome: 'Porção de fritas', tipo: 'produto', duvida: 'Você vende porção de fritas ou usa dentro de outros produtos?' },
    { nome: 'Molho especial', tipo: 'produto', duvida: 'Você faz o molho especial ou compra pronto?' },
  ]);
  assert.equal(r[0].duvida, null);
  assert.equal(r[1].duvida, null);
  assert.equal(r[2].duvida, 'Você vende molho especial ou usa dentro de outros produtos?');
});

test('tour 12: componente listado à parte mostra "vai em N itens"', () => {
  const r = C.normalizarItensCardapio([
    { nome: 'Portuguesa', tipo: 'produto', preco: 50, categoria: 'Pizzas', descricao: 'molho, presunto, ovo' },
    { nome: 'Calabresa', tipo: 'produto', preco: 48, categoria: 'Pizzas', descricao: 'molho, calabresa' },
    { nome: 'Gin tônica', tipo: 'produto', preco: 30, categoria: 'Drinks', descricao: 'gin, tônica e xarope de gengibre' },
    { nome: 'Batata frita', tipo: 'produto', preco: 25, categoria: 'Porções' },
    { nome: 'Massa de pizza', tipo: 'base', duvida: 'Você faz a massa de pizza ou compra pronta?' },
    { nome: 'Xarope de gengibre', tipo: 'base', duvida: 'Você faz o xarope de gengibre ou compra pronto?' },
    { nome: 'Molho', tipo: 'base', duvida: 'Você faz o molho ou compra pronto?' },
  ]);
  const por = Object.fromEntries(r.map((i) => [i.nome, i]));
  assert.equal(C.rotuloDaDuvida(por['Massa de pizza']), 'Massa de pizza · vai em Portuguesa e Calabresa');
  assert.equal(C.rotuloDaDuvida(por['Xarope de gengibre']), 'Xarope de gengibre · vai em Gin tônica');
  assert.equal(C.rotuloDaDuvida(por['Molho']), 'Molho · vai em Portuguesa e Calabresa');
});

test('tour 13: pão e molho também mostram onde vão (sinônimos) e "na casa" vira "aqui"', () => {
  const r = C.normalizarItensCardapio([
    { nome: 'Arena Burguer', tipo: 'produto', categoria: 'Burguers', descricao: 'pão brioche, blend 160 g, cheddar' },
    { nome: 'Big Burguer', tipo: 'produto', categoria: 'Burguers' },
    { nome: 'Kids Burguer', tipo: 'produto', preco: 20, categoria: 'Kids' },
    { nome: 'Língua ao Molho', tipo: 'produto', categoria: 'Petiscos' },
    { nome: 'Portuguesa', tipo: 'produto', categoria: 'Pizzas' },
    { nome: 'Pão de hambúrguer', tipo: 'base', duvida: 'Você faz o pão de hambúrguer ou compra pronto?' },
    { nome: 'Molho especial', tipo: 'base', duvida: 'Você faz o molho na casa ou compra pronto?' },
    { nome: 'Massa de pizza', tipo: 'base', duvida: 'Você faz a massa de pizza na casa ou compra pronta?' },
  ]);
  const por = Object.fromEntries(r.map((i) => [i.nome, i]));
  assert.equal(C.rotuloDaDuvida(por['Pão de hambúrguer']), 'Pão de hambúrguer · vai em 3 itens');
  assert.equal(C.rotuloDaDuvida(por['Molho especial']), 'Molho especial · vai em 3 itens');
  assert.ok(!por['Molho especial'].usadoEm.includes('Língua ao Molho'));
  assert.equal(C.rotuloDaDuvida(por['Massa de pizza']), 'Massa de pizza · vai em Portuguesa');
  assert.equal(por['Molho especial'].duvida, 'Você faz o molho aqui ou compra pronto?');
  assert.equal(por['Massa de pizza'].duvida, 'Você faz a massa de pizza aqui ou compra pronta?');
});

test('tour 13: molho especial citado na descrição vai só nesses itens', () => {
  const r = C.normalizarItensCardapio([
    { nome: 'Arena Burguer', tipo: 'produto', categoria: 'Burguers', descricao: 'pão, carne e molho da casa' },
    { nome: 'Big Burguer', tipo: 'produto', categoria: 'Burguers', descricao: 'pão, carne' },
    { nome: 'Molho especial', tipo: 'base', duvida: 'Você faz o molho especial ou compra pronto?' },
  ]);
  assert.deepEqual(r.find((i) => i.nome === 'Molho especial').usadoEm, ['Arena Burguer']);
});

test('tour 12: leitura com produtos e nenhum preço pede conferência', () => {
  const sem = C.normalizarItensCardapio([{ nome: 'A b' }, { nome: 'C d' }, { nome: 'E f' }]);
  assert.equal(C.leituraSemPrecos(sem), true);
  const com = C.normalizarItensCardapio([{ nome: 'A b' }, { nome: 'C d', preco: 10 }, { nome: 'E f' }]);
  assert.equal(C.leituraSemPrecos(com), false);
  assert.equal(C.leituraSemPrecos([{ nome: 'X', tipo: 'produto' }]), false);
});
