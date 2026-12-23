/**
 * usePreciVisivel: liga um desenho da Precí ao palco (./palco.js).
 *
 * - 'janela': registra enquanto montada (e com a tela em foco); devolve true só
 *   se for a janela de cima.
 * - 'pagina': devolve false enquanto houver janela com Precí ou a tela não
 *   estiver em foco.
 * - 'livre': sempre true, sem ouvir nada (quem chama já decidiu).
 *
 * Funciona fora de um navegador (Login, testes): sem navegação = em foco.
 */
import React, { createContext, useContext, useEffect, useLayoutEffect, useReducer, useState } from 'react';
import { Platform, View } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { abrirJanela, fecharJanela, ouvirPalco, preciVisivel } from './palco';

const useIsoLayoutEffect = Platform.OS === 'web' && typeof window === 'undefined' ? useEffect : useLayoutEffect;

function useFocoSeguro(ligado) {
  const nav = useContext(NavigationContext);
  const [focada, setFocada] = useState(() => {
    try { return nav && typeof nav.isFocused === 'function' ? nav.isFocused() : true; } catch { return true; }
  });
  useEffect(() => {
    if (!ligado || !nav || typeof nav.addListener !== 'function') return undefined;
    try { setFocada(nav.isFocused()); } catch { /* sem foco conhecido: fica como está */ }
    const a = nav.addListener('focus', () => setFocada(true));
    const b = nav.addListener('blur', () => setFocada(false));
    return () => { a?.(); b?.(); };
  }, [nav, ligado]);
  return focada;
}

/**
 * Tudo que está dentro de <NaJanela> (ex.: formulário aberto em ScreenInModal)
 * conta como janela, mesmo sem a prop naJanela.
 */
const JanelaContext = createContext(false);
export function NaJanela({ children }) {
  return React.createElement(JanelaContext.Provider, { value: true }, children);
}

export default function usePreciVisivel(modoPedido = 'pagina') {
  const dentroDeJanela = useContext(JanelaContext);
  const modo = modoPedido === 'pagina' && dentroDeJanela ? 'janela' : modoPedido;
  const ligado = modo !== 'livre';
  const focada = useFocoSeguro(ligado);
  const [, forcar] = useReducer((x) => x + 1, 0);
  const [id, setId] = useState(null);

  useEffect(() => (ligado ? ouvirPalco(forcar) : undefined), [ligado]);

  useIsoLayoutEffect(() => {
    if (modo !== 'janela' || !focada) return undefined;
    const meu = abrirJanela();
    setId(meu);
    return () => { fecharJanela(meu); setId(null); };
  }, [modo, focada]);

  return preciVisivel({ modo, id, focada });
}

/** Estilo de quem está escondida: guarda o lugar (sem pulo de layout) e some. */
export const ESCONDIDA = { opacity: 0 };

/**
 * Embrulho para Precí desenhada direto (PreciSvg da trilha, fechamento): some,
 * guardando o lugar, enquanto houver janela com Precí por cima (tour v6: Home
 * com a folha de pendências aberta). Decorativo: não recebe toque.
 */
export function SomeComJanela({ children, style }) {
  const aparece = usePreciVisivel('pagina');
  return React.createElement(View, { style: [style, !aparece && ESCONDIDA], pointerEvents: 'none' }, children);
}
