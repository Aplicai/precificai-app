// ler-vendas — lê as vendas do mês para o Ranking de produtos (rodada 6,
// 18/12/2026): foto de anotações, PDF do sistema ou planilha XLSX. Devolve
// "produto | quantidade"; o app casa com os produtos e combos cadastrados e a
// pessoa revisa antes de preencher. CSV o app lê sozinho (sem IA).
//
// Regras (mesmo padrão de ler-cardapio):
//   - exige o JWT do usuário (auth.getUser; o gateway aceita a anon key);
//   - para o Google vai SÓ o arquivo (ou o texto da planilha) e o pedido fixo
//     abaixo. Nunca nome, e-mail, telefone ou ID da pessoa, nem a lista de
//     produtos dela. O arquivo não é guardado: só passa;
//   - limite: 10 por conta e 300 no projeto por dia (public.ia_uso_reservar,
//     tipo 'vendas', migration 20261218130000), contado ANTES de chamar o
//     Google, só com e-mail confirmado; devolvido (ia_uso_devolver) se o
//     Google falhar em todas as tentativas;
//   - XLSX: lido aqui mesmo (zip + XML da 1ª aba, sem biblioteca) e vai como
//     texto; planilha ilegível = 400 { error: 'arquivo' } sem gastar a cota;
//   - 40 s no total, 25 s por tentativa; se o modelo falhar, tenta o reserva;
//   - toda resposta passa por posVendas (sanitizar.ts): tira CPF, CNPJ,
//     telefone, e-mail, CEP, sites e @perfis; quantidade > 0; corta em 300.
//
// Corpo: { arquivo: '<base64 sem data:>', mime: 'image/jpeg'|'image/png'|'image/webp'|'application/pdf'|
//          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
// Respostas: { ok: true, itens: [{ nome, quantidade }] }
//          | { ok: false, error: 'unauthorized' | 'arquivo' | 'limite' | 'ia' | 'erro' }
//
// Secrets: os mesmos de ler-cardapio (GEMINI_API_KEY, GEMINI_MODEL_LEITURA /
// GEMINI_MODEL, GEMINI_MODEL_RESERVA; SUPABASE_* automáticos).
// Deploy (só com OK do Erick, depois da migration):
//   supabase functions deploy ler-vendas --no-verify-jwt

import { serve } from 'https://deno.land/std@0.192.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { limiteDaConta } from '../_shared/cotaConta.ts';
import { lerCorpoLimitado, MIME_XLSX, posVendas, validarArquivoVendas, xlsxParaTexto } from './sanitizar.ts';

const TIPO = 'vendas';
const MAX_POR_CONTA = 10;
const MAX_PROJETO = 300;
// O app desiste em 45 s. Imagem demora mais que texto: 25 s por tentativa.
const PRAZO_TOTAL_MS = 40000;
const PRAZO_TENTATIVA_MS = 25000;
const MIMES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', MIME_XLSX];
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
          quantidade: { type: 'NUMBER' },
        },
        required: ['nome', 'quantidade'],
      },
    },
  },
  required: ['itens'],
};

const PEDIDO = [
  'Você recebe as vendas de um mês de um pequeno negócio de comida no Brasil: foto de anotações à mão,',
  'foto ou PDF do relatório do sistema de vendas, ou o texto de uma planilha (colunas separadas por ";").',
  'Liste cada produto vendido e quantas unidades foram vendidas no total. Para cada um:',
  '"nome": o nome do produto como está escrito (com tamanho ou sabor, se tiver, ex.: "Brigadeiro 25 g", "Bolo de pote ninho");',
  '"quantidade": o total de unidades vendidas, como número.',
  'Se o mesmo produto aparece várias vezes (vários dias, várias vendas), some tudo num item só.',
  'Anotação com tracinhos ou palitinhos (||||) conta cada traço como 1 unidade.',
  'Quantidade é unidade vendida, nunca valor em reais: ignore colunas de preço, valor, total em R$ e desconto.',
  'Ignore linhas de total geral, datas, formas de pagamento, taxas, entregas, nomes de clientes,',
  'telefone, endereço, CPF e CNPJ. Não invente produtos nem quantidades. No máximo 300 itens.',
  'Se não houver vendas no arquivo, devolva itens vazio.',
].join(' ');

type Entrada = { base64: string; mime: string } | { texto: string };

async function chamarGemini(entrada: Entrada, chave: string, modelo: string, sinal: AbortSignal): Promise<Response> {
  const parteArquivo = 'texto' in entrada
    ? { text: `Planilha de vendas:\n${entrada.texto}` }
    : { inline_data: { mime_type: entrada.mime, data: entrada.base64 } };
  return await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
    method: 'POST',
    signal: sinal,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [parteArquivo, { text: PEDIDO }] }],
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
  const arq = validarArquivoVendas(corpo.arquivo, corpo.mime, MIMES);
  if (!arq) return json({ ok: false, error: 'arquivo' }, 400, req);
  // XLSX vira texto aqui (antes da cota): planilha ilegível não gasta leitura.
  let entrada: Entrada = arq;
  if (arq.mime === MIME_XLSX) {
    const texto = await xlsxParaTexto(arq.base64);
    if (!texto) return json({ ok: false, error: 'arquivo' }, 400, req);
    entrada = { texto };
  }

  const chave = Deno.env.get('GEMINI_API_KEY');
  if (!chave) { console.error('[ler-vendas] sem GEMINI_API_KEY'); return json({ ok: false, error: 'ia' }, 502, req); }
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
  if (reserva.error) { console.error('[ler-vendas] limite', reserva.error.message); return json({ ok: false, error: 'erro' }, 500, req); }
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
      const r = await chamarGemini(entrada, chave, modelo, controle.signal);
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
        const { itens } = posVendas(bruto);
        console.log(JSON.stringify({ ev: 'resultado', itens: itens.length }));
        return json({ ok: true, itens }, 200, req);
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
