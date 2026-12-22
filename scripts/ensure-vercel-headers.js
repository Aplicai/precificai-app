#!/usr/bin/env node
/**
 * ensure-vercel-headers.js (SEC F-2)
 *
 * O deploy web usa `vercel deploy --prebuilt`, que lê `.vercel/output/config.json`
 * e IGNORA o `vercel.json`. Resultado: os headers de segurança/CSP definidos no
 * vercel.json NÃO chegavam à produção.
 *
 * Como `.vercel/` é gitignored, não dá pra versionar o config.json. Então este
 * script (versionado) GARANTE, de forma idempotente, que a rota de headers de
 * segurança esteja presente no config.json antes de cada deploy. Chamado pelo
 * scripts/deploy-web.sh.
 *
 * Os headers vêm do `vercel.json` (fonte única) — ver scripts/lib/cspHeaders.js.
 */
const fs = require('fs');
const path = require('path');

const CONFIG = path.join(__dirname, '..', '.vercel', 'output', 'config.json');

// Recheck 22/12: os headers (CSP estrita + HSTS) vêm do vercel.json, que é a
// fonte única; os hashes do script-src são recalculados a partir do
// dist/index.html (o script inline boot-watchdog muda entre builds).
const { headersDeSeguranca } = require('./lib/cspHeaders');
const VERCEL_JSON = path.join(__dirname, '..', 'vercel.json');
const DIST_HTML = path.join(__dirname, '..', 'dist', 'index.html');

// CAMADA 1 — Cache imutável: os assets em /_expo/static/** têm hash de conteúdo no
// nome (mudou o conteúdo → mudou o nome). São IMUTÁVEIS → cacheia 1 ano sem
// revalidar. Antes vinham `max-age=0, must-revalidate` → o navegador revalidava o
// bundle de 5,4 MB a CADA abertura (lento/instável em conexão ruim = "fica rodando").
const ASSET_IMMUTABLE_ROUTE = {
  src: '^/_expo/static/(.*)$',
  headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
  continue: true,
};

// Reconhece rotas que ESTE script adiciona (idempotência).
function isOurHeaderRoute(r) {
  if (!r || !r.headers) return false;
  if (r.headers['Content-Security-Policy']) return true; // segurança
  if (r.headers['Cache-Control'] && /immutable/.test(r.headers['Cache-Control'])) return true; // cache
  return false;
}

function main() {
  if (!fs.existsSync(CONFIG)) {
    console.error('[ensure-vercel-headers] config.json não encontrado em', CONFIG);
    process.exit(1);
  }
  const cfg = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
  cfg.routes = Array.isArray(cfg.routes) ? cfg.routes : [];

  // Idempotência: remove rotas de header nossas anteriores (segurança + cache).
  cfg.routes = cfg.routes.filter((r) => !isOurHeaderRoute(r));

  // CAMADA 2 — Fallback SPA seguro: o catch-all `/(.*) → /index.html` serve HTML
  // pra QUALQUER path que não seja arquivo — inclusive um bundle/chunk com hash
  // ANTIGO que sumiu (após deploy com --clear). Resultado: o navegador recebe HTML
  // onde esperava JS → o <script> quebra → app trava no boot ("spinner eterno").
  // Excluímos /_expo/ do fallback: asset faltante cai no handler de erro (404 de
  // verdade) em vez de virar HTML. (Lookahead negativo é suportado — a rota de 404
  // existente já usa `^(?!/api).*$`.)
  for (const r of cfg.routes) {
    if (r && r.dest === '/index.html' && typeof r.src === 'string' && !r.src.includes('_expo')) {
      r.src = '^(?!/_expo/)' + r.src.replace(/^\^/, '');
    }
  }

  // CAMADA 1 — header routes no TOPO (antes do handle:filesystem), com continue:true
  // pra empilhar com o filesystem. Ordem: segurança (todos) → cache imutável (assets).
  cfg.routes.unshift(ASSET_IMMUTABLE_ROUTE);
  const SECURITY_HEADERS = headersDeSeguranca(
    JSON.parse(fs.readFileSync(VERCEL_JSON, 'utf8')),
    fs.readFileSync(DIST_HTML, 'utf8'),
  );
  cfg.routes.unshift({ src: '/(.*)', headers: SECURITY_HEADERS, continue: true });

  fs.writeFileSync(CONFIG, JSON.stringify(cfg, null, 2) + '\n');
  console.log('[ensure-vercel-headers] OK: segurança + cache imutável (/_expo/static) + fallback SPA seguro (exclui /_expo).');
}

main();
