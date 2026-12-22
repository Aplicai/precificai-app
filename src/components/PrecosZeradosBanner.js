/**
 * PrecosZeradosBanner — Sessão 28.9
 *
 * Aviso global que aparece quando o usuário tem insumos com `valor_pago = 0`
 * (típico após aplicar um Kit de Início — os templates vêm zerados de propósito
 * pra forçar o user a colocar os preços REAIS antes de confiar nas margens).
 *
 * Comportamento:
 *  - Na voz da Precí. Desde 22/12/2026 a lista de Ingredientes usa a faixa com
 *    dica (src/components/preci/PreciFaixa.js), com a mesma fala: este aviso
 *    não está em uso em nenhuma tela (não empilhar os dois).
 *  - Re-checa a cada `useFocusEffect` (mudança de tela)
 *  - Botão opcional (onAcao): a tela decide (Ingredientes filtra "Só estimados")
 *  - User pode dispensar via X (preferência salva em AsyncStorage por 24h)
 */

import React, { useState, useCallback } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from './Icon';
import { colors, spacing } from '../utils/theme';
import { getDatabase } from '../database/database';
import PreciInline from './preci/PreciInline';
import { falaCom } from '../data/preciFalas';

// Uma variação de fala por sessão do app (não troca a cada volta à tela).
const SEMENTE = Math.floor(Math.random() * 1000);

const DISMISS_KEY = 'precos_zerados_banner_dismiss_until';

/**
 * @param {object} [props]
 * @param {() => void} [props.onAcao] botão do balão (ex.: filtrar "Só estimados"); sem ele, sem botão
 * @param {string} [props.rotuloAcao='Ver quais são']
 */
export default function PrecosZeradosBanner({ onAcao = null, rotuloAcao = 'Ver quais são' } = {}) {
  const [info, setInfo] = useState(null); // { count, total }
  const [dismissed, setDismissed] = useState(false);

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    (async () => {
      try {
        // 1. Checa dispensa temporária (24h)
        const until = await AsyncStorage.getItem(DISMISS_KEY);
        if (until && Date.now() < Number(until)) {
          if (!cancelled) { setDismissed(true); setInfo(null); }
          return;
        }
        if (!cancelled) setDismissed(false);

        // 2. D-26: Conta insumos zerados OU com valor estimado pelo Kit
        // (após APP-14, kit popula com valores médios + marca = '__VALOR_ESTIMADO_KIT__')
        // AUDITORIA: antes era COUNT(*) com WHERE ... OR ... OR ..., mas o wrapper
        // SQL→Supabase (web) só entende AND no WHERE → a query degradava pra
        // "valor_pago IS NULL" e descartava valor_pago=0 e a marca estimada,
        // subcontando o banner. Agora buscamos as colunas e contamos no JS.
        const db = await getDatabase();
        const rows = await db.getAllAsync('SELECT valor_pago, marca FROM materias_primas');
        const lista = Array.isArray(rows) ? rows : [];
        const totalCount = lista.length;
        const count = lista.filter((r) => {
          const v = r?.valor_pago;
          return v == null || Number(v) === 0 || r?.marca === '__VALOR_ESTIMADO_KIT__';
        }).length;
        if (!cancelled) {
          if (count > 0) setInfo({ count, total: totalCount });
          else setInfo(null);
        }
      } catch {
        if (!cancelled) setInfo(null);
      }
    })();
    return () => { cancelled = true; };
  }, []));

  if (dismissed || !info || info.count === 0) return null;

  async function dismiss(e) {
    e?.stopPropagation?.();
    const until = Date.now() + (24 * 60 * 60 * 1000); // 24h
    try { await AsyncStorage.setItem(DISMISS_KEY, String(until)); } catch {}
    setDismissed(true);
  }

  // Fase B da Precí (.specs/plans/preci-interacoes.md): o aviso na voz dela.
  // Só aparece na lista de Ingredientes (a trilha da Home fala das paradas
  // "Conferir preços"/"Ingredientes sem preço" lá; aqui é onde se resolve).
  const qtd = info.count === 1 ? '1 ingrediente' : `${info.count} ingredientes`;
  const texto = falaCom('lembrete.precos', SEMENTE, { qtd })
    || `${qtd} sem o seu preço. Coloque o que você paga.`;

  return (
    <View style={styles.caixa}>
      <PreciInline
        texto={texto}
        pose="falando"
        tamanho={48}
        compacto
        animar={false}
        botao={onAcao ? { texto: rotuloAcao, onPress: onAcao } : undefined}
        style={{ flex: 1 }}
      />
      <TouchableOpacity
        onPress={dismiss}
        style={styles.dismissBtn}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        accessibilityRole="button"
        accessibilityLabel="Dispensar o aviso por 24 horas"
      >
        <Icon name="x" size={14} color={colors.textSecondary} duotone={false} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  caixa: {
    flexDirection: 'row', alignItems: 'center',
    marginHorizontal: spacing.md, marginTop: spacing.sm,
  },
  dismissBtn: {
    width: 28, height: 28,
    alignItems: 'center', justifyContent: 'center',
    marginLeft: spacing.xs,
  },
});
