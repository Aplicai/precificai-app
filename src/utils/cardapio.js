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
const NOME_BASE = /^(massa|massas|molho|molhos|calda|caldas|recheio|recheios|ganache|cobertura|coberturas|creme de confeiteiro|maionese (caseira|da casa|artesanal|temperada)|pao (da casa|artesanal|caseiro)|blend|chimichurri|vinagrete|pesto|geleia (caseira|da casa))\b/;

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
  if (/\b(faz|faco|fazem|produz)\b/.test(n) && /\bcompr/.test(n)) return duvida;
  const t = limpar(nome);
  // "Massa de pizza" → "massa de pizza"; nome de uma palavra (marca) fica.
  const nomeFrase = t.includes(' ') && /^[A-ZÀ-Ý][a-zà-ÿ]/.test(t) ? t.charAt(0).toLocaleLowerCase('pt-BR') + t.slice(1) : t;
  return perguntaValida(`Você faz ${nomeFrase} aqui ou compra pronto?`) || duvida;
}

/**
 * Respostas possíveis para a pergunta de um item.
 * Dúvida entre fazer e comprar (base × ingrediente): 2 opções. Dúvida num item
 * que a IA acha que é vendido: também "Vendo assim".
 * → [{ rotulo, tipo }]
 */
export function opcoesDaDuvida(item) {
  const ops = [
    { rotulo: 'Faço aqui', tipo: 'base' },
    { rotulo: 'Compro pronto', tipo: 'ingrediente' },
  ];
  if (item?.tipo === 'produto') return [{ rotulo: 'Vendo assim', tipo: 'produto' }, ...ops];
  return ops;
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
 * Itens da IA → lista limpa para a tela e para a fila.
 * Dedup por nome + tamanho (fica o primeiro; se ele não tinha preço e o
 * repetido tem, fica o preço). Máx. 80.
 */
export function normalizarItensCardapio(itens) {
  const lista = Array.isArray(itens) ? itens : [];
  const out = [];
  const porChave = new Map();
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
    const tipo = tipoDoItem(bruto, nome, preco);
    // C06: 'produto' sem preço com nome de base → pergunta se vende ou usa.
    const perguntaBase = tipo === 'produto' && preco == null && pareceBase(nome)
      ? perguntaValida(`Você vende ${nome.toLowerCase()} ou usa dentro de outros produtos?`)
      : null;
    const duvidaIA = perguntaValida(bruto.duvida);
    const duvida = (duvidaIA && tipo !== 'produto' ? perguntaFazerOuComprar(nome, duvidaIA) : duvidaIA) || perguntaBase;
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
    porChave.set(chave, item);
    out.push(item);
  }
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
    case 'limite': return 'Você já leu 5 cardápios hoje. Tente amanhã ou escreva o produto.';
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
