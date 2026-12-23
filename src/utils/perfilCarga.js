/**
 * Tour v5 (prints 310/311): o Perfil aberto pelo avatar mostrava por 2–3 s
 * os campos VAZIOS com o selo "Salvo automaticamente". Agora: carregando →
 * aviso de carregamento (sem campos); erro → só a faixa de "tentar de novo";
 * pronto → campos (e autosave) liberados.
 * Puro: testado em __tests__/tourV5Lote2.test.mjs.
 */
export function estadoFormPerfil({ loaded = false, loadError = null } = {}) {
  if (loaded) return 'pronto';
  return loadError ? 'erro' : 'carregando';
}

/**
 * Tour v5 (310): o que falta no Perfil do negócio, na ordem da tela. Vazio =
 * perfil completo (a Precí volta à dica da vez). Puro: __tests__/perfilFaltas.test.mjs.
 * @param {{ perfil?: object, pessoa?: object }} dados
 * @returns {string[]} rótulos curtos, em minúsculas, para a fala da Precí
 */
export function faltasDoPerfil({ perfil = {}, pessoa = {} } = {}) {
  const vazio = (v) => !(typeof v === 'string' ? v.trim() : v);
  const faltas = [];
  if (vazio(perfil.nome_negocio)) faltas.push('o nome do negócio');
  if (vazio(pessoa.dono)) faltas.push('o seu nome');
  if (vazio(perfil.segmento)) faltas.push('o que você vende');
  if (vazio(perfil.telefone)) faltas.push('o WhatsApp');
  if (vazio(pessoa.cidade)) faltas.push('a cidade');
  return faltas;
}

/** "a, b e c" */
function juntarComE(itens) {
  if (itens.length <= 1) return itens[0] || '';
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

/**
 * Fala da Precí quando o perfil está incompleto (uma frase só, sem jargão).
 * Com 3 ou mais faltando, não lista tudo: pede para completar os campos.
 */
export function falaPerfilIncompleto(faltas) {
  if (!faltas || !faltas.length) return null;
  if (faltas.length >= 3) {
    return 'Preenche tudo aqui, que com o perfil completo o app fica com a cara do seu negócio';
  }
  return `Falta só ${juntarComE(faltas)} pro app ficar com a cara do seu negócio`;
}
