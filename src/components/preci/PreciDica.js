/**
 * PreciDica: a Precí (uma das 80 reações) + balão com UMA fala. Para dentro de
 * formulários, folhas de ajuda, avisos de validação e janelas de confirmação,
 * onde a faixa minimizável (PreciFaixa) não cabe.
 *
 * Regra do Erick (23/12/2026): no máximo UMA Precí por tela, sem ficar "too
 * much". Quem usa PreciDica numa tela não usa PreciFaixa na mesma.
 *
 * @param {object} props
 * @param {string} props.texto        a fala (curta: até ~2 linhas no celular)
 * @param {string} [props.reacao]     chave de REACOES ou momento de REACAO_DO_MOMENTO
 * @param {string} [props.titulo]     linha forte acima do texto
 * @param {'lado'|'cima'} [props.layout='lado'] cima = Precí centralizada acima do balão (janelas)
 * @param {number} [props.tamanho]
 * @param {{texto:string,onPress:()=>void}} [props.botao]
 * @param {'normal'|'alerta'} [props.tom]
 * @param {boolean} [props.naJanela] está num diálogo/folha/modal: registra no
 *   palco (./palco.js) e a Precí da página atrás some. Sem ela, é da página e
 *   some (guardando o lugar) enquanto houver janela com Precí por cima.
 */
import React from 'react';
import { View, StyleSheet } from 'react-native';
import PreciReacao from './PreciReacao';
import PreciBalao from './PreciBalao';
import { reacaoDe } from './reacoes';
import { spacing } from '../../utils/theme';
import useResponsiveLayout from '../../hooks/useResponsiveLayout';
import { tamanhoPreci, PRECI_DESKTOP } from '../../utils/layoutDesktop';
import usePreciVisivel from './usePreciVisivel';

export default function PreciDica({ texto, reacao = 'dica', titulo, layout = 'lado', tamanho, botao, tom, fundoEscuro = false, naJanela = false, style }) {
  // Computador: Precí maior e texto 15 px (revisão desktop 23/12/2026). Tamanho
  // pedido pela tela continua valendo quando é maior que o mínimo.
  const { isDesktop } = useResponsiveLayout();
  // Uma Precí por vez (tour desktop v6: 020, 025, 028...).
  // Sem fala não aparece, então não ocupa o palco.
  const aparece = usePreciVisivel(!texto ? 'livre' : (naJanela ? 'janela' : 'pagina'));
  if (!texto) return null;
  // Com outra Precí por cima (diálogo), some SÓ o desenho (PreciReacao com
  // mostrar=false guarda o lugar): o balão continua, sem buraco na tela
  // (tour desktop v6: 025, 038, 041, 061, 071, 075).
  // Tour desktop v6 (070): balão alto (vários passos, título) com a Precí
  // pequena centralizada ao lado ficava desproporcional: ela sobe para o topo
  // do balão e, no computador, cresce.
  const longo = !!titulo || String(texto).includes('\n') || String(texto).length > 110;
  const k = reacaoDe(reacao);
  if (layout === 'cima') {
    return (
      <View style={[s.cima, style]}>
        <PreciReacao reacao={k} mostrar={aparece} tamanho={tamanhoPreci(tamanho || 96, isDesktop && !tamanho, 'cima')} fundoEscuro={fundoEscuro} />
        <PreciBalao texto={texto} titulo={titulo} rabo="nenhum" botao={botao} tom={tom} compacto grande={isDesktop} style={s.balaoCima} />
      </View>
    );
  }
  return (
    <View style={[s.linha, isDesktop && s.linhaDesktop, longo && s.linhaLonga, style]}>
      {/* Escondida (diálogo com Precí por cima): recolhe a largura e o balão
          ocupa a linha, sem vão à esquerda (tour desktop v6: 016, 033, 041). */}
      <PreciReacao reacao={k} mostrar={aparece} recolher={isDesktop ? 10 : 6} tamanho={longo && isDesktop ? Math.max(tamanhoPreci(tamanho || 56, true, 'dica'), PRECI_DICA_LONGA) : tamanhoPreci(tamanho || 56, isDesktop, 'dica')} fundoEscuro={fundoEscuro} espelhar />
      <PreciBalao texto={texto} titulo={titulo} botao={botao} tom={tom} compacto grande={isDesktop} rabo={aparece ? 'esquerda' : 'nenhum'} style={s.balao} />
    </View>
  );
}

const PRECI_DICA_LONGA = 96;

const s = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 6, marginVertical: spacing.xs, maxWidth: 720 },
  linhaDesktop: { gap: 10, maxWidth: PRECI_DESKTOP.dica + 10 + PRECI_DESKTOP.balaoMax },
  linhaLonga: { alignItems: 'flex-start' },
  balao: { flex: 1 },
  cima: { alignItems: 'center', gap: spacing.xs, marginBottom: spacing.sm },
  balaoCima: { alignSelf: 'stretch' },
});
