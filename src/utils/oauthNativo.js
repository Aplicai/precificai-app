// Leitura do retorno do login com Google no app instalado.
//
// O Supabase volta para o deep link (precificai://auth-callback) com:
//  - `?code=` no fluxo PKCE (o que o app nativo usa), ou
//  - `#access_token=&refresh_token=` no fluxo implícito, ou
//  - `error` + `error_description` quando algo falha.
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
  const vazio = { code: null, accessToken: null, refreshToken: null, erro: null };
  if (typeof url !== 'string' || !url) return vazio;

  const iHash = url.indexOf('#');
  const semHash = iHash < 0 ? url : url.slice(0, iHash);
  const fragmento = iHash < 0 ? '' : url.slice(iHash + 1);
  const iQuery = semHash.indexOf('?');
  const query = iQuery < 0 ? '' : semHash.slice(iQuery + 1);

  const p = { ...lerParametros(query), ...lerParametros(fragmento) };

  const erro = p.error_description || p.error || null;
  const temTokens = Boolean(p.access_token && p.refresh_token);
  return {
    code: p.code || null,
    accessToken: temTokens ? p.access_token : null,
    refreshToken: temTokens ? p.refresh_token : null,
    erro,
  };
}
