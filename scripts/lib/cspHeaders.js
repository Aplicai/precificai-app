/**
 * Headers de segurança do deploy web, lidos do vercel.json (fonte única).
 * Recheck 22/12: o ensure-vercel-headers.js tinha uma CSP antiga escrita à mão
 * ('unsafe-inline' 'unsafe-eval', sem HSTS) e o deploy --prebuilt subia ela.
 * Agora: headers vêm do vercel.json e os hashes 'sha256-…' do script-src são
 * recalculados a partir dos <script> inline do dist/index.html.
 */
const crypto = require('crypto');

function scriptsInline(html) {
  const out = [];
  const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const attrs = m[1] || '';
    if (/\bsrc\s*=/.test(attrs)) continue;
    out.push(m[2]);
  }
  return out;
}

function hashScript(conteudo) {
  return "'sha256-" + crypto.createHash('sha256').update(conteudo, 'utf8').digest('base64') + "'";
}

/** Troca os hashes do script-src pelos dos scripts inline atuais. */
function cspComHashes(csp, html) {
  const hashes = scriptsInline(html).map(hashScript);
  return String(csp).split(';').map((dir) => {
    const d = dir.trim();
    if (!/^script-src\s/.test(d)) return dir;
    const partes = d.split(/\s+/).filter((p) => !/^'sha256-/.test(p));
    partes.splice(1, 0, ...hashes);
    return ' ' + partes.join(' ');
  }).join(';').replace(/^ /, '');
}

/** Headers da rota "/(.*)" do vercel.json, como objeto, com CSP ajustada ao HTML. */
function headersDeSeguranca(vercelJson, html) {
  const rota = (vercelJson.headers || []).find((h) => h.source === '/(.*)');
  if (!rota) throw new Error('vercel.json sem headers para "/(.*)"');
  const obj = {};
  for (const { key, value } of rota.headers) obj[key] = value;
  if (obj['Content-Security-Policy']) obj['Content-Security-Policy'] = cspComHashes(obj['Content-Security-Policy'], html);
  const script = (obj['Content-Security-Policy'] || '').split(';').find((d) => d.trim().startsWith('script-src')) || '';
  if (/'unsafe-(inline|eval)'/.test(script)) throw new Error("CSP com 'unsafe-inline'/'unsafe-eval' no script-src");
  return obj;
}

module.exports = { scriptsInline, hashScript, cspComHashes, headersDeSeguranca };
