// Comparação de segredos em tempo constante (auditoria M5).
// Compara o SHA-256 dos dois lados: tamanhos sempre iguais e sem saída
// antecipada, então o tempo não revela quantos caracteres batem (o `!==`
// revela). Usado por asaas-webhook (asaas-access-token), asaas-admin e pelas
// funções chamadas pelo pg_cron (x-cron-secret).
// Sem dependências do Deno: roda também no node (__tests__/segredo.test.mjs).

export async function timingSafeEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const va = new Uint8Array(ha);
  const vb = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < va.length; i++) diff |= va[i] ^ vb[i];
  return diff === 0;
}

// true só quando o segredo esperado está configurado (não vazio) e o recebido
// é igual a ele. Secret ausente no ambiente = ninguém passa (falha fechada).
export async function segredoConfere(recebido: string | null | undefined, esperado: string | null | undefined): Promise<boolean> {
  if (typeof esperado !== 'string' || esperado.length === 0) return false;
  return timingSafeEqual(typeof recebido === 'string' ? recebido : '', esperado);
}
