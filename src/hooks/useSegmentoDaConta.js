/**
 * perfil.segmento da conta (lido ao montar / quando `ativo` liga). Sem cache
 * no módulo para não vazar o ramo de uma conta para outra depois de trocar de
 * login. '' enquanto não leu ou se a leitura falhar (exemplos ficam neutros).
 */
import { useEffect, useState } from 'react';
import { getDatabase } from '../database/database';
import { isErrorResult } from '../database/dbResult';

export default function useSegmentoDaConta(ativo = true) {
  const [segmento, setSegmento] = useState('');
  useEffect(() => {
    if (!ativo) return undefined;
    let vivo = true;
    (async () => {
      try {
        const db = await getDatabase();
        const rows = await db.getAllAsync('SELECT segmento FROM perfil LIMIT 1');
        if (vivo && !isErrorResult(rows) && Array.isArray(rows)) setSegmento(rows[0]?.segmento || '');
      } catch { /* fica neutro */ }
    })();
    return () => { vivo = false; };
  }, [ativo]);
  return segmento;
}
