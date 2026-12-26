/**
 * Trilha da Home, com a Precí como guia (.specs/plans/trilha-home.design.md).
 *
 * Topo da Home para todas as contas (22/12/2026): a faixa baixa com a etapa
 * atual (TrilhaFaixa) e o cartão da parada da vez; do dia 1º até concluir, o
 * cartão do fechamento do mês; trilha completa, só o cartão "Tudo em dia".
 * "Ver a trilha inteira" abre o mapa completo (TrilhaMapa). Substitui a
 * Jornada na Home.
 *
 * Lê em cada volta à Home e quando os dados mudam (dataSync, status do
 * Financeiro, gravações da trilha). Leitura com erro mostra o último estado
 * guardado desta conta (services/trilha.js): nunca a trilha vazia.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform, BackHandler } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getDatabase } from '../../database/database';
import { useAuth } from '../../contexts/AuthContext';
import { trilhaCores, fontFamily } from '../../utils/theme';
import { subscribeDataChanged } from '../../utils/dataSync';
import { assinarStatusFinanceiro } from '../../utils/financeiroStatus';
import { mudancaDaTrilha, modoNaHome, faixaDaTrilha, falaDoMapa, posicaoDaParada, alvoDaRolagemDaTrilha, trilhaSemValores } from '../../utils/trilha';
import useDicaDaVez from '../../hooks/useDicaDaVez';
import {
  carregarTrilha, lerTrilhaGuardada, tomarTrilhaAntecipada, assinarTrilha, pularParada, marcarRankingVisto, marcarItemFechamento, concluirMissaoDaTrilha,
} from '../../services/trilha';
import { fala } from '../../data/preciFalas';
import TrilhaMapa from './TrilhaMapa';
import TrilhaFaixa from './TrilhaFaixa';
import PreciSvg, { PreciSegura } from '../preci/PreciSvg';
import { SomeComJanela } from '../preci/usePreciVisivel';
import PreciReacao from '../preci/PreciReacao';
import PreciBalao from '../preci/PreciBalao';
import { PRECI_DESKTOP } from '../../utils/layoutDesktop';
import Comemoracao from '../onboarding/Comemoracao';
import { TrilhaCartao, TrilhaEmDia, TrilhaFechamento } from './TrilhaCartao';
import CresceNoLugar from './CresceNoLugar';
import { useReduzirMovimento } from '../../hooks/useReduzirMovimento';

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
 * @param {any} [props.abrirAgora]  Tour v5 (102): muda → abre a trilha inteira com a
 *   Precí explicando os próximos passos (a Entrada manda depois do 1º preço)
 * @param {boolean} [props.ocultarValores=false]  olho fechado na Home: R$ do mapa viram "R$ ••"
 * @param {boolean} [props.foco=false]  UX 1.0.1: a Home está em foco na trilha
 *   (resto escurecido): o cartão da parada da vez ganha destaque
 */
export default function Trilha({ navigation, abrirFerramenta, isDesktop, onEstado, escuro = false, abrirAgora = null, foco = false, rolagemRef = null, topo = null, ocultarValores = false }) {
  const reduzir = useReduzirMovimento();
  const { user } = useAuth() || {};
  const uidRef = useRef(user?.id || null);
  uidRef.current = user?.id || null;
  const cores = escuro ? trilhaCores.escuro : trilhaCores.claro;
  const [trilha, setTrilha] = useState(() => (ultimoVisto.u && ultimoVisto.u === (user?.id || null) ? ultimoVisto.trilha : null));
  const [aberta, setAberta] = useState(!!abrirAgora);
  // Aberta pela chegada da Entrada: a Precí fala do 1º preço e dos próximos passos.
  const [chegou, setChegou] = useState(!!abrirAgora);
  // Tour v5 (112, 258): com a trilha em dia, a Precí dá a dica da vez na Home.
  const dica = useDicaDaVez('home');
  const [visita, setVisita] = useState(0);
  const [anim, setAnim] = useState(null);
  const seqRef = useRef(0);
  const animSeq = useRef(0);
  const onEstadoRef = useRef(onEstado);
  onEstadoRef.current = onEstado;
  // Trilha na tela agora (o cache da abertura só entra se nada chegou antes).
  const trilhaRef = useRef(trilha);
  trilhaRef.current = trilha;

  const carregar = useCallback(async () => {
    const seq = ++seqRef.current;
    const uid = uidRef.current;
    let res = null;
    try {
      // Abertura (22/12/2026): a leitura que a Home começou junto com a dela.
      const antecipada = tomarTrilhaAntecipada(uid);
      res = antecipada ? await antecipada : null;
      if (!res || !res.trilha) {
        const db = await getDatabase();
        res = await carregarTrilha({ uid, db });
      }
    } catch (_) { res = null; }
    if (seq !== seqRef.current || uid !== uidRef.current || !res || !res.trilha) return;
    const nova = res.trilha;
    const antes = ultimoVisto.u === uid ? ultimoVisto.trilha : null;
    const mud = mudancaDaTrilha(antes, nova);
    ultimoVisto = { u: uid, trilha: nova };
    if (mud.concluiu) {
      animSeq.current += 1;
      // Tour v6 (263): guarda QUAL etapa fechou — a comemoração pode aparecer
      // só na volta à Home (a trilha relê por trás quando algo é gravado) e o
      // texto genérico parecia vir da última tela visitada.
      const etapaFechada = mud.fechouEtapa ? (nova.etapas || []).find((e) => (e.paradas || []).some((x) => x.key === mud.concluiu)) : null;
      setAnim({ seq: animSeq.current, concluiu: mud.concluiu, fechouEtapa: mud.fechouEtapa, etapa: etapaFechada ? { n: etapaFechada.n, titulo: etapaFechada.titulo } : null });
    }
    trilhaRef.current = nova;
    setTrilha(nova);
    try { onEstadoRef.current && onEstadoRef.current(nova); } catch (_) {}
  }, []);

  useEffect(() => {
    if (trilha) { try { onEstadoRef.current && onEstadoRef.current(trilha); } catch (_) {} return; }
    // Abertura (22/12/2026): sem nada nesta sessão, desenha na hora o último
    // estado bom guardado desta conta; a leitura nova troca sem aviso. Não
    // entra em `ultimoVisto` (a Precí não comemora a diferença entre a
    // sessão passada e esta) e nunca passa por cima de uma leitura que já chegou.
    const uid = uidRef.current;
    lerTrilhaGuardada(uid).then((guardada) => {
      if (!guardada || uid !== uidRef.current || trilhaRef.current) return;
      trilhaRef.current = guardada;
      setTrilha((atual) => atual || guardada);
      try { onEstadoRef.current && onEstadoRef.current(guardada); } catch (_) {}
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!abrirAgora) return;
    setAberta(true);
    setChegou(true);
    setRolar((n) => n + 1);
  }, [abrirAgora]);

  useFocusEffect(useCallback(() => {
    carregar();
    setVisita((v) => v + 1);
    // Tour v6 (263): a comemoração vale uma visita. Antes ficava até a próxima
    // parada concluída e voltava a cada ida à Home.
    return () => setAnim(null);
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

  // Tour desktop v6 (004): com a página rolada, "Ver a trilha inteira" abria o
  // mapa ACIMA do cartão e a pessoa não via nada abrir. No navegador, rola até
  // o começo da trilha depois que ela abre (no celular, igual a antes).
  const caixaRef = useRef(null);
  const [rolar, setRolar] = useState(0);
  // Tour v8 (Android 27): no app também (com o ScrollView da Home em rolagemRef).
  const pedirRolagem = () => { setRolar((n) => n + 1); };
  // Tour v7 desktop (006): a trilha abria no topo e a parada da vez (amarela,
  // a que a Precí manda tocar) ficava 2 telas abaixo. Agora mira nela.
  const paradaAtualRef = useRef(null);
  useEffect(() => {
    if (!rolar || !aberta) return undefined;
    const t = setTimeout(() => {
      const no = caixaRef.current;
      const atual = paradaAtualRef.current;
      // App (Android/iOS): sem DOM. Rola o ScrollView da Home até a parada da
      // vez, com folga em cima (a trilha abria na etapa 0, tour v8 Android 27).
      if (Platform.OS !== 'web') {
        const lista = rolagemRef && rolagemRef.current;
        if (atual && lista && typeof atual.measureLayout === 'function') {
          try {
            const base = typeof lista.getInnerViewRef === 'function' ? lista.getInnerViewRef() : lista;
            atual.measureLayout(base, (_x, y) => {
              try { lista.scrollTo({ y: Math.max(0, y - 140), animated: !reduzir }); } catch (_) { /* desmontou */ }
            }, () => {});
          } catch (_) { /* sem medida: fica onde está */ }
        }
        return;
      }
      try {
        if (no && typeof no.getBoundingClientRect === 'function') {
          const r = no.getBoundingClientRect();
          const ra = atual && typeof atual.getBoundingClientRect === 'function' ? atual.getBoundingClientRect() : null;
          const alto = typeof window !== 'undefined' ? window.innerHeight : 0;
          // Tour v6 (B1): a barra verde do topo fica por cima da página; sem a
          // margem o topo do balão da Precí ficava ~40 px embaixo dela.
          const alvo = alvoDaRolagemDaTrilha({
            topoCaixa: r.top, topoAtual: ra ? ra.top : null, baseAtual: ra ? ra.bottom : null, alturaJanela: alto,
          });
          if (alvo === 'caixa') {
            if (no.style) no.style.scrollMarginTop = '84px';
            no.scrollIntoView({ behavior: 'smooth', block: 'start' });
          } else if (alvo === 'atual') {
            atual.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }
      } catch (_) { /* sem DOM: fica onde está */ }
      // UX 1.0.1: mede depois de a trilha terminar de crescer (CresceNoLugar, 250 ms).
    }, reduzir ? 150 : 300);
    return () => clearTimeout(t);
  }, [rolar, aberta, reduzir]);

  // Tour v7 Android (036): com a trilha inteira aberta, o Voltar do Android
  // fechava o app. Agora recolhe a trilha (só com a Home em foco).
  useFocusEffect(useCallback(() => {
    if (!aberta || Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setChegou(false);
      setAberta(false);
      return true;
    });
    return () => sub.remove();
  }, [aberta]));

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

  // Passada final web 1.0.1 (print 007): olho fechado na Home esconde os R$ do mapa.
  const trilhaDoMapa = useMemo(() => (ocultarValores ? trilhaSemValores(trilha) : trilha), [trilha, ocultarValores]);

  if (!trilha) {
    // Lugar guardado enquanto lê (a Home não pula quando a trilha chega).
    return (
      <View style={[s.caixa, isDesktop && s.caixaDesktop]}>
        <View style={[s.esqueleto, { backgroundColor: cores.mapa }]} accessibilityLabel="Carregando a sua trilha" />
      </View>
    );
  }

  const paradaAtual = trilha.atual
    ? trilha.etapas[trilha.atual.etapa].paradas.find((p) => p.key === trilha.atual.parada)
    : null;
  // Na Home (22/12/2026): a faixa baixa com a etapa atual; do dia 1º até
  // concluir, o cartão do fechamento; trilha completa, o "Tudo em dia".
  // "Ver a trilha inteira" abre o mapa completo por cima do cartão.
  const modo = modoNaHome(trilha);
  const noFechamento = modo === 'fechamento';
  const pose = anim?.fechouEtapa ? 'comemorando' : anim?.concluiu ? 'pulando' : 'acenando';
  const gatilho = anim?.seq ? `a${anim.seq}` : `v${visita}`;
  const alternar = () => { setChegou(false); if (!aberta) pedirRolagem(); setAberta((a) => !a); };
  const abrirMapa = () => { setChegou(false); pedirRolagem(); setAberta(true); };
  const posicao = posicaoDaParada(trilha);
  const tocarParada = (key) => {
    const p = trilha.etapas.flatMap((e) => e.paradas).find((x) => x.key === key);
    if (p && p.acao) abrir(p.acao);
  };

  // Computador (revisão desktop 23/12/2026): a Precí GRANDE fica ao lado da
  // trilha, à esquerda, e some das peças de dentro (faixa, mapa e cartões):
  // continua UMA Precí na tela. A fala do mapa vira um balão apontando para ela.
  const lado = !!isDesktop;
  const falaMapa = aberta && modo === 'faixa' ? falaDoMapa(trilha, { chegou }) : null;
  const dicaEmDia = dica && dica.reacao ? dica.reacao : 'feliz';
  let preciGrande = null;
  if (lado) {
    const T = PRECI_DESKTOP.home;
    if (falaMapa && falaMapa.texto) {
      preciGrande = <PreciReacao reacao={falaMapa.reacao || 'bora'} tamanho={T} fundoEscuro={!!cores.escuro} espelhar />;
    } else if (modo === 'em_dia') {
      preciGrande = <PreciReacao reacao={dicaEmDia} tamanho={T} fundoEscuro={!!cores.escuro} espelhar />;
    } else {
      preciGrande = (
        <SomeComJanela>
          <PreciSegura>
            <PreciSvg tamanho={T} pose={noFechamento ? 'falando' : pose} gatilho={noFechamento ? visita : gatilho} fundoEscuro={!!cores.escuro} style={s.espelho} />
          </PreciSegura>
        </SomeComJanela>
      );
    }
  }

  const conteudo = (
    <>
      {topo}
      {lado && falaMapa && falaMapa.texto ? (
        <PreciBalao texto={falaMapa.texto} compacto grande style={s.balaoMapa} />
      ) : null}
      {/* UX 1.0.1: abrir/fechar a trilha cresce no lugar (CresceNoLugar). */}
      <CresceNoLugar chave={aberta ? 'mapa' : 'faixa'} reduzir={reduzir}>
      {aberta ? (
        <TrilhaMapa
          trilha={trilhaDoMapa}
          aberta
          cores={cores}
          visita={visita}
          anim={anim}
          // Uma Precí só: no fechamento e no "Tudo em dia" ela fica no cartão;
          // no computador, ao lado da trilha.
          comPreci={!lado && modo === 'faixa'}
          fala={!lado && modo === 'faixa' ? falaMapa : null}
          onParada={(p) => abrir(p.acao || null)}
          paradaAtualRef={paradaAtualRef}
        />
      ) : modo === 'faixa' ? (
        <TrilhaFaixa faixa={faixaDaTrilha(trilha)} cores={cores} pose={pose} gatilho={gatilho} onParada={tocarParada} onAbrir={abrirMapa} semPreci={lado} />
      ) : null}
      </CresceNoLugar>
      {noFechamento ? (
        <TrilhaFechamento
          fechamento={trilha.fechamento}
          fala={fala('trilha.fechamento', SEMENTE)}
          cores={cores}
          gatilho={visita}
          onItem={(it) => { marcarItemFechamento(it.key); abrir(it.acao); }}
          semPreci={lado}
        />
      ) : modo === 'em_dia' ? (
        <TrilhaEmDia
          fala={dica ? dica.texto : fala('trilha.completa', SEMENTE)}
          reacao={dicaEmDia}
          cores={cores}
          pendente={paradaAtual && paradaAtual.acao ? paradaAtual : null}
          onPendente={paradaAtual && paradaAtual.acao ? () => abrir(paradaAtual.acao) : null}
          onVerTrilha={alternar}
          aberta={aberta}
          semPreci={lado}
        />
      ) : paradaAtual && !(lado && aberta) ? (
        // Tour v6 (B1): no computador, com o mapa aberto, a parada da vez já
        // aparece nele (amarela, clicável): o cartão não se repete embaixo.
        <TrilhaCartao
          parada={paradaAtual}
          fala={fala(`trilha.${paradaAtual.key}`, SEMENTE)}
          comemora={anim?.fechouEtapa ? (anim.etapa ? `Isso aí, etapa ${anim.etapa.n} pronta: ${String(anim.etapa.titulo || '').toLowerCase()}!` : fala('trilha.etapa', SEMENTE)) : null}
          posicao={posicao ? posicao.texto : null}
          // Balão apontando para a Precí de pé no fim da faixa (no computador
          // ela está ao lado, não na faixa: sem rabo).
          rabo={!lado && !aberta && modo === 'faixa'}
          cores={cores}
          onAcao={() => abrir(paradaAtual.acao)}
          onPular={paradaAtual.podePular ? () => pularParada(paradaAtual.key) : null}
          dica={!aberta && !anim?.fechouEtapa && dica ? dica.texto : null}
          destaque={!!foco}
        />
      ) : null}
      {modo !== 'em_dia' ? (
        <Pressable onPress={alternar} style={s.ver} hitSlop={8} accessibilityRole="button"
          accessibilityLabel={aberta ? 'Fechar a trilha inteira' : 'Ver a trilha inteira'}>
          <Text style={[s.verTexto, { color: cores.link }]}>{aberta ? 'Fechar a trilha inteira' : 'Ver a trilha inteira'}</Text>
        </Pressable>
      ) : null}
      {/* Parada concluída: o confete de sempre junto do pulinho da Precí (etapa
          fechada: ela comemora). Nada com "reduzir movimento" (Comemoracao). */}
      {anim?.concluiu ? (
        <View pointerEvents="none" style={s.confete}>
          <Comemoracao key={`trilha-${anim.seq}`} tipo="trilha" pecas={anim.fechouEtapa ? 32 : 20} queda={0.5} />
        </View>
      ) : null}
    </>
  );

  if (!lado) return <View ref={caixaRef} style={s.caixa}>{conteudo}</View>;
  return (
    <View ref={caixaRef} style={[s.caixa, s.caixaDesktop, s.linhaDesktop]}>
      <View style={s.preciLado} pointerEvents="none">{preciGrande}</View>
      <View style={s.colunaDesktop}>{conteudo}</View>
    </View>
  );
}

const s = StyleSheet.create({
  caixa: { width: '100%', maxWidth: 560, alignSelf: 'center', marginTop: 8, marginBottom: 8 },
  // Computador: a trilha na mesma largura do resto da Home (coluna única).
  caixaDesktop: { maxWidth: '100%' },
  linhaDesktop: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  preciLado: { width: PRECI_DESKTOP.home + 8, alignItems: 'center', paddingTop: 18 },
  colunaDesktop: { flex: 1, minWidth: 0 },
  balaoMapa: { marginBottom: 10, alignSelf: 'flex-start' },
  espelho: { transform: [{ scaleX: -1 }] },
  // Do tamanho da faixa + cartão (a Home não pula quando a trilha chega).
  esqueleto: { height: 300, borderRadius: 22, opacity: 0.6 },
  confete: { ...StyleSheet.absoluteFillObject, overflow: 'hidden', borderRadius: 22 },
  ver: { alignSelf: 'center', paddingVertical: 8, marginTop: 2 },
  verTexto: { fontFamily: fontFamily.semiBold, fontSize: 13, textDecorationLine: 'underline' },
});
