/**
 * PreciFaixa: a faixa com dica no topo das listas (Ingredientes, Receitas
 * base, Produtos, Embalagens, Combos, Lista de compras). Decisão de 22/12/2026:
 * a Precí sempre presente nas telas principais. .specs/plans/preci-interacoes.md
 *
 * - A Precí pequena + UMA linha (dicaDaTela em ./faixa.js decide qual) e no
 *   máximo um link, quando ele leva ao conserto.
 * - Fica no conteúdo (cabeçalho da lista), nunca por cima de botão ou campo.
 * - Minimizável: vira o rostinho, que reabre a faixa. Lembrado por tela no
 *   aparelho (AsyncStorage), lido uma vez por sessão (não pisca ao voltar).
 * - Quando aparece (faixaVisivel) é a tela quem diz: `visivel`.
 * - Parada (animar=false): fica no topo de listas que re-renderizam muito.
 * - Falha no desenho: fica só o balão.
 */
import React, { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PreciRosto, PreciSegura } from './PreciSvg';
import PreciReacao from './PreciReacao';
import { reacaoDe } from './reacoes';
import useDicaDaVez from '../../hooks/useDicaDaVez';
import PreciBalao from './PreciBalao';
import { falaCom, fala } from '../../data/preciFalas';
import { lerFaixaMinimizada, salvarFaixaMinimizada, ROTULO_ACAO } from './faixa';
import { spacing } from '../../utils/theme';
import useResponsiveLayout from '../../hooks/useResponsiveLayout';
import { tamanhoPreci, PRECI_DESKTOP } from '../../utils/layoutDesktop';
import usePreciVisivel, { ESCONDIDA } from './usePreciVisivel';

// Minimizada por tela, lida uma vez por sessão do app.
const cache = new Map();
const ouvintes = new Map();
function avisar(tela) {
  (ouvintes.get(tela) || new Set()).forEach((fn) => fn(cache.get(tela)));
}
function definir(tela, v) {
  cache.set(tela, !!v);
  avisar(tela);
  salvarFaixaMinimizada(AsyncStorage, tela, !!v);
}
function useMinimizada(tela) {
  const [v, setV] = useState(cache.has(tela) ? cache.get(tela) : null);
  useEffect(() => {
    if (!ouvintes.has(tela)) ouvintes.set(tela, new Set());
    ouvintes.get(tela).add(setV);
    if (!cache.has(tela)) {
      lerFaixaMinimizada(AsyncStorage, tela).then((lido) => {
        if (!cache.has(tela)) cache.set(tela, lido);
        avisar(tela);
      });
    } else setV(cache.get(tela));
    return () => { ouvintes.get(tela)?.delete(setV); };
  }, [tela]);
  return v;
}

/**
 * @param {object} props
 * @param {string} props.tela  uma de TELAS_FAIXA (chave da minimizada)
 * @param {boolean} props.visivel  faixaVisivel(...) da tela
 * @param {{ chave: string, valores?: object, acao?: string|null }|null} props.dica  dicaDaTela(...)
 * @param {Record<string, () => void>} [props.acoes]  handler de cada acao (sem handler: sem link)
 * @param {string} [props.reacao]  reação fixa (senão: a da dica da vez, ou dica/lembrete)
 * @param {object} [props.style]
 */
export default function PreciFaixa({ tela, visivel, dica, acoes = {}, reacao, style }) {
  // Sem nada urgente: a dica da vez do catálogo (src/data/preciDicas.js), sem repetir.
  const daVez = useDicaDaVez(tela);
  const minimizada = useMinimizada(tela);
  const focada = useIsFocused();
  // Computador: a Precí maior e o balão com texto 15 px (revisão desktop 23/12/2026).
  const { isDesktop } = useResponsiveLayout();
  // Uma Precí por vez (./palco.js): some, guardando o lugar, enquanto houver
  // diálogo/formulário com Precí por cima (tour desktop v6: 020, 025, 028).
  const aparece = usePreciVisivel('pagina');
  const oculta = aparece ? {} : { pointerEvents: 'none', accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' };
  // A dica varia a cada volta à tela (as abas ficam montadas).
  const [semente, setSemente] = useState(() => Math.floor(Math.random() * 1000));
  useEffect(() => { if (focada) setSemente((x) => x + 1); }, [focada]);

  if (!visivel || !dica || minimizada == null) return null;
  const generica = dica.chave === `dica.${tela}`;
  const texto = (generica && daVez?.texto)
    || falaCom(dica.chave, semente, dica.valores || {}) || fala(`dica.${tela}`, semente);
  if (!texto) return null;

  if (minimizada) {
    return (
      <View style={[s.caixa, s.caixaRosto, style, !aparece && ESCONDIDA]} {...oculta}>
        <Pressable
          onPress={() => definir(tela, false)}
          hitSlop={10}
          style={({ pressed }) => [pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel="Abrir a dica da Precí"
        >
          <PreciSegura>
            <PreciRosto tamanho={isDesktop ? 40 : 32} />
          </PreciSegura>
        </Pressable>
      </View>
    );
  }

  const onAcao = dica.acao ? acoes[dica.acao] : null;
  const botao = onAcao && ROTULO_ACAO[dica.acao] ? { texto: ROTULO_ACAO[dica.acao], onPress: onAcao } : undefined;
  return (
    // Com diálogo de Precí por cima, some só o desenho (mostrar=false): o
    // balão fica, sem buraco na página (tour desktop v6: 061, 071, 075).
    <View style={[s.caixa, style]}>
      <View style={[s.linha, isDesktop && s.linhaDesktop]}>
        <PreciSegura>
          {/* Espelhada: olha para o balão. Decorativa (o balão é o que se lê). */}
          <PreciReacao
            mostrar={aparece}
            recolher={isDesktop ? 10 : 8}
            tamanho={tamanhoPreci(56, isDesktop, 'faixa')}
            espelhar
            reacao={reacaoDe(reacao || (dica.chave.startsWith('lembrete.') ? 'lembrete' : (generica && daVez?.reacao) || 'dica'))}
          />
        </PreciSegura>
        <PreciBalao texto={texto} compacto grande={isDesktop} botao={botao} rabo={aparece ? 'esquerda' : 'nenhum'} onMinimizar={() => definir(tela, true)} style={s.balao} />
      </View>
    </View>
  );
}

/** Só para testes / troca de conta. */
export function _zerarFaixas() {
  cache.clear();
  // Tour v6 (337): faixas montadas voltam a aparecer (a próxima conta começa do zero).
  ouvintes.forEach((set) => set.forEach((fn) => { try { fn(false); } catch (_) {} }));
}

const s = StyleSheet.create({
  caixa: { marginHorizontal: spacing.md, marginTop: spacing.sm, marginBottom: spacing.xs },
  caixaRosto: { alignItems: 'flex-start' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 720 },
  // Precí + espaço + balão de até 640.
  linhaDesktop: { gap: 10, maxWidth: PRECI_DESKTOP.faixa + 10 + PRECI_DESKTOP.balaoMax },
  balao: { flex: 1 },
});
