/**
 * Trilha da Home, com a Precí como guia (.specs/plans/trilha-home.design.md).
 *
 * Topo da Home para todas as contas: o mapa (trecho atual ou a trilha
 * inteira), o cartão da parada da vez e, do dia 1º até concluir, o cartão do
 * fechamento do mês. Substitui a Jornada na Home.
 *
 * Lê em cada volta à Home e quando os dados mudam (dataSync, status do
 * Financeiro, gravações da trilha). Leitura com erro mostra o último estado
 * guardado desta conta (services/trilha.js): nunca a trilha vazia.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getDatabase } from '../../database/database';
import { useAuth } from '../../contexts/AuthContext';
import { trilhaCores, fontFamily } from '../../utils/theme';
import { subscribeDataChanged } from '../../utils/dataSync';
import { assinarStatusFinanceiro } from '../../utils/financeiroStatus';
import { mudancaDaTrilha, nomeDoMes, chaveMes } from '../../utils/trilha';
import {
  carregarTrilha, assinarTrilha, pularParada, marcarRankingVisto, marcarItemFechamento, concluirMissaoDaTrilha,
} from '../../services/trilha';
import { fala } from '../../data/preciFalas';
import TrilhaMapa from './TrilhaMapa';
import Comemoracao from '../onboarding/Comemoracao';
import { TrilhaCartao, TrilhaEmDia, TrilhaFechamento } from './TrilhaCartao';

// Uma variação de fala por sessão do app (a fala não troca a cada render).
const SEMENTE = Math.floor(Math.random() * 1000);

// Tabelas cuja mudança pode concluir uma parada.
const TABELAS = new Set([
  'produtos', 'produto_ingredientes', 'produto_preparos', 'produto_embalagens', 'materias_primas', 'preparos',
  'embalagens', 'despesas_fixas', 'despesas_variaveis', 'faturamento_mensal', 'configuracao', 'perfil',
  'delivery_config', 'delivery_combos', 'vendas', 'vendas_combos', 'jornada_missoes',
]);

// Último estado visto por conta, nesta sessão: a Precí pula quando a parada
// da vez muda entre uma visita e outra.
let ultimoVisto = { u: null, trilha: null };

/**
 * @param {object} props
 * @param {object} props.navigation          navigation da Home
 * @param {(screen, params) => void} props.abrirFerramenta   o mesmo da Home
 * @param {boolean} props.isDesktop
 * @param {(trilha) => void} [props.onEstado]
 * @param {boolean} [props.escuro=false]     tema escuro (o app ainda é só claro)
 */
export default function Trilha({ navigation, abrirFerramenta, isDesktop, onEstado, escuro = false }) {
  const { user } = useAuth() || {};
  const uidRef = useRef(user?.id || null);
  uidRef.current = user?.id || null;
  const cores = escuro ? trilhaCores.escuro : trilhaCores.claro;
  const [trilha, setTrilha] = useState(() => (ultimoVisto.u && ultimoVisto.u === (user?.id || null) ? ultimoVisto.trilha : null));
  const [aberta, setAberta] = useState(false);
  const [visita, setVisita] = useState(0);
  const [anim, setAnim] = useState(null);
  const seqRef = useRef(0);
  const animSeq = useRef(0);
  const onEstadoRef = useRef(onEstado);
  onEstadoRef.current = onEstado;

  const carregar = useCallback(async () => {
    const seq = ++seqRef.current;
    const uid = uidRef.current;
    let res = null;
    try {
      const db = await getDatabase();
      res = await carregarTrilha({ uid, db });
    } catch (_) { res = null; }
    if (seq !== seqRef.current || uid !== uidRef.current || !res || !res.trilha) return;
    const nova = res.trilha;
    const antes = ultimoVisto.u === uid ? ultimoVisto.trilha : null;
    const mud = mudancaDaTrilha(antes, nova);
    ultimoVisto = { u: uid, trilha: nova };
    if (mud.concluiu) {
      animSeq.current += 1;
      setAnim({ seq: animSeq.current, concluiu: mud.concluiu, fechouEtapa: mud.fechouEtapa });
    }
    setTrilha(nova);
    try { onEstadoRef.current && onEstadoRef.current(nova); } catch (_) {}
  }, []);

  useEffect(() => {
    if (trilha) { try { onEstadoRef.current && onEstadoRef.current(trilha); } catch (_) {} }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFocusEffect(useCallback(() => {
    carregar();
    setVisita((v) => v + 1);
  }, [carregar]));

  // Mudanças gravadas com a Home na tela (ou logo antes de voltar).
  useEffect(() => {
    let t = null;
    const agendar = () => {
      if (t) clearTimeout(t);
      t = setTimeout(() => { t = null; carregar(); }, 300);
    };
    const sair1 = subscribeDataChanged((tabela) => { if (TABELAS.has(String(tabela || ''))) agendar(); });
    const sair2 = assinarStatusFinanceiro(agendar);
    const sair3 = assinarTrilha(agendar);
    return () => { if (t) clearTimeout(t); sair1(); sair2(); sair3(); };
  }, [carregar]);

  // Conta trocou: some o estado da conta anterior.
  useEffect(() => {
    if (ultimoVisto.u && ultimoVisto.u !== (user?.id || null)) {
      ultimoVisto = { u: null, trilha: null };
      setTrilha(null);
    }
  }, [user?.id]);

  function abrir(acao) {
    if (!acao) return;
    const params = acao.novo ? { ...(acao.params || {}), k: Date.now() } : (acao.params ? { ...acao.params, k: Date.now() } : undefined);
    try {
      if (acao.via === 'ferramenta') abrirFerramenta(acao.rota, params);
      else if (acao.via === 'atualizar') {
        if (!isDesktop) navigation.navigate('AtualizarPrecos');
        else abrirFerramenta('AtualizarPrecos');
      } else if (acao.via === 'aba') {
        const pai = navigation.getParent && navigation.getParent();
        (pai || navigation).navigate(acao.rota, acao.params);
      } else navigation.navigate(acao.rota, params);
    } catch (_) { /* rota indisponível: fica na Home */ }
    if (acao.marca === 'ranking') marcarRankingVisto();
    if (acao.missao) concluirMissaoDaTrilha(acao.missao);
  }

  if (!trilha) {
    // Lugar guardado enquanto lê (a Home não pula quando a trilha chega).
    return (
      <View style={s.caixa}>
        <View style={[s.esqueleto, { backgroundColor: cores.mapa }]} accessibilityLabel="Carregando a sua trilha" />
      </View>
    );
  }

  const paradaAtual = trilha.atual
    ? trilha.etapas[trilha.atual.etapa].paradas.find((p) => p.key === trilha.atual.parada)
    : null;
  const noFechamento = trilha.foco === 'fechamento';
  const proximoMes = nomeDoMes(chaveMes(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1)));

  return (
    <View style={s.caixa}>
      <TrilhaMapa
        trilha={trilha}
        aberta={aberta}
        cores={cores}
        visita={visita}
        anim={anim}
        comPreci={!noFechamento}
        onParada={(p) => abrir(p.acao || null)}
      />
      {noFechamento ? (
        <TrilhaFechamento
          fechamento={trilha.fechamento}
          fala={fala('trilha.fechamento', SEMENTE)}
          cores={cores}
          gatilho={visita}
          onItem={(it) => { marcarItemFechamento(it.key); abrir(it.acao); }}
        />
      ) : trilha.foco === 'em_dia' ? (
        <TrilhaEmDia fala={fala('trilha.em_dia', SEMENTE)} proximoMes={proximoMes} cores={cores} />
      ) : paradaAtual ? (
        <TrilhaCartao
          parada={paradaAtual}
          fala={anim?.fechouEtapa ? fala('trilha.etapa', SEMENTE) : fala(`trilha.${paradaAtual.key}`, SEMENTE)}
          cores={cores}
          onAcao={() => abrir(paradaAtual.acao)}
          onPular={paradaAtual.podePular ? () => pularParada(paradaAtual.key) : null}
        />
      ) : null}
      <Pressable onPress={() => setAberta((a) => !a)} style={s.ver} hitSlop={8} accessibilityRole="button"
        accessibilityLabel={aberta ? 'Ver só o trecho atual da trilha' : 'Ver a trilha inteira'}>
        <Text style={[s.verTexto, { color: cores.link }]}>{aberta ? 'Ver só o trecho atual' : 'Ver a trilha inteira'}</Text>
      </Pressable>
      {/* Parada concluída: o confete de sempre junto do pulinho da Precí (etapa
          fechada: ela comemora). Nada com "reduzir movimento" (Comemoracao). */}
      {anim?.concluiu ? (
        <View pointerEvents="none" style={s.confete}>
          <Comemoracao key={`trilha-${anim.seq}`} pecas={anim.fechouEtapa ? 32 : 20} queda={0.5} />
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  caixa: { width: '100%', maxWidth: 560, alignSelf: 'center', marginTop: 8, marginBottom: 8 },
  esqueleto: { height: 520, borderRadius: 22, opacity: 0.6 },
  confete: { ...StyleSheet.absoluteFillObject, overflow: 'hidden', borderRadius: 22 },
  ver: { alignSelf: 'center', paddingVertical: 10, marginTop: 2 },
  verTexto: { fontFamily: fontFamily.semiBold, fontSize: 13, textDecorationLine: 'underline' },
});
