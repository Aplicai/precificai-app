import React, { useState } from 'react';
import Constants from 'expo-constants';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Alert, Platform, Switch, Modal, Pressable } from 'react-native';
import Icon from '../components/Icon';
import { getDatabase } from '../database/database';
import { colors, spacing, fonts, fontFamily, borderRadius, layout } from '../utils/theme';
import useListDensity from '../hooks/useListDensity';
import usePlan from '../hooks/usePlan';
import { PLANS, PLAN_LABELS } from '../config/plans';
// Sistema de feature flags por email (whitelist) — features beta/sistema.
import useFeatureFlags from '../hooks/useFeatureFlags';
import usePersistedState from '../hooks/usePersistedState';
// D-02: botão sair da conta no mobile
import { useAuth } from '../contexts/AuthContext';
// Sessão 28.63: botão de instalar PWA (reentrada manual depois de desinstalar).
import InstallAppButton from '../components/InstallAppButton';
import appJson from '../../app.json';

// Versão dinâmica via expoConfig (em vez de hardcoded — evita desync após release).
const APP_VERSION = Constants?.expoConfig?.version || Constants?.manifest?.version || appJson?.expo?.version || '';

// Sessão 28.48: removido mapBackupError (helper só do JSON backup, agora extinto).

// UX 16/12/2026: lista estilo "Ajustes do iPhone" (uma caixa, linhas com
// divisória). `desc` só quando o nome não basta, numa linha curta.
const OPCOES = [
  { key: 'perfil', icon: 'user', label: 'Perfil do negócio', desc: 'Nome, segmento e telefone', screen: 'Perfil', color: colors.primary },
  { key: 'conta', icon: 'lock', label: 'Conta e segurança', desc: 'Senha, plano e excluir conta', screen: 'ContaSeguranca', color: colors.primary },
  // Rodada 4 (B89): "Kit de início" saiu; o onboarding novo já monta o primeiro produto.
  { key: 'sobre', icon: 'info', label: 'Sobre o app', screen: 'Sobre', color: colors.primary },
  { key: 'termos', icon: 'file-text', label: 'Termos de uso', screen: 'Termos', color: colors.primary },
  { key: 'privacidade', icon: 'shield', label: 'Privacidade', screen: 'Privacidade', color: colors.primary },
];

// Sessão 28.48: removido BACKUP_TABLES (era usado só pelo backup JSON, agora removido).

/**
 * Linha de toggle de feature flag — usado na seção "Recursos avançados".
 * Mantém visual coerente com as demais linhas (icon box + label/desc + control à direita).
 */
function FlagToggleRow({ icon, label, desc, value, onChange }) {
  // Sessão 28.16: BUG FIX — antes a TouchableOpacity envolvendo o row chamava onChange(!value)
  // junto com o Switch.onValueChange — no mobile o tap no switch dispara AMBOS, gerando
  // duplo-toggle (volta pro estado anterior). Agora a row é só layout (View), e o
  // toggle acontece SÓ pelo Switch (e pelo body Touchable que faz tap-na-label).
  return (
    <View style={styles.flagRow} accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: !!value }}>
      <View style={[styles.flagIconBox, { backgroundColor: (value ? colors.primary : colors.textSecondary) + '12' }]}>
        <Icon name={icon} size={18} color={value ? colors.primary : colors.textSecondary} duotone={false} />
      </View>
      <TouchableOpacity
        style={styles.rowBody}
        activeOpacity={0.7}
        onPress={() => onChange(!value)}
        accessibilityRole="button"
        accessibilityLabel={`Alternar ${label}`}
      >
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowDesc}>{desc}</Text>
      </TouchableOpacity>
      <Switch
        value={!!value}
        onValueChange={onChange}
        trackColor={{ false: colors.border, true: colors.primary }}
        thumbColor={Platform.OS === 'android' ? (value ? colors.primary : '#f4f3f4') : undefined}
        ios_backgroundColor={colors.border}
      />
    </View>
  );
}

export default function ConfiguracoesScreen({ navigation }) {
  const { density, setDensity } = useListDensity();
  // D-02: signOut function pra botão sair da conta
  const { signOut, user } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  // Tour 6 (I01): a confirmação era o diálogo nativo do Android (Roboto,
  // CANCELAR/SAIR em caixa alta). Agora é a janela do próprio app.
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  function handleLogout() {
    if (signingOut) return;
    setConfirmarSaida(true);
  }
  async function sairDeVez() {
    setConfirmarSaida(false);
    if (signingOut) return;
    setSigningOut(true);
    try { await signOut(); } catch (e) {
      console.error('[ConfiguracoesScreen.handleLogout]', e);
      setSigningOut(false);
    }
  }
  // Planos — os toggles de Delivery / Análise avançada / Combos foram removidos
  // daqui (a seção "Recursos avançados" saiu); essas flags agora são forçadas
  // ON em useFeatureFlag e o gating passou a ser por plano (cadeado 🔒).
  // Planos (Fase 0) — seletor DEV pra testar os gates/limites sem Asaas.
  const { plano, setPlan } = usePlan();

  // Feature flags SISTEMA (whitelist por email) — controla visibilidade de
  // features beta. O toggle local (AsyncStorage) só aparece para quem tem o
  // flag; só quem ativa o toggle vê o item de menu em "Mais".
  const featureFlags = useFeatureFlags();
  const [dreActive, setDreActive] = usePersistedState('feature_dre_fluxo_caixa_active', false);

  // Sessão 28.48: removidas funções pedirConfirmacaoExport, exportBackup,
  // mapBackupError, BACKUP_TABLES, isMountedRef e estado `exporting`.
  // Eram do backup JSON que o user pediu pra remover. Mantém só o CSV inline
  // mais abaixo na seção "Exportar Dados".

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Sessão 28.63: botão manual de instalar/reinstalar PWA.
          Só renderiza no web; em iOS/Android nativo o próprio componente
          retorna null (já existe app nativo). Posicionado no topo porque
          esse é justamente o problema que o user reportou — não achava
          como reinstalar depois de desinstalar. */}
      {Platform.OS === 'web' && <InstallAppButton />}

      {/* Planos (Fase 0) — seletor DEV de plano. SOMENTE em dev local (__DEV__).
          SEC F-3: removidos os ramos `featureFlags.dreFluxoCaixa` e
          `localStorage['__devplan']` — eram backdoor no app publicado (qualquer
          usuário ativava e mexia no plano). Em produção este bloco NUNCA renderiza. */}
      {(typeof __DEV__ !== 'undefined' && __DEV__) && (
        <View style={{ backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#F59E0B', borderRadius: 12, padding: 14, marginBottom: 16 }}>
          <Text style={{ fontSize: 14, fontFamily: fontFamily.bold, color: '#92400E', marginBottom: 2 }}>Teste de planos (DEV)</Text>
          <Text style={{ fontSize: 12, color: '#92400E', marginBottom: 10 }}>
            Alterne o plano localmente pra testar cadeados e limites. Será removido na produção.
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {PLANS.map((p) => {
              const active = plano === p;
              return (
                <TouchableOpacity
                  key={p}
                  onPress={() => setPlan(p)}
                  activeOpacity={0.7}
                  style={{ flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center', borderWidth: 1.5, borderColor: active ? colors.primary : colors.border, backgroundColor: active ? colors.primary : colors.surface }}
                >
                  <Text style={{ fontSize: 13, fontFamily: fontFamily.semiBold, color: active ? '#fff' : colors.text }}>{PLAN_LABELS[p]}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      <View style={styles.groupBox}>
      {OPCOES.map((op, idx) => (
        <TouchableOpacity
          key={op.key}
          style={[styles.row, idx > 0 && styles.rowDivider]}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={() => {
            if (op.screen) {
              navigation.navigate(op.screen);
            } else {
              Alert.alert(op.label, 'Em breve!');
            }
          }}
        >
          <Icon name={op.icon} size={20} color={op.color || colors.primary} style={styles.rowIcon} />
          <View style={styles.rowBody}>
            <Text style={styles.rowLabel}>{op.label}</Text>
            {op.desc ? <Text style={styles.rowDesc} numberOfLines={1}>{op.desc}</Text> : null}
          </View>
          <Icon name="chevron-right" size={18} color={colors.textSecondary} />
        </TouchableOpacity>
      ))}
      </View>

      {/* Aparência: densidade das listas
          Sessão 28.6 — toggle reformulado: compact agora é o padrão mobile real.
          Sub-labels deixam claro qual é o default por plataforma; helper text
          abaixo explica o impacto visual da escolha. Preview row mostra ao vivo
          a diferença de tamanho. Default por plataforma vale só na 1ª execução
          (depois respeita preferência persistida em AsyncStorage — ver useListDensity). */}
      <View style={styles.aparenciaSection}>
        <View style={styles.backupHeader}>
          <View style={[styles.iconBox, { backgroundColor: colors.primary + '0F' }]}>
            <Icon name="layout" size={18} color={colors.primary} duotone={false} />
          </View>
          <View style={styles.rowBody}>
            <Text style={styles.rowLabel}>Tamanho das listas</Text>
          </View>
        </View>
        <View style={styles.densityRow}>
          <TouchableOpacity
            onPress={() => setDensity('compact')}
            activeOpacity={0.7}
            style={[
              styles.densityBtn,
              density === 'compact' && styles.densityBtnActive,
            ]}
            accessibilityRole="radio"
            accessibilityLabel="Densidade compacta"
            accessibilityHint="Cabe mais na tela"
            accessibilityState={{ selected: density === 'compact' }}
          >
            <Icon
              name="align-justify"
              size={18}
              color={density === 'compact' ? colors.primary : colors.textSecondary}
            />
            <Text style={[
              styles.densityBtnText,
              density === 'compact' && styles.densityBtnTextActive,
            ]}>Compacto</Text>
            <Text style={[
              styles.densityBtnSubText,
              density === 'compact' && styles.densityBtnSubTextActive,
            ]}>cabe mais na tela</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setDensity('comfortable')}
            activeOpacity={0.7}
            style={[
              styles.densityBtn,
              density === 'comfortable' && styles.densityBtnActive,
            ]}
            accessibilityRole="radio"
            accessibilityLabel="Densidade confortável"
            accessibilityHint="Letras com mais espaço"
            accessibilityState={{ selected: density === 'comfortable' }}
          >
            <Icon
              name="menu"
              size={18}
              color={density === 'comfortable' ? colors.primary : colors.textSecondary}
            />
            <Text style={[
              styles.densityBtnText,
              density === 'comfortable' && styles.densityBtnTextActive,
            ]}>Confortável</Text>
            <Text style={[
              styles.densityBtnSubText,
              density === 'comfortable' && styles.densityBtnSubTextActive,
            ]}>letras com mais espaço</Text>
          </TouchableOpacity>
        </View>

      </View>

      {/* Planos — a antiga seção "Recursos avançados" (toggles de Delivery /
          Análise avançada / Combos) foi removida. Essas features agora são
          gated por PLANO e ficam sempre visíveis com cadeado 🔒 quando o plano
          não inclui — os toggles opt-in viraram redundantes/confusos. As flags
          correspondentes são forçadas ON em useFeatureFlag (_forcedOn). */}

      {/* Recursos Beta — só aparece pra emails com whitelist (featureFlags.dreFluxoCaixa).
          Toggle local controla se o item de menu correspondente em "Mais" fica visível.
          Quem NÃO tem o flag não vê NEM essa seção NEM o item de menu. */}
      {featureFlags.dreFluxoCaixa && (
        <View style={styles.advancedSection}>
          <View style={styles.backupHeader}>
            <View style={[styles.iconBox, { backgroundColor: colors.accent + '12' }]}>
              <Icon name="zap" size={18} color={colors.accent} duotone={false} />
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowLabel}>Recursos em teste</Text>
            </View>
          </View>
          <FlagToggleRow
            icon="trending-up"
            label="Fluxo de caixa"
            desc="Entradas e saídas do mês"
            value={dreActive}
            onChange={setDreActive}
          />
        </View>
      )}

      {/* Sessão 28.48: "Backup e Restauração" simplificado.
          Removidos os botões "Exportar Dados" (JSON) e "Importar Dados" (em breve).
          Mantido só o "Exportar CSV". Renomeada a seção pra "Exportar Dados". */}
      <View style={styles.backupSection}>
        <View style={styles.backupHeader}>
          <View style={[styles.iconBox, { backgroundColor: colors.primary + '0F' }]}>
            <Icon name="file-text" size={18} color={colors.primary} duotone={false} />
          </View>
          <View style={styles.rowBody}>
            <Text style={styles.rowLabel}>Exportar dados</Text>
            <Text style={styles.rowDesc}>Planilha com tudo, para Excel ou contador</Text>
          </View>
        </View>

        {/* Export CSV — Sessão 28.20 / mantido na 28.48 como única opção */}
        <TouchableOpacity
          style={[styles.backupBtn]}
          activeOpacity={0.7}
          onPress={async () => {
            try {
              const { isCsvExportSupported } = await import('../utils/exportCsv');
              // App instalado: grava o arquivo e abre o compartilhar (ver abaixo).
              const nativo = Platform.OS !== 'web';
              if (!nativo && !isCsvExportSupported()) {
                Alert.alert('Export CSV', 'Disponível só no navegador. Acesse pelo computador pra baixar.');
                return;
              }
              const db = await getDatabase();
              // Sessão 28.23 BUG FIX: ANTES tentava baixar 7 arquivos sequenciais,
              // mas o navegador bloqueia downloads automáticos múltiplos. Solução:
              // bundle TUDO em UM CSV com seções separadas por cabeçalho.
              const sections = [
                {
                  titulo: 'INGREDIENTES',
                  query: 'SELECT id, nome, marca, quantidade_bruta, quantidade_liquida, fator_correcao, unidade_medida, valor_pago, preco_por_kg FROM materias_primas ORDER BY nome',
                  headers: ['ID','Nome','Marca','Qtd. Bruta','Qtd. Líquida','FC','Unidade','Valor pago (R$)','Preço base (R$)'],
                  keys: ['id','nome','marca','quantidade_bruta','quantidade_liquida','fator_correcao','unidade_medida','valor_pago','preco_por_kg'],
                },
                {
                  titulo: 'PRODUTOS',
                  query: 'SELECT id, nome, preco_venda, margem_lucro_produto, rendimento_total, unidade_rendimento, validade_dias, modo_preparo FROM produtos ORDER BY nome',
                  headers: ['ID','Nome','Preço venda (R$)','Margem (%)','Rendimento','Unidade venda','Validade (dias)','Modo de preparo'],
                  keys: ['id','nome','preco_venda','margem_lucro_produto','rendimento_total','unidade_rendimento','validade_dias','modo_preparo'],
                },
                {
                  titulo: 'RECEITAS BASE',
                  query: 'SELECT id, nome, rendimento_total, unidade_medida, custo_total, custo_por_kg, validade_dias FROM preparos ORDER BY nome',
                  headers: ['ID','Nome','Rendimento','Unidade','Custo total (R$)','Custo/kg (R$)','Validade (dias)'],
                  keys: ['id','nome','rendimento_total','unidade_medida','custo_total','custo_por_kg','validade_dias'],
                },
                {
                  titulo: 'EMBALAGENS',
                  query: 'SELECT id, nome, quantidade, preco_total, preco_unitario FROM embalagens ORDER BY nome',
                  headers: ['ID','Nome','Qtd. pacote','Preço total (R$)','Preço unitário (R$)'],
                  keys: ['id','nome','quantidade','preco_total','preco_unitario'],
                },
                {
                  titulo: 'VENDAS',
                  query: 'SELECT v.id, v.data, p.nome as produto_nome, v.quantidade FROM vendas v LEFT JOIN produtos p ON p.id = v.produto_id ORDER BY v.data DESC',
                  headers: ['ID','Data','Produto','Quantidade'],
                  keys: ['id','data','produto_nome','quantidade'],
                },
                {
                  titulo: 'DESPESAS FIXAS',
                  query: 'SELECT id, descricao, valor FROM despesas_fixas ORDER BY descricao',
                  headers: ['ID','Descrição','Valor (R$)'],
                  keys: ['id','descricao','valor'],
                },
                {
                  titulo: 'DESPESAS VARIÁVEIS',
                  query: 'SELECT id, descricao, percentual FROM despesas_variaveis ORDER BY descricao',
                  headers: ['ID','Descrição','% faturamento'],
                  keys: ['id','descricao','percentual'],
                },
                {
                  titulo: 'PRECOS POR PLATAFORMA DELIVERY',
                  query: 'SELECT ppd.id, p.nome as produto, dc.plataforma, ppd.preco_venda FROM produto_preco_delivery ppd LEFT JOIN produtos p ON p.id = ppd.produto_id LEFT JOIN delivery_config dc ON dc.id = ppd.plataforma_id ORDER BY p.nome, dc.plataforma',
                  headers: ['ID','Produto','Plataforma','Preço cobrado (R$)'],
                  keys: ['id','produto','plataforma','preco_venda'],
                },
              ];
              // Helper pra escapar célula CSV (separador ; pt-BR, BOM UTF-8)
              const esc = (v) => {
                if (v === null || v === undefined) return '';
                let s;
                if (typeof v === 'number') s = String(v).replace('.', ',');
                else s = String(v);
                if (/[;,"\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
                return s;
              };
              let csv = '﻿'; // BOM pra Excel BR detectar UTF-8
              let secoesNaoVazias = 0;
              for (const sec of sections) {
                try {
                  const data = await db.getAllAsync(sec.query);
                  if (!data || data.length === 0) continue;
                  secoesNaoVazias++;
                  csv += `\n=== ${sec.titulo} ===\n`;
                  csv += sec.headers.map(esc).join(';') + '\n';
                  for (const row of data) {
                    csv += sec.keys.map(k => esc(row[k])).join(';') + '\n';
                  }
                  csv += '\n'; // linha vazia entre seções
                } catch (e) {
                  if (typeof console !== 'undefined') console.warn('[ConfiguracoesScreen.exportCSV]', sec.titulo, e?.message || e);
                }
              }
              if (secoesNaoVazias === 0) {
                Alert.alert('Sem dados', 'Não há dados pra exportar ainda. Cadastre ingredientes e produtos primeiro.');
                return;
              }
              if (nativo) {
                const { compartilharCSV } = require('../services/arquivoNativo');
                const ok = await compartilharCSV(`precificai-completo-${new Date().toISOString().slice(0, 10)}`, csv);
                if (!ok) Alert.alert('Exportar CSV', 'Este aparelho não permite compartilhar arquivos.');
                return;
              }
              // Download via blob URL
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement('a');
              const dataStr = new Date().toISOString().slice(0, 10);
              link.href = url;
              link.download = `precificai-completo-${dataStr}.csv`;
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              setTimeout(() => URL.revokeObjectURL(url), 1000);
              Alert.alert(
                'Exportado!',
                `Arquivo "precificai-completo-${dataStr}.csv" baixado com ${secoesNaoVazias} seção(ões):\n\n` +
                sections.map(s => `• ${s.titulo}`).join('\n') +
                `\n\nAbra no Excel ou Google Sheets. As seções estão separadas por linhas "=== TITULO ===" pra fácil identificação.`,
              );
            } catch (e) {
              console.error('[ConfiguracoesScreen.exportCSV]', e);
              Alert.alert('Não deu para exportar', 'Não foi possível gerar a planilha agora. Verifique a conexão e tente de novo.');
            }
          }}
          accessibilityRole="button"
          accessibilityLabel="Exportar CSV para Excel"
        >
          <Icon name="download" size={16} color="#fff" />
          <Text style={styles.backupBtnText}>Baixar planilha (CSV)</Text>
        </TouchableOpacity>
      </View>

      {/* D-02: botão sair da conta */}
      <TouchableOpacity
        style={styles.logoutBtn}
        onPress={handleLogout}
        disabled={signingOut}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Sair da conta"
      >
        <Icon name="log-out" size={16} color={colors.error} style={{ marginRight: 8 }} />
        <Text style={styles.logoutBtnText}>{signingOut ? 'Saindo...' : 'Sair da conta'}</Text>
      </TouchableOpacity>
      {user?.email ? (
        // Tour 8 (H53): e-mail longo quebrava no meio do domínio. Rótulo numa
        // linha e o e-mail inteiro na outra (se não couber, "…" no meio).
        <View>
          <Text style={[styles.loggedAs, { marginBottom: 0 }]}>Conectado como</Text>
          <Text style={styles.loggedAs} numberOfLines={1} ellipsizeMode="middle">{user.email}</Text>
        </View>
      ) : null}

      <Text style={styles.version}>Precificaí{APP_VERSION ? ` v${APP_VERSION}` : ''}</Text>

      <Modal visible={confirmarSaida} transparent animationType="fade" onRequestClose={() => setConfirmarSaida(false)}>
        <Pressable style={styles.sairFundo} onPress={() => setConfirmarSaida(false)} accessibilityLabel="Fechar">
          <Pressable style={styles.sairCaixa} onPress={() => {}}>
            <View style={styles.sairIcone}>
              <Icon name="log-out" size={20} color={colors.primary} duotone={false} />
            </View>
            <Text style={styles.sairTitulo} accessibilityRole="header">Sair da conta?</Text>
            <Text style={styles.sairTexto}>Seus dados ficam salvos e você pode entrar de novo quando quiser.</Text>
            <Pressable
              style={({ pressed }) => [styles.sairBotao, pressed && { opacity: 0.85 }]}
              onPress={sairDeVez}
              accessibilityRole="button"
              accessibilityLabel="Sair"
            >
              <Text style={styles.sairBotaoTexto}>Sair</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.sairCancelar, pressed && { opacity: 0.7 }]}
              onPress={() => setConfirmarSaida(false)}
              accessibilityRole="button"
              accessibilityLabel="Cancelar"
            >
              <Text style={styles.sairCancelarTexto}>Cancelar</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  // Sessão 28 — paddingBottom 40→100 para não ficar atrás do BottomTab (66pt)
  content: { paddingHorizontal: layout.screenX, paddingTop: spacing.md, paddingBottom: 100, maxWidth: 600, width: '100%', alignSelf: 'center' },
  groupBox: {
    backgroundColor: colors.surface, borderRadius: borderRadius.md,
    borderWidth: 1, borderColor: colors.border, overflow: 'hidden',
  },
  row: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 10, minHeight: 48,
  },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowIcon: { width: 24, textAlign: 'center', marginRight: spacing.md },
  iconBox: {
    width: 32, height: 32, borderRadius: borderRadius.md,
    backgroundColor: colors.inputBg, justifyContent: 'center', alignItems: 'center',
    marginRight: spacing.md,
  },
  icon: { fontSize: 18 },
  rowBody: { flex: 1 },
  rowLabel: { fontSize: 15, color: colors.text },
  rowDesc: { fontSize: 12, color: colors.textSecondary, marginTop: 1 },
  chevron: { fontSize: 24, color: colors.disabled, marginLeft: spacing.sm },
  backupSection: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 4, elevation: 2,
  },
  backupHeader: {
    flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm,
  },
  backupDesc: {
    fontSize: fonts.tiny, color: colors.textSecondary, lineHeight: 18,
    marginBottom: spacing.md, marginLeft: 2,
  },
  backupBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.primary, borderRadius: borderRadius.md,
    height: 40, marginBottom: spacing.sm,
  },
  backupBtnText: {
    fontSize: 14, fontWeight: '700', color: '#fff',
  },
  backupBtnOutline: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: 'transparent', borderRadius: borderRadius.md,
    height: 40, borderWidth: 1.5, borderColor: colors.primary,
  },
  backupBtnOutlineText: {
    fontSize: 14, fontWeight: '700', color: colors.primary,
  },
  version: { fontSize: fonts.tiny, color: colors.disabled, textAlign: 'center', marginTop: spacing.lg },
  // D-02: botão sair da conta
  sairFundo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  sairCaixa: { width: '100%', maxWidth: 380, backgroundColor: '#fff', borderRadius: 16, padding: 20, alignItems: 'center' },
  sairIcone: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary + '14', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  sairTitulo: { fontSize: 18, lineHeight: 24, fontFamily: fontFamily.bold, color: colors.text, textAlign: 'center' },
  sairTexto: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.regular, color: colors.textSecondary, textAlign: 'center', marginTop: 6, marginBottom: 18 },
  sairBotao: { alignSelf: 'stretch', minHeight: 48, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  sairBotaoTexto: { fontSize: 15, fontFamily: fontFamily.bold, color: '#fff' },
  sairCancelar: { alignSelf: 'stretch', minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  sairCancelarTexto: { fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.textSecondary },
  logoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.error + '0F',
    borderWidth: 1, borderColor: colors.error + '40',
    borderRadius: borderRadius.md,
    height: 40, paddingHorizontal: spacing.lg,
    marginTop: spacing.lg, marginBottom: spacing.sm,
  },
  logoutBtnText: {
    color: colors.error, fontFamily: fontFamily.bold,
    fontSize: 14, fontWeight: '700',
  },
  loggedAs: {
    fontSize: fonts.tiny, color: colors.textSecondary,
    textAlign: 'center', marginBottom: spacing.sm,
  },
  aparenciaSection: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 4, elevation: 2,
  },
  densityRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  densityBtn: {
    flex: 1,
    minHeight: 40,
    paddingVertical: 6,
    paddingHorizontal: spacing.xs,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  densityBtnActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary + '10',
  },
  densityBtnText: {
    marginTop: 4,
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    color: colors.textSecondary,
  },
  densityBtnTextActive: {
    color: colors.primary,
  },
  densityBtnSubText: {
    marginTop: 2,
    fontSize: fonts.tiny,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  densityBtnSubTextActive: {
    color: colors.primary,
  },
  // Recursos avançados (Sessão 26)
  advancedSection: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 4, elevation: 2,
  },
  flagRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: spacing.sm + 2,
    borderTopWidth: 1, borderTopColor: colors.border + '60',
  },
  flagIconBox: {
    width: 36, height: 36, borderRadius: borderRadius.md,
    alignItems: 'center', justifyContent: 'center',
    marginRight: spacing.md,
  },
});
