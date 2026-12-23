/**
 * useDicaDaVez(tela): a dica da Precí desta visita, sem repetir até passar por
 * todas de DICAS[tela] (src/data/preciDicas.js). O contador fica no aparelho,
 * por tela, e anda 1 a cada vez que a tela ganha foco.
 */
import { useEffect, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DICAS } from '../data/preciDicas';
import { indiceDaVez, PREFIXO_CONTADOR } from '../utils/dicaSemRepetir';

const memoria = new Map();

export default function useDicaDaVez(tela) {
  const lista = DICAS[tela] || [];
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

  if (contador == null || !lista.length) return null;
  const i = indiceDaVez(lista.length, contador, tela);
  return lista[i] || null;
}
