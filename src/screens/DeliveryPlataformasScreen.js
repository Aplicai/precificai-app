import React, { useState, useCallback, useRef, useEffect } from 'react';
import { rowsOrThrow } from '../database/dbResult';
import { ScrollView, View, Text, StyleSheet, TouchableOpacity, Switch } from 'react-native';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { getDatabase } from '../database/database';
import Card from '../components/Card';
import InputField from '../components/InputField';
import InfoTooltip from '../components/InfoTooltip';
import Icon from '../components/Icon';
import { colors, spacing, fonts, fontFamily, borderRadius, compact } from '../utils/theme';
import { safeNum } from '../utils/calculations';
import { useCampoNumero } from '../components/CampoNumero';
import { mesmoNumeroCampo, formatarNumeroCampo } from '../utils/campoNumero';
import { TelaComTeclado, TOQUES_COM_TECLADO } from '../components/TecladoNoModal';
import useCampoVisivelComTeclado from '../hooks/useCampoVisivelComTeclado';
import usePlan from '../hooks/usePlan';
import UpgradeModal from '../components/UpgradeModal';
import ProPreviewBanner from '../components/ProPreviewBanner';
import { isPlanRejection, mensagemErroSalvar } from '../utils/planGate';
import {
  PLATAFORMAS_PADRAO, plataformaPadraoPorNome, taxasPadraoDaPlataforma,
  avisoDaPlataforma, comissaoPendente, TAXAS_REFERENCIA_NOTA, semQuebrarData,
} from '../utils/deliveryPlataformasPadrao';
import { extrairMaquininhaPercentual, custosPorUnidadeDaPlataforma } from '../utils/deliveryAdapter';

// Audit P0: SQL injection defense — whitelist permitted UPDATE fields
const PLAT_NUMERIC_FIELDS = Object.freeze([
  'taxa_plataforma', 'taxa_entrega', 'comissao_app', 'desconto_promocao', 'outros_perc', 'ativo',
  // 12/2026: cupom/entrega por pedido ÷ itens_por_pedido; mensalidade ÷ unidades_mes.
  'itens_por_pedido', 'mensalidade', 'unidades_mes',
]);

// Campos que aceitam "em branco" (null): comissão ainda não preenchida
// (Keeta, plataforma nova) e os opcionais de unidades.
const PLAT_NULLABLE_FIELDS = new Set(['taxa_plataforma', 'itens_por_pedido', 'unidades_mes']);
// Unidades: 1 ou mais.
const PLAT_UNIDADES_FIELDS = new Set(['itens_por_pedido', 'unidades_mes']);

// Field-specific validation: percent fields capped at [0, 100]
// APP-29: comissao_app agora é %; desconto_promocao agora é R$ (cupom recorrente)
// Sessão 28.27: outros_perc adicionado como % pra taxas embutidas
const PLAT_PERCENT_FIELDS = new Set(['taxa_plataforma', 'comissao_app', 'outros_perc']);

// Color cycling for platform avatars (same pattern as MateriasPrimasScreen)
const PLATFORM_COLORS = [
  colors.primary, colors.accent, colors.coral, colors.purple,
  colors.yellow, colors.success, colors.info, colors.red,
  colors.primaryLight, colors.accentLight, colors.coralLight, colors.purpleLight,
];

// Rodada 5: "Mais ajustes" abre sozinho quando a plataforma já tem algum
// desses valores salvos (outras taxas, cupom, entrega, unidades no pedido > 1, mensalidade).
function temAjustesSalvos(plat) {
  return safeNum(plat.outros_perc) > 0 || safeNum(plat.desconto_promocao) > 0
    || safeNum(plat.taxa_entrega) > 0 || safeNum(plat.itens_por_pedido) > 1
    || safeNum(plat.mensalidade) > 0 || safeNum(plat.unidades_mes) > 0;
}

function getPlatformColor(index) {
  return PLATFORM_COLORS[index % PLATFORM_COLORS.length];
}

// Known platform styles with distinctive icons and brand colors
const KNOWN_PLATFORMS = [
  { match: 'ifood',        icon: 'shopping-bag', color: '#EA1D2C' },
  { match: 'rappi',        icon: 'moped',        color: '#FF6B00' },
  { match: '99food',       icon: 'moped',        color: '#FFCC00' },
  { match: 'keeta',        icon: 'moped',        color: '#FFC400' },
  { match: 'whatsapp',     icon: 'shopping-bag', color: colors.primary },
  { match: 'venda direta', icon: 'shopping-bag', color: colors.primary },
];

function getPlatformStyle(name) {
  const normalized = (name || '').toLowerCase().trim();
  for (const p of KNOWN_PLATFORMS) {
    if (normalized.includes(p.match)) {
      return { icon: p.icon, color: p.color };
    }
  }
  return null;
}

// Mapa das colunas em deliveryAdapter.js (taxa_plataforma = comissão %,
// comissao_app = pagamento online %, desconto_promocao/taxa_entrega = R$ por
// PEDIDO, itens_por_pedido, mensalidade, unidades_mes).
// Taxas de referência (dez/2026): utils/deliveryPlataformasPadrao (também usada
// pelo DeliveryHub). A lista inicial só traz as marcadas como `semente`.
const DEFAULT_PLATFORMS = PLATAFORMAS_PADRAO;
const SEMENTES = PLATAFORMAS_PADRAO.filter((p) => p.semente);

// Auditoria pré-Play (12/2026): antes cada tecla convertia e gravava no banco —
// "3," virava 3 e a vírgula sumia ("3,2" → 32%; "5,50" → R$ 550). Agora o texto
// fica no campo enquanto a pessoa digita; grava 800 ms depois da última tecla
// ou ao sair do campo (o que vier primeiro), e só se o valor mudou.
const ATRASO_GRAVAR_MS = 800;

// Tour 13 (H26b): campo focado com o teclado aberto rola para a vista uma vez
// (ver useCampoVisivelComTeclado), sem a tela mudar de lugar no meio do toque.
const AoFocarCampoContext = React.createContext(null);

function CampoTaxa({ valor, percentual = false, tipo, vazio = 0, onSalvar, ...inputProps }) {
  // null = em branco (comissão pendente, unidades não informadas).
  const salvo = valor === null || valor === undefined || valor === '' ? null : safeNum(valor);
  const aoFocarCampo = React.useContext(AoFocarCampoContext);
  const salvoRef = useRef(salvo);
  salvoRef.current = salvo;
  const onSalvarRef = useRef(onSalvar);
  onSalvarRef.current = onSalvar;
  const timerRef = useRef(null);
  const pendenteRef = useRef(null);

  const gravar = useCallback((n) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    pendenteRef.current = null;
    if (n === null && salvoRef.current === null) return;
    if (n !== null && salvoRef.current !== null && mesmoNumeroCampo(n, salvoRef.current)) return;
    onSalvarRef.current(n);
  }, []);

  // Saiu da tela com gravação agendada: grava agora.
  useEffect(() => () => {
    if (timerRef.current && pendenteRef.current !== null) gravar(pendenteRef.current);
  }, [gravar]);

  const campo = useCampoNumero({
    valor: salvo,
    tipo: tipo || (percentual ? 'percentual' : 'dinheiro'),
    vazio,
    mostrarZero: false,
    onChange: (n) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      pendenteRef.current = n;
      timerRef.current = setTimeout(() => gravar(n), ATRASO_GRAVAR_MS);
    },
    onConfirmar: gravar,
  });

  return (
    <InputField
      {...inputProps}
      keyboardType="decimal-pad"
      value={campo.value}
      onChangeText={campo.onChangeText}
      onFocus={(e) => { campo.onFocus?.(e); aoFocarCampo?.(); }}
      onBlur={campo.onBlur}
    />
  );
}

export default function DeliveryPlataformasScreen() {
  const isFocused = useIsFocused();
  const scrollRef = useRef(null);
  const rolagemTeclado = useCampoVisivelComTeclado(scrollRef);
  const [plataformas, setPlataformas] = useState([]);
  const [expandedId, setExpandedId] = useState(null);
  // Rodada 5: bloco "Mais ajustes" por plataforma ({ [id]: aberto }); sem escolha, abre se já tem valor.
  const [maisAjustes, setMaisAjustes] = useState({});
  const [novaPlataforma, setNovaPlataforma] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(null);

  // Audit P0: error states + race-guard
  const [loadError, setLoadError] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const isLoadingRef = useRef(false);
  const saveErrorTimerRef = useRef(null);
  const maquininhaRef = useRef(0);
  // Planos: ver as plataformas é livre; salvar (adicionar, taxas, ativar) é Pro.
  const { hasFeature } = usePlan();
  const [upgradeModal, setUpgradeModal] = useState(null);
  function gateDelivery() {
    if (hasFeature('delivery')) return false;
    setUpgradeModal({
      requiredPlan: 'pro',
      title: 'Delivery é um recurso Pro',
      message: 'Ver as plataformas é grátis. Para salvar taxas e comissões, assine:',
      highlights: ['Módulo Delivery completo (iFood, Rappi, próprio)', 'Lista de compras, Relatórios, PDF e mais'],
    });
    return true;
  }

  function showSaveError(msg) {
    setSaveError(msg);
    if (saveErrorTimerRef.current) clearTimeout(saveErrorTimerRef.current);
    saveErrorTimerRef.current = setTimeout(() => setSaveError(null), 4000);
  }

  useFocusEffect(
    useCallback(() => {
      loadData();
      return () => setConfirmRemove(null);
    }, [])
  );

  // Taxa da maquininha do Financeiro (decimal): vira o "pagamento" do Site
  // Próprio / WhatsApp ao criar. Falha de leitura → 0 (a pessoa preenche).
  async function lerMaquininha(db) {
    try {
      const vars = await db.getAllAsync('SELECT descricao, percentual FROM despesas_variaveis');
      const m = extrairMaquininhaPercentual(Array.isArray(vars) ? vars : []);
      maquininhaRef.current = m;
      return m;
    } catch {
      return maquininhaRef.current;
    }
  }

  async function loadData() {
    if (isLoadingRef.current) return;
    isLoadingRef.current = true;
    setLoadError(null);
    try {
      const db = await getDatabase();
      // Tour 12: erro de leitura não é "sem plataformas" (semearia duplicadas).
      let plats = rowsOrThrow(await db.getAllAsync('SELECT * FROM delivery_config ORDER BY id'));
      const maq = await lerMaquininha(db);
      if (plats.length === 0) {
        try {
          for (const p of SEMENTES) {
            const t = taxasPadraoDaPlataforma(p.plataforma, { maquininhaPerc: maq });
            await db.runAsync(
              'INSERT INTO delivery_config (plataforma, taxa_plataforma, taxa_entrega, comissao_app, desconto_promocao, ativo) VALUES (?, ?, ?, ?, ?, ?)',
              [p.plataforma, t.taxa_plataforma, t.taxa_entrega, t.comissao_app, t.desconto_promocao, p.ativo]
            );
          }
        } catch (seedErr) {
          // Grátis: o servidor não deixa gravar plataformas (Delivery é Pro).
          // Ver é livre — mostra as plataformas padrão só na tela, sem salvar.
          if (!isPlanRejection(seedErr)) throw seedErr;
        }
        plats = rowsOrThrow(await db.getAllAsync('SELECT * FROM delivery_config ORDER BY id'));
        if (plats.length === 0) {
          plats = SEMENTES.map((p, i) => ({ ...p, ...taxasPadraoDaPlataforma(p.plataforma, { maquininhaPerc: maq }), id: -(i + 1) }));
        }
      }
      setPlataformas(plats);
    } catch (e) {
      console.error('[DeliveryPlataformasScreen.loadData]', e);
      setLoadError('Não foi possível carregar as plataformas. Tente novamente.');
    } finally {
      isLoadingRef.current = false;
    }
  }

  async function updatePlatform(id, field, value) {
    if (gateDelivery()) return;
    // Audit P0: SQL injection defense — only allow whitelisted fields
    if (!PLAT_NUMERIC_FIELDS.includes(field)) {
      console.error('[DeliveryPlataformasScreen.updatePlatform] campo não permitido:', field);
      return;
    }
    const emBranco = value === null || value === undefined || value === '';
    if (emBranco && !PLAT_NULLABLE_FIELDS.has(field)) value = 0;
    const numValue = emBranco && PLAT_NULLABLE_FIELDS.has(field) ? null : safeNum(value);
    if (numValue !== null && numValue < 0) {
      showSaveError('Valor não pode ser negativo.');
      return;
    }
    if (numValue !== null && PLAT_UNIDADES_FIELDS.has(field) && numValue < 1) {
      showSaveError('Use 1 ou mais unidades.');
      return;
    }
    if (PLAT_PERCENT_FIELDS.has(field) && numValue > 100) {
      showSaveError('Percentual não pode ultrapassar 100%.');
      return;
    }
    try {
      const db = await getDatabase();
      await db.runAsync(`UPDATE delivery_config SET ${field} = ? WHERE id = ?`, [numValue, id]);
      setPlataformas(prev => prev.map(p => (p.id === id ? { ...p, [field]: numValue } : p)));
    } catch (e) {
      console.error('[DeliveryPlataformasScreen.updatePlatform]', e);
      showSaveError(mensagemErroSalvar(e, 'Falha ao salvar alteração. Tente novamente.'));
    }
  }

  async function togglePlatform(id, currentValue) {
    await updatePlatform(id, 'ativo', currentValue ? 0 : 1);
  }

  // `nomeInformado`: os chips de plataforma conhecida passam o nome direto.
  // Antes faziam setNovaPlataforma + setTimeout(adicionarPlataforma), e a
  // função lia `novaPlataforma` do render antigo (vazio) → o chip não adicionava.
  async function adicionarPlataforma(nomeInformado) {
    const nome = (typeof nomeInformado === 'string' ? nomeInformado : novaPlataforma).trim();
    if (!nome) return;
    if (gateDelivery()) return;
    const exists = plataformas.some(p => (p.plataforma || '').trim().toLowerCase() === nome.toLowerCase());
    if (exists) {
      showSaveError('Já existe uma plataforma com esse nome.');
      return;
    }
    // D-08: se o nome bate com uma plataforma conhecida, traz os defaults (comissão + taxa pgto online)
    // Desconhecida (ou Keeta): comissão em branco — a pessoa digita a do contrato.
    const knownDefault = plataformaPadraoPorNome(nome);
    const defaults = taxasPadraoDaPlataforma(nome, { maquininhaPerc: maquininhaRef.current });
    try {
      const db = await getDatabase();
      await db.runAsync(
        'INSERT INTO delivery_config (plataforma, taxa_plataforma, taxa_entrega, comissao_app, desconto_promocao, ativo) VALUES (?, ?, ?, ?, ?, ?)',
        [nome, defaults.taxa_plataforma, defaults.taxa_entrega, defaults.comissao_app, defaults.desconto_promocao, 1]
      );
      setNovaPlataforma('');
      await loadData();
      // Sem comissão conhecida: já abre a plataforma para preencher.
      if (!knownDefault || comissaoPendente(defaults)) {
        const db2 = await getDatabase();
        const rows = await db2.getAllAsync('SELECT id FROM delivery_config WHERE plataforma = ?', [nome]);
        if (rows?.[0]?.id != null) setExpandedId(rows[0].id);
      }
    } catch (e) {
      console.error('[DeliveryPlataformasScreen.adicionarPlataforma]', e);
      showSaveError(mensagemErroSalvar(e, 'Falha ao adicionar plataforma. Tente novamente.'));
    }
  }

  function removerPlataforma(id, nome) {
    setConfirmRemove({
      id, nome,
      onConfirm: async () => {
        try {
          const db = await getDatabase();
          await db.runAsync('DELETE FROM delivery_config WHERE id = ?', [id]);
          if (expandedId === id) setExpandedId(null);
          setConfirmRemove(null);
          loadData();
        } catch (e) {
          console.error('[DeliveryPlataformasScreen.removerPlataforma]', e);
          setConfirmRemove(null);
          showSaveError('Falha ao remover plataforma. Tente novamente.');
        }
      },
    });
  }


  const ativas = plataformas.filter(p => p.ativo === 1).length;
  const inativas = plataformas.length - ativas;

  return (
    <AoFocarCampoContext.Provider value={rolagemTeclado.aoFocar}>
      <TelaComTeclado>
      <ScrollView ref={scrollRef} style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps={TOQUES_COM_TECLADO} onScroll={rolagemTeclado.onScroll} scrollEventThrottle={16}>
        <ProPreviewBanner
          feature="delivery"
          tela="Delivery"
          acao="salvar plataformas, taxas e comissões"
          style={{ marginHorizontal: 0, marginTop: 0, marginBottom: spacing.sm }}
        />
        {/* Audit P0: error banners */}
        {loadError && (
          <View
            style={styles.errorBanner}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
          >
            <Text style={styles.errorBannerText}>{loadError}</Text>
            <TouchableOpacity
              onPress={loadData}
              style={styles.errorRetryBtn}
              accessibilityRole="button"
              accessibilityLabel="Tentar carregar plataformas novamente"
            >
              <Text style={styles.errorRetryText}>Tentar novamente</Text>
            </TouchableOpacity>
          </View>
        )}
        {saveError && (
          <View
            style={styles.errorBanner}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
          >
            <Text style={styles.errorBannerText}>{saveError}</Text>
          </View>
        )}

        {/* Status bar */}
        <View style={styles.statusRow}>
          <View style={[styles.statusChip, { backgroundColor: colors.success + '15' }]}>
            <View style={[styles.statusDot, { backgroundColor: colors.success }]} />
            <Text style={[styles.statusText, { color: colors.success }]}>{ativas} ativa{ativas !== 1 ? 's' : ''}</Text>
          </View>
          {inativas > 0 && (
            <View style={[styles.statusChip, { backgroundColor: colors.disabled + '30' }]}>
              <View style={[styles.statusDot, { backgroundColor: colors.disabled }]} />
              <Text style={[styles.statusText, { color: colors.textSecondary }]}>{inativas} inativa{inativas !== 1 ? 's' : ''}</Text>
            </View>
          )}
        </View>

        <Card
          title="Plataformas"
          headerRight={
            <InfoTooltip
              title="Plataformas de delivery"
              text="Configure as taxas de cada plataforma. As ativas entram no cálculo dos preços."
              examples={[
                'Comissão: o que a plataforma fica de cada venda',
                'Cupom e entrega: valor do pedido, dividido pelas unidades',
                'Desative as plataformas que você não usa',
              ]}
            />
          }
        >
          <Text style={styles.notaReferencia}>{semQuebrarData(TAXAS_REFERENCIA_NOTA)}</Text>
          {plataformas.map((plat, index) => {
            const isExpanded = expandedId === plat.id;
            const isActive = plat.ativo === 1;
            const platformStyle = getPlatformStyle(plat.plataforma);
            const avatarColor = platformStyle ? platformStyle.color : getPlatformColor(index);
            const inicial = (plat.plataforma || '?').charAt(0).toUpperCase();

            return (
              <View key={plat.id} style={[styles.platformItem, !isActive && styles.platformInactive]}>
                <TouchableOpacity
                  style={styles.platformHeader}
                  onPress={() => setExpandedId(isExpanded ? null : plat.id)}
                  activeOpacity={0.7}
                >
                  <View style={styles.platformHeaderLeft}>
                    {/* Platform icon or colored initial avatar */}
                    <View style={[styles.avatar, { backgroundColor: avatarColor + '18' }]}>
                      {platformStyle ? (
                        // Rodada 5: só <Icon> (sem MaterialCommunityIcons); fundo tingido → sem duotone.
                        <Icon name={platformStyle.icon} size={18} color={avatarColor} duotone={false} />
                      ) : (
                        <Text style={[styles.avatarText, { color: avatarColor }]}>{inicial}</Text>
                      )}
                    </View>

                    <View style={styles.platformInfo}>
                      <View style={styles.platformNameRow}>
                        <Text style={[styles.platformName, !isActive && { color: colors.disabled }]} numberOfLines={1}>
                          {plat.plataforma}
                        </Text>
                        {comissaoPendente(plat) ? (
                          <View style={[styles.taxaBadge, styles.taxaBadgePendente]}>
                            <Text style={[styles.taxaBadgeText, { color: colors.error }]}>preencha a comissão</Text>
                          </View>
                        ) : safeNum(plat.taxa_plataforma) > 0 && (
                          <View style={[styles.taxaBadge, !isActive && { backgroundColor: colors.disabled }]}>
                            <Text style={styles.taxaBadgeText}>{formatarNumeroCampo(plat.taxa_plataforma, 'percentual')}%</Text>
                          </View>
                        )}
                      </View>
                      {/* Active/inactive status indicator */}
                      <View style={styles.statusIndicatorRow}>
                        <View style={[styles.statusIndicatorDot, { backgroundColor: isActive ? colors.success : colors.disabled }]} />
                        <Text style={[styles.statusIndicatorText, { color: isActive ? colors.success : colors.disabled }]}>
                          {isActive ? 'Ativa' : 'Inativa'}
                        </Text>
                      </View>
                    </View>

                    {/* Chevron icon */}
                    <Icon
                      name={isExpanded ? 'chevron-down' : 'chevron-right'}
                      size={14}
                      color={colors.disabled}
                      style={{ marginRight: spacing.sm }}
                    />
                  </View>
                  <Switch
                    value={isActive}
                    onValueChange={() => togglePlatform(plat.id, plat.ativo)}
                    trackColor={{ false: colors.disabled, true: colors.primaryLight }}
                    thumbColor={isActive ? colors.primary : '#f4f3f4'}
                    accessibilityRole="switch"
                    accessibilityLabel={`Ativar plataforma ${plat.plataforma}`}
                    accessibilityState={{ checked: isActive }}
                  />
                </TouchableOpacity>

                {isExpanded && (() => {
                  const aviso = avisoDaPlataforma(plat.plataforma);
                  const pendente = comissaoPendente(plat);
                  const porUn = custosPorUnidadeDaPlataforma(plat);
                  const maisAberto = maisAjustes[plat.id] ?? temAjustesSalvos(plat);
                  return (
                  <View style={styles.platformFields}>
                    {/* Auditoria 12/2026: taxas de referência + aviso da plataforma
                        (Rappi taxa zero, 99 cobra km, Keeta sem número oficial). */}
                    {aviso && <Text style={styles.avisoText}>{aviso}</Text>}
                    {pendente && (
                      <Text style={[styles.avisoText, { color: colors.error }]}>
                        Digite a comissão do seu contrato. Sem ela o app não calcula o preço aqui.
                      </Text>
                    )}
                    <View style={styles.subSectionHeader}>
                      <Text style={styles.subSectionTitle}>Taxas de cada venda</Text>
                      <InfoTooltip
                        title="Taxas de cada venda"
                        text="A comissão é o que a plataforma fica de cada venda. O pagamento online é a taxa do cartão ou Pix pago pelo app. Na venda pelo seu WhatsApp ou site, ponha aqui a taxa da sua maquininha, Pix ou link de pagamento."
                      />
                    </View>

                    <View style={styles.fieldRow}>
                      <CampoTaxa
                        label="Comissão (%)"
                        valor={plat.taxa_plataforma}
                        percentual
                        vazio={null}
                        onSalvar={(n) => updatePlatform(plat.id, 'taxa_plataforma', n)}
                        placeholder={pendente ? 'Obrigatório' : 'Ex: 23'}
                        error={pendente}
                        style={styles.fieldHalf}
                        accessibilityLabel={`Comissão da plataforma ${plat.plataforma} em porcentagem`}
                      />
                      <CampoTaxa
                        label="Pagamento online (%)"
                        valor={plat.comissao_app}
                        percentual
                        onSalvar={(n) => updatePlatform(plat.id, 'comissao_app', n)}
                        placeholder="Ex: 3,2"
                        style={styles.fieldHalf}
                        accessibilityLabel={`Taxa de pagamento online da plataforma ${plat.plataforma}`}
                      />
                    </View>
                    {/* Rodada 5: só comissão e pagamento online à vista; o resto fica em
                        "Mais ajustes" (fechado, abre sozinho se já tem valor salvo). */}
                    <TouchableOpacity
                      style={styles.maisAjustesBtn}
                      onPress={() => setMaisAjustes((m) => ({ ...m, [plat.id]: !maisAberto }))}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel={`Mais ajustes de ${plat.plataforma}: cupom, entrega e mensalidade`}
                      accessibilityState={{ expanded: maisAberto }}
                    >
                      <Text style={styles.maisAjustesText}>Mais ajustes (cupom, entrega, mensalidade)</Text>
                      <Icon name={maisAberto ? 'chevron-up' : 'chevron-down'} size={14} color={colors.primary} duotone={false} />
                    </TouchableOpacity>
                    {maisAberto && (
                    <View>
                    {/* Sessão 28.27: "Outros %" pra taxas embutidas que não se encaixam acima */}
                    <CampoTaxa
                      label="Outras taxas (%)"
                      valor={plat.outros_perc}
                      percentual
                      onSalvar={(n) => updatePlatform(plat.id, 'outros_perc', n)}
                      placeholder="Ex: 2 (propaganda, antecipação)"
                      accessibilityLabel={`Outras taxas embutidas da plataforma ${plat.plataforma}`}
                    />

                    <View style={[styles.subSectionHeader, { marginTop: spacing.xs }]}>
                      <Text style={styles.subSectionTitle}>Por pedido (opcional)</Text>
                      <InfoTooltip
                        title="Cupom e entrega"
                        text="Use só se você banca cupom ou entrega grátis sempre. O valor é do pedido inteiro: o app divide pelas unidades que vão num pedido."
                      />
                    </View>
                    <View style={styles.fieldRow}>
                      <CampoTaxa
                        label="Cupom (R$)"
                        valor={plat.desconto_promocao}
                        onSalvar={(n) => updatePlatform(plat.id, 'desconto_promocao', n)}
                        placeholder="Ex: 5,00"
                        style={styles.fieldHalf}
                        accessibilityLabel={`Cupom que você banca por pedido na plataforma ${plat.plataforma}, em reais`}
                      />
                      <CampoTaxa
                        label="Entrega (R$)"
                        valor={plat.taxa_entrega}
                        onSalvar={(n) => updatePlatform(plat.id, 'taxa_entrega', n)}
                        placeholder="Ex: 8,00"
                        style={styles.fieldHalf}
                        accessibilityLabel={`Entrega que você banca por pedido na plataforma ${plat.plataforma}, em reais`}
                      />
                    </View>
                    <CampoTaxa
                      label="Unidades num pedido, em média"
                      valor={plat.itens_por_pedido}
                      tipo="quantidade"
                      vazio={null}
                      onSalvar={(n) => updatePlatform(plat.id, 'itens_por_pedido', n)}
                      placeholder="1"
                      accessibilityLabel={`Unidades num pedido em média na plataforma ${plat.plataforma}`}
                    />
                    <Text style={styles.ajudaText}>
                      Marmita: 1. Docinhos: algo como 10.
                      {(porUn.cupomPedido > 0 || porUn.fretePedido > 0) && porUn.itensPorPedido > 1
                        ? ` Cada unidade carrega R$ ${formatarNumeroCampo(porUn.cupomR + porUn.freteR, 'dinheiro')} de cupom e entrega.`
                        : ''}
                    </Text>

                    <View style={[styles.subSectionHeader, { marginTop: spacing.xs }]}>
                      <Text style={styles.subSectionTitle}>Mensalidade (opcional)</Text>
                    </View>
                    <View style={styles.fieldRow}>
                      <CampoTaxa
                        label="Mensalidade (R$)"
                        valor={plat.mensalidade}
                        onSalvar={(n) => updatePlatform(plat.id, 'mensalidade', n)}
                        placeholder="Ex: 150,00"
                        style={styles.fieldHalf}
                        accessibilityLabel={`Mensalidade da plataforma ${plat.plataforma} em reais`}
                      />
                      <CampoTaxa
                        label="Unidades por mês nela"
                        valor={plat.unidades_mes}
                        tipo="quantidade"
                        vazio={null}
                        onSalvar={(n) => updatePlatform(plat.id, 'unidades_mes', n)}
                        placeholder="Ex: 600"
                        style={styles.fieldHalf}
                        accessibilityLabel={`Unidades vendidas por mês na plataforma ${plat.plataforma}`}
                      />
                    </View>
                    <Text style={[styles.ajudaText, porUn.mensalidadeSemUnidades && { color: colors.error }]}>
                      {porUn.mensalidadeSemUnidades
                        ? 'Ponha as unidades por mês: sem elas a mensalidade fica fora da conta.'
                        : porUn.mensalidadeR > 0
                          ? `Cada unidade carrega R$ ${formatarNumeroCampo(porUn.mensalidadeR, 'dinheiro')} de mensalidade.`
                          : 'A mensalidade é dividida pelas unidades vendidas no mês nessa plataforma.'}
                    </Text>
                    </View>
                    )}
                    <TouchableOpacity
                      style={styles.removeBtn}
                      onPress={() => removerPlataforma(plat.id, plat.plataforma)}
                      activeOpacity={0.6}
                      hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                      accessibilityRole="button"
                      accessibilityLabel={`Remover plataforma ${plat.plataforma}`}
                    >
                      <Icon name="trash-2" size={13} color={colors.disabled} />
                      <Text style={styles.removeBtnText}>Remover</Text>
                    </TouchableOpacity>
                  </View>
                  );
                })()}
              </View>
            );
          })}
        </Card>

        <Card title="Adicionar Plataforma">
          {/* D-08: chips com plataformas conhecidas (defaults pré-preenchidos ao tap) */}
          {(() => {
            const existentes = plataformas.map(p => (p.plataforma || '').toLowerCase());
            const disponiveis = DEFAULT_PLATFORMS.filter(d => !existentes.includes((d.plataforma || '').toLowerCase()));
            if (disponiveis.length === 0) return null;
            return (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing.sm }}>
                {disponiveis.map(p => (
                  <TouchableOpacity
                    key={p.plataforma}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: colors.primary + '40', backgroundColor: colors.primary + '0F' }}
                    onPress={() => adicionarPlataforma(p.plataforma)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={`Adicionar ${p.plataforma} com taxas pré-preenchidas`}
                  >
                    <Icon name="plus" size={11} color={colors.primary} />
                    <Text style={{ fontSize: fonts.tiny, color: colors.primary, fontFamily: fontFamily.semiBold }}>
                      {p.plataforma}
                    </Text>
                    <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                      {p.taxa_plataforma === null ? 'você digita' : p.taxa_plataforma > 0 ? `${formatarNumeroCampo(p.taxa_plataforma, 'percentual')}%` : 'sem comissão'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            );
          })()}
          <View style={styles.addRow}>
            <InputField
              style={{ flex: 1, marginRight: spacing.sm, marginBottom: 0 }}
              value={novaPlataforma}
              onChangeText={setNovaPlataforma}
              placeholder="Ou digite outra plataforma"
            />
            <TouchableOpacity
              style={styles.addBtn}
              onPress={adicionarPlataforma}
              accessibilityRole="button"
              accessibilityLabel="Adicionar plataforma"
            >
              <Icon name="plus" size={20} color={colors.textLight} />
            </TouchableOpacity>
          </View>
        </Card>
      </ScrollView>
      </TelaComTeclado>

      <ConfirmDeleteModal
        visible={!!confirmRemove}
        isFocused={isFocused}
        titulo="Remover Plataforma"
        nome={confirmRemove?.nome}
        onConfirm={confirmRemove?.onConfirm}
        onCancel={() => setConfirmRemove(null)}
        confirmLabel="Remover"
      />
      <UpgradeModal
        visible={!!upgradeModal}
        onClose={() => setUpgradeModal(null)}
        requiredPlan={upgradeModal?.requiredPlan}
        title={upgradeModal?.title}
        message={upgradeModal?.message}
        highlights={upgradeModal?.highlights || []}
      />
    </AoFocarCampoContext.Provider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: 100 },

  // Audit P0: error banners
  errorBanner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#fef2f2',
    borderLeftWidth: 3, borderLeftColor: '#dc2626',
    paddingVertical: spacing.xs, paddingHorizontal: spacing.sm,
    marginBottom: spacing.sm,
    borderRadius: 4,
  },
  errorBannerText: {
    flex: 1,
    color: '#991b1b',
    fontSize: fonts.small,
    fontFamily: fontFamily.medium,
    fontWeight: '500',
  },
  errorRetryBtn: {
    paddingHorizontal: spacing.sm, paddingVertical: 4,
    backgroundColor: '#dc2626', borderRadius: 4, marginLeft: spacing.xs,
  },
  errorRetryText: {
    color: '#fff', fontSize: fonts.tiny, fontWeight: '700',
    fontFamily: fontFamily.bold,
  },

  // APP-25/29: sub-section headers for "Custos sempre aplicados" vs "Promoções recorrentes"
  // Rodada 5: botão do bloco recolhido "Mais ajustes".
  maisAjustesBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingVertical: 6 },
  maisAjustesText: { flexShrink: 1, fontSize: 13, color: colors.primary, fontFamily: fontFamily.semiBold },
  subSectionHeader: {
    flexDirection: 'row', alignItems: 'center',
    marginBottom: spacing.sm,
    gap: 6,
  },
  subSectionTitle: {
    fontSize: fonts.tiny,
    color: colors.textSecondary,
    fontFamily: fontFamily.semiBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  // Status bar
  statusRow: { flexDirection: 'row', marginBottom: spacing.md },
  statusChip: {
    flexDirection: 'row', alignItems: 'center',
    borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4,
    marginRight: spacing.sm,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  statusText: {
    fontSize: fonts.tiny, fontWeight: '600',
    fontFamily: fontFamily.semiBold,
  },

  // Platform items
  platformItem: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  platformInactive: {
    opacity: 0.6,
  },
  platformHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm + 2,
    paddingLeft: spacing.sm + 2,
    paddingRight: spacing.sm,
    backgroundColor: colors.inputBg,
  },
  platformHeaderLeft: {
    flexDirection: 'row', alignItems: 'center', flex: 1,
  },

  // Avatar (matching MateriasPrimasScreen)
  avatar: {
    width: 36, height: 36, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center',
    marginRight: spacing.sm,
  },
  avatarText: {
    fontSize: 15, fontFamily: fontFamily.bold, fontWeight: '700',
  },

  // Platform info column
  platformInfo: {
    flex: 1, marginRight: spacing.xs,
  },
  platformNameRow: {
    flexDirection: 'row', alignItems: 'center',
  },
  platformName: {
    fontSize: fonts.regular, fontWeight: '600', color: colors.text,
    fontFamily: fontFamily.semiBold,
  },

  // Status indicator (below name)
  statusIndicatorRow: {
    flexDirection: 'row', alignItems: 'center', marginTop: 2,
  },
  statusIndicatorDot: {
    width: 6, height: 6, borderRadius: 3, marginRight: 4,
  },
  statusIndicatorText: {
    fontSize: 11, fontFamily: fontFamily.medium, fontWeight: '500',
  },

  // Auditoria 12/2026: avisos, ajuda e campos em dupla (tela mais baixa)
  notaReferencia: {
    fontSize: compact.small, color: colors.textSecondary, fontFamily: fontFamily.regular,
    marginBottom: spacing.sm,
  },
  avisoText: {
    fontSize: compact.small, lineHeight: 17, color: colors.textSecondary,
    fontFamily: fontFamily.regular, marginBottom: spacing.sm,
  },
  ajudaText: {
    fontSize: compact.small, lineHeight: 17, color: colors.textSecondary,
    fontFamily: fontFamily.regular, marginTop: -4, marginBottom: spacing.sm,
  },
  fieldRow: { flexDirection: 'row', gap: spacing.sm },
  fieldHalf: { flex: 1 },
  taxaBadgePendente: { backgroundColor: colors.error + '14' },

  // Taxa badge
  taxaBadge: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 1,
    marginLeft: spacing.xs,
    overflow: 'hidden',
  },
  taxaBadgeText: {
    fontSize: 10, color: colors.textLight, fontWeight: '700',
    fontFamily: fontFamily.bold,
  },

  // Expanded fields
  platformFields: {
    padding: spacing.sm + 2,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: '#FFFFFF',
  },

  // Remove button (trash icon + text, matching other screens)
  removeBtn: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    gap: 5,
  },
  removeBtnText: {
    color: colors.disabled, fontSize: fonts.small, fontWeight: '600',
    fontFamily: fontFamily.semiBold,
  },

  // Add platform
  addRow: { flexDirection: 'row', alignItems: 'flex-end' },
  addBtn: {
    backgroundColor: colors.primary, width: 40, height: 40, borderRadius: 20,
    justifyContent: 'center', alignItems: 'center',
  },
});
