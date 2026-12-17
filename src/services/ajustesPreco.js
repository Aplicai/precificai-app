/**
 * Partes do preço (Pix × cartão, perdas na produção × depois de pronto, onde
 * produz, como paga imposto) numa linha de jornada_missoes (missao
 * 'ajustes_preco', jsonb `dados`): tabela que já existe, por conta, gravável
 * no teste grátis. Regras: src/utils/ajustesPreco.js.
 *
 * Só serve para as telas reabrirem com as partes: o preço usa os totais das
 * tabelas do Financeiro. Nada aqui lança (falha = as telas refazem as partes
 * a partir dos totais).
 */
import { supabase } from '../config/supabase';
import { MISSAO_AJUSTES } from '../utils/ajustesPreco';

async function usuarioId() {
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.user?.id || null;
  } catch (_) {
    return null;
  }
}

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

/** → `dados` da linha (objeto; {} sem linha ou com erro). */
export async function lerAjustes() {
  try {
    const uid = await usuarioId();
    if (!uid) return {};
    const { data, error } = await supabase
      .from('jornada_missoes')
      .select('dados')
      .eq('user_id', uid)
      .eq('missao', MISSAO_AJUSTES)
      .maybeSingle();
    if (error) return {};
    return obj(data?.dados);
  } catch (_) {
    return {};
  }
}

/** Mescla `partes` no que já está guardado. → true se gravou. */
export async function salvarAjustes(partes) {
  const p = obj(partes);
  if (!Object.keys(p).length) return false;
  try {
    const uid = await usuarioId();
    if (!uid) return false;
    const atual = await lerAjustes();
    const { error } = await supabase
      .from('jornada_missoes')
      .upsert(
        { user_id: uid, missao: MISSAO_AJUSTES, dados: { ...atual, ...p }, atualizado_em: new Date().toISOString() },
        { onConflict: 'user_id,missao' },
      );
    return !error;
  } catch (_) {
    return false;
  }
}
