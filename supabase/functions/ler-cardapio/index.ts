// ler-cardapio — lê a foto, o print ou o PDF do cardápio com IA e devolve os
// itens (nome, tamanho, preço atual, categoria) e o ramo do negócio
// (10/12/2026). Contrato: docs/ia-importar/contrato.md
//
// Regras:
//   - exige o JWT do usuário (auth.getUser; o gateway aceita a anon key);
//   - para o Google vai SÓ o arquivo e o pedido fixo abaixo. Nunca nome,
//     e-mail, telefone ou ID da pessoa. O arquivo não é guardado: só passa;
//   - limite: 5 por conta e 200 no projeto por dia (public.ia_uso_reservar,
//     migration 20261211120000), contado ANTES de chamar o Google, só
//     com e-mail confirmado (senão 401 { error: 'unauthorized', motivo: 'confirmar_email' });
//     devolvido (ia_uso_devolver) se o Google falhar em todas as tentativas;
//   - 40 s no total, 25 s por tentativa; se o modelo falhar, tenta o reserva;
//   - toda resposta passa por posCardapio (sanitizar.ts): tira CPF, CNPJ,
//     telefone, e-mail, CEP, sites e @perfis; converte preço; corta em 80.
//
// Corpo: { arquivo: '<base64 sem data:>', mime: 'image/jpeg'|'image/png'|'image/webp'|'application/pdf' }
// Respostas: { ok: true, itens: [{ nome, tamanho, preco, categoria, descricao, tipo, duvida }], nicho }
//   tipo (rodada 5, 18/12/2026): 'produto' (vendido) | 'base' (receita que a
//   casa faz: pão, massa de pizza, molho) | 'ingrediente' (comprado pronto).
//   duvida: pergunta curta quando a IA não sabe se a casa faz ou compra
//   ("Você faz o pão ou compra pronto?"); o app pergunta na revisão.
//          | { ok: false, error: 'unauthorized' | 'arquivo' | 'limite' | 'ia' | 'erro' }
//
// Secrets: GEMINI_API_KEY (obrigatório); GEMINI_MODEL_LEITURA ou GEMINI_MODEL
// (opcional, padrão gemini-3.5-flash-lite); GEMINI_MODEL_RESERVA (padrão
// gemini-flash-lite-latest). SUPABASE_URL / SUPABASE_ANON_KEY /
// SUPABASE_SERVICE_ROLE_KEY (automáticos; service role para reservar e devolver a cota).
// Deploy: supabase functions deploy ler-cardapio --no-verify-jwt

import { serve } from 'https://deno.land/std@0.192.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { limiteDaConta } from '../_shared/cotaConta.ts';
import { lerCorpoLimitado, NICHOS, posCardapio, validarArquivo } from './sanitizar.ts';

const TIPO = 'cardapio';
const MAX_POR_CONTA = 5;
const MAX_PROJETO = 200;
// O app desiste em 45 s. Imagem demora mais que texto: 25 s por tentativa.
const PRAZO_TOTAL_MS = 55000;
const PRAZO_TENTATIVA_MS = 30000;
const MIMES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAX_CORPO = 6_000_000;

// localhost só quando ALLOW_LOCALHOST_CORS=1 (dev); em produção, só os domínios do app.
const ALLOW_LOCALHOST = Deno.env.get('ALLOW_LOCALHOST_CORS') === '1';
const ALLOWED_ORIGINS = new Set<string>([
  'https://app.precificaiapp.com',
  'https://precificaiapp.com',
  ...(ALLOW_LOCALHOST ? ['http://localhost:8081', 'http://localhost:8084', 'http://localhost:19006'] : []),
]);

function corsHeaders(req?: Request): Record<string, string> {
  const origin = req?.headers.get('Origin') || '';
  const allow = ALLOWED_ORIGINS.has(origin) ? origin : 'https://app.precificaiapp.com';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Vary': 'Origin',
  };
}

const json = (body: unknown, status: number, req: Request) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders(req) },
  });

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    itens: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          nome: { type: 'STRING' },
          tamanho: { type: 'STRING', nullable: true },
          preco: { type: 'NUMBER', nullable: true },
          categoria: { type: 'STRING', nullable: true },
          descricao: { type: 'STRING', nullable: true },
          tipo: { type: 'STRING', enum: ['produto', 'base', 'ingrediente'] },
          duvida: { type: 'STRING', nullable: true },
        },
        required: ['nome', 'tipo'],
      },
    },
    nicho: { type: 'STRING', enum: NICHOS, nullable: true },
  },
  required: ['itens'],
};

const PEDIDO = [
  'Você recebe a foto, o print ou o PDF do cardápio de um pequeno negócio de comida no Brasil.',
  'Liste os produtos à venda, na ordem em que aparecem. Para cada um:',
  '"nome": o nome do produto como está no cardápio, sem o preço;',
  '"tamanho": tamanho, peso, volume ou porção, se houver (ex.: "fatia", "500 ml", "cento", "P", "G", "broto", "8 pedaços"), senão null;',
  '"preco": o preço em reais como número (ex.: 12.5). Sempre que houver um valor em dinheiro junto do item (na mesma linha, logo abaixo, à direita, depois de pontilhado, ou no título da seção quando todos os itens da seção têm o mesmo preço), use esse valor; "R$", "," e "." fazem parte do preço (ex.: "37,90" = 37.9). Só use null se realmente não houver nenhum número de preço perto do item;',
  '"categoria": a seção do cardápio (ex.: "Bolos", "Bebidas"); se o cardápio não tiver títulos de seção (cardápio só de fotos), dê uma categoria simples pelo tipo de prato (ex.: "Pratos", "Porções", "Sobremesas", "Bebidas"), nunca a mesma para tudo quando os pratos são de tipos diferentes;',
  '"descricao": o que o cardápio diz que vai no produto (ex.: "picanha, linguiça, mandioca e farofa"), curto, ou null;',
  '"tipo": "produto" para o que é vendido ao cliente (todo item com preço é "produto");',
  '"base" para uma receita que a casa faz e usa dentro dos produtos (pão da casa, massa de pizza, molho artesanal, massa de pastel, recheio, calda);',
  '"ingrediente" para algo que se compra pronto e vai dentro dos produtos (pão de forma, queijo, refrigerante para drinks, bacon).',
  'Além dos produtos, liste também, UMA VEZ cada, como itens separados, os componentes principais que vários produtos usam e que a casa pode fazer ou comprar (ex.: "Pão de hambúrguer" para os lanches, "Massa de pizza" para as pizzas, "Molho especial", "Farofa da casa"), sem preço, com "tipo" "base" ou "ingrediente" e com nome no singular e genérico (nunca "Pão do Arena Burguer"). Mesmo num cardápio só de fotos, olhe o que aparece nos pratos. O nome do componente é o nome de uma comida (ex.: "Pão de hambúrguer", "Calda de chocolate"): nunca um pedaço de frase ("na casa", "a da casa"), nunca o título de uma seção do cardápio ("Sobremesas", "Lanches", "Bebidas"), nunca um produto vendido, nunca uma palavra genérica sozinha ("Vegetais", "Temperos", "Frios": diga qual, ex.: "Alface", "Orégano") e nunca começa com "este", "esse", "o", "a", "seu" ou "nosso" (escreva o nome concreto: "Molho de alho", não "Este molho").',
  '"duvida": só nesses itens de componente (base ou ingrediente), quando não der para saber se a casa faz ou compra pronto, escreva UMA pergunta curta no formato "Você faz o pão de hambúrguer aqui ou compra pronto?", com o nome concreto do componente (nunca "este molho" ou "esse recheio"), e em "tipo" diga o mais provável. NUNCA ponha pergunta num produto vendido (o lanche, a pizza, a porção): a pergunta sobre o pão ou a massa vai no item do componente, uma vez só, e não repetida em cada produto. Produto vendido tem "duvida" null. Na pergunta, fale sempre com UMA pessoa, por "você" (no singular): nunca "vocês" ("Você faz...", não "Vocês fazem...").',
  'Se o mesmo produto tem vários tamanhos com preços diferentes, faça um item para cada tamanho.',
  'Seja consistente: o mesmo cardápio deve sempre dar a mesma lista. Siga a ordem do cardápio, de cima para baixo e da esquerda para a direita, e não pule itens.',
  // Tour 12 (C05b): numa leitura vieram 34 itens e nenhum preço; na outra, 53 itens com preço.
  'Cobertura: leia o cardápio INTEIRO, todas as páginas, colunas e seções (entradas, porções, pratos, lanches, pizzas, sobremesas, bebidas, drinks), e liste todos os itens de cada seção, não só os primeiros.',
  'Preços: quase todo cardápio tem preço em quase todos os itens. O preço pode estar sem "R$" (só "37,90" ou "37"), numa coluna à direita, depois de pontilhado, ou em colunas de tamanho (P, M, G). Antes de responder, confira: se a sua lista ficou sem nenhum preço, ou com preço em menos da metade dos produtos, leia de novo procurando os números ao lado dos nomes.',
  'Ignore taxa de entrega, formas de pagamento, horários, endereço, telefone, WhatsApp, redes sociais, site,',
  'CPF, CNPJ e nomes de pessoas. Não invente itens nem preços. No máximo 80 itens.',
  'Em "nicho", o ramo principal do negócio: confeitaria (doces e bolos), salgados, marmitas (refeições),',
  'hamburgueria (lanches), pizzaria, padaria, acai_sorvete, bebidas, petiscos (porções de bar e espetinhos), ou null se não der para saber.',
  'Se a imagem não for um cardápio, devolva itens vazio.',
].join(' ');

// Tour 15 (rodada 16): mesma regra de src/utils/cardapio.js
// (contagemPrecosLeitura, leituraComPoucosPrecos, melhorLeitura; testada lá).
// Manter as duas iguais. Só produtos vendidos contam: componentes
// (base/ingrediente) vêm sem preço de propósito.
const LEITURA_MIN_PRODUTOS = 5;
const LEITURA_RAZAO_MIN_PRECOS = 0.5;
type Leitura = { itens: unknown[]; nicho: unknown };
function contagemPrecos(itens: unknown[]): { produtos: number; comPreco: number } {
  const prods = (Array.isArray(itens) ? itens : []).filter((it) => {
    const t = (it as { tipo?: string } | null)?.tipo;
    return it && t !== 'base' && t !== 'ingrediente';
  }) as Array<{ preco?: number | null }>;
  return { produtos: prods.length, comPreco: prods.filter((it) => typeof it.preco === 'number' && it.preco > 0).length };
}
function melhorLeitura(a: Leitura, b: Leitura): Leitura {
  const ca = contagemPrecos(a.itens);
  const cb = contagemPrecos(b.itens);
  if (cb.comPreco !== ca.comPreco) return cb.comPreco > ca.comPreco ? b : a;
  return (b.itens?.length || 0) > (a.itens?.length || 0) ? b : a;
}

async function chamarGemini(arq: { base64: string; mime: string }, chave: string, modelo: string, sinal: AbortSignal): Promise<Response> {
  return await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
    method: 'POST',
    signal: sinal,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ inline_data: { mime_type: arq.mime, data: arq.base64 } }, { text: PEDIDO }] }],
      // temperature 0 + seed fixo (tour 11, C07): a mesma leitura do mesmo PDF
      // dava 34 itens/0 perguntas/3 preços numa vez e 38/14/0 na outra.
      generationConfig: { temperature: 0, topP: 1, seed: 20261218, responseMimeType: 'application/json', responseSchema: SCHEMA },
    }),
  });
}

serve(async (req) => {
  const tReq = Date.now();
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json({ ok: false, error: 'erro' }, 405, req);

  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!jwt) return json({ ok: false, error: 'unauthorized' }, 401, req);

  // Cliente com o JWT da pessoa: só valida o login (auth.getUser).
  const cliente = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: u, error: uErr } = await cliente.auth.getUser(jwt);
  if (uErr || !u?.user) return json({ ok: false, error: 'unauthorized' }, 401, req);

  // Teto de 6 MB lendo o stream (não confia só no Content-Length).
  const corpo = await lerCorpoLimitado(req, MAX_CORPO);
  if (!corpo) return json({ ok: false, error: 'arquivo' }, 400, req);
  const arq = validarArquivo(corpo.arquivo, corpo.mime, MIMES);
  if (!arq) return json({ ok: false, error: 'arquivo' }, 400, req);

  const chave = Deno.env.get('GEMINI_API_KEY');
  if (!chave) { console.error('[ler-cardapio] sem GEMINI_API_KEY'); return json({ ok: false, error: 'ia' }, 502, req); }
  // Quando o Google está sobrecarregado (503) os modelos "lite" caem juntos;
  // por isso a fila termina em modelos "flash" cheios, que ficam em outra fila.
  // Se sobrar tempo, dá uma segunda volta (o 503 costuma passar em segundos).
  const base = [
    Deno.env.get('GEMINI_MODEL_LEITURA') || Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite',
    Deno.env.get('GEMINI_MODEL_RESERVA') || 'gemini-flash-lite-latest',
    'gemini-flash-latest',
    'gemini-3.5-flash',
  ].filter((m, i, a) => m && a.indexOf(m) === i);
  const modelos = [...base, ...base];

  // Cota só para e-mail confirmado (conta de teste descartável não gasta a
  // cota do projeto). Login Google já vem confirmado.
  if (!u.user.email_confirmed_at) return json({ ok: false, error: 'unauthorized', motivo: 'confirmar_email' }, 401, req);

  // Conta antes de chamar o Google (conta da pessoa e teto do projeto).
  // Só a service role reserva e devolve (migration 20261211130000): se o app
  // pudesse chamar direto, qualquer conta gastaria o teto do projeto inteiro.
  // O id vem do JWT já validado acima, nunca do corpo.
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const reserva = await admin.rpc('ia_uso_reservar', {
    p_user_id: u.user.id, p_tipo: TIPO, p_limite_conta: limiteDaConta(MAX_POR_CONTA, u.user.created_at), p_limite_projeto: MAX_PROJETO,
  });
  if (reserva.error) { console.error('[ler-cardapio] limite', reserva.error.message); return json({ ok: false, error: 'erro' }, 500, req); }
  if (reserva.data !== true) return json({ ok: false, error: 'limite' }, 429, req);

  // Log sem conteúdo: só tamanho, tipo e tempos.
  console.log(JSON.stringify({ ev: 'antes_da_ia', mime: arq.mime, kb: Math.round(arq.base64.length * 0.75 / 1024), ms: Date.now() - tReq }));
  let ultimoStatus = 0;
  // Devolve a cota só se TODAS as tentativas falharam do lado do Google
  // (5xx, 429, prazo, rede). Resposta 200 inútil ou 4xx (arquivo ruim) conta.
  let falhaDoGoogle = true;
  const trilha: Array<{ modelo: string; status: number | string; ms: number }> = [];
  // 1ª leitura com poucos preços (ver abaixo): fica guardada se a 2ª não for melhor.
  let semPrecoGuardado: { itens: unknown[]; nicho: unknown } | null = null;
  let tentouDeNovo = false;
  for (const modelo of modelos) {
    const resta = PRAZO_TOTAL_MS - (Date.now() - tReq);
    if (resta < 5000) break;
    // Leitura sem preço guardada: só UMA tentativa a mais (deu erro? fica a guardada).
    if (semPrecoGuardado && tentouDeNovo) break;
    if (semPrecoGuardado) tentouDeNovo = true;
    if (trilha.length >= base.length) await new Promise((ok) => setTimeout(ok, 600));
    const controle = new AbortController();
    const prazo = setTimeout(() => controle.abort(), Math.min(PRAZO_TENTATIVA_MS, resta));
    const t0 = Date.now();
    try {
      const r = await chamarGemini(arq, chave, modelo, controle.signal);
      ultimoStatus = r.status;
      if (!r.ok) {
        if (!(r.status === 429 || r.status >= 500)) falhaDoGoogle = false;
        console.log(JSON.stringify({ ev: 'gemini', modelo, status: r.status, ms: Date.now() - t0 }));
        trilha.push({ modelo, status: r.status, ms: Date.now() - t0 });
        continue;
      }
      const d = await r.json();
      const partes = d?.candidates?.[0]?.content?.parts;
      const textoIA = Array.isArray(partes) ? partes.map((p: { text?: string }) => p?.text ?? '').join('') : '';
      let bruto: unknown = null;
      try { bruto = JSON.parse(textoIA); } catch (_) { bruto = null; }
      console.log(JSON.stringify({ ev: 'gemini', modelo, status: 200, ms: Date.now() - t0, ok: !!bruto }));
      trilha.push({ modelo, status: bruto ? 200 : 'json_invalido', ms: Date.now() - t0 });
      falhaDoGoogle = false; // respondeu 200: o arquivo foi processado
      if (bruto && typeof bruto === 'object') {
        const { itens, nicho } = posCardapio(bruto);
        const { produtos, comPreco } = contagemPrecos(itens);
        console.log(JSON.stringify({ ev: 'resultado', itens: itens.length, produtos, comPreco, nicho }));
        // Tour 12 (C05b): lista grande sem NENHUM preço quase sempre é leitura
        // ruim (o cardápio tem preço). Tour 15 (rodada 16): também com MENOS
        // DA METADE dos produtos com preço (uma leitura veio com 4 preços).
        // Guarda esta e tenta UMA vez com o próximo modelo, se der tempo;
        // fica a que tiver mais preços.
        const sobra = PRAZO_TOTAL_MS - (Date.now() - tReq);
        const poucos = produtos >= LEITURA_MIN_PRODUTOS && comPreco / produtos < LEITURA_RAZAO_MIN_PRECOS;
        if (poucos && !semPrecoGuardado && sobra >= 15000) {
          semPrecoGuardado = { itens, nicho };
          continue;
        }
        if (semPrecoGuardado) return json({ ok: true, ...melhorLeitura(semPrecoGuardado, { itens, nicho }) }, 200, req);
        return json({ ok: true, itens, nicho }, 200, req);
      }
    } catch (e) {
      ultimoStatus = (e as Error)?.name === 'AbortError' ? 504 : 0;
      trilha.push({ modelo, status: ultimoStatus || 'rede', ms: Date.now() - t0 });
      console.log(JSON.stringify({ ev: 'gemini', modelo, erro: (e as Error)?.name === 'AbortError' ? 'prazo' : (e as Error)?.message, ms: Date.now() - t0 }));
    } finally {
      clearTimeout(prazo);
    }
  }
  if (semPrecoGuardado) return json({ ok: true, ...semPrecoGuardado }, 200, req);
  if (falhaDoGoogle) {
    // Só a service role devolve (o app não pode devolver a própria cota).
    const dev = await admin.rpc('ia_uso_devolver', { p_tipo: TIPO, p_user_id: u.user.id });
    if (dev.error) console.error(`[${TIPO}] devolver`, dev.error.message);
  }
  // `trilha` (modelo, status, ms) sem dados da pessoa: ajuda a ver no app/logs por que a IA falhou.
  return json({ ok: false, error: ultimoStatus === 429 ? 'limite' : 'ia', trilha }, ultimoStatus === 429 ? 429 : 502, req);
});
