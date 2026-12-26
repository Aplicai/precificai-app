/**
 * RelatorioInsumosScreen — Sessão 28.17
 *
 * Substitui a aba "Comparar Fornecedores" (que ficou complicada de manter,
 * exigindo cadastrar marcas e variações). Aqui o foco é VISÃO GERAL DE PREÇOS:
 *
 *   - Preço médio por categoria de insumo
 *   - Top 5 mais caros / mais baratos
 *   - Histórico de mudanças de preço (a partir de `historico_precos` quando existir)
 *
 * Pra quê: empreendedora quer ver "como meus custos estão evoluindo" sem
 * precisar pensar em marcas/fornecedores específicos.
 */
import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator, TouchableOpacity } from 'react-native';
import { aoVoltarAoApp } from '../utils/aoVoltarAoApp';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Icon from '../components/Icon';
import { getDatabase } from '../database/database';
import { colors, spacing, fonts, fontFamily, borderRadius, layout } from '../utils/theme';
import { formatCurrency, formatPercentBR } from '../utils/calculations';
import { isMarcaEstimada, formatInsumoNome } from '../utils/insumoDisplay';
import { resumoIngredientes } from '../utils/resumoIngredientes';
import { semPrecoDoDono, classificarIdadePrecos, statsPorCategoria, rankingCustoNosProdutos, variacoesDePreco } from '../utils/relatorios';
import usePlan from '../hooks/usePlan';
import UpgradeModal from '../components/UpgradeModal';
import ProPreviewBanner from '../components/ProPreviewBanner';
import EmptyState from '../components/EmptyState';
import PreciDica from '../components/preci/PreciDica';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import { falaIngredientes } from '../utils/preciRelatorios';
import BotoesRolagem, { useRolagemWeb } from '../components/web/BotoesRolagem';

const safe = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

// Sessão 28.41: SectionBlock — wrapper visual pra cada seção do relatório.
// Cada bloco vira um card distinto (fundo branco, bordas arredondadas, padding
// generoso) com header colorido. Resolve o problema de "tudo grudado" — agora
// há separação visual clara entre Precisa atenção / Tendências / Oportunidades /
// Análise / Histórico.
//
// UX 16/12/2026: `recolhivel` deixa o bloco fechado por padrão (detalhe a um
// toque); subtítulo só se couber numa linha curta.
function SectionBlock({ icon, color, title, subtitle, recolhivel = false, children }) {
  const [aberto, setAberto] = useState(!recolhivel);
  const header = (
    <View style={sectionBlockStyles.headerRow}>
      <Icon name={icon} size={18} color={color} />
      <View style={{ flex: 1 }}>
        <Text style={sectionBlockStyles.title}>{title}</Text>
        {subtitle ? <Text style={sectionBlockStyles.subtitle} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {recolhivel && (
        <Icon name={aberto ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
      )}
    </View>
  );
  return (
    <View style={sectionBlockStyles.card}>
      {recolhivel ? (
        <TouchableOpacity
          onPress={() => setAberto(a => !a)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityState={{ expanded: aberto }}
          accessibilityLabel={aberto ? `Recolher ${title}` : `Ver ${title}`}
        >
          {header}
        </TouchableOpacity>
      ) : header}
      {aberto && (
        <View style={sectionBlockStyles.body}>
          {children}
        </View>
      )}
    </View>
  );
}

// Sessão 28.40: prop `embedded` indica que estamos sendo renderizados dentro
// do RelatoriosHubScreen. Quando true: esconde header próprio (o hub já tem
// header global "Relatórios") e ajusta paddings.
export default function RelatorioInsumosScreen({ embedded = false } = {}) {
  const navigation = useNavigation();
  const { isDesktop } = useResponsiveLayout();
  // Tour v5 (278): setas de rolagem no web (nem todo mundo tem mouse com bolinha).
  const rolagem = useRolagemWeb();
  // Planos: o relatório é Pro, mas quem está no Grátis VÊ tudo com os próprios
  // dados. Só a ação — corrigir o ingrediente direto daqui — pede assinatura.
  const { hasFeature } = usePlan();
  const [upgradeModal, setUpgradeModal] = useState(null);
  function abrirInsumo(id) {
    if (!hasFeature('relatorio_insumos')) {
      setUpgradeModal({
        requiredPlan: 'pro',
        title: 'Relatório de ingredientes é um recurso Pro',
        message: 'Ver o relatório é grátis. Para corrigir os ingredientes direto daqui, assine:',
        highlights: ['Relatório de ingredientes completo', 'Delivery, Lista de compras, PDF e mais'],
      });
      return;
    }
    navigation.navigate('Insumos', { screen: 'MateriaPrimaForm', params: { id, returnTo: 'Relatorios', returnToParams: { aba: 'insumos' } } });
  }
  const [loading, setLoading] = useState(true);
  const [insumos, setInsumos] = useState([]);
  const [categoriaStats, setCategoriaStats] = useState([]);
  const [historico, setHistorico] = useState([]);
  const [usos, setUsos] = useState(null);

  // Sessão 28.42: dedup — guarda timestamp do último carregar() pra evitar
  // re-fetch redundante. Antes useFocusEffect + addListener('focus') +
  // visibilitychange disparavam carregar() 2-3x consecutivos no mesmo evento.
  const lastLoadRef = useRef(0);
  const loadingRef = useRef(false);
  const MIN_RELOAD_MS = 3000;

  // Walkthrough 09/09: "atualizei o preço do Milho verde e o relatório continuou
  // 'sem preço'". O dedupe de 3 s engolia o reload ao VOLTAR do formulário
  // (foco chega logo depois do último carregar). Foco = sempre recarrega;
  // o dedupe fica só pro visibilitychange.
  const carregarSafe = useCallback((force = false) => {
    const now = Date.now();
    if (loadingRef.current) return; // já tem um em andamento
    if (!force && now - lastLoadRef.current < MIN_RELOAD_MS) return; // muito recente
    lastLoadRef.current = now;
    carregar();
  }, []);

  useFocusEffect(useCallback(() => { carregarSafe(true); }, [carregarSafe]));

  // Sessão 28.27: SEGURANÇA EXTRA — useFocusEffect às vezes não dispara em tab
  // navigators no web. Adiciona listener explícito + recarrega quando aba
  // do navegador volta a ficar visível. Sessão 28.42: usa carregarSafe pra
  // dedup de chamadas concorrentes.
  useEffect(() => {
    const unsub = navigation.addListener('focus', () => { carregarSafe(true); });
    let onVis;
    if (typeof document !== 'undefined' && document.addEventListener) {
      onVis = () => { if (!document.hidden) carregarSafe(); };
      document.addEventListener('visibilitychange', onVis);
    }
    // App instalado: o mesmo recarregamento quando o app volta ao primeiro plano.
    const pararAoVoltar = aoVoltarAoApp(() => { carregarSafe(); });
    return () => {
      pararAoVoltar();
      unsub();
      if (onVis && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVis);
      }
    };
  }, [navigation, carregarSafe]);

  async function carregar() {
    loadingRef.current = true;
    setLoading(true);
    try {
      // Sessão 28.25 BUG FIX: Relatório de Insumos não refletia edição de preço.
      // O wrapper supabaseDb tem cache de 2s com invalidação por tabela, mas em
      // SQLite local + alguns paths o cache pode ainda devolver dados velhos.
      // Limpa explicitamente antes de carregar pra garantir leitura fresca.
      try {
        const { clearQueryCache } = await import('../database/supabaseDb');
        clearQueryCache?.();
      } catch {}
      const db = await getDatabase();
      const [mps, cats] = await Promise.all([
        db.getAllAsync('SELECT mp.*, c.nome as categoria_nome FROM materias_primas mp LEFT JOIN categorias_insumos c ON c.id = mp.categoria_id ORDER BY mp.nome'),
        db.getAllAsync('SELECT * FROM categorias_insumos ORDER BY nome'),
      ]);
      setInsumos(mps || []);

      // #9 / F09 (tour 11): quanto cada ingrediente pesa nos PRODUTOS (direto
      // e via receita base usada), pelas vendas quando houver.
      try {
        const lerTudo = (sql) => db.getAllAsync(sql).then((r) => (Array.isArray(r) ? r : [])).catch(() => []);
        const [produtos, produtoIngredientes, produtoPreparos, preparos, preparoIngredientes, vendas] = await Promise.all([
          lerTudo('SELECT * FROM produtos'),
          lerTudo('SELECT produto_id, materia_prima_id, quantidade_utilizada FROM produto_ingredientes'),
          lerTudo('SELECT * FROM produto_preparos'),
          lerTudo('SELECT id, custo_por_kg FROM preparos'),
          lerTudo('SELECT preparo_id, materia_prima_id, quantidade_utilizada FROM preparo_ingredientes'),
          lerTudo('SELECT produto_id, data, quantidade FROM vendas'),
        ]);
        setUsos({ produtos, produtoIngredientes, produtoPreparos, preparos, preparoIngredientes, vendas });
      } catch (e) {
        setUsos(null);
      }

      // Stats por categoria (sem itens do kit; categoria sem nenhum item com
      // preço não aparece, antes listava "0 insumos" com R$ 0,00).
      const statsArr = statsPorCategoria(mps || []);
      setCategoriaStats(statsArr);

      // Histórico (defensivo — tabela pode não existir)
      try {
        // historico_precos tem `data` (não `criado_em`). O wrapper ignorava o
        // ORDER BY COALESCE(...) e o LIMIT 100 cortava linhas em ordem
        // arbitrária: itens atualizados apareciam "sem histórico".
        const hist = await db.getAllAsync(`
          SELECT h.materia_prima_id, h.preco_por_kg, h.data, mp.nome, mp.marca, mp.unidade_medida
          FROM historico_precos h
          LEFT JOIN materias_primas mp ON mp.id = h.materia_prima_id
          ORDER BY h.data DESC
        `);
        setHistorico(hist || []);
      } catch (e) {
        // Tabela ausente ou esquema diferente — silencioso.
        setHistorico([]);
      }
    } catch (e) {
      console.error('[RelatorioInsumos.carregar]', e);
    } finally {
      setLoading(false);
      loadingRef.current = false;
    }
  }

  // Sessão 28.37: insights baseados em melhores práticas de relatórios de
  // gestão de insumos (CMV, variação de preços, alertas de cadastro
  // incompleto, idade do dado, concentração de custo). Inspirado em:
  // food cost management dashboards, Cayena, SEBRAE, Crunchtime AvT reports.
  const insights = useMemo(() => {
    const safe = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
    const now = Date.now();

    // Sessão 28.39: insumos com preço SÓ do kit (marca = __VALOR_ESTIMADO_KIT__)
    // são EXCLUÍDOS dos alertas de variação/desatualizado/top — não foi user
    // que cadastrou esse preço, então tratar como dado autêntico polui o relatório.
    const ehKitOnly = (i) => isMarcaEstimada(i?.marca);

    // "Sem o seu preço": mesmo conceito e nome do aviso da Home/Ingredientes
    // (valor pago zerado OU ainda o estimado do Kit). Separado em dois painéis.
    const semSeuPreco = insumos.filter(semPrecoDoDono);
    const semPreco = semSeuPreco.filter(i => !(safe(i.valor_pago) > 0));
    const aindaEstimadoKit = semSeuPreco.filter(i => safe(i.valor_pago) > 0 && ehKitOnly(i));
    // "ComPreco" = só items com preço REAL inserido pelo user
    const comPreco = insumos.filter(i => safe(i.preco_por_kg) > 0 && !ehKitOnly(i));

    // Idade do preço: desatualizado (>60 dias) separado de "sem data registrada".
    const { desatualizados, semHistorico } = classificarIdadePrecos(comPreco, historico, now, 60);

    // H13b: variação = preço ATUAL gravado × o último preço diferente do histórico.
    const variacoes = variacoesDePreco(insumos, historico, { ignorar: ehKitOnly });

    // #9: os que mais pesam no custo das receitas (não o maior R$/kg).
    const top5Caros = rankingCustoNosProdutos({ insumos, ...(usos || {}) }).slice(0, 5);
    const top5Baratos = [...comPreco]
      .sort((a, b) => safe(a.preco_por_kg) - safe(b.preco_por_kg))
      .slice(0, 5);

    // Concentração de custo: categoria que tem MAIOR preço médio
    const catMaisCara = [...categoriaStats].sort((a, b) => b.media - a.media)[0] || null;

    // Custo médio geral por kg
    const custoMedio = comPreco.length > 0
      ? comPreco.reduce((a, i) => a + safe(i.preco_por_kg), 0) / comPreco.length
      : 0;

    return {
      semSeuPrecoCount: semSeuPreco.length,
      semPrecoCount: semPreco.length,
      semPreco: semPreco.slice(0, 10),
      desatualizadosCount: desatualizados.length,
      desatualizados: desatualizados.slice(0, 10),
      semHistoricoCount: semHistorico.length,
      semHistorico: semHistorico.slice(0, 10),
      variacoes,
      variacoesCount: variacoes.length,
      top5Caros,
      top5Baratos,
      custoMedio,
      catMaisCara,
      totalCadastrados: insumos.length,
      comSeuPrecoCount: insumos.length - semSeuPreco.length,
      // 28.39: itens ainda com preço-do-kit (não foram revisados pelo user)
      kitOnlyCount: aindaEstimadoKit.length,
      kitOnly: aindaEstimadoKit.slice(0, 10),
    };
  }, [insumos, historico, categoriaStats, usos]);

  // Resumo do topo: soma das pendências da seção "Precisa de atenção".
  const pendencias = (insights.semPrecoCount || 0) + (insights.desatualizadosCount || 0)
    + (insights.semHistoricoCount || 0) + (insights.kitOnlyCount || 0);
  // Tour 13 (F07c): alta de mais de 10% também tira o "em dia" (verde).
  const resumo = resumoIngredientes({ pendencias, variacoes: insights.variacoes });
  // Tour v5 (print 242): a Precí no topo, pelo estado (alta de preço assusta,
  // pendência cobra, tudo em dia vira dica do fornecedor). Substitui a frase
  // verde/laranja e o texto cinza "Vale pesquisar outro fornecedor".
  const fala = falaIngredientes({
    variacoes: insights.variacoes,
    semPreco: insights.semPrecoCount,
    estimados: insights.kitOnlyCount,
    antigos: insights.desatualizadosCount,
    semData: insights.semHistoricoCount,
    maisPesa: insights.top5Caros[0] || null,
  });

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView ref={rolagem.ref} style={{ flex: 1 }} contentContainerStyle={styles.content} {...rolagem.props()}>
        <ProPreviewBanner
          feature="relatorio_insumos"
          tela="Relatório de ingredientes"
          acao="corrigir os ingredientes direto daqui"
          style={{ marginHorizontal: 0, marginTop: 0, marginBottom: spacing.sm }}
        />
        {/* Sessão 28.39/28.40: header polido — quando embedded no RelatoriosHub,
            mostra apenas subtitle + refresh (header principal está no hub). */}
        {!embedded && (
          <View style={styles.heroHeader}>
            <View style={styles.heroIcon}>
              <Icon name="bar-chart-2" size={22} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Relatório de ingredientes</Text>
            </View>
            <TouchableOpacity
              onPress={carregar}
              style={styles.refreshBtn}
              accessibilityLabel="Atualizar relatório"
            >
              <Icon name="refresh-cw" size={16} color={colors.primary} />
            </TouchableOpacity>
          </View>
        )}
        {insumos.length === 0 ? (
          <EmptyState
            icon="package"
            title="Sem ingredientes cadastrados"
            description="Cadastre os primeiros ingredientes para ver o relatório."
            comPreci="ingredientes"
            ctaLabel="Cadastrar ingredientes"
            onPress={() => navigation.navigate('Insumos', { screen: 'MateriasPrimas' })}
          />
        ) : (
          <>
            <View style={styles.preciRow}>
              <PreciDica
                texto={fala.texto}
                reacao={fala.reacao}
                tamanho={isDesktop ? 64 : 56}
                style={styles.preci}
              />
              {embedded && (
                <TouchableOpacity
                  onPress={carregar}
                  style={styles.refreshBtn}
                  accessibilityRole="button"
                  accessibilityLabel={`Atualizar relatório (${resumo.texto})`}
                >
                  <Icon name="refresh-cw" size={16} color={colors.primary} duotone={false} />
                </TouchableOpacity>
              )}
            </View>
            {/* Rodada 6 (H26): 3 mini-caixas coloridas claras na mesma linha
                (rótulo em cima, número embaixo) e, logo abaixo, a lista dos
                ingredientes que mais impactam no custo. */}
            <View style={sectionBlockStyles.card}>
              <View style={styles.miniRow}>
                <View style={[styles.miniBox, { backgroundColor: colors.success + '14' }]}>
                  {/* Passada final web 1.0.1 (print 051): "Cadastrados" cortava no celular. */}
                  <Text style={styles.miniLabel} numberOfLines={1}>No total</Text>
                  <Text style={styles.miniValue}>{insights.totalCadastrados}</Text>
                </View>
                <View style={[styles.miniBox, { backgroundColor: colors.yellow + '1F' }]}>
                  <Text style={styles.miniLabel} numberOfLines={1}>Sem preço</Text>
                  <Text style={[styles.miniValue, insights.semSeuPrecoCount > 0 && { color: colors.error }]}>{insights.semSeuPrecoCount}</Text>
                </View>
                <View style={[styles.miniBox, { backgroundColor: colors.coral + '1A' }]}>
                  <Text style={styles.miniLabel} numberOfLines={1}>Preço antigo</Text>
                  <Text style={[styles.miniValue, insights.desatualizadosCount > 0 && { color: colors.warning }]}>{insights.desatualizadosCount}</Text>
                </View>
              </View>

              {insights.top5Caros.length > 0 && (
                <>
                  <Text style={styles.listTitle}>Os que mais pesam no custo</Text>
                  {insights.top5Caros.map((i, idx) => (
                    <TouchableOpacity
                      key={i.id || idx}
                      style={[styles.listRow, idx === insights.top5Caros.length - 1 && { borderBottomWidth: 0 }]}
                      onPress={() => abrirInsumo(i.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`${i.nome}, ${formatPercentBR(i.parte * 100, 0)} do custo. Abrir para editar`}
                    >
                      <Text style={styles.rankNum}>{idx + 1}</Text>
                      <Text style={styles.listRowNome} numberOfLines={1}>{i.nome}</Text>
                      <Text style={[styles.listRowValor, { color: colors.text }]}>
                        {formatPercentBR(i.parte * 100, 0)} do custo
                      </Text>
                      <Icon name="chevron-right" size={14} color={colors.textSecondary} />
                    </TouchableOpacity>
                  ))}
                </>
              )}
            </View>

            {/* ─────────── PRECISA ATENÇÃO ─────────── */}
            {(insights.semPrecoCount > 0 || insights.desatualizadosCount > 0 || insights.semHistoricoCount > 0 || insights.kitOnlyCount > 0) && (
              <SectionBlock
                icon="zap"
                color={colors.error}
                title="Precisa de atenção"
              >
                {insights.kitOnlyCount > 0 && (
                  <View style={styles.alertPanel}>
                    <View style={styles.alertPanelHead}>
                      <Icon name="info" size={16} color={colors.warning} />
                      <Text style={[styles.alertPanelTitle, { color: colors.warning }]}>
                        Preço estimado, troque pelo seu ({insights.kitOnlyCount})
                      </Text>
                    </View>
                    <Text style={styles.alertPanelDesc}>Coloque o preço que você paga de verdade.</Text>
                    {insights.kitOnly.map((i, idx) => (
                      <TouchableOpacity
                        key={i.id || idx}
                        style={styles.listRow}
                        onPress={() => abrirInsumo(i.id)}
                      >
                        <Text style={styles.listRowNome} numberOfLines={1}>{i.nome}</Text>
                        <Text style={styles.listRowValor}>{formatCurrency(i.preco_por_kg)}/kg</Text>
                        <Icon name="chevron-right" size={14} color={colors.textSecondary} />
                      </TouchableOpacity>
                    ))}
                    {insights.kitOnlyCount > insights.kitOnly.length && (
                      <Text style={styles.listMore}>+ {insights.kitOnlyCount - insights.kitOnly.length} outros</Text>
                    )}
                  </View>
                )}

                {insights.semPrecoCount > 0 && (
                  <View style={styles.alertPanel}>
                    <View style={styles.alertPanelHead}>
                      <Icon name="alert-triangle" size={16} color={colors.error} />
                      <Text style={[styles.alertPanelTitle, { color: colors.error }]}>
                        Sem o seu preço ({insights.semPrecoCount})
                      </Text>
                    </View>
                    <Text style={styles.alertPanelDesc}>Ficam fora da conta dos seus produtos.</Text>
                    {insights.semPreco.map((i, idx) => (
                      <TouchableOpacity
                        key={i.id || idx}
                        style={styles.listRow}
                        onPress={() => abrirInsumo(i.id)}
                      >
                        <Text style={styles.listRowNome} numberOfLines={1}>{i.nome}</Text>
                        <Icon name="chevron-right" size={14} color={colors.textSecondary} />
                      </TouchableOpacity>
                    ))}
                    {insights.semPrecoCount > insights.semPreco.length && (
                      <Text style={styles.listMore}>+ {insights.semPrecoCount - insights.semPreco.length} outros</Text>
                    )}
                  </View>
                )}

                {insights.desatualizadosCount > 0 && (
                  <View style={styles.alertPanel}>
                    <View style={styles.alertPanelHead}>
                      <Icon name="clock" size={16} color={colors.warning} />
                      <Text style={[styles.alertPanelTitle, { color: colors.warning }]}>
                        Preço antigo, mais de 60 dias ({insights.desatualizadosCount})
                      </Text>
                    </View>
                    <Text style={styles.alertPanelDesc}>Confira se o preço mudou.</Text>
                    {insights.desatualizados.map((i, idx) => (
                      <TouchableOpacity
                        key={i.id || idx}
                        style={styles.listRow}
                        onPress={() => abrirInsumo(i.id)}
                      >
                        <Text style={styles.listRowNome} numberOfLines={1}>{i.nome}</Text>
                        <Text style={styles.listRowValor}>{`há ${Math.round(i.idadeDias)}d`}</Text>
                        <Icon name="chevron-right" size={14} color={colors.textSecondary} />
                      </TouchableOpacity>
                    ))}
                    {insights.desatualizadosCount > insights.desatualizados.length && (
                      <Text style={styles.listMore}>+ {insights.desatualizadosCount - insights.desatualizados.length} outros</Text>
                    )}
                  </View>
                )}

                {insights.semHistoricoCount > 0 && (
                  <View style={styles.alertPanel}>
                    <View style={styles.alertPanelHead}>
                      <Icon name="help-circle" size={16} color={colors.info} />
                      <Text style={[styles.alertPanelTitle, { color: colors.info }]}>
                        Sem data de atualização ({insights.semHistoricoCount})
                      </Text>
                    </View>
                    <Text style={styles.alertPanelDesc}>Não sabemos quando o preço foi atualizado.</Text>
                    {insights.semHistorico.map((i, idx) => (
                      <TouchableOpacity
                        key={i.id || idx}
                        style={styles.listRow}
                        onPress={() => abrirInsumo(i.id)}
                      >
                        <Text style={styles.listRowNome} numberOfLines={1}>{i.nome}</Text>
                        <Icon name="chevron-right" size={14} color={colors.textSecondary} />
                      </TouchableOpacity>
                    ))}
                    {insights.semHistoricoCount > insights.semHistorico.length && (
                      <Text style={styles.listMore}>+ {insights.semHistoricoCount - insights.semHistorico.length} outros</Text>
                    )}
                  </View>
                )}
              </SectionBlock>
            )}

            {/* ─────────── ÚLTIMAS MUDANÇAS DE PREÇO ─────────── */}
            {insights.variacoesCount > 0 && (
              <SectionBlock
                icon="trending-up"
                color={colors.info}
                title="Preços que mudaram"
                subtitle="Mudou 5% ou mais na última compra"
                recolhivel
              >
                {insights.variacoes.slice(0, 8).map((v, i) => {
                  const subiu = v.delta > 0;
                  const tintColor = subiu ? colors.error : colors.success;
                  return (
                    <TouchableOpacity
                      key={i}
                      style={styles.listRow}
                      onPress={() => abrirInsumo(v.materia_prima_id)}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.listRowNome} numberOfLines={1}>{v.nome}</Text>
                        <Text style={styles.listRowSub}>
                          {formatCurrency(v.anterior)} → {formatCurrency(v.atual)}
                        </Text>
                      </View>
                      <View style={[styles.deltaBadge, { backgroundColor: tintColor + '15' }]}>
                        <Icon name={subiu ? 'trending-up' : 'trending-down'} size={12} color={tintColor} />
                        <Text style={[styles.deltaBadgeText, { color: tintColor }]}>
                          {subiu ? '+' : ''}{formatPercentBR(v.delta * 100, 1)}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </SectionBlock>
            )}

            {/* ─────────── ANÁLISE POR CATEGORIA ─────────── */}
            {categoriaStats.filter(c => c.nome !== 'Sem categoria').length > 0 && (
              <SectionBlock
                icon="pie-chart"
                color={colors.primary}
                title="Preços por categoria"
                recolhivel
              >
                {categoriaStats.map((cat, i) => (
                  <View key={i} style={styles.catRow}>
                    <View style={styles.catRowHead}>
                      <Text style={styles.catRowNome}>{cat.nome}</Text>
                      <Text style={styles.catRowCount}>{cat.count} ingrediente{cat.count !== 1 ? 's' : ''}</Text>
                    </View>
                    <View style={styles.catRowStats}>
                      <View style={styles.catRowStat}>
                        <Text style={styles.catRowStatLabel}>Média</Text>
                        <Text style={styles.catRowStatValue}>{formatCurrency(cat.media)}</Text>
                      </View>
                      <View style={styles.catRowStat}>
                        <Text style={styles.catRowStatLabel}>Mínimo</Text>
                        <Text style={[styles.catRowStatValue, { color: colors.success }]}>{formatCurrency(cat.min)}</Text>
                      </View>
                      <View style={styles.catRowStat}>
                        <Text style={styles.catRowStatLabel}>Máximo</Text>
                        <Text style={[styles.catRowStatValue, { color: colors.error }]}>{formatCurrency(cat.max)}</Text>
                      </View>
                    </View>
                  </View>
                ))}
              </SectionBlock>
            )}

            {/* Sessão 28.47 — bloco "Histórico (Últimas mudanças de preço)"
                removido. A informação agora vive no bloco "Últimas mudanças
                de preço" (antes "Tendências de preço") logo acima. */}
          </>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
      <BotoesRolagem rolagem={rolagem} />
      <UpgradeModal
        visible={!!upgradeModal}
        onClose={() => setUpgradeModal(null)}
        requiredPlan={upgradeModal?.requiredPlan}
        title={upgradeModal?.title}
        message={upgradeModal?.message}
        highlights={upgradeModal?.highlights || []}
      />
    </View>
  );
}

// Sessão 28.41: SectionBlock styles — cada bloco vira um card com header,
// divider sutil e corpo com padding generoso. Resolve o "tudo grudado".
const sectionBlockStyles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    marginBottom: 10,
    padding: 12,
    // Sombra discreta — separa visualmente do background sem competir
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
    borderWidth: 1,
    borderColor: colors.border + '80',
  },
  headerRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  title: {
    fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.text,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 13, color: colors.textSecondary, marginTop: 2,
    lineHeight: 18,
  },
  body: { marginTop: spacing.sm },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.screenX, paddingVertical: spacing.md, maxWidth: 960, alignSelf: 'center', width: '100%' },
  header: { marginBottom: spacing.md },
  title: { fontSize: fonts.title, fontFamily: fontFamily.semiBold, color: colors.text, marginBottom: 4 },
  resumo: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderRadius: borderRadius.md,
    padding: spacing.md, marginBottom: spacing.md,
  },
  resumoTexto: { flex: 1, fontSize: 14, fontFamily: fontFamily.semiBold, fontWeight: '600' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10, minHeight: 32 },
  // Tour v5: a Precí no topo, balão até 720 de largura (PreciDica) e o botão de atualizar ao lado.
  preciRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing.sm },
  preci: { flex: 1, marginVertical: 0 },
  miniRow: { flexDirection: 'row', gap: 8 },
  miniBox: { flex: 1, minWidth: 0, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 10 },
  miniLabel: { fontSize: 12, lineHeight: 16, fontFamily: fontFamily.regular, color: colors.textSecondary },
  miniValue: { fontSize: 18, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text, marginTop: 4 },
  listTitle: { fontSize: 15, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text, marginTop: 14, marginBottom: 2 },
  rankNum: { width: 18, fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.textSecondary, textAlign: 'center' },
  subtitle: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  empty: { alignItems: 'center', padding: spacing.lg, backgroundColor: colors.surface, borderRadius: borderRadius.md },
  emptyTitle: { fontSize: fonts.regular, fontFamily: fontFamily.bold, color: colors.text, marginTop: 8 },
  emptyDesc: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', marginTop: 4 },
  btnPrimary: {
    backgroundColor: colors.primary, paddingVertical: 12, paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md, marginTop: spacing.md,
  },
  btnPrimaryText: { color: '#fff', fontFamily: fontFamily.bold, fontSize: fonts.regular },

  // Sessão 28.39: hero + refresh
  heroHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: colors.surface,
    padding: spacing.md, borderRadius: borderRadius.md,
    marginBottom: spacing.md, borderLeftWidth: 4, borderLeftColor: colors.primary,
  },
  heroIcon: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.primary + '15',
    alignItems: 'center', justifyContent: 'center',
  },
  refreshBtn: {
    width: 32, height: 32, borderRadius: 16,
    borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
  },

  // Sessão 28.41: KPI grid 3x2 dentro do SectionBlock "Panorama"
  kpiGrid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm,
  },
  kpiTile: {
    // 3 colunas em linhas: width = (100% - 2*gap) / 3 ≈ 32%; flexBasis garante quebra
    flexGrow: 1, flexShrink: 1, flexBasis: '30%', minWidth: 72,
    // UX 16/12/2026: número solto, sem caixa dentro da caixa; a cor do valor já sinaliza.
    paddingVertical: spacing.sm,
    alignItems: 'flex-start',
  },
  kpiTileError: {},
  kpiTileWarn:  {},
  kpiTileInfo:  {},
  kpiTileLabel: { fontSize: 13, color: colors.textSecondary, marginBottom: 6, fontFamily: fontFamily.medium },
  kpiTileValue: { fontSize: fonts.title, fontFamily: fontFamily.semiBold, color: colors.text, fontWeight: '600', lineHeight: 28 },
  kpiTileSub:   { fontSize: 13, color: colors.textSecondary, marginTop: 4 },

  // Sessão 28.41: alertPanel — sub-bloco dentro de "Precisa atenção"
  // UX 16/12/2026: sem fundo/borda própria (era caixa dentro da caixa).
  alertPanel: {
    marginBottom: spacing.md,
  },
  alertPanelHead: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4,
  },
  alertPanelTitle: {
    fontSize: fonts.regular, fontFamily: fontFamily.semiBold, fontWeight: '600',
  },
  alertPanelDesc: {
    fontSize: 13, color: colors.textSecondary,
    marginBottom: 4, lineHeight: 18,
  },

  // Sessão 28.41: listRow — usado em variações, top, kit-only, sem-preço, desatualizados.
  // borderBottom ao invés de borderTop: o divider do SectionBlock já separa do header,
  // então o primeiro item flui limpo. Cada linha vira uma "row" tipo tabela.
  listRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    minHeight: 44, paddingVertical: 6, paddingHorizontal: 2,
    borderBottomWidth: 1, borderBottomColor: colors.border + '80',
  },
  listRowNome: { flex: 1, fontSize: 14, fontFamily: fontFamily.regular, color: colors.text },
  listRowSub:  { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  listRowValor: { fontSize: 13, color: colors.textSecondary, fontFamily: fontFamily.medium },
  listMore: {
    fontSize: 13, color: colors.textSecondary, fontStyle: 'italic',
    marginTop: 8, textAlign: 'center',
  },
  deltaBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12,
  },
  deltaBadgeText: { fontSize: 13, fontFamily: fontFamily.bold, fontWeight: '700' },
  rankBadge: {
    width: 26, height: 26, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center',
  },
  rankBadgeText: { fontSize: 13, fontFamily: fontFamily.bold, fontWeight: '700' },

  // Sessão 28.41: catRow — cards mais slim dentro do SectionBlock
  catRow: {
    paddingVertical: spacing.sm + 4,
    borderBottomWidth: 1, borderBottomColor: colors.border + '80',
  },
  catRowHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  catRowNome: { fontSize: fonts.regular, fontFamily: fontFamily.semiBold, color: colors.text },
  catRowCount: { fontSize: 13, color: colors.textSecondary },
  catRowStats: { flexDirection: 'row', gap: spacing.sm },
  catRowStat: { flex: 1 },
  catRowStatLabel: { fontSize: 13, color: colors.textSecondary, marginBottom: 2, textTransform: 'uppercase', letterSpacing: 0.4 },
  catRowStatValue: { fontSize: fonts.regular, fontFamily: fontFamily.semiBold, color: colors.text },

  // Histórico
  histRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border + '80',
  },
  histNome: { fontSize: 13, fontFamily: fontFamily.medium, color: colors.text },
  histData: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  histPreco: { fontSize: fonts.regular, fontFamily: fontFamily.bold, color: colors.primary },
  histEmpty: {
    alignItems: 'center', padding: spacing.md,
    backgroundColor: colors.background, borderRadius: 8,
  },
  histEmptyText: {
    fontSize: 13, color: colors.textSecondary,
    textAlign: 'center', marginTop: 6, lineHeight: 18,
  },
});
