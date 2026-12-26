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
import { partesQueSomamOTotal } from '../utils/partesSomamPreco';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, TextInput, ActivityIndicator, Platform } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Icon from '../components/Icon';
import PreciDica from '../components/preci/PreciDica';
import { Alert } from 'react-native';
import { getDatabase } from '../database/database';
import { colors, spacing, fonts, fontFamily, borderRadius, compact } from '../utils/theme';
import { formatCurrency, calcCustoIngrediente, calcCustoPreparo, getDivisorRendimento, parseMoneyBR, formatPercentBR, aceitarDigitacaoDinheiro } from '../utils/calculations';
import { simularPrecoNaPlataforma, fraseDoBalcao } from '../utils/deliveryPricing';
import { comissaoPendente } from '../utils/deliveryPlataformasPadrao';
import { buildContextoFinanceiro, custoDelivery, embalagemDeliveryDoProduto } from '../utils/deliveryAdapter';
import { selecionarTudoAoFocarProps } from '../utils/selecionarAoFocar';
// Sessão 28.26: service unificado de upsert do preço delivery
import { upsertPrecoDelivery } from '../services/precoDeliveryService';
import usePlan from '../hooks/usePlan';
import UpgradeModal from '../components/UpgradeModal';
import { TelaComTeclado, TOQUES_COM_TECLADO } from '../components/TecladoNoModal';
import { verboDoAparelho } from '../utils/verboToque';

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
  // Tour desktop final (069): o campo vem com a sugestão quando ainda não há
  // preço salvo; guarda qual foi, para avisar que não está salvo.
  const [precoSugeridoInicial, setPrecoSugeridoInicial] = useState(null);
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
        lucroBalcaoReal: sim.lucroBalcaoReal,
        minimo: sim.minimo,
      });

      // Preço atual salvo
      const ppdAtual = ppdRows?.[0];
      if (ppdAtual?.preco_venda > 0) {
        setPrecoSalvo(ppdAtual.preco_venda);
        setPrecoEscolhido(String(ppdAtual.preco_venda.toFixed(2)).replace('.', ','));
      } else if (sugFinanceiro?.preco > 0) {
        const txt = String(sugFinanceiro.preco.toFixed(2)).replace('.', ',');
        setPrecoEscolhido(txt);
        setPrecoSugeridoInicial(txt);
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

  const { prod, plat, cmv, cmvDelivery, embDeliveryCusto, contexto, sugFinanceiro, sugMantemMargem, lucroLiqBalcaoReais, lucroBalcaoReal, minimo } = data;
  const precoBalcaoNum = safe(prod.preco_venda);
  const lucroLiqBalcaoR = lucroLiqBalcaoReais || 0;
  // Tour desktop final (069): o que rende HOJE no balcão (prejuízo é "perde").
  const fraseBalcao = fraseDoBalcao({ precoBalcao: precoBalcaoNum, lucro: Number.isFinite(lucroBalcaoReal) ? lucroBalcaoReal : lucroLiqBalcaoR });
  const okMinimo = !!(minimo?.ok && minimo.preco > 0);
  const campoComSugestao = !precoSalvo && !!precoSugeridoInicial && precoEscolhido === precoSugeridoInicial;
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
  // Rodada 6 (H31): a conta em linguagem natural ("Do preço de R$ 3,94:
  // R$ 1,19 fica com o iFood, R$ 0,52 paga os ingredientes..."). O que vai
  // para a plataforma (comissão, pagamento online, outras taxas, mensalidade)
  // aparece numa linha só; os valores são os mesmos de simularPrecoNaPlataforma.
  const PARTES_DA_PLATAFORMA = new Set(['comissao', 'online', 'outros', 'mensalidade']);
  const ROTULO_PARTE = {
    custo: () => (embDeliveryCusto > 0 ? 'paga os ingredientes e a embalagem de entrega' : 'paga os ingredientes e a embalagem'),
    perdas: () => 'cobre as perdas',
    contas: () => 'ajuda a pagar as contas do mês',
    imposto: () => 'vai para o imposto',
    cupom: () => 'paga o cupom que você banca',
    frete: () => 'paga a entrega que você banca',
  };
  const linhasConta = (() => {
    if (!sim?.partes) return [];
    const plataformaPartes = sim.partes.filter((p) => PARTES_DA_PLATAFORMA.has(p.chave));
    const valorPlataforma = plataformaPartes.reduce((t, p) => t + (p.valor || 0), 0);
    const linhas = [];
    if (plataformaPartes.length) {
      const detalhe = plataformaPartes
        .filter((p) => p.perc > 0)
        .map((p) => (p.chave === 'comissao' ? `comissão de ${pct(p.perc)}` : p.chave === 'online' ? `pagamento online de ${pct(p.perc)}` : p.chave === 'outros' ? `outras taxas de ${pct(p.perc)}` : null))
        .filter(Boolean);
      if (plataformaPartes.some((p) => p.chave === 'mensalidade')) detalhe.push('parte da mensalidade');
      linhas.push({ chave: 'plataforma', valor: valorPlataforma, texto: `fica com o ${nomePlat}`, detalhe: detalhe.join(' + ') });
    }
    sim.partes.forEach((p) => {
      if (PARTES_DA_PLATAFORMA.has(p.chave)) return;
      const rot = ROTULO_PARTE[p.chave];
      if (rot) linhas.push({ chave: p.chave, valor: p.valor, texto: rot(p) });
    });
    // Tour 7 (H45): partes + "Sobra de lucro" somam exatamente o preço digitado
    // (o centavo do arredondamento vai para a maior parte, nunca o lucro).
    const ajustados = partesQueSomamOTotal([...linhas, { valor: lucroLiquido, fixo: true }], numEscolhido);
    return linhas.map((l, i) => ({ ...l, valor: ajustados[i] }));
  })();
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
          {fraseBalcao}
          {embDeliveryCusto > 0 ? ` No ${nomePlat} o custo sobe para ${formatCurrency(cmvDelivery)} com a embalagem de entrega.` : ''}
        </Text>

        {/* Tour v6 (286): a Precí também na janela de preço do delivery (uma
            só; na janela ela fica no palco e a da página some). */}
        <PreciDica
          naJanela={isPopup}
          reacao={comissaoEmBranco ? 'lembrete' : 'entrega'}
          tom={comissaoEmBranco ? 'alerta' : undefined}
          texto={comissaoEmBranco
            ? `Falta pôr a comissão do ${nomePlat} lá em Plataformas, que aí eu mostro as sugestões`
            : 'O app fica com uma parte de cada venda, por isso o preço no delivery sobe um pouco'}
          style={{ marginTop: spacing.sm }}
        />
        <Text style={styles.sectionTitle}>{verboDoAparelho('Toque numa sugestão para usar')}</Text>
        <View style={styles.sugRow}>
          {/* Tour desktop final (069): balcão sem lucro → "ganhar o mesmo R$ 0,00"
              não fazia sentido. Aí a sugestão é o mínimo: não ter prejuízo. */}
          {okMesmo || !okMinimo ? (
            <TouchableOpacity
              style={styles.sugCard}
              onPress={() => okMesmo && usar(sugMantemMargem.preco)}
              activeOpacity={0.7}
              disabled={!okMesmo}
              accessibilityRole="button"
            >
              <Text style={styles.sugLabel} numberOfLines={2}>{okMesmo ? `Para ganhar o mesmo ${formatCurrency(lucroLiqBalcaoR)}` : 'Para ganhar o mesmo que no balcão'}</Text>
              <Text style={styles.sugPrice}>{okMesmo ? formatCurrency(sugMantemMargem.preco) : '—'}</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.sugCard}
              onPress={() => usar(minimo.preco)}
              activeOpacity={0.7}
              accessibilityRole="button"
            >
              <Text style={styles.sugLabel} numberOfLines={2}>Para não ter prejuízo (mínimo)</Text>
              <Text style={styles.sugPrice}>{formatCurrency(minimo.preco)}</Text>
            </TouchableOpacity>
          )}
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
            onChangeText={(t) => setPrecoEscolhido((ant) => aceitarDigitacaoDinheiro(ant, t))}
            placeholder="0,00"
            keyboardType="decimal-pad"
            accessibilityLabel={`Preço no ${nomePlat}`}
            {...selecionarTudoAoFocarProps(Platform.OS)}
          />
        </View>
        {campoComSugestao ? (
          <Text style={styles.compNota}>
            Pus a sugestão para lucrar R$ {Math.round((contexto.lucroPerc || 0) * 100)} a cada R$ 100. Ainda não está salvo: mude para o que você cobra e salve.
          </Text>
        ) : null}

        {sim?.resultado && (
          <View style={styles.compCard}>
            <Text style={styles.compTitle}>Do preço de {formatCurrency(numEscolhido)}:</Text>
            {linhasConta.map((l) => (
              <View key={l.chave} style={styles.compRow}>
                <Text style={styles.compVal}>{formatCurrency(l.valor)}</Text>
                <Text style={styles.compLabel}>
                  {l.texto}
                  {l.detalhe ? <Text style={styles.compDetalhe}>{` (${l.detalhe})`}</Text> : null}
                </Text>
              </View>
            ))}
            <View style={styles.compTotalRow}>
              <Text style={styles.compTotalLabel}>Sobra de lucro para você</Text>
              <Text style={[styles.compTotalVal, { color: lucroLiquido >= 0 ? colors.primary : colors.error }]}>
                {formatCurrency(lucroLiquido)}
              </Text>
            </View>
            {lucroLiquido < 0 ? (
              <Text style={styles.alertText}>Com esse preço você perde dinheiro em cada venda no {nomePlat}.</Text>
            ) : precoBalcaoNum > 0 ? (
              <Text style={styles.compNota}>{fraseBalcao}</Text>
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
  // Tour v6 (075): no web `flex: 0` vira o CSS `flex: 0 1 0%` (base ZERO). A
  // janela media a altura pelo conteúdo, mas o conteúdo encolhia para 0 e a
  // janela "Preço no delivery" abria toda em branco. flexBasis 'auto' (longhand,
  // ganha do shorthand no RN-web e no Yoga) mede o conteúdo.
  containerPopup: { flex: 0, flexGrow: 0, flexShrink: 1, flexBasis: 'auto' },
  scrollPopup: { flexGrow: 0, flexShrink: 1, flexBasis: 'auto' },
  content: { padding: compact.cardPadding, maxWidth: 720, alignSelf: 'center', width: '100%' },
  title: { fontSize: compact.sectionTitle, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: 13, lineHeight: compact.bodyLineHeight, color: colors.textSecondary, marginTop: 2, marginBottom: 10 },
  sectionTitle: { fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text, marginBottom: 8 },
  sugRow: { flexDirection: 'row', gap: 8 },
  sugCard: {
    flex: 1, backgroundColor: colors.primary + '0F', paddingVertical: 8, paddingHorizontal: compact.cardPadding,
    borderRadius: compact.radius, borderWidth: 1, borderColor: colors.primary + '33',
  },
  sugLabel: { fontSize: compact.small, lineHeight: 16, color: colors.textSecondary, fontFamily: fontFamily.regular },
  sugPrice: { fontSize: 16, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.primary, marginTop: 4 },
  inputBox: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, alignSelf: 'flex-start',
    minWidth: 140, height: compact.inputHeight, paddingHorizontal: compact.cardPadding,
    borderRadius: compact.radius, borderWidth: 1.5, borderColor: colors.primary,
  },
  inputPrefix: { fontSize: 14, fontFamily: fontFamily.semiBold, color: colors.textSecondary, marginRight: 6 },
  priceInput: { flex: 1, minWidth: 80, fontSize: 16, fontFamily: fontFamily.bold, color: colors.text, paddingVertical: 0 },
  compCard: {
    backgroundColor: colors.surface, padding: compact.cardPadding, borderWidth: 1, borderColor: colors.border,
    borderRadius: compact.radius, marginTop: 12,
  },
  compTitle: { fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text, marginBottom: 4 },
  compRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 2 },
  compLabel: { fontSize: 12, lineHeight: 17, color: colors.textSecondary, flex: 1, fontFamily: fontFamily.regular },
  compVal: { width: 64, fontSize: 12, lineHeight: 17, fontFamily: fontFamily.semiBold, color: colors.text },
  compDetalhe: { fontSize: 12, color: colors.textSecondary },
  compTotalRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderTopWidth: 1, borderTopColor: colors.border, marginTop: 6, paddingTop: 8,
  },
  compTotalLabel: { fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  compTotalVal: { fontSize: 16, fontFamily: fontFamily.bold, fontWeight: '700' },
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
