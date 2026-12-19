/**
 * Cardápio lido pela IA (função ler-cardapio, contrato docs/ia-importar/contrato.md).
 * Puro: sem React, sem Supabase. Testes em __tests__/cardapio.test.mjs.
 *
 * - normalizarItensCardapio(itens) → [{ id, nome, tamanho, preco, categoria, pedido, duvidoso, tipo, duvida, descricao }]
 *   `tipo` = 'produto' | 'base' | 'ingrediente'; `duvida` = pergunta para a pessoa (ou null).
 *   `pedido` = texto para entenderPedido ("Brigadeiro 25 g", "Marmita 400 g").
 *   `duvidoso` = nome genérico ("Combo do dia", "Promoção") que a tela mostra
 *   desmarcado.
 * - textoComparacao(precoAtual, precoCerto) → "Hoje você cobra R$ 1,20. O preço
 *   certo é R$ 1,49: você perde R$ 0,29 em cada venda."
 * - Fila da jornada: pendentesDaFila, juntarFila.
 */

export const MAX_ITENS_CARDAPIO = 80;

function norm(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function limpar(s) {
  return String(s ?? '')
    .replace(/[—–]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "R$ 2,50", "2.50", 2.5, "1.234,90" → número > 0 com 2 casas, ou null. */
export function lerPreco(v) {
  if (v == null || v === '') return null;
  let n;
  if (typeof v === 'number') n = v;
  else {
    let t = String(v).replace(/[^\d.,]/g, '');
    if (!t) return null;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    n = Number(t);
  }
  if (!Number.isFinite(n) || n <= 0 || n > 100000) return null;
  return Math.round(n * 100) / 100;
}

const RE_MEDIDA = /(\d+(?:[.,]\d+)?)\s*(kg|quilos?|gr?s?|gramas?|ml|mls|mililitros?|l|lt|litros?)(?![a-zà-ÿ])/i;

/** "25g" → "25 g"; "500ML" → "500 ml"; "1L" → "1 L"; "Grande" → "Grande". */
export function normalizarTamanho(t) {
  const s = limpar(t).replace(/^[(\[]+|[)\]]+$/g, '').trim();
  if (!s) return null;
  // Tour 10 (C07): "G" solto não diz nada → "Tamanho G".
  if (/^(pp|p|m|g|gg|xg)$/i.test(s)) return `Tamanho ${s.toUpperCase()}`;
  const m = s.match(RE_MEDIDA);
  if (m && m[0].length >= s.replace(/\s+/g, '').length - 1) {
    const u = m[2].toLowerCase();
    const un = /^k/.test(u) || /^quilo/.test(u) ? 'kg'
      : /^(ml|mls|mililit)/.test(u) ? 'ml'
        : /^(l|lt|litro)/.test(u) ? 'L'
          : 'g';
    return `${m[1]} ${un}`;
  }
  return primeiraMaiuscula(s).slice(0, 30);
}

/** "jarra" → "Jarra"; o resto fica como veio ("Porções de Mesa"). */
export function primeiraMaiuscula(t) {
  const s = String(t ?? '');
  return s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);
}

/** Tira o tamanho de dentro do nome: "Brigadeiro 25g" → ["Brigadeiro", "25 g"]. */
function separarTamanho(nome) {
  const m = nome.match(RE_MEDIDA);
  if (!m) return [nome, null];
  const resto = limpar(nome.slice(0, m.index) + ' ' + nome.slice(m.index + m[0].length))
    .replace(/[\s,(\-]+$/g, '')
    .replace(/\s+(de|com)$/i, '')
    .replace(/\(\s*\)/g, '')
    .trim();
  if (resto.length < 2) return [nome, null];
  return [resto, normalizarTamanho(m[0])];
}

// Linhas que não são produto (o servidor já filtra, aqui é a segunda peneira).
const LIXO = [
  /\b(whats ?app|zap|instagram|insta|facebook|telefone|fone|tel|contato|endereco|rua|avenida|cep|bairro)\b/,
  /\b(horario|funcionamento|aberto|fechado|segunda|domingo|delivery|entrega|taxa de entrega|retirada|aceitamos|pix|cartao|cardapio|pedidos?|encomendas?)\b/,
  /\b(www|com br|http)\b/,
];
const GENERICO = /\b(combo do dia|prato do dia|promocao|promo|oferta|sugestao do chef|do dia|consulte|a combinar|sob consulta|adicionais|adicional|extras?|monte o seu|sabores)\b/;

function ehLixo(nome) {
  const n = norm(nome);
  if (n.length < 2 || !/[a-z]/.test(n)) return true;
  if (/@/.test(nome)) return true;
  if (/\d{4,}[\s-]?\d{4}/.test(nome)) return true; // telefone
  if (n.split(' ').length <= 3 && LIXO.some((re) => re.test(n))) return true;
  return false;
}

/** Texto para entenderPedido: "Brigadeiro 25 g". */
export function pedidoDoItem(nome, tamanho) {
  const n = limpar(nome);
  const t = limpar(tamanho);
  if (!t) return n.slice(0, 80);
  if (norm(n).includes(norm(t))) return n.slice(0, 80);
  return `${n} ${t}`.slice(0, 80);
}

function slug(s) {
  return norm(s).replace(/\s+/g, '-').slice(0, 60) || 'item';
}

// ── Tipo do item (rodada 5, C09) ──────────────────────────────────────────
// A IA (ler-cardapio) diz se cada item é produto vendido, receita base que a
// casa faz (pão, massa de pizza, molho) ou ingrediente comprado pronto, e
// manda uma pergunta quando não tem certeza ("Você faz o pão ou compra
// pronto?"). Sem o campo (função antiga), tudo é produto, como antes.

export const TIPOS_ITEM = ['produto', 'base', 'ingrediente'];

// Tour 8 (C06): numa leitura a IA mandou tudo como 'produto' (sem grupos e
// sem perguntas). Item SEM preço com nome de receita base ("Molho especial",
// "Massa de pizza") ganha a pergunta (Vendo assim / Faço aqui / Compro
// pronto) em vez de cair calado em Produtos. Não muda o tipo sozinho:
// "Massa à bolonhesa" pode ser prato vendido.
// Tour 12 (C07b): + xarope, creme e espuma (base de drinks e sobremesas).
const NOME_BASE = /^(massa|massas|molho|molhos|calda|caldas|recheio|recheios|ganache|cobertura|coberturas|creme|cremes|xarope|xaropes|espuma|maionese (caseira|da casa|artesanal|temperada)|pao (da casa|artesanal|caseiro)|blend|chimichurri|vinagrete|pesto|geleia (caseira|da casa))\b/;

/** Nome com cara de receita base (massa, molho, calda, recheio...). */
export function pareceBase(nome) {
  return NOME_BASE.test(norm(nome));
}

function tipoDoItem(bruto, nome, preco) {
  const t = String(bruto?.tipo || '').toLowerCase();
  if (TIPOS_ITEM.includes(t)) {
    // Item com preço no cardápio é vendido, mesmo que a IA ache que é base.
    if (t !== 'produto' && preco != null && !bruto?.duvida) return 'produto';
    return t;
  }
  return 'produto';
}

function perguntaValida(d) {
  const t = limpar(d).slice(0, 120);
  return t.length >= 8 && /\?\s*$/.test(t) ? t : null;
}

/**
 * Tour 10 (C05): pergunta de item que não é vendido tem as respostas
 * "Faço aqui / Compro pronto". Se a IA perguntou outra coisa ("Você compra o
 * Catupiry original ou requeijão cremoso?"), troca pelo texto que combina com
 * os botões. Pergunta que já fala em fazer e comprar fica como veio.
 */
export function perguntaFazerOuComprar(nome, duvida) {
  const n = norm(duvida);
  if (/\b(faz|faco|fazem|produz)\b/.test(n) && /\bcompr/.test(n)) return nomeNoMeioDaFrase(aquiNaPergunta(duvida), nome);
  return perguntaValida(`Você faz ${nomeEmFrase(nome)} aqui ou compra pronto?`) || duvida;
}

/** Tour 13 (C05b): "Você faz o molho na casa ou..." → "Você faz o molho aqui ou...". */
export function aquiNaPergunta(frase) {
  return String(frase || '').replace(/\s+(?:na casa|em casa|no local|no restaurante|na loja)(?=\s+ou\b|\s*\?)/gi, ' aqui');
}

// Marcas (ficam com maiúscula no meio da frase): "Você faz Catupiry aqui...".
const MARCAS = new Set(['catupiry', 'nutella', 'ovomaltine', 'oreo', 'kitkat', 'ninho', 'philadelphia', 'toddy', 'nescau', 'polenghi', 'tirolez', 'sadia', 'perdigao', 'seara', 'heinz', 'hellmanns', 'cheetos', 'doritos', 'coca', 'pepsi', 'fanta', 'guarana', 'heineken', 'baileys', 'redbull', 'monster', 'kinder', 'lacta', 'nestle', 'garoto', 'ferrero', 'mms', 'confete', 'chantininho']);

/**
 * Nome do item no meio da frase (tour 12, C07b): "Xarope" → "xarope",
 * "Massa de pizza" → "massa de pizza"; marca fica ("Catupiry"); sigla
 * ("BBQ") fica.
 */
export function nomeEmFrase(nome) {
  const t = limpar(nome);
  const primeira = norm(t).split(' ')[0] || '';
  if (MARCAS.has(primeira)) return t;
  if (!/^[A-ZÀ-Ý][a-zà-ÿ]/.test(t)) return t; // sigla ou já minúscula
  return t.charAt(0).toLocaleLowerCase('pt-BR') + t.slice(1);
}

/** "Você faz Xarope aqui...?" (a IA copiou o nome com maiúscula) → "Você faz xarope aqui...?". */
function nomeNoMeioDaFrase(frase, nome) {
  const t = limpar(nome);
  const f = String(frase || '');
  if (!t) return f;
  const emFrase = nomeEmFrase(t);
  if (emFrase === t) return f;
  const i = f.indexOf(t);
  return i > 0 ? f.slice(0, i) + emFrase + f.slice(i + t.length) : f;
}

/**
 * Respostas possíveis para a pergunta de um item. Elas combinam com a
 * pergunta (tour 11, C07b):
 *  - item que não é vendido (receita base × ingrediente, inclusive o
 *    componente "Pão de hambúrguer"): "Faço aqui / Compro pronto";
 *  - item que a IA acha que é vendido mas está em dúvida: "Vendo assim /
 *    Uso dentro de outros".
 * → [{ rotulo, tipo }]
 */
export function opcoesDaDuvida(item) {
  if (item?.tipo === 'produto') {
    return [
      { rotulo: 'Vendo assim', tipo: 'produto' },
      { rotulo: 'Uso dentro de outros', tipo: 'base' },
    ];
  }
  return [
    { rotulo: 'Faço aqui', tipo: 'base' },
    { rotulo: 'Compro pronto', tipo: 'ingrediente' },
  ];
}

/**
 * Rótulo acima da pergunta: o nome do item e, num componente, onde ele vai
 * ("Pão de hambúrguer · vai em 5 itens", "Bacon · vai em Batata com Bacon").
 */
export function rotuloDaDuvida(item) {
  const nome = item?.nome || '';
  const usos = Array.isArray(item?.usadoEm) ? item.usadoEm.filter(Boolean) : [];
  if (!usos.length) return nome;
  if (usos.length === 1) return `${nome} · vai em ${usos[0]}`;
  if (usos.length === 2) return `${nome} · vai em ${usos[0]} e ${usos[1]}`;
  return `${nome} · vai em ${usos.length} itens`;
}

// ── Pergunta sobre um COMPONENTE (tour 11, C08d) ─────────────────────────
// A IA pergunta "Você faz o pão do hambúrguer?" no item "Arena Burguer". A
// resposta é sobre o pão, não sobre o lanche: o lanche continua produto
// vendido e o pão vira um item próprio ("Pão de hambúrguer", receita base ou
// ingrediente), com UMA pergunta para todos os lanches que usam esse pão.

const STOP = new Set(['o', 'a', 'os', 'as', 'de', 'do', 'da', 'dos', 'das', 'com', 'e', 'para', 'seu', 'sua', 'seus', 'suas', 'no', 'na', 'em']);

function singular(t) {
  if (t.length > 4 && /(res|zes|ses)$/.test(t)) return t.slice(0, -2);
  if (t.length > 3 && /oes$/.test(t)) return `${t.slice(0, -3)}ao`;
  if (t.length > 3 && /aes$/.test(t)) return `${t.slice(0, -3)}ao`;
  if (t.length > 3 && /s$/.test(t)) return t.slice(0, -1);
  return t;
}

function palavras(s) {
  return norm(s).split(' ').filter((w) => w && !STOP.has(w)).map(singular);
}

/** Chave do componente: "pão do hambúrguer" e "Pão de hambúrgueres" → "pao hamburguer". */
export function chaveComponente(s) {
  return palavras(s).join(' ');
}

// Tour 19 (rodada 20): + demonstrativos e possessivos ("Você faz este molho
// aqui...?" virava o componente "Este molho"; agora o alvo é "molho").
const RE_ALVO = [
  /\b(?:faz|fazem|faço|faco|produz|produzem|prepara|preparam)\s+(?:(?:o|a|os|as|seu|sua|seus|suas|este|esta|estes|estas|esse|essa|esses|essas|nosso|nossa|nossos|nossas)\s+)?(.+?)(?=\s+(?:aqui|a[ií]|na casa|em casa|no local|ou)\b|\s*[?,])/i,
  /^(?:e\s+)?(?:o|a|os|as|seu|sua|seus|suas|este|esta|estes|estas|esse|essa|esses|essas|nosso|nossa|nossos|nossas)\s+(.+?)\s+(?:é|e|são|sao)\s+(?:feit|fabricad|produzid|preparad|caseir|artesana|comprad|da casa|de fabrica|pront)/i,
  /\b(?:compra|compram)\s+(?:(?:o|a|os|as|este|esta|esse|essa|seu|sua|nosso|nossa)\s+)?(.+?)(?=\s+(?:pront|ou|feit)|\s*[?,])/i,
];

/** "Você faz o pão do hambúrguer ou compra pronto?" → "pão do hambúrguer" (ou null). */
export function alvoDaPergunta(duvida) {
  const t = limpar(duvida);
  for (const re of RE_ALVO) {
    const m = t.match(re);
    if (m && m[1]) {
      const x = m[1].trim().replace(/[.,;:]+$/, '');
      if (x.length >= 3 && x.split(' ').length <= 5) return x;
    }
  }
  return null;
}

/**
 * A pergunta do item fala de OUTRA coisa (componente)? Compara a primeira
 * palavra: "massa da pizza" no item "Pizza Portuguesa" é componente;
 * "massa da pizza" no item "Massa de pizza" é o próprio item.
 * → nome do componente ("Pão de hambúrguer") ou null.
 */
export function componenteDaPergunta(nomeItem, duvida) {
  const x = alvoDaPergunta(duvida);
  if (!x || !componenteValido(x)) return null;
  const px = palavras(x);
  const pn = palavras(nomeItem);
  if (!px.length || !pn.length) return null;
  if (px[0] === pn[0]) return null; // pergunta sobre o próprio item
  // "pão do hambúrguer" → "Pão de hambúrguer"
  const nome = x.replace(/\s+(?:do|da|dos|das)\s+/gi, ' de ').replace(/\s+/g, ' ').trim();
  return primeiraMaiuscula(nome.toLocaleLowerCase('pt-BR')).slice(0, 60);
}

// Tour 16 (rodada 17): "Você faz na casa ou compra pronto?" virava o
// componente "Na casa" ("A na casa: você faz aqui ou compra pronto?").
// Pedaço de frase não é componente: começa com artigo/preposição, tem 3
// letras ou menos (fora ovo, sal, pão, mel...), ou só fala de lugar.
const INICIO_FRAGMENTO = /^(?:o|a|os|as|um|uma|de|do|da|dos|das|no|na|nos|nas|em|e|com|para|pra|por|ou|se|que|aqui|ai|la)\s/;
// Comida de 3 letras ou menos que é componente de verdade.
const CURTOS = new Set(['ovo', 'sal', 'pao', 'mel', 'cha', 'gin', 'rum', 'uva', 'noz']);
const SO_LUGAR = new Set(['casa', 'aqui', 'ai', 'la', 'local', 'loja', 'restaurante', 'cozinha', 'fora', 'pronto', 'pronta', 'feito', 'feita', 'fabrica']);

/**
 * Nome com cara de comida (componente que vai numa pergunta): pelo menos 4
 * letras, sem começar com artigo/preposição e com alguma palavra que não seja
 * de lugar. → boolean.
 */
// Tour 19 (rodada 20): "Este molho", "Nosso recheio", "Seu pão" — nome que
// começa com demonstrativo, artigo ou possessivo não é nome de componente.
const INICIO_PRONOME = new Set([
  'este', 'esta', 'estes', 'estas', 'esse', 'essa', 'esses', 'essas', 'isto', 'isso',
  'aquele', 'aquela', 'aqueles', 'aquelas', 'aquilo', 'o', 'a', 'os', 'as', 'um', 'uma',
  'seu', 'sua', 'seus', 'suas', 'nosso', 'nossa', 'nossos', 'nossas', 'meu', 'minha',
  'meus', 'minhas', 'dele', 'dela', 'deles', 'delas', 'voce', 'mesmo', 'mesma',
]);

// Tour 19 (rodada 20): palavra genérica sozinha não é ingrediente que dá para
// comprar ("Vegetais", "Temperos", "Frios"). Só nome de UMA palavra.
const GENERICOS_INGREDIENTE = new Set([
  'vegetai', 'vegetal', 'legume', 'verdura', 'tempero', 'fruta', 'frio', 'ingrediente',
  'acompanhamento', 'complemento', 'guarnicao', 'condimento', 'especiaria', 'grao',
  'insumo', 'diverso', 'variado',
]);

/** "Vegetais", "Temperos", "Frios": palavra genérica sozinha. */
export function nomeGenericoDeIngrediente(nome) {
  const ws = palavras(nome);
  return ws.length === 1 && GENERICOS_INGREDIENTE.has(ws[0]);
}

export function componenteValido(nome) {
  const n = norm(nome);
  if (n.replace(/[^a-z]/g, '').length <= 3 && !CURTOS.has(n)) return false;
  if (INICIO_PRONOME.has(n.split(' ')[0])) return false;
  if (n.includes(' ') && INICIO_FRAGMENTO.test(n)) return false;
  const ws = n.split(' ').filter((w) => w && !STOP.has(w));
  if (!ws.length) return false;
  if (ws.every((w) => SO_LUGAR.has(w))) return false;
  return true;
}

/**
 * "Pão de hambúrguer: você faz aqui ou compra pronto?"
 * Tour 19 (rodada 20): nome primeiro, sem artigo. O artigo adivinhado pela
 * última letra errava ("O este molho", "A mandioca" ok, "O farofa"...).
 */
export function perguntaDoComponente(nome) {
  const t = primeiraMaiuscula(limpar(nome));
  return `${t}: você faz aqui ou compra pronto?`.slice(0, 120);
}

/** Itens com pergunta ainda sem resposta. */
export function perguntasPendentes(itens) {
  return (Array.isArray(itens) ? itens : []).filter((it) => it && it.duvida && !it.respondida);
}

/** Responde a pergunta do item `id`: muda o tipo e marca como respondida. */
export function responderDuvida(itens, id, tipo) {
  if (!TIPOS_ITEM.includes(tipo)) return itens;
  return (Array.isArray(itens) ? itens : []).map((it) => (it && it.id === id ? { ...it, tipo, respondida: true } : it));
}

/** Separa os itens marcados (ou todos) pelo lugar onde vão no app. */
export function separarPorTipo(itens) {
  const out = { produtos: [], bases: [], ingredientes: [] };
  for (const it of Array.isArray(itens) ? itens : []) {
    if (!it) continue;
    if (it.tipo === 'base') out.bases.push(it);
    else if (it.tipo === 'ingrediente') out.ingredientes.push(it);
    else out.produtos.push(it);
  }
  return out;
}

/** "3 produtos, 1 receita base e 2 ingredientes" (só o que tem). */
export function resumoDoQueSalva({ produtos = 0, bases = 0, ingredientes = 0 } = {}) {
  const partes = [];
  if (produtos) partes.push(produtos === 1 ? '1 produto' : `${produtos} produtos`);
  if (bases) partes.push(bases === 1 ? '1 receita base' : `${bases} receitas base`);
  if (ingredientes) partes.push(ingredientes === 1 ? '1 ingrediente' : `${ingredientes} ingredientes`);
  if (!partes.length) return '';
  if (partes.length === 1) return partes[0];
  return `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}

/**
 * Uma pergunta por componente (tour 11, C07/C08d). Se o cardápio já tem o
 * item do componente ("Massa de pizza", sem preço), a pergunta vai nele;
 * senão nasce o item ("Pão de hambúrguer", receita base até a resposta).
 * Muda `out` no lugar.
 */
function juntarComponentes(out, pedidos) {
  if (!pedidos.length) return;
  const porChave = new Map();
  for (const { item, componente } of pedidos) {
    const k = chaveComponente(componente);
    if (!k || !componenteValido(componente)) continue;
    // Tour 19 (rodada 20): componente com o nome de um produto vendido (com
    // preço) ou do próprio item que perguntou é ele mesmo, não um item novo.
    if (chaveComponente(item.nome) === k) continue;
    if (out.some((it) => it.tipo === 'produto' && it.preco != null && chaveComponente(it.nome) === k)) continue;
    if (nomeGenericoDeIngrediente(componente)) continue;
    let alvo = porChave.get(k);
    if (!alvo) {
      // Item que já existe e não é vendido com preço.
      const livres = out.filter((it) => !it._componente && !(it.tipo === 'produto' && it.preco != null) && !pedidos.some((p) => p.item === it));
      alvo = livres.find((it) => chaveComponente(it.nome) === k)
        || (k.split(' ').length === 1 ? (() => { const c = livres.filter((it) => palavras(it.nome)[0] === k); return c.length === 1 ? c[0] : null; })() : null);
      if (alvo) {
        if (alvo.tipo === 'produto') alvo.tipo = 'base';
      } else {
        if (out.length >= MAX_ITENS_CARDAPIO) continue;
        alvo = {
          id: slug(componente),
          nome: componente,
          tamanho: null,
          preco: null,
          categoria: null,
          pedido: pedidoDoItem(componente, null),
          duvidoso: false,
          tipo: 'base', // até a resposta (Faço aqui / Compro pronto)
          duvida: null,
          descricao: null,
        };
        out.push(alvo);
      }
      alvo._componente = true;
      alvo.usadoEm = [];
      alvo.duvida = perguntaDoComponente(alvo.nome);
      porChave.set(k, alvo);
    }
    if (!alvo.usadoEm.includes(item.nome)) alvo.usadoEm.push(item.nome);
  }
  for (const it of out) delete it._componente;
}

// Primeira palavra genérica do componente: "Massa de pizza" vai nas pizzas
// (as pizzas não dizem "massa" na descrição), "Molho especial" nos itens
// com "molho especial", "Xarope" nos drinks com "xarope".
const CABECA_COMPONENTE = new Set(['massa', 'molho', 'recheio', 'creme', 'calda', 'cobertura', 'pao', 'xarope', 'espuma', 'blend', 'farofa', 'maionese']);

// Tour 13 (C05b): o "Pão de hambúrguer" vai nos "Arena Burguer" (ninguém
// escreve "hambúrguer" no burger) e o "Molho especial" nem sempre aparece na
// descrição. Palavras que querem dizer a mesma coisa no cardápio.
const SINONIMOS = [
  ['hamburguer', 'burguer', 'burger', 'burgue', 'lanche', 'sanduiche', 'sanduba', 'smash', 'xburguer', 'xbacon', 'xsalada', 'xtudo'],
  ['pizza', 'pizzas', 'calzone', 'brotinho'],
];
const GRUPO = new Map();
for (const g of SINONIMOS) for (const w of g) GRUPO.set(w, g);
// Tour 18 (rodada 19): "Massa de lasanha · vai em 4 itens" contava nhoque,
// espaguete e ravioli — lasanha estava num grupo de sinônimos com as outras
// massas. Os tipos de massa NÃO são sinônimos entre si: só a palavra geral
// ("massa") vale por qualquer um deles; "lasanha" só vale por "lasanha".
const TIPOS_DE = new Map([
  ['massa', ['macarrao', 'espaguete', 'lasanha', 'nhoque', 'talharim', 'penne', 'fettuccine', 'ravioli', 'capeletti']],
]);

function temPalavra(ws, w) {
  if (ws.has(w)) return true;
  const g = GRUPO.get(w);
  if (g && g.some((x) => ws.has(x))) return true;
  const tipos = TIPOS_DE.get(w);
  return !!tipos && tipos.some((x) => ws.has(x));
}

// Molho/maionese sem pista no texto: vai nos lanches; sem lanche, nas
// pizzas; sem pizza, nas massas (o mais comum num cardápio).
const MOLHO_PADRAO = ['hamburguer', 'pizza', 'massa'];

/**
 * Tour 12 (C07): componente que a IA listou à parte ("Massa de pizza",
 * "Molho especial", "Xarope", com pergunta) e que nenhum produto apontou
 * ganha `usadoEm` pelos produtos que o citam no nome, na descrição ou na
 * categoria (com sinônimos, tour 13). A tela mostra "Massa de pizza · vai
 * em 7 itens". Muda `out`.
 */
function marcarOndeVai(out) {
  const produtos = out.filter((it) => it.tipo === 'produto');
  if (!produtos.length) return;
  const textos = produtos.map((p) => ({
    nome: p.nome,
    ws: new Set(palavras(`${p.nome} ${p.descricao || ''} ${p.categoria || ''}`)),
    desc: new Set(palavras(p.descricao || '')),
  }));
  const achar = (ws, campo = 'ws', nome = null) => textos
    .filter((t) => t.nome !== nome && ws.every((w) => temPalavra(t[campo], w)))
    .map((t) => t.nome);
  for (const it of out) {
    // Tour 16 (rodada 17): "Massa de pizza · vai em 1 item" — só a pizza cuja
    // pergunta apontou para a massa entrava; agora entram também todos os
    // produtos que citam o componente (nome, descrição, categoria, sinônimos).
    if (!it.duvida || it.tipo === 'produto') continue;
    const ja = Array.isArray(it.usadoEm) ? it.usadoEm : [];
    const todas = palavras(it.nome);
    let ws = todas;
    if (ws.length > 1 && CABECA_COMPONENTE.has(ws[0])) {
      // "Massa de pizza": basta "pizza"; "Molho especial": "molho" e "especial".
      ws = ws[0] === 'molho' || ws[0] === 'creme' || ws[0] === 'calda' ? ws : ws.slice(1);
    }
    if (!ws.length) continue;
    let usos = achar(ws, 'ws', it.nome);
    const cabeca = todas[0];
    // "Molho especial" sem "especial" no texto: produtos com "molho" na
    // descrição (o nome "Língua ao Molho" já é o molho do próprio prato).
    if (!usos.length && todas.length > 1 && (cabeca === 'molho' || cabeca === 'creme' || cabeca === 'calda')) {
      usos = achar([cabeca], 'desc', it.nome);
    }
    if (!usos.length && (cabeca === 'molho' || cabeca === 'maionese')) {
      for (const w of MOLHO_PADRAO) {
        usos = achar([w], 'ws', it.nome);
        if (usos.length) break;
      }
    }
    if (usos.length || ja.length) it.usadoEm = [...new Set([...ja, ...usos])];
  }
}

/**
 * Tour 16 (rodada 17): "Sobremesa · vai em Delícia de Morango" — a IA listou
 * o título da seção como ingrediente. Item sem preço com o mesmo nome de uma
 * categoria do cardápio (singular/plural tanto faz) é título, não item; e um
 * componente que é pedaço de frase ("Na casa") também sai. Muda `out`.
 */
function tirarSecoesEFragmentos(out) {
  const secoes = new Set(out.map((it) => chaveComponente(it.categoria || '')).filter(Boolean));
  for (let i = out.length - 1; i >= 0; i -= 1) {
    const it = out[i];
    if (it.preco != null) continue;
    const k = chaveComponente(it.nome);
    const secao = !!k && secoes.has(k);
    const fragmento = it.tipo !== 'produto' && !componenteValido(it.nome);
    // Tour 19 (rodada 20): "Vegetais" não vira ingrediente.
    const generico = it.tipo === 'ingrediente' && nomeGenericoDeIngrediente(it.nome);
    if (secao || fragmento || generico) out.splice(i, 1);
  }
}

/** Leitura sem NENHUM preço numa lista de produtos (tour 12, C05b): a tela avisa "confira". */
export function leituraSemPrecos(itens) {
  const prods = (Array.isArray(itens) ? itens : []).filter((it) => it && it.tipo !== 'base' && it.tipo !== 'ingrediente');
  return prods.length >= 3 && !prods.some((it) => Number(it.preco) > 0);
}

/**
 * Tour 15 (rodada 16): uma leitura veio com só 4 preços num cardápio cheio
 * de preços. Mesma regra da 2ª leitura do servidor (ler-cardapio/index.ts,
 * espelhada lá: manter as duas iguais). Conta só os produtos vendidos: os
 * componentes (base/ingrediente) vêm sem preço de propósito.
 */
export const LEITURA_MIN_PRODUTOS = 5;
export const LEITURA_RAZAO_MIN_PRECOS = 0.5;

/** → { produtos, comPreco } da leitura. */
export function contagemPrecosLeitura(itens) {
  const prods = (Array.isArray(itens) ? itens : []).filter((it) => it && it.tipo !== 'base' && it.tipo !== 'ingrediente');
  return { produtos: prods.length, comPreco: prods.filter((it) => typeof it.preco === 'number' && it.preco > 0).length };
}

/** Leitura com menos da metade dos produtos com preço (5+ produtos): vale ler de novo com outro modelo. */
export function leituraComPoucosPrecos(itens) {
  const { produtos, comPreco } = contagemPrecosLeitura(itens);
  return produtos >= LEITURA_MIN_PRODUTOS && comPreco / produtos < LEITURA_RAZAO_MIN_PRECOS;
}

/**
 * Entre a leitura guardada (a) e a nova (b): a com mais produtos com preço;
 * empate, a com mais itens; empate de novo, a guardada.
 */
export function melhorLeitura(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  const ca = contagemPrecosLeitura(a.itens);
  const cb = contagemPrecosLeitura(b.itens);
  if (cb.comPreco !== ca.comPreco) return cb.comPreco > ca.comPreco ? b : a;
  const na = Array.isArray(a.itens) ? a.itens.length : 0;
  const nb = Array.isArray(b.itens) ? b.itens.length : 0;
  return nb > na ? b : a;
}

/**
 * Itens da IA → lista limpa para a tela e para a fila.
 * Dedup por nome + tamanho (fica o primeiro; se ele não tinha preço e o
 * repetido tem, fica o preço). Máx. 80.
 */
export function normalizarItensCardapio(itens) {
  const lista = Array.isArray(itens) ? itens : [];
  const out = [];
  const porChave = new Map();
  const componentesPedidos = [];
  for (const bruto of lista) {
    if (!bruto || typeof bruto !== 'object') continue;
    let nome = limpar(bruto.nome)
      .replace(/^(\d{1,3}\s*[.)-]\s+|[-*•·]+\s*)/, '') // "1. ", "- ", "• "
      .replace(/R\$\s*\d+(?:[.,]\d+)?/gi, ' ') // preço dentro do nome
      .replace(/\.{2,}.*$/, '') // "Brigadeiro ........ 2,50"
      .replace(/\s+/g, ' ')
      .replace(/[\s.:;,-]+$/g, '')
      .trim();
    if (ehLixo(nome)) continue;
    let tamanho = normalizarTamanho(bruto.tamanho);
    if (!tamanho) [nome, tamanho] = separarTamanho(nome);
    nome = nome.replace(/^./, (c) => c.toUpperCase()).slice(0, 60);
    const preco = lerPreco(bruto.preco);
    // Tour 10 (C07): "jarra · bebidas" → primeira letra maiúscula; tira
    // marcador solto no começo ("G · Porções", "• Bebidas").
    const categoria = primeiraMaiuscula(limpar(bruto.categoria)
      .replace(/^([A-Za-z]{1,2}\s*[·•|:-]\s+|[-*•·]+\s*)/, '')).slice(0, 40) || null;
    const chave = `${norm(nome)}|${norm(tamanho)}`;
    const ja = porChave.get(chave);
    if (ja) {
      if (ja.preco == null && preco != null) ja.preco = preco;
      continue;
    }
    if (out.length >= MAX_ITENS_CARDAPIO) break;
    let tipo = tipoDoItem(bruto, nome, preco);
    // C06: 'produto' sem preço com nome de base → pergunta se vende ou usa.
    const perguntaBase = tipo === 'produto' && preco == null && pareceBase(nome)
      ? perguntaValida(`Você vende ${nomeEmFrase(nome)} ou usa dentro de outros produtos?`)
      : null;
    const duvidaIA = perguntaValida(bruto.duvida);
    // C08d: pergunta sobre o pão/massa do item → vira pergunta do componente;
    // o item fica como produto vendido e sem pergunta.
    const componente = duvidaIA ? componenteDaPergunta(nome, duvidaIA) : null;
    if (componente) tipo = 'produto';
    let duvida;
    if (componente) duvida = null;
    else if (duvidaIA && tipo !== 'produto') duvida = perguntaFazerOuComprar(nome, duvidaIA);
    else if (duvidaIA && preco != null && alvoDaPergunta(duvidaIA) && /\bcompr|\bfeit|\bfaz/i.test(duvidaIA)) {
      // Vendido (tem preço) e a IA só quer saber se faz ou compra: não muda
      // para onde ele vai, então não pergunta.
      duvida = null;
    } else if (tipo === 'produto' && !pareceBase(nome) && (alvoDaPergunta(duvidaIA) || /\busa\w*\s+(dentro|em outr|n[oa]s? outr)/i.test(duvidaIA || ''))) {
      // Tour 12 (C07b): petisco/porção/prato ("Bolinho de bacalhau") não
      // ganha "Você vende X ou usa dentro de outros produtos?" nem "faz ou
      // compra": só item com cara de base (molho, massa, recheio, xarope, creme...).
      duvida = null;
    } else if (duvidaIA && tipo === 'produto' && preco == null && alvoDaPergunta(duvidaIA)) {
      // Fazer × comprar num item que parece vendido: a pergunta certa é se
      // vende ou usa dentro (combina com "Vendo assim / Uso dentro de outros").
      duvida = perguntaValida(`Você vende ${nomeEmFrase(nome)} ou usa dentro de outros produtos?`);
    } else duvida = duvidaIA ? nomeNoMeioDaFrase(aquiNaPergunta(duvidaIA), nome) : perguntaBase;
    const item = {
      id: slug(`${nome} ${tamanho || ''}`),
      nome,
      tamanho: tamanho || null,
      preco,
      categoria,
      pedido: pedidoDoItem(nome, tamanho),
      duvidoso: tipo === 'produto' && GENERICO.test(norm(nome)),
      tipo,
      duvida,
      descricao: limpar(bruto.descricao).slice(0, 160) || null,
    };
    if (componente) componentesPedidos.push({ item, componente });
    porChave.set(chave, item);
    out.push(item);
  }
  juntarComponentes(out, componentesPedidos);
  tirarSecoesEFragmentos(out);
  marcarOndeVai(out);
  // ids únicos (slug de nomes diferentes pode colidir: "Pão-de-mel" e "Pão de mel 2").
  const vistos = new Map();
  for (const it of out) {
    const n = vistos.get(it.id) || 0;
    vistos.set(it.id, n + 1);
    if (n > 0) it.id = `${it.id}-${n + 1}`;
  }
  return out;
}

/** "R$ 1,49" / "R$ 1.234,50" (espaço normal, para teste e para leitura). */
export function reais(v) {
  const n = Math.round(Math.abs(Number(v) || 0) * 100) / 100;
  const [int, dec] = n.toFixed(2).split('.');
  return `R$ ${int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${dec}`;
}

/** → { tipo: 'perde'|'ganha'|'igual', diferenca } ou null (sem preço atual). */
export function resumoComparacao(precoAtual, precoCerto) {
  const a = Number(precoAtual);
  const c = Number(precoCerto);
  if (!(a > 0) || !(c > 0) || !Number.isFinite(a) || !Number.isFinite(c)) return null;
  const diferenca = Math.round((c - a) * 100) / 100;
  if (Math.abs(diferenca) < 0.01) return { tipo: 'igual', diferenca: 0 };
  return { tipo: diferenca > 0 ? 'perde' : 'ganha', diferenca: Math.abs(diferenca) };
}

/** Frase do resultado. '' quando não dá para comparar. */
export function textoComparacao(precoAtual, precoCerto) {
  const r = resumoComparacao(precoAtual, precoCerto);
  if (!r) return '';
  const hoje = `Hoje você cobra ${reais(precoAtual)}.`;
  if (r.tipo === 'igual') return `${hoje} É o preço certo. Continue assim.`;
  const certo = `O preço certo é ${reais(precoCerto)}`;
  if (r.tipo === 'perde') return `${hoje} ${certo}: você perde ${reais(r.diferenca)} em cada venda.`;
  // Acima do preço certo: sem elogio, só o fato (o preço já cobre tudo).
  return `${hoje} Pelas suas contas, ${reais(precoCerto)} já paga tudo e dá o seu lucro. Se quiser, pode cobrar menos e ainda ganhar.`;
}

// ── Comparar na mesma unidade ─────────────────────────────────────────
// O preço calculado é por porção (unidade, marmita de 400 g...). O do cardápio
// pode ser de um pacote ("cento R$ 90") ou de um peso ("Bolo 1 kg"): sem
// converter, a comparação sai errada ("você ganha R$ 89,10").

/**
 * Pacote por contagem no tamanho/nome → { n, rotulo } ou null.
 * cento = 100, dúzia = 12, meia dúzia = 6, "c/ 50", "kit 6", "caixa com 4",
 * "pacote com 10", "50 unidades".
 */
export function pacoteDoTamanho(texto) {
  const n = norm(texto);
  if (!n) return null;
  if (/\bmeia duzia\b/.test(n)) return { n: 6, rotulo: 'meia dúzia' };
  if (/\bduzias?\b/.test(n)) return { n: 12, rotulo: 'dúzia' };
  if (/\bcentos?\b/.test(n)) return { n: 100, rotulo: 'cento' };
  const m = n.match(/\b(?:c|com|kit|caixa|cx|pacote|pct|bandeja|saquinho)(?: com| c)? (\d{1,4})\b(?! ?(g|gr|kg|ml|l|lt)\b)/)
    || n.match(/\b(\d{1,4}) ?(?:unidades|unidade|unid|un|und|pecas|pcs)\b/);
  if (m) {
    const q = Number(m[1]);
    if (q > 1) return { n: q, rotulo: `${q} unidades` };
  }
  return null;
}

/** Medida em g/ml no texto ("500 g", "1 kg", "1 L") → { valor, unidade: 'g'|'ml' } ou null. */
export function medidaDoTamanho(texto) {
  const m = String(texto || '').match(RE_MEDIDA);
  if (!m) return null;
  const v = Number(String(m[1]).replace(',', '.'));
  if (!(v > 0)) return null;
  const u = m[2].toLowerCase();
  if (/^k/.test(u) || /^quilo/.test(u)) return { valor: v * 1000, unidade: 'g' };
  if (/^(ml|mls|mililit)/.test(u)) return { valor: v, unidade: 'ml' };
  if (/^(l|lt|litro)/.test(u)) return { valor: v * 1000, unidade: 'ml' };
  return { valor: v, unidade: 'g' };
}

/**
 * Preço do cardápio na mesma unidade do preço calculado (uma porção).
 * → { preco, nota } ou null (não dá para comparar sem errar).
 *   - pacote: divide pela contagem; nota "R$ 0,90 por unidade (cento R$ 90,00)".
 *   - peso/volume: só se a porção calculada (pesoPorcao) tem ~o mesmo peso
 *     (até 25% de diferença). Porção de peso desconhecido: não compara.
 *   - outro tamanho ("Grande", "P") ou nenhum: o preço como está.
 */
export function precoParaComparar({ precoAtual, tamanho, nome, pedido, pesoPorcao } = {}) {
  const p = lerPreco(precoAtual);
  if (!p) return null;
  const texto = [tamanho, nome, pedido].filter(Boolean).join(' ');
  const pacote = pacoteDoTamanho(texto);
  if (pacote) {
    const un = Math.round((p / pacote.n) * 100) / 100;
    if (!(un > 0)) return null;
    return { preco: un, nota: `${reais(un)} por unidade (${pacote.rotulo} ${reais(p)})` };
  }
  const medida = medidaDoTamanho(tamanho) || medidaDoTamanho(pedido) || medidaDoTamanho(nome);
  if (medida) {
    const peso = pesoPorcao && Number(pesoPorcao.valor) > 0 ? pesoPorcao : null;
    if (!peso || peso.unidade !== medida.unidade) return null;
    if (Math.abs(Number(peso.valor) - medida.valor) / medida.valor > 0.25) return null;
  }
  return { preco: p, nota: null };
}

/**
 * Comparação do resultado para um item do cardápio, já na mesma unidade.
 * → { tipo, diferenca, texto } ou null.
 */
export function comparacaoDoCardapio(item, precoCerto) {
  const conv = precoParaComparar(item || {});
  if (!conv) return null;
  const r = resumoComparacao(conv.preco, precoCerto);
  if (!r) return null;
  let texto = textoComparacao(conv.preco, precoCerto);
  if (conv.nota) texto = texto.replace(`Hoje você cobra ${reais(conv.preco)}.`, `Hoje você cobra ${conv.nota}.`);
  return { ...r, texto };
}

/** Código de erro (chamarFuncaoIA / escolherArquivo) → frase para a pessoa. */
/** PDF do cardápio acima de ~4 MB (o base64 passaria do limite da função ler-cardapio). */
export const LIMITE_PDF_BYTES = 4000000;
export function pdfGrandeDemais(bytes) {
  return Number(bytes) > LIMITE_PDF_BYTES;
}

export function mensagemErroCardapio(codigo, motivo) {
  if (motivo === 'confirmar_email') return 'Confirme seu e-mail para usar a leitura do cardápio. Enquanto isso, escreva o produto.';
  switch (codigo) {
    case 'limite': return 'A leitura de cardápios chegou ao limite de hoje. Tente amanhã ou escreva o produto.';
    case 'arquivo': return 'Arquivo muito grande ou formato não aceito.';
    case 'pdf_grande': return 'Esse PDF passa de 4 MB, mande uma foto do cardápio ou um PDF menor.';
    case 'permissao': return 'O app não tem acesso à câmera ou às fotos. Libere nas configurações do celular.';
    case 'unauthorized': return 'Sua sessão expirou. Entre de novo para ler o cardápio.';
    case 'vazio': return 'Não achei produtos nesse arquivo. Tente uma foto mais nítida ou escreva o produto.';
    // Rodada 5 (C04): rede/prazo ou IA fora do ar não é culpa do arquivo.
    case 'rede':
    case 'ia': return 'A leitura não terminou agora: o serviço de leitura está cheio ou a internet está lenta. Espere 1 minuto e toque em “Tentar de novo”.';
    default: return 'Não consegui ler este arquivo. Tente uma foto mais nítida ou escreva o produto.';
  }
}

// ── Fila da jornada (jornada_missoes, missao='cardapio') ──────────────────

/** Itens da fila ainda sem preço, na ordem. `fila` = { itens, feitos: Set|Array }. */
export function pendentesDaFila(fila) {
  const itens = Array.isArray(fila?.itens) ? fila.itens : [];
  const feitos = fila?.feitos instanceof Set ? fila.feitos : new Set(Array.isArray(fila?.feitos) ? fila.feitos : []);
  return itens.filter((it) => it && it.id && it.pedido && !feitos.has(it.id));
}

/**
 * Fila nova = itens novos + o que ainda estava pendente na fila antiga
 * (sem repetir o mesmo pedido). `excluir` = itens que não entram (o que a
 * pessoa vai calcular agora).
 */
export function juntarFila(filaAntiga, novos, excluir = []) {
  const fora = new Set((excluir || []).filter(Boolean).map((i) => norm(i.pedido)));
  const out = [];
  const vistos = new Set();
  const ids = new Set();
  for (const it of [...(Array.isArray(novos) ? novos : []), ...pendentesDaFila(filaAntiga)]) {
    if (!it || !it.pedido) continue;
    const k = norm(it.pedido);
    if (fora.has(k) || vistos.has(k)) continue;
    vistos.add(k);
    let id = String(it.id || slug(it.pedido));
    while (ids.has(id)) id = `${id}-x`;
    ids.add(id);
    out.push({
      id,
      nome: it.nome || it.pedido,
      tamanho: it.tamanho ?? null,
      preco: lerPreco(it.preco),
      categoria: it.categoria ?? null,
      pedido: it.pedido,
    });
  }
  return out.slice(0, MAX_ITENS_CARDAPIO);
}

// ── Produtos do cardápio (16/12/2026) ─────────────────────────────────────
// O cardápio lido vira produto na hora (com o preço de hoje e a categoria);
// a receita vem depois, um produto de cada vez. Produto sem nenhum item
// (ingrediente, receita base ou embalagem) = "Falta a receita".

/** Nome do produto: "Brigadeiro tradicional" + "cento" → "Brigadeiro tradicional (cento)". */
export function nomeDoProdutoDoCardapio(item) {
  const nome = limpar(item?.nome || item?.pedido || '').slice(0, 60);
  const tam = limpar(item?.tamanho || '');
  if (!nome) return '';
  if (!tam || norm(nome).includes(norm(tam))) return nome;
  return `${nome} (${tam})`.slice(0, 80);
}

/** "DOCINHOS" / "bolos" → "Docinhos" / "Bolos"; vazio → null. */
export function categoriaDoCardapio(cat) {
  const t = limpar(cat).replace(/[:.]+$/, '').slice(0, 40);
  if (!t) return null;
  const minus = t.toLocaleLowerCase('pt-BR');
  return minus.charAt(0).toLocaleUpperCase('pt-BR') + minus.slice(1);
}

/** Chave para não duplicar produto pelo nome. */
export function chaveDoProduto(nome) {
  return norm(nome);
}

/** Ids dos produtos que têm pelo menos um item (ingrediente, receita base ou embalagem). */
export function idsComReceita(ings, preps, embs) {
  const ids = new Set();
  for (const l of [...(ings || []), ...(preps || []), ...(embs || [])]) {
    if (l && l.produto_id != null) ids.add(String(l.produto_id));
  }
  return ids;
}

/** Produtos sem nenhum item, na ordem em que foram criados. */
export function produtosSemReceita(prods, ings, preps, embs) {
  const com = idsComReceita(ings, preps, embs);
  return (prods || [])
    .filter((p) => p && p.id != null && !com.has(String(p.id)))
    .sort((a, b) => Number(a.id) - Number(b.id));
}

/**
 * Produto → item para a Entrada calcular (params.itemCardapio).
 * "Brigadeiro tradicional (cento)" vira o pedido "Brigadeiro tradicional cento".
 */
export function itemDoProduto(p) {
  const nome = limpar(p?.nome);
  const preco = lerPreco(p?.preco_venda ?? p?.precoVenda);
  return {
    id: `produto-${p?.id}`,
    produtoId: p?.id != null ? Number(p.id) : null,
    nome,
    tamanho: null,
    pedido: limpar(nome.replace(/[()]/g, ' ')).slice(0, 80),
    preco,
  };
}

/**
 * Tour 16 (rodada 17): produtos sem receita (itemDoProduto) com os que têm
 * progresso guardado (ids, de idsComRascunho) primeiro e marcados
 * `emAndamento` — o "Seu próximo passo" diz "Continuar Tchó Tchó". A ordem
 * dos outros não muda.
 */
export function ordenarComRascunho(itens, ids) {
  const set = ids instanceof Set ? ids : new Set(Array.isArray(ids) ? ids.map(Number) : []);
  const lista = (Array.isArray(itens) ? itens : []).map((it) => ({ ...it, emAndamento: set.has(Number(it?.produtoId)) }));
  return [...lista.filter((it) => it.emAndamento), ...lista.filter((it) => !it.emAndamento)];
}

/**
 * Preço que fica gravado quando a pessoa já cobra algo (ela escolhe depois
 * entre manter e usar o calculado) e o nome final do produto.
 * Pacote ("cento R$ 150") vira preço por unidade (R$ 1,50) e o nome passa a
 * dizer "(unidade)": a receita é contada em unidades.
 * → { precoManter: number|null, nome }
 */
export function precoParaManter({ precoAtual, tamanho, nome, pedido, pesoPorcao } = {}, nomeProduto = '') {
  const base = limpar(nomeProduto || nome || pedido);
  const conv = precoParaComparar({ precoAtual, tamanho, nome, pedido, pesoPorcao });
  const texto = [tamanho, nome, pedido].filter(Boolean).join(' ');
  const pacote = pacoteDoTamanho(texto);
  let nomeFinal = base;
  if (pacote && base) {
    nomeFinal = /\([^()]*\)\s*$/.test(base) ? base.replace(/\([^()]*\)\s*$/, '(unidade)') : `${base} (unidade)`;
  }
  return { precoManter: conv ? conv.preco : null, nome: nomeFinal };
}

/**
 * C09 (rodada 6): lista "Seus produtos do cardápio" depois de calcular um
 * deles. Junta a lista de antes (ordem do cardápio), os produtos que o banco
 * diz que ainda estão sem receita e o produto que acabou de ganhar preço.
 *  - anteriores: [{ produtoId, nome, preco, descricao?, precoCalculado? }]
 *  - semReceita: produtos do banco sem receita [{ id, nome, preco_venda }]
 *  - atual: { produtoId, nome, preco } (preço que ficou gravado) ou null
 * Devolve [{ produtoId, nome, preco, descricao, semReceita, precoCalculado }].
 */
export function listaDoCardapioDepois({ anteriores = [], semReceita = [], atual = null } = {}) {
  const semIds = new Set((Array.isArray(semReceita) ? semReceita : []).map((p) => Number(p?.id)).filter((x) => Number.isFinite(x)));
  const out = [];
  const vistos = new Set();
  const atualId = Number(atual?.produtoId);
  const por = (p) => {
    const id = Number(p?.produtoId);
    if (!Number.isFinite(id) || vistos.has(id)) return;
    vistos.add(id);
    const ehAtual = id === atualId;
    const precoCalc = ehAtual && Number(atual?.preco) > 0 ? Number(atual.preco) : (Number(p.precoCalculado) > 0 ? Number(p.precoCalculado) : null);
    out.push({
      produtoId: id,
      nome: p.nome || '',
      preco: Number(p.preco) > 0 ? Number(p.preco) : null,
      descricao: p.descricao || null,
      semReceita: ehAtual ? false : semIds.has(id),
      precoCalculado: precoCalc,
    });
  };
  (Array.isArray(anteriores) ? anteriores : []).forEach(por);
  if (Number.isFinite(atualId) && !vistos.has(atualId)) por({ produtoId: atualId, nome: atual?.nome, preco: null });
  (Array.isArray(semReceita) ? semReceita : []).forEach((p) => por({ produtoId: p?.id, nome: p?.nome, preco: lerPreco(p?.preco_venda) }));
  return out;
}

/**
 * C10 (rodada 6): a descrição do item do cardápio diz o que vai nele?
 * "Carne de sol desfiada com mandioca frita e queijo coalho" → true;
 * "Prato-assinatura da casa e o que mais vende" → false. Na dúvida, false
 * (a tela pergunta à pessoa em vez de a IA inventar a receita).
 */
const PALAVRAS_INGREDIENTE = [
  'carne', 'frango', 'peixe', 'camarao', 'bacalhau', 'porco', 'suina', 'linguica', 'calabresa', 'bacon', 'presunto',
  'queijo', 'mussarela', 'muçarela', 'catupiry', 'requeijao', 'parmesao', 'coalho', 'cheddar', 'ovo', 'ovos',
  'arroz', 'feijao', 'mandioca', 'macaxeira', 'aipim', 'batata', 'farofa', 'farinha', 'massa', 'macarrao', 'pao',
  'tomate', 'cebola', 'alho', 'pimentao', 'milho', 'ervilha', 'alface', 'rucula', 'cenoura', 'abobora', 'palmito', 'azeitona',
  'molho', 'creme', 'nata', 'leite', 'manteiga', 'margarina', 'oleo', 'azeite',
  'chocolate', 'cacau', 'acucar', 'doce de leite', 'leite condensado', 'brigadeiro', 'granulado', 'morango', 'banana',
  'coco', 'maracuja', 'limao', 'abacaxi', 'uva', 'nutella', 'avela', 'amendoim', 'castanha', 'nozes', 'ninho',
  'fermento', 'baunilha', 'canela', 'mel', 'goiabada', 'acai', 'granola', 'iogurte', 'sorvete', 'chantilly',
];

export function descricaoTemIngredientes(descricao) {
  const t = norm(descricao);
  if (t.length < 6) return false;
  const achadas = PALAVRAS_INGREDIENTE.filter((w) => new RegExp(`(^|[^a-z])${norm(w)}s?([^a-z]|$)`).test(t));
  if (achadas.length >= 2) return true;
  // Uma palavra só conta quando a frase tem cara de lista ("com", vírgula, " e ").
  return achadas.length === 1 && (String(descricao).includes(',') || / (com|e) /.test(` ${t} `));
}
