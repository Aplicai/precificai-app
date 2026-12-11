import { supabase } from '../config/supabase';
import { createSupabaseDb } from './supabaseDb';

let db = null;
let cachedUserId = null;
// Sem migração na abertura: o app instalado rodava um UPDATE em `produtos`
// (unidade_rendimento legado → por_kg/por_litro) que o database.web.js nunca
// teve. Na conta só leitura o UPDATE abria a janela de assinatura sem a pessoa
// ter feito nada, e o cálculo já trata os valores legados.

export async function getDatabase() {
  // Fast path: return cached instance without hitting auth
  if (db && cachedUserId) {
    return db;
  }

  const { data: { session } } = await supabase.auth.getSession();
  const userId = session?.user?.id;

  if (!userId) {
    throw new Error('User not authenticated');
  }

  if (db && cachedUserId === userId) return db;

  cachedUserId = userId;
  db = createSupabaseDb(userId);
  return db;
}

// Reset DB instance on logout — clears cached data
export function resetDatabase() {
  if (db?.clearCache) db.clearCache();
  db = null;
  cachedUserId = null;
}
