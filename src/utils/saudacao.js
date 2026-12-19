/**
 * Saudação do topo da Home (função pura).
 *
 * Conta nova não tem nome do negócio (a jornada pede depois, em "Nome do
 * negócio e WhatsApp") e o cabeçalho ficava "Olá", solto. Ordem:
 *   1. nome do negócio (perfil.nome_negocio)
 *   2. primeiro nome da pessoa (login com Google: user_metadata.full_name/name)
 *   3. "Olá!" (com exclamação, nunca o "Olá" pendurado)
 *
 * Testado em `__tests__/saudacao.test.mjs`.
 */

function primeiroNome(user) {
  const m = (user && user.user_metadata) || {};
  const nome = [m.full_name, m.name, m.given_name].find((v) => typeof v === 'string' && v.trim());
  if (!nome) return '';
  const primeiro = nome.trim().split(/\s+/)[0];
  // E-mail colado no nome ("maria@ex.com") não vira saudação.
  if (!primeiro || primeiro.includes('@')) return '';
  return primeiro.charAt(0).toUpperCase() + primeiro.slice(1);
}

/**
 * @param {{ nomeNegocio?: string, user?: object, exclamacao?: boolean }} p
 * @returns {string} ex.: "Olá, Doce Sabor", "Olá, Maria", "Olá!"
 */
export function saudacaoHome({ nomeNegocio, user, exclamacao = false } = {}) {
  const nome = String(nomeNegocio || '').trim() || primeiroNome(user);
  if (!nome) return 'Olá!';
  return `Olá, ${nome}${exclamacao ? '!' : ''}`;
}

/**
 * Tour 15: "Bom dia!" às 2h39. Madrugada é "Boa noite":
 * 18h–4h59 → Boa noite; 5h–11h59 → Bom dia; 12h–17h59 → Boa tarde.
 * @param {number} hora 0–23
 */
export function saudacaoPorHora(hora) {
  const h = Number(hora);
  if (!Number.isFinite(h)) return 'Olá';
  if (h >= 5 && h < 12) return 'Bom dia';
  if (h >= 12 && h < 18) return 'Boa tarde';
  return 'Boa noite';
}
