/**
 * Letra do avatar da conta — a MESMA no topo do web e no Perfil.
 * Tour v6 (094): o topo mostrava "PR" (2 letras do e-mail) e o Perfil "D"
 * (1ª letra do negócio). Regra: 1ª letra do nome do negócio; sem nome, a 1ª
 * letra do e-mail; sem nada, null (a tela mostra o ícone neutro).
 */
export function inicialDaConta({ nomeNegocio, email } = {}) {
  const nome = String(nomeNegocio || '').trim();
  if (nome) return nome.charAt(0).toUpperCase();
  const mail = String(email || '').trim();
  if (mail) return mail.charAt(0).toUpperCase();
  return null;
}
