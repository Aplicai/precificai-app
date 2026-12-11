// Leitura do retorno do login com Google no app instalado.
//
// O Supabase volta para o deep link (precificai://auth-callback) com:
//  - `?code=` no fluxo PKCE (o único aceito — ver src/config/supabase.js), ou
//  - `error` + `error_description` quando algo falha.
// Tokens no fragmento (`#access_token=`, fluxo implícito) são RECUSADOS: o
// esquema `precificai://` pode ser registrado por outro app no Android, e
// tokens que chegam por ele não provam que o login foi iniciado aqui. O
// `code` só vira sessão com o verificador PKCE guardado neste app.
// Puro (sem React Native) para poder ser testado em Node.

function lerParametros(trecho) {
  const out = {};
  if (!trecho) return out;
  for (const par of trecho.split('&')) {
    if (!par) continue;
    const i = par.indexOf('=');
    const chave = i < 0 ? par : par.slice(0, i);
    const bruto = i < 0 ? '' : par.slice(i + 1);
    let valor;
    try {
      valor = decodeURIComponent(bruto.replace(/\+/g, ' '));
    } catch {
      valor = bruto;
    }
    out[chave] = valor;
  }
  return out;
}

export function lerRetornoOAuth(url) {
  const vazio = { code: null, erro: null, tokensRecusados: false };
  if (typeof url !== 'string' || !url) return vazio;

  const iHash = url.indexOf('#');
  const semHash = iHash < 0 ? url : url.slice(0, iHash);
  const fragmento = iHash < 0 ? '' : url.slice(iHash + 1);
  const iQuery = semHash.indexOf('?');
  const query = iQuery < 0 ? '' : semHash.slice(iQuery + 1);

  const q = lerParametros(query);
  const f = lerParametros(fragmento);
  const p = { ...q, ...f };

  const erro = p.error_description || p.error || null;
  const tokensRecusados = Boolean(f.access_token || q.access_token);
  // O `code` PKCE vem na query. Ignora um `code` que chegue junto com tokens
  // no fragmento: não é uma resposta PKCE legítima.
  const code = !tokensRecusados && q.code ? q.code : null;
  return {
    code,
    erro: erro || (tokensRecusados && !code ? 'Resposta de login inválida. Tente de novo.' : null),
    tokensRecusados,
  };
}
