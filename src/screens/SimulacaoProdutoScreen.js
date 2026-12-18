/**
 * SimulacaoProdutoScreen — Sessão 28.20
 *
 * Tela DEDICADA de simulação de preço produto×plataforma. Acessada ao tocar
 * em uma célula da Visão geral / Lote.
 *
 * Diferença pro modal "Como calculado": permite EDITAR um novo preço de venda
 * e PERSISTIR (em produto_preco_delivery) com 1 clique.
 *
 * Fluxo:
 *   1. User clica numa célula da Visão geral
 *   2. Cai aqui mostrando: produto + plataforma + composição completa
 *   3. Input "Quanto quero cobrar" pré-preenchido com sugestão da margem do financeiro
 *   4. Botão "Salvar como meu preço delivery" → persiste em produto_preco_delivery
 */
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, TextInput, ActivityIndicator, Platform } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Icon from '../components/Icon';
import { Alert } from 'react-native';
import { getDatabase } from '../database/database';
import { colors, spacing, fonts, fontFamily, borderRadius, compact } from '../utils/theme';
import { formatCurrency, calcCustoIngrediente, calcCustoPreparo, getDivisorRendimento, parseMoneyBR, formatPercentBR } from '../utils/calculations';
import { simularPrecoNaPlataforma } from '../utils/deliveryPricing';
import { comissaoPendente } from '../utils/deliveryPlataformasPadrao';
import { buildContextoFinanceiro, custoDelivery, embalagemDeliveryDoProduto } from '../utils/deliveryAdapter';
import { selecionarTudoAoFocarProps } from '../utils/selecionarAoFocar';
// Sessão 28.26: service unificado de upsert do preço delivery
import { upsertPrecoDelivery } from '../services/precoDeliveryService';
import usePlan from '../hooks/usePlan';
import UpgradeModal from '../components/UpgradeModal';
import { TelaComTeclado, TOQUES_COM_TECLADO } from '../components/TecladoNoModal';

const safe = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

// Sessão 28.21: também export como conteúdo pra ser usado em Modal/Popup.
// Aceita props produtoId/plataformaId/onClose/onSaved pra modo popup.
// Sessão 28.25: onSaved é invocado APÓS persistir no DB → parent reload sem reabrir popup.
export function SimulacaoProdutoContent({ produtoId: pidProp, plataformaId: platProp, onClose, onSaved, isPopup = false }) {
  const navigation = useNavigation();
  const produtoId = pidProp;
  const plataformaId = platProp;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [data, setData] = useState(null);
  const [precoEscolhido, setPrecoEscolhido] = useState('');
  const [precoSalvo, setPrecoSalvo] = useState(null);
  // Planos: simular é livre; gravar o preço por plataforma é Pro.
  const { hasFeature } = usePlan();
  const [upgradeModal, setUpgradeModal] = useState(null);

  // Sessão 28.25: em modo popup usamos useEffect (não useFocusEffect) — o popup
  // não desfocaliza/refocaliza ao trocar produtoId/plataformaId; o parent só
  // remonta o componente quando o usuário toca em outra célula. useFocusEffect
  // gera race condition: ao trocar o par produto/plataforma, a chamada antiga
  // continua rodando e pode sobrescrever o data novo com data antigo.
  useEffect(() => {
    if (isPopup) {
      let cancelled = false;
      (async () => {
        await carregar();
        if (cancelled) return; // reentrância: descarta resultado se trocou de produto/plataforma
      })();
      return () => { cancelled = true; };
    }
  }, [produtoId, plataformaId, isPopup]);

  // Modo navegação tradicional (não-popup) usa useFocusEffect padrão.
  useFocusEffect(useCallback(() => {
    if (!isPopup) carregar();
  }, [produtoId, plataformaId, isPopup]));

  async function carregar() {
    if (!produtoId || !plataformaId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const db = await getDatabase();
      const [prods, plats, cfgRows, fixasRows, varsRows, fatRows, ingsRows, prepsRows, embsRows, ppdRows, embsCatalogo] = await Promise.all([
        db.getAllAsync('SELECT * FROM produtos WHERE id = ?', [produtoId]),
        db.getAllAsync('SELECT * FROM delivery_config WHERE id = ?', [plataformaId]),
        db.getAllAsync('SELECT * FROM configuracao'),
        db.getAllAsync('SELECT valor FROM despesas_fixas'),
        db.getAllAsync('SELECT descricao, percentual FROM despesas_variaveis'),
        db.getAllAsync('SELECT valor FROM faturamento_mensal WHERE valor > 0'),
        db.getAllAsync('SELECT pi.quantidade_utilizada, mp.preco_por_kg, mp.unidade_medida FROM produto_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id WHERE pi.produto_id = ?', [produtoId]),
        db.getAllAsync('SELECT pp.quantidade_utilizada, pr.custo_por_kg, pr.unidade_medida FROM produto_preparos pp JOIN preparos pr ON pr.id = pp.preparo_id WHERE pp.produto_id = ?', [produtoId]),
        db.getAllAsync('SELECT pe.quantidade_utilizada, em.preco_unitario FROM produto_embalagens pe JOIN embalagens em ON em.id = pe.embalagem_id WHERE pe.produto_id = ?', [produtoId]),
        db.getAllAsync('SELECT preco_venda FROM produto_preco_delivery WHERE produto_id = ? AND plataforma_id = ?', [produtoId, plataformaId]).catch(() => []),
        // Embalagem(ns) de delivery do produto — mesma fonte da Visão geral
        // (SimuladorLoteScreen). O wrapper SQL só aceita um JOIN: resolve em JS.
        db.getAllAsync('SELECT id, nome, preco_unitario FROM embalagens').catch(() => []),
      ]);

      const prod = prods?.[0];
      const plat = plats?.[0];
      if (!prod || !plat) {
        setLoading(false);
        return;
      }

      // CMV
      const custoIng = (ingsRows || []).reduce((a, i) => a + calcCustoIngrediente(safe(i.preco_por_kg), i.quantidade_utilizada, i.unidade_medida, i.unidade_medida), 0);
      const custoPr = (prepsRows || []).reduce((a, pp) => a + calcCustoPreparo(safe(pp.custo_por_kg), pp.quantidade_utilizada, pp.unidade_medida || 'g'), 0);
      const custoEmb = (embsRows || []).reduce((a, e) => a + safe(e.preco_unitario) * safe(e.quantidade_utilizada), 0);
      const cmv = (custoIng + custoPr + custoEmb) / getDivisorRendimento(prod);
      // Custo no delivery = CMV + embalagem de delivery do produto — o MESMO que a
      // tabela da Visão geral usa. Antes o popup usava só o CMV e o "Mesmo lucro"
      // saía menor que o da tabela (R$ 12,84 x R$ 14,78). O lucro alvo do balcão
      // continua calculado com o CMV do balcão.
      const embDelivery = embalagemDeliveryDoProduto(prod, embsCatalogo || []);
      const cmvDelivery = custoDelivery({ cmv, embalagemDeliveryPreco: embDelivery.preco, embalagemDeliveryQtd: embDelivery.qtd });

      // Sessão 28.26: usa builder unificado (substitui ~10 linhas duplicadas)
      const contexto = buildContextoFinanceiro({
        cfgRows, fixasRows, varsRows, fatRows,
        options: { usarLucroDelivery: true },
      });

      // Rodada 5 (H40): sugestão pela margem, "mesmo lucro" e lucro do balcão
      // numa conta só (simularPrecoNaPlataforma), a mesma do preço digitado.
      // As contas do mês entram no R$ que a unidade carrega no balcão.
      const precoBalcao = safe(prod.preco_venda);
      const sim = simularPrecoNaPlataforma({ cmv, cmvDelivery, precoBalcao, plat, contexto });
      const sugFinanceiro = sim.sugerido;

      setData({
        prod, plat, cmv, cmvDelivery, embDeliveryCusto: embDelivery.custo, contexto, sugFinanceiro,
        sugMantemMargem: sim.mesmoLucro,
        lucroLiqBalcaoReais: sim.lucroBalcao,
      });

      // Preço atual salvo
      const ppdAtual = ppdRows?.[0];
      if (ppdAtual?.preco_venda > 0) {
        setPrecoSalvo(ppdAtual.preco_venda);
        setPrecoEscolhido(String(ppdAtual.preco_venda.toFixed(2)).replace('.', ','));
      } else if (sugFinanceiro?.preco > 0) {
        setPrecoEscolhido(String(sugFinanceiro.preco.toFixed(2)).replace('.', ','));
      }
    } catch (e) {
      console.error('[SimulacaoProduto.carregar]', e);
    } finally {
      setLoading(false);
    }
  }

  async function salvarComoPrecoDelivery() {
    const num = parseMoneyBR(precoEscolhido);
    if (!Number.isFinite(num) || num <= 0) return;
    // Planos: simular é livre; gravar o preço por plataforma é Pro.
    if (!hasFeature('delivery')) {
      setUpgradeModal({
        requiredPlan: 'pro',
        title: 'Delivery é um recurso Pro',
        message: 'Simular é grátis. Para salvar o seu preço por plataforma, assine:',
        highlights: ['Módulo Delivery completo (iFood, Rappi, próprio)', 'Lista de compras, Relatórios, PDF e mais'],
      });
      return;
    }
    setSaving(true);
    try {
      // Sessão 28.26: delegado pro service unificado.
      const db = await getDatabase();
      const r = await upsertPrecoDelivery(db, { produtoId, plataformaId, precoVenda: num });
      if (!r.ok) throw new Error(r.error || 'Falha ao salvar preço delivery');
      setPrecoSalvo(num);
      setSavedFlash(true);
      // Sessão 28.25: notifica o pai ANTES de fechar pra ele recarregar precosCadastrados.
      // Antes: parent só reagia a useFocusEffect — o que NÃO dispara em popup, então
      // a coluna "MEU PREÇO" só atualizava se o usuário recarregasse a página.
      if (onSaved) {
        try { onSaved({ produtoId, plataformaId, precoVenda: num }); } catch {}
      }
      // Sessão 28.23: se está em popup, fecha automaticamente após salvar (UX melhor)
      if (isPopup && onClose) {
        setTimeout(() => { onClose(); }, 800);
      } else {
        setTimeout(() => setSavedFlash(false), 2500);
      }
    } catch (e) {
      console.error('[SimulacaoProduto.salvar]', e);
      Alert.alert?.('Erro', 'Não foi possível salvar o preço delivery: ' + (e?.message || 'erro desconhecido'));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <View style={[styles.container, isPopup && styles.containerPopup, { justifyContent: 'center', alignItems: 'center' }, isPopup && { paddingVertical: 32 }]}><ActivityIndicator color={colors.primary} size="large" /></View>;
  }
  if (!data) {
    return (
      <View style={[styles.container, isPopup && styles.containerPopup, { padding: spacing.lg }]}>
        <Text style={{ color: colors.textSecondary }}>Produto ou plataforma não encontrados.</Text>
      </View>
    );
  }

  const { prod, plat, cmv, cmvDelivery, embDeliveryCusto, contexto, sugFinanceiro, sugMantemMargem, lucroLiqBalcaoReais } = data;
  const precoBalcaoNum = safe(prod.preco_venda);
  const lucroLiqBalcaoR = lucroLiqBalcaoReais || 0;
  const numEscolhido = parseMoneyBR(precoEscolhido);
  const precoValido = Number.isFinite(numEscolhido) && numEscolhido > 0;
  const nomePlat = plat.plataforma || 'aplicativo';

  // Rodada 5 (H40): a conta com o preço digitado vem da mesma função que deu
  // as sugestões (simularPrecoNaPlataforma → calcLucroDeliveryLiquido).
  const sim = precoValido
    ? simularPrecoNaPlataforma({ cmv, cmvDelivery, precoBalcao: precoBalcaoNum, plat, contexto, precoEscolhido: numEscolhido })
    : null;
  const lucroLiquido = sim?.resultado ? sim.resultado.lucro : 0;
  const pct = (v) => formatPercentBR((v || 0) * 100, 1);
  const ROTULO_PARTE = {
    custo: () => (embDeliveryCusto > 0 ? 'Ingredientes e embalagem de entrega' : 'Ingredientes e embalagem'),
    perdas: (p) => `Perdas (${pct(p.perc)} do custo)`,
    contas: () => (precoBalcaoNum > 0 ? 'Contas do mês (o mesmo da venda direta)' : `Contas do mês (${pct(contexto.fixoPerc)})`),
    imposto: (p) => `Imposto (${pct(p.perc)})`,
    comissao: (p) => `Comissão do ${nomePlat} (${pct(p.perc)})`,
    online: (p) => `Pagamento online (${pct(p.perc)})`,
    outros: (p) => `Outras taxas do ${nomePlat} (${pct(p.perc)})`,
    cupom: () => 'Cupom que você banca (por unidade)',
    frete: () => 'Entrega que você banca (por unidade)',
    mensalidade: () => `Mensalidade do ${nomePlat} (por unidade)`,
  };
  // Comissão em branco (Keeta, plataforma nova): sem conta até preencher.
  const comissaoEmBranco = comissaoPendente(plat);
  const okMesmo = !!(sugMantemMargem?.validacao?.ok && sugMantemMargem.preco > 0);
  const okSug = !!(sugFinanceiro?.validacao?.ok && sugFinanceiro.preco > 0);
  const usar = (v) => setPrecoEscolhido(String(v.toFixed(2)).replace('.', ','));

  // Auditoria Play 12/2026: no app instalado o teclado cobria o campo de preço.
  // Na janela (isPopup) quem cuida é o TecladoNoModal do Simulador; na tela, o
  // TelaComTeclado (os dois juntos empurrariam em dobro).
  const Teclado = isPopup ? React.Fragment : TelaComTeclado;
  return (
    <View style={[styles.container, isPopup && styles.containerPopup]}>
      <Teclado>
      <ScrollView style={isPopup ? styles.scrollPopup : { flex: 1 }} contentContainerStyle={styles.content} keyboardShouldPersistTaps={TOQUES_COM_TECLADO}>
        {/* Rodada 5 (H40): janela compacta, sem jargão ("margem", "líq."). */}
        <Text style={styles.title} numberOfLines={2}>{prod.nome} no {nomePlat}</Text>
        <Text style={styles.subtitle}>
          {precoBalcaoNum > 0
            ? `Vendendo direto por ${formatCurrency(precoBalcaoNum)}, você lucra ${formatCurrency(lucroLiqBalcaoR)} em cada um.`
            : 'Este produto ainda não tem preço de venda direta.'}
          {embDeliveryCusto > 0 ? ` No ${nomePlat} o custo sobe para ${formatCurrency(cmvDelivery)} com a embalagem de entrega.` : ''}
        </Text>

        {comissaoEmBranco && (
          <Text style={[styles.subtitle, { color: colors.error }]}>
            Preencha a comissão do {nomePlat} em Delivery › Plataformas para ver as sugestões.
          </Text>
        )}
        <Text style={styles.sectionTitle}>Sugestões (toque para usar)</Text>
        <View style={styles.sugRow}>
          <TouchableOpacity
            style={styles.sugCard}
            onPress={() => okMesmo && usar(sugMantemMargem.preco)}
            activeOpacity={0.7}
            disabled={!okMesmo}
            accessibilityRole="button"
          >
            <Text style={styles.sugLabel} numberOfLines={2}>Para lucrar o mesmo ({formatCurrency(lucroLiqBalcaoR)})</Text>
            <Text style={styles.sugPrice}>{okMesmo ? formatCurrency(sugMantemMargem.preco) : '—'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.sugCard}
            onPress={() => okSug && usar(sugFinanceiro.preco)}
            activeOpacity={0.7}
            disabled={!okSug}
            accessibilityRole="button"
          >
            <Text style={styles.sugLabel} numberOfLines={2}>Para lucrar R$ {Math.round((contexto.lucroPerc || 0) * 100)} a cada R$ 100</Text>
            <Text style={styles.sugPrice}>{okSug ? formatCurrency(sugFinanceiro.preco) : '—'}</Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.sectionTitle, { marginTop: spacing.md }]}>Quanto você cobra no {nomePlat}?</Text>
        <View style={styles.inputBox}>
          <Text style={styles.inputPrefix}>R$</Text>
          <TextInput
            style={styles.priceInput}
            value={precoEscolhido}
            onChangeText={setPrecoEscolhido}
            placeholder="0,00"
            keyboardType="numeric"
            accessibilityLabel={`Preço no ${nomePlat}`}
            {...selecionarTudoAoFocarProps(Platform.OS)}
          />
        </View>

        {sim?.resultado && (
          <View style={styles.compCard}>
            <Text style={styles.compTitle}>De {formatCurrency(numEscolhido)} saem</Text>
            {sim.partes.map((p) => (
              <View key={p.chave} style={styles.compRow}>
                <Text style={styles.compLabel}>{ROTULO_PARTE[p.chave](p)}</Text>
                <Text style={styles.compVal}>−{formatCurrency(p.valor)}</Text>
              </View>
            ))}
            <View style={styles.compTotalRow}>
              <Text style={styles.compTotalLabel}>Seu lucro em cada venda</Text>
              <Text style={[styles.compTotalVal, { color: lucroLiquido >= 0 ? colors.primary : colors.error }]}>
                {formatCurrency(lucroLiquido)}
              </Text>
            </View>
            {lucroLiquido < 0 ? (
              <Text style={styles.alertText}>Com esse preço você perde dinheiro em cada venda no {nomePlat}.</Text>
            ) : precoBalcaoNum > 0 ? (
              <Text style={styles.compNota}>Vendendo direto, o lucro é {formatCurrency(lucroLiqBalcaoR)}.</Text>
            ) : null}
          </View>
        )}

        <TouchableOpacity
          style={[styles.saveBtn, (!precoValido || saving) && { opacity: 0.6 }]}
          onPress={salvarComoPrecoDelivery}
          disabled={!precoValido || saving}
          activeOpacity={0.8}
          accessibilityRole="button"
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.saveBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
              {precoSalvo ? `Atualizar meu preço no ${nomePlat}` : `Salvar meu preço no ${nomePlat}`}
            </Text>
          )}
        </TouchableOpacity>

        {savedFlash && (
          <View style={styles.flashOK}>
            <Icon name="check-circle" size={14} color={colors.success} />
            <Text style={{ color: colors.success, fontSize: 13, fontFamily: fontFamily.medium }}>
              Preço salvo. A Visão geral já mostra esse valor.
            </Text>
          </View>
        )}
        <View style={{ height: 24 }} />
      </ScrollView>
      </Teclado>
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

// Wrapper pra rota antiga (continua funcionando se alguém navega via deep-link)
export default function SimulacaoProdutoScreen({ route }) {
  return (
    <SimulacaoProdutoContent
      produtoId={route?.params?.produtoId}
      plataformaId={route?.params?.plataformaId}
      isPopup={false}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  // H40 (Android): a janela do Simulador só tem maxHeight (sem altura). Com
  // flex: 1 o conteúdo media 0 e a janela abria só com o título. Aqui ele mede
  // o conteúdo e só encolhe (rolando) quando passa do maxHeight.
  containerPopup: { flex: 0, flexGrow: 0, flexShrink: 1 },
  scrollPopup: { flexGrow: 0, flexShrink: 1 },
  content: { padding: compact.cardPadding + 4, maxWidth: 720, alignSelf: 'center', width: '100%' },
  title: { fontSize: compact.sectionTitle + 1, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: 13, lineHeight: compact.bodyLineHeight, color: colors.textSecondary, marginTop: 4, marginBottom: spacing.md },
  sectionTitle: { fontSize: compact.body, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text, marginBottom: 8 },
  sugRow: { flexDirection: 'row', gap: 8 },
  sugCard: {
    flex: 1, backgroundColor: colors.primary + '0F', paddingVertical: 10, paddingHorizontal: compact.cardPadding,
    borderRadius: compact.radius, borderWidth: 1, borderColor: colors.primary + '33',
  },
  sugLabel: { fontSize: compact.small, lineHeight: 16, color: colors.textSecondary, fontFamily: fontFamily.regular },
  sugPrice: { fontSize: compact.value, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.primary, marginTop: 4 },
  inputBox: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, alignSelf: 'flex-start',
    minWidth: 160, height: compact.inputHeight + 4, paddingHorizontal: compact.cardPadding,
    borderRadius: compact.radius, borderWidth: 1.5, borderColor: colors.primary,
  },
  inputPrefix: { fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.textSecondary, marginRight: 6 },
  priceInput: { flex: 1, minWidth: 90, fontSize: compact.value, fontFamily: fontFamily.bold, color: colors.text, paddingVertical: 0 },
  compCard: {
    backgroundColor: colors.surface, padding: compact.cardPadding, borderWidth: 1, borderColor: colors.border,
    borderRadius: compact.radius, marginTop: spacing.md,
  },
  compTitle: { fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text, marginBottom: 4 },
  compRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingVertical: 3 },
  compLabel: { fontSize: 13, lineHeight: 18, color: colors.textSecondary, flex: 1, fontFamily: fontFamily.regular },
  compVal: { fontSize: 13, fontFamily: fontFamily.medium, color: colors.text },
  compTotalRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderTopWidth: 1, borderTopColor: colors.border, marginTop: 6, paddingTop: 8,
  },
  compTotalLabel: { fontSize: compact.body, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  compTotalVal: { fontSize: compact.value, fontFamily: fontFamily.bold, fontWeight: '700' },
  compNota: { fontSize: compact.small, color: colors.textSecondary, marginTop: 4 },
  alertText: { fontSize: compact.small, color: colors.error, marginTop: 6 },
  saveBtn: {
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md,
    backgroundColor: colors.primary, height: compact.buttonHeight,
    borderRadius: compact.radius, marginTop: spacing.md,
  },
  saveBtnText: { color: '#fff', fontSize: compact.buttonFont, fontFamily: fontFamily.semiBold, fontWeight: '600' },
  flashOK: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.success + '14', padding: 10,
    borderRadius: borderRadius.sm, marginTop: spacing.sm,
  },
});
