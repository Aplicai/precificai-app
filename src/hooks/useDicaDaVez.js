/**
 * useDicaDaVez(tela): a dica da Precí desta visita, sem repetir até passar por
 * todas de DICAS[tela] (src/data/preciDicas.js). O contador fica no aparelho,
 * por tela, e anda 1 a cada vez que a tela ganha foco.
 */
import { useEffect, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DICAS } from '../data/preciDicas';
import { indiceDaVez, dicasPossiveis, PREFIXO_CONTADOR, REQUISITOS_DICA } from '../utils/dicaSemRepetir';
import { getDatabase } from '../database/database';
import { isErrorResult } from '../database/dbResult';

const memoria = new Map();

// Tour v6 (330, 322/339): o que a conta já tem (produtos, ingredientes,
// receitas base, embalagens, vendas), para pular dica de algo que ela ainda não
// usa (item com `requer`). Lido ao focar; falhou uma leitura = aquela chave
// fica sem saber (a dica fica).
let contextoCache = null;
async function lerContexto() {
  try {
    const db = await getDatabase();
    const chaves = Object.keys(REQUISITOS_DICA);
    const lidos = await Promise.all(chaves.map(async (k) => {
      try {
        const rows = await db.getAllAsync(`SELECT id FROM ${REQUISITOS_DICA[k]} LIMIT 1`);
        if (isErrorResult(rows) || !Array.isArray(rows)) return undefined;
        return rows.length > 0;
      } catch { return undefined; }
    }));
    const novo = { ...(contextoCache || {}) };
    chaves.forEach((k, i) => { if (lidos[i] !== undefined) novo[k] = lidos[i]; });
    contextoCache = novo;
  } catch { /* sem leitura: fica o que já se sabia */ }
  return contextoCache;
}

export default function useDicaDaVez(tela) {
  const [contexto, setContexto] = useState(contextoCache);
  const todas = DICAS[tela] || [];
  const lista = dicasPossiveis(todas, contexto);
  const precisaContexto = todas.some((it) => it && it.requer);
  const focada = useIsFocused();
  const [contador, setContador] = useState(memoria.has(tela) ? memoria.get(tela) : null);
  const ultimaFoco = useRef(false);

  useEffect(() => {
    if (!focada) { ultimaFoco.current = false; return; }
    if (ultimaFoco.current) return;
    ultimaFoco.current = true;
    let vivo = true;
    (async () => {
      let atual = memoria.get(tela);
      if (atual == null) {
        try { atual = Number(await AsyncStorage.getItem(PREFIXO_CONTADOR + tela)) || 0; } catch { atual = 0; }
      } else atual += 1;
      memoria.set(tela, atual);
      AsyncStorage.setItem(PREFIXO_CONTADOR + tela, String(atual + 1)).catch(() => {});
      if (vivo) setContador(atual);
    })();
    return () => { vivo = false; };
  }, [focada, tela]);

  useEffect(() => {
    if (!focada || !precisaContexto) return undefined;
    let vivo = true;
    lerContexto().then((c) => { if (vivo && c) setContexto(c); });
    return () => { vivo = false; };
  }, [focada, precisaContexto]);

  if (contador == null || !lista.length) return null;
  const i = indiceDaVez(lista.length, contador, tela);
  return lista[i] || null;
}
