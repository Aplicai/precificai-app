// ler-nota — lê a nota fiscal, o cupom ou o comprovante de compra e devolve
// os itens comprados (descrição, quantidade, unidade, valor total e unitário),
// o fornecedor (empresa) e a data (10/12/2026). Contrato: docs/ia-importar/contrato.md
//
// Regras:
//   - exige o JWT do usuário (auth.getUser; o gateway aceita a anon key);
//   - XML da NF-e/NFC-e: lido aqui, SEM IA (xmlNfe.ts), sem gastar cota;
//   - foto ou PDF: Gemini multimodal. Para o Google vai SÓ o arquivo e o
//     pedido fixo abaixo. Nunca nome, e-mail, telefone ou ID da pessoa;
//   - nada é guardado: o arquivo só passa. Só o contador de uso fica;
//   - limite (só IA): 15 por conta e 500 no projeto por dia
//     (public.ia_uso_reservar, migration 20261211120000), contado ANTES, só
//     com e-mail confirmado (senão 401 { error: 'unauthorized', motivo: 'confirmar_email' });
//     devolvido (ia_uso_devolver) se o Google falhar em todas as tentativas;
//   - 40 s no total, 25 s por tentativa; se o modelo falhar, tenta o reserva;
//   - toda resposta (XML ou IA) passa por posNota (sanitizar.ts): tira CPF,
//     CNPJ, telefone, e-mail, CEP, sites e @perfis; converte números PT-BR;
//     descarta linha vazia; corta em 150. Fornecedor só empresa.
//
// Corpo: { arquivo: '<base64 sem data:>', mime: 'image/jpeg'|'image/png'|'image/webp'|'application/pdf'|'application/xml'|'text/xml' }
// Respostas: { ok: true, origem: 'xml'|'ia', itens: [{ descricao, quantidade, unidade, valor_total, valor_unitario }], fornecedor, data }
//          | { ok: false, error: 'unauthorized' | 'arquivo' | 'limite' | 'ia' | 'erro' }
//
// Secrets: GEMINI_API_KEY (obrigatório para foto/PDF); GEMINI_MODEL_LEITURA ou
// GEMINI_MODEL (opcional, padrão gemini-3.5-flash-lite); GEMINI_MODEL_RESERVA
// (padrão gemini-flash-lite-latest). SUPABASE_URL / SUPABASE_ANON_KEY /
// SUPABASE_SERVICE_ROLE_KEY (automáticos; service role para reservar e devolver a cota).
// Deploy: supabase functions deploy ler-nota --no-verify-jwt

import { serve } from 'https://deno.land/std@0.192.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { limiteDaConta } from '../_shared/cotaConta.ts';
import { base64ParaTexto, lerCorpoLimitado, posNota, validarArquivo } from './sanitizar.ts';
import { lerXmlNfe } from './xmlNfe.ts';

const TIPO = 'nota';
const MAX_POR_CONTA = 15;
const MAX_PROJETO = 500;
// O app desiste em 45 s. Imagem demora mais que texto: 25 s por tentativa.
const PRAZO_TOTAL_MS = 40000;
const PRAZO_TENTATIVA_MS = 25000;
const MIMES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'application/xml', 'text/xml'];
const MIMES_XML = new Set(['application/xml', 'text/xml']);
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
          descricao: { type: 'STRING' },
          quantidade: { type: 'NUMBER' },
          unidade: { type: 'STRING' },
          valor_total: { type: 'NUMBER' },
          valor_unitario: { type: 'NUMBER' },
        },
        required: ['descricao', 'quantidade', 'unidade', 'valor_total', 'valor_unitario'],
      },
    },
    fornecedor: { type: 'STRING', nullable: true },
    data: { type: 'STRING', nullable: true },
  },
  required: ['itens'],
};

const PEDIDO = [
  'Você recebe a foto ou o PDF de uma nota fiscal, cupom fiscal, DANFE ou comprovante de compra no Brasil.',
  'Liste os itens comprados, na ordem da nota. Para cada um:',
  '"descricao": o nome do produto como está escrito, sem código de barras nem código do produto;',
  '"quantidade": a quantidade comprada, como número;',
  '"unidade": a unidade como está na nota (UN, KG, G, L, ML, CX, PCT...), ou UN se não tiver;',
  '"valor_total": o valor total da linha do item em reais, como número (ex.: 23.9);',
  '"valor_unitario": o preço de uma unidade em reais, como número.',
  '"fornecedor": só o nome da loja ou empresa que vendeu (o emitente). Se for pessoa física, null.',
  '"data": a data da compra no formato AAAA-MM-DD, ou null.',
  'NÃO copie CPF, CNPJ, inscrição estadual, endereço, telefone, e-mail, chave de acesso',
  'nem nenhum dado do comprador ou consumidor. Ignore totais da nota, impostos, troco, forma de pagamento e descontos gerais.',
  'Não invente itens nem valores. No máximo 150 itens. Se não for uma nota ou comprovante de compra, devolva itens vazio.',
].join(' ');

async function chamarGemini(arq: { base64: string; mime: string }, chave: string, modelo: string, sinal: AbortSignal): Promise<Response> {
  return await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
    method: 'POST',
    signal: sinal,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ inline_data: { mime_type: arq.mime, data: arq.base64 } }, { text: PEDIDO }] }],
      generationConfig: { temperature: 0.1, responseMimeType: 'application/json', responseSchema: SCHEMA },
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

  // XML da NF-e: exato, sem IA e sem gastar cota.
  if (MIMES_XML.has(arq.mime)) {
    let nota = null;
    try { nota = lerXmlNfe(base64ParaTexto(arq.base64)); } catch (_) { nota = null; }
    if (!nota) return json({ ok: false, error: 'arquivo' }, 400, req);
    const { itens, fornecedor, data } = posNota(nota);
    if (!itens.length) return json({ ok: false, error: 'arquivo' }, 400, req);
    console.log(JSON.stringify({ ev: 'resultado', origem: 'xml', itens: itens.length, ms: Date.now() - tReq }));
    return json({ ok: true, origem: 'xml', itens, fornecedor, data }, 200, req);
  }

  const chave = Deno.env.get('GEMINI_API_KEY');
  if (!chave) { console.error('[ler-nota] sem GEMINI_API_KEY'); return json({ ok: false, error: 'ia' }, 502, req); }
  const modelos = [
    Deno.env.get('GEMINI_MODEL_LEITURA') || Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite',
    Deno.env.get('GEMINI_MODEL_RESERVA') || 'gemini-flash-lite-latest',
  ];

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
  if (reserva.error) { console.error('[ler-nota] limite', reserva.error.message); return json({ ok: false, error: 'erro' }, 500, req); }
  if (reserva.data !== true) return json({ ok: false, error: 'limite' }, 429, req);

  // Log sem conteúdo: só tamanho, tipo e tempos.
  console.log(JSON.stringify({ ev: 'antes_da_ia', mime: arq.mime, kb: Math.round(arq.base64.length * 0.75 / 1024), ms: Date.now() - tReq }));
  let ultimoStatus = 0;
  // Devolve a cota só se TODAS as tentativas falharam do lado do Google
  // (5xx, 429, prazo, rede). Resposta 200 inútil ou 4xx (arquivo ruim) conta.
  let falhaDoGoogle = true;
  for (const modelo of modelos) {
    const resta = PRAZO_TOTAL_MS - (Date.now() - tReq);
    if (resta < 5000) break;
    const controle = new AbortController();
    const prazo = setTimeout(() => controle.abort(), Math.min(PRAZO_TENTATIVA_MS, resta));
    const t0 = Date.now();
    try {
      const r = await chamarGemini(arq, chave, modelo, controle.signal);
      ultimoStatus = r.status;
      if (!r.ok) {
        if (!(r.status === 429 || r.status >= 500)) falhaDoGoogle = false;
        console.log(JSON.stringify({ ev: 'gemini', modelo, status: r.status, ms: Date.now() - t0 }));
        continue;
      }
      const d = await r.json();
      const partes = d?.candidates?.[0]?.content?.parts;
      const textoIA = Array.isArray(partes) ? partes.map((p: { text?: string }) => p?.text ?? '').join('') : '';
      let bruto: unknown = null;
      try { bruto = JSON.parse(textoIA); } catch (_) { bruto = null; }
      console.log(JSON.stringify({ ev: 'gemini', modelo, status: 200, ms: Date.now() - t0, ok: !!bruto }));
      falhaDoGoogle = false; // respondeu 200: o arquivo foi processado
      if (bruto && typeof bruto === 'object') {
        const { itens, fornecedor, data } = posNota(bruto);
        console.log(JSON.stringify({ ev: 'resultado', origem: 'ia', itens: itens.length }));
        return json({ ok: true, origem: 'ia', itens, fornecedor, data }, 200, req);
      }
    } catch (e) {
      ultimoStatus = (e as Error)?.name === 'AbortError' ? 504 : 0;
      console.log(JSON.stringify({ ev: 'gemini', modelo, erro: (e as Error)?.name === 'AbortError' ? 'prazo' : (e as Error)?.message, ms: Date.now() - t0 }));
    } finally {
      clearTimeout(prazo);
    }
  }
  if (falhaDoGoogle) {
    // Só a service role devolve (o app não pode devolver a própria cota).
    const dev = await admin.rpc('ia_uso_devolver', { p_tipo: TIPO, p_user_id: u.user.id });
    if (dev.error) console.error(`[${TIPO}] devolver`, dev.error.message);
  }
  return json({ ok: false, error: ultimoStatus === 429 ? 'limite' : 'ia' }, ultimoStatus === 429 ? 429 : 502, req);
});
