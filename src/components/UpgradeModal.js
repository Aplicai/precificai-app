import React, { useState, useEffect } from 'react';
import { View, Text, Modal, Pressable, StyleSheet, Platform, ScrollView, ActivityIndicator } from 'react-native';
import Icon from './Icon';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import { PLAN_LABELS, PLAN_PRICES, PLAN_PRICES_ANNUAL, PLAN_BENEFITS } from '../config/plans';
import { startCheckout, verificarAtivacao, abrirNovaAba, marcaPlanoLocal } from '../services/checkout';
import usePlan from '../hooks/usePlan';
import { podeVenderNoApp, vendePelaLoja, mensagemRecursoSemVenda } from '../utils/vendaNoApp';
import { buscarPlanosDaLoja, comprarNaLoja, restaurarCompras } from '../services/assinaturaLoja';
import { syncPlanFromServer, getSubscriptionInfo as getInfoAssinatura } from '../hooks/usePlan';
import { abrirTermosCompletos, abrirPoliticaCompleta } from '../config/textosLegais';

/**
 * UpgradeModal — popup de upgrade reutilizável (Fase 0).
 *
 * Estratégia (regra do fundador): sempre que a pessoa tocar num recurso fora do
 * plano dela, mostrar de forma CLARA as VANTAGENS de assinar, no momento de maior
 * intenção. Persistente mas não chato (sempre há "Agora não").
 *
 * RN Web-safe: Modal + Pressable (não Alert.alert).
 *
 * Props:
 *   visible       bool
 *   onClose       fn
 *   requiredPlan  'pro' | 'ilimitado'  (default 'pro')
 *   title         string — ex: "Delivery é um recurso Pro"
 *   message       string — frase curta de contexto (opcional)
 *   highlights    string[] — bullets de vantagens. Se vazio, usa PLAN_BENEFITS[plano].
 *   onSubscribe   fn — ação do botão "Assinar" (Fase 1: checkout Asaas). Stub por ora.
 *   nativeTitle / nativeMessage — textos do app instalado (opcionais).
 *
 * Android com a Google Play (vendePelaLoja()): UpgradeModalLoja — preço que a
 * loja mostra, compra pela Google, "Restaurar compras". Nada de Asaas.
 * App instalado sem loja (podeVenderNoApp() === false, iOS hoje): nada de
 * preço, ciclo, botão de assinar ou link de pagamento. Só explica que o recurso
 * faz parte do Pro e que a assinatura pelo app chega em breve.
 */
export default function UpgradeModal({
  visible,
  onClose,
  requiredPlan = 'pro',
  title,
  message,
  highlights,
  onSubscribe,
  defaultCiclo = 'mensal',
  ctaLabel,
  nativeTitle,
  nativeMessage,
}) {
  if (!podeVenderNoApp()) {
    return (
      <AvisoSemVenda
        visible={visible}
        onClose={onClose}
        requiredPlan={requiredPlan}
        title={nativeTitle || title}
        message={nativeMessage}
        highlights={highlights}
      />
    );
  }
  if (vendePelaLoja()) {
    return (
      <UpgradeModalLoja
        visible={visible}
        onClose={onClose}
        requiredPlan={requiredPlan}
        title={title}
        message={message}
        highlights={highlights}
        ctaLabel={ctaLabel}
      />
    );
  }
  return (
    <UpgradeModalVenda
      visible={visible}
      onClose={onClose}
      requiredPlan={requiredPlan}
      title={title}
      message={message}
      highlights={highlights}
      onSubscribe={onSubscribe}
      defaultCiclo={defaultCiclo}
      ctaLabel={ctaLabel}
    />
  );
}

/** App instalado: aviso neutro, sem preço nem compra (política das lojas). */
function AvisoSemVenda({ visible, onClose, requiredPlan, title, message, highlights }) {
  const planLabel = PLAN_LABELS[requiredPlan] || 'Pro';
  const benefits = (highlights && highlights.length > 0) ? highlights : (PLAN_BENEFITS[requiredPlan] || []);
  return (
    <Modal visible={!!visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.card} onPress={() => {}}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'stretch' }}>
            <View style={styles.header}>
              <View style={styles.iconCircle}>
                <Icon name="lock" size={22} color="#fff" />
              </View>
              <View style={styles.planTag}>
                <Icon name="zap" size={11} color={colors.primary} />
                <Text style={styles.planTagText}>{planLabel.toUpperCase()}</Text>
              </View>
            </View>
            <Text style={styles.title}>{title || `Recurso do plano ${planLabel}`}</Text>
            <Text style={styles.message}>{message || mensagemRecursoSemVenda(planLabel)}</Text>
            {benefits.length > 0 && (
              <View style={styles.benefitsCard}>
                <Text style={styles.benefitsTitle}>O que faz parte do {planLabel}</Text>
                {benefits.map((b, i) => (
                  <View key={i} style={styles.benefitRow}>
                    <View style={styles.benefitCheck}>
                      <Icon name="check" size={12} color="#fff" />
                    </View>
                    <Text style={styles.benefitText}>{b}</Text>
                  </View>
                ))}
              </View>
            )}
            <Pressable
              style={({ pressed }) => [styles.btnPrimary, pressed && { opacity: 0.85 }]}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Entendi"
            >
              <Text style={styles.btnPrimaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Entendi</Text>
            </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/**
 * Android: assinatura pela Google Play (RevenueCat). O preço vem da loja (moeda
 * e impostos da conta Google da pessoa); o anual abre selecionado. Depois da
 * compra o servidor confere no RevenueCat e grava em `subscriptions`; o modal
 * fecha quando o plano pago chega pelo syncPlanFromServer.
 */
function UpgradeModalLoja({ visible, onClose, requiredPlan = 'pro', title, message, highlights, ctaLabel }) {
  const planLabel = PLAN_LABELS[requiredPlan] || 'Pro';
  const benefits = (highlights && highlights.length > 0) ? highlights : (PLAN_BENEFITS[requiredPlan] || []);
  const [planos, setPlanos] = useState(null); // { mensal, anual, economiaPct }
  const [carregando, setCarregando] = useState(false);
  const [ciclo, setCiclo] = useState('anual');
  const [comprando, setComprando] = useState(false);
  const [restaurando, setRestaurando] = useState(false);
  const [erro, setErro] = useState('');
  const [recado, setRecado] = useState('');

  const carregar = async () => {
    setErro('');
    setCarregando(true);
    const r = await buscarPlanosDaLoja();
    setCarregando(false);
    if (!r.ok) { setPlanos(null); setErro(r.erro || 'Os planos não carregaram.'); return; }
    setPlanos(r);
    setCiclo(r.anual ? 'anual' : 'mensal');
  };

  useEffect(() => {
    if (!visible) return;
    setRecado('');
    carregar();
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // Espera o servidor gravar a assinatura (webhook ou a conferência pedida pelo app).
  const esperarPlanoPago = async () => {
    for (let i = 0; i < 6; i += 1) {
      await syncPlanFromServer();
      const { status, expiresAt } = getInfoAssinatura();
      const valido = !expiresAt || new Date(expiresAt) > new Date();
      if ((status === 'active' || status === 'past_due' || status === 'canceled') && valido && status) return true;
      await new Promise((ok) => setTimeout(ok, 2000));
    }
    return false;
  };

  const assinar = async () => {
    const escolhido = ciclo === 'anual' ? planos?.anual : planos?.mensal;
    if (!escolhido) return;
    setErro('');
    setRecado('');
    setComprando(true);
    const r = await comprarNaLoja(escolhido.pacote);
    if (!r.ok) {
      setComprando(false);
      if (r.cancelado) return;
      if (r.pendente) { setRecado(r.erro); return; }
      setErro(r.erro || 'Não foi possível concluir a assinatura.');
      return;
    }
    const liberou = await esperarPlanoPago();
    setComprando(false);
    if (liberou) { if (onClose) onClose(); return; }
    setRecado('Compra feita! A liberação do Pro pode levar até 1 minuto. Pode fechar: o app avisa quando entrar.');
  };

  const restaurar = async () => {
    setErro('');
    setRecado('');
    setRestaurando(true);
    const r = await restaurarCompras();
    if (!r.ok) { setRestaurando(false); setErro(r.erro || 'Não foi possível restaurar.'); return; }
    if (!r.ativo) { setRestaurando(false); setRecado('Não encontramos uma assinatura ativa nesta conta da Google Play.'); return; }
    const liberou = await esperarPlanoPago();
    setRestaurando(false);
    if (liberou) { if (onClose) onClose(); return; }
    setRecado('Assinatura encontrada. A liberação pode levar até 1 minuto.');
  };

  const ocupado = comprando || restaurando;
  const escolhido = ciclo === 'anual' ? planos?.anual : planos?.mensal;

  return (
    <Modal visible={!!visible} transparent animationType="fade" onRequestClose={ocupado ? undefined : onClose}>
      <Pressable style={styles.overlay} onPress={ocupado ? undefined : onClose}>
        <Pressable style={styles.card} onPress={() => {}}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'stretch' }}>
            <View style={styles.header}>
              <View style={styles.iconCircle}>
                <Icon name="lock" size={22} color="#fff" />
              </View>
              <View style={styles.planTag}>
                <Icon name="zap" size={11} color={colors.primary} />
                <Text style={styles.planTagText}>{planLabel.toUpperCase()}</Text>
              </View>
            </View>

            <Text style={styles.title}>{title || `Assine o ${planLabel}`}</Text>
            {!!message && <Text style={styles.message}>{message}</Text>}

            <View style={styles.benefitsCard}>
              <Text style={styles.benefitsTitle}>Depois dos 7 dias grátis, a assinatura mantém tudo liberado</Text>
              {benefits.map((b, i) => (
                <View key={i} style={styles.benefitRow}>
                  <View style={styles.benefitCheck}>
                    <Icon name="check" size={12} color="#fff" />
                  </View>
                  <Text style={styles.benefitText}>{b}</Text>
                </View>
              ))}
            </View>

            {carregando && (
              <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={colors.primary} />
              </View>
            )}

            {!carregando && planos && (
              <View style={styles.cycleRow}>
                {!!planos.mensal && (
                  <Pressable
                    style={[styles.cycleCard, ciclo === 'mensal' && styles.cycleCardActive]}
                    onPress={() => setCiclo('mensal')}
                    disabled={ocupado}
                    accessibilityRole="button"
                    accessibilityState={{ selected: ciclo === 'mensal' }}
                    accessibilityLabel={`Mensal, ${planos.mensal.preco} por mês`}
                  >
                    <Text style={[styles.cycleLabel, ciclo === 'mensal' && styles.cycleLabelActive]}>Mensal</Text>
                    <Text style={[styles.cyclePrice, ciclo === 'mensal' && styles.cyclePriceActive]}>
                      {planos.mensal.preco}<Text style={styles.cyclePer}>/mês</Text>
                    </Text>
                    <Text style={styles.cycleHint}>renova todo mês</Text>
                  </Pressable>
                )}
                {!!planos.anual && (
                  <Pressable
                    style={[styles.cycleCard, ciclo === 'anual' && styles.cycleCardActive]}
                    onPress={() => setCiclo('anual')}
                    disabled={ocupado}
                    accessibilityRole="button"
                    accessibilityState={{ selected: ciclo === 'anual' }}
                    accessibilityLabel={`Anual, ${planos.anual.preco} por ano`}
                  >
                    {!!planos.economiaPct && (
                      <View style={styles.cycleBadge}><Text style={styles.cycleBadgeText}>-{planos.economiaPct}%</Text></View>
                    )}
                    <Text style={[styles.cycleLabel, ciclo === 'anual' && styles.cycleLabelActive]}>Anual</Text>
                    <Text style={[styles.cyclePrice, ciclo === 'anual' && styles.cyclePriceActive]}>
                      {planos.anual.preco}<Text style={styles.cyclePer}>/ano</Text>
                    </Text>
                    <Text style={styles.cycleHint}>
                      {planos.anual.porMes ? `${planos.anual.porMes}/mês` : 'renova todo ano'}
                    </Text>
                  </Pressable>
                )}
              </View>
            )}

            {!!erro && <Text style={styles.errText}>{erro}</Text>}
            {!!recado && <Text style={styles.recado}>{recado}</Text>}

            {!carregando && !planos ? (
              <Pressable
                style={({ pressed }) => [styles.btnPrimary, pressed && { opacity: 0.85 }]}
                onPress={carregar}
                accessibilityRole="button"
              >
                <Icon name="refresh-cw" size={16} color="#fff" />
                <Text style={styles.btnPrimaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Tentar de novo</Text>
              </Pressable>
            ) : (
              <Pressable
                style={({ pressed }) => [styles.btnPrimary, (pressed || ocupado || carregando) && { opacity: 0.85 }]}
                onPress={assinar}
                disabled={ocupado || carregando || !escolhido}
                accessibilityRole="button"
                accessibilityLabel={ctaLabel || `Assinar plano ${planLabel}`}
              >
                {comprando ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Icon name="zap" size={16} color="#fff" />
                    <Text style={styles.btnPrimaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{ctaLabel || `Assinar ${planLabel}`}</Text>
                  </>
                )}
              </Pressable>
            )}

            {/* Transparência exigida pela Google Play: renovação automática e como cancelar. */}
            <Text style={styles.lojaAviso}>
              {escolhido
                ? `${escolhido.preco} por ${ciclo === 'anual' ? 'ano' : 'mês'}, cobrado pela Google Play. `
                : 'Cobrança pela Google Play. '}
              A assinatura renova sozinha até você cancelar em Play Store › Pagamentos e assinaturas. Cancelando, o acesso continua até o fim do período pago.
            </Text>
            <View style={styles.lojaLinks}>
              <Pressable onPress={abrirTermosCompletos} accessibilityRole="link" hitSlop={8}>
                <Text style={styles.lojaLink}>Termos de uso</Text>
              </Pressable>
              <Text style={styles.lojaLinkSep}>·</Text>
              <Pressable onPress={abrirPoliticaCompleta} accessibilityRole="link" hitSlop={8}>
                <Text style={styles.lojaLink}>Privacidade</Text>
              </Pressable>
              <Text style={styles.lojaLinkSep}>·</Text>
              <Pressable onPress={restaurar} disabled={ocupado} accessibilityRole="button" hitSlop={8}>
                <Text style={styles.lojaLink}>{restaurando ? 'Restaurando…' : 'Restaurar compras'}</Text>
              </Pressable>
            </View>

            <Pressable style={styles.btnSecondary} onPress={onClose} disabled={ocupado} accessibilityRole="button">
              <Text style={styles.btnSecondaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Agora não</Text>
            </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function UpgradeModalVenda({
  visible,
  onClose,
  requiredPlan = 'pro',
  title,
  message,
  highlights,
  onSubscribe,
  defaultCiclo = 'mensal',
  ctaLabel,
}) {
  const planLabel = PLAN_LABELS[requiredPlan] || 'Pro';
  const monthly = PLAN_PRICES[requiredPlan];
  const annual = PLAN_PRICES_ANNUAL[requiredPlan];
  const fmt = (v) => `R$ ${Number(v).toFixed(2).replace('.', ',')}`;

  const [ciclo, setCiclo] = useState(defaultCiclo); // 'mensal' | 'anual'
  // Cada abertura começa no ciclo pedido por quem chamou (a renovação do anual
  // abre em "anual"; os cadeados abrem em "mensal").
  useEffect(() => { if (visible) { setCiclo(defaultCiclo); setErro(''); setAguardando(null); setRecado(''); } }, [visible, defaultCiclo]);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState('');
  // Depois de "Assinar": o pagamento abre em OUTRA aba e o modal não some mais.
  // Antes ele fechava em silêncio — com pop-up bloqueado a pessoa ficava sem
  // nada; e sem o redirecionamento do Asaas ninguém dizia se deu certo.
  const [aguardando, setAguardando] = useState(null); // { url, aberto, marcaAntes }
  const [verificando, setVerificando] = useState(false);
  const [recado, setRecado] = useState('');

  // Fecha sozinho quando o plano muda (a aba original detecta a ativação).
  const { plano: planoAtual, planExpiresAt } = usePlan();
  useEffect(() => {
    if (!aguardando) return;
    const agora = marcaPlanoLocal(planoAtual, planExpiresAt);
    if (agora !== aguardando.marcaAntes && !agora.startsWith('free|')) { if (onClose) onClose(); }
  }, [aguardando, planoAtual, planExpiresAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleVerificar = async () => {
    if (!aguardando) return;
    setRecado('');
    setVerificando(true);
    const r = await verificarAtivacao(aguardando.marcaAntes);
    setVerificando(false);
    if (r.ativou) { if (onClose) onClose(); return; }
    setRecado(r.erro || 'Ainda não chegou a confirmação. Depois de pagar pode levar até 1 minuto; no Pix, aguarde a compensação. Pode fechar: avisamos aqui quando entrar.');
  };

  // Vantagens: usa as passadas ou cai no padrão do plano (sempre comunica valor).
  const benefits = (highlights && highlights.length > 0)
    ? highlights
    : (PLAN_BENEFITS[requiredPlan] || []);

  const handleSubscribe = async () => {
    setErro('');
    // onSubscribe (override opcional) recebe o ciclo escolhido.
    if (onSubscribe) {
      onSubscribe(ciclo);
      return;
    }
    setLoading(true);
    const r = await startCheckout(requiredPlan, ciclo);
    setLoading(false);
    if (r.ok) {
      if (Platform.OS === 'web') {
        setAguardando({ url: r.url, aberto: r.aberto !== false, marcaAntes: r.marcaAntes });
      } else if (onClose) {
        onClose();
      }
    } else {
      setErro(r.error || 'Não foi possível iniciar a assinatura. Tente novamente.');
    }
  };

  return (
    <Modal visible={!!visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.card} onPress={() => {}}>
          {aguardando ? (
            <View>
              <View style={styles.header}>
                <View style={styles.iconCircle}>
                  <Icon name={aguardando.aberto ? 'external-link' : 'alert-triangle'} size={22} color="#fff" />
                </View>
              </View>
              <Text style={styles.title}>
                {aguardando.aberto ? 'Pagamento aberto em outra aba' : 'O navegador bloqueou a aba do pagamento'}
              </Text>
              <Text style={styles.message}>
                {aguardando.aberto
                  ? 'Finalize o pagamento na aba que abriu. Esta tela percebe sozinha quando ele entrar; se preferir, confira pelo botão.'
                  : 'Toque em "Abrir pagamento" para abrir a página do Asaas. Depois de pagar, volte aqui.'}
              </Text>
              {!!recado && <Text style={styles.recado}>{recado}</Text>}
              {!aguardando.aberto && (
                <Pressable
                  style={({ pressed }) => [styles.btnPrimary, pressed && { opacity: 0.85 }]}
                  onPress={() => { if (abrirNovaAba(aguardando.url)) setAguardando(a => ({ ...a, aberto: true })); }}
                  accessibilityRole="button"
                  accessibilityLabel="Abrir pagamento"
                >
                  <Icon name="external-link" size={16} color="#fff" />
                  <Text style={styles.btnPrimaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Abrir pagamento</Text>
                </Pressable>
              )}
              <Pressable
                style={({ pressed }) => [aguardando.aberto ? styles.btnPrimary : styles.btnOutline, (pressed || verificando) && { opacity: 0.85 }]}
                onPress={handleVerificar}
                disabled={verificando}
                accessibilityRole="button"
                accessibilityLabel="Já paguei, verificar agora"
              >
                {verificando ? (
                  <ActivityIndicator size="small" color={aguardando.aberto ? '#fff' : colors.primary} />
                ) : (
                  <>
                    <Icon name="refresh-cw" size={16} color={aguardando.aberto ? '#fff' : colors.primary} />
                    <Text style={aguardando.aberto ? styles.btnPrimaryText : styles.btnOutlineText}>Já paguei — verificar</Text>
                  </>
                )}
              </Pressable>
              {aguardando.aberto && (
                <Pressable style={styles.btnSecondary} onPress={() => abrirNovaAba(aguardando.url)} accessibilityRole="button">
                  <Text style={styles.btnSecondaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Abrir o pagamento de novo</Text>
                </Pressable>
              )}
              <Pressable style={styles.btnSecondary} onPress={onClose} accessibilityRole="button">
                <Text style={styles.btnSecondaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Fechar</Text>
              </Pressable>
            </View>
          ) : (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'stretch' }}>
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.iconCircle}>
                <Icon name="lock" size={22} color="#fff" />
              </View>
              <View style={styles.planTag}>
                <Icon name="zap" size={11} color={colors.primary} />
                <Text style={styles.planTagText}>{planLabel.toUpperCase()}</Text>
              </View>
            </View>

            <Text style={styles.title}>{title || `Recurso do plano ${planLabel}`}</Text>
            {!!message && <Text style={styles.message}>{message}</Text>}

            {/* Vantagens */}
            <View style={styles.benefitsCard}>
              <Text style={styles.benefitsTitle}>Depois dos 7 dias grátis, a assinatura mantém tudo liberado</Text>
              {benefits.map((b, i) => (
                <View key={i} style={styles.benefitRow}>
                  <View style={styles.benefitCheck}>
                    <Icon name="check" size={12} color="#fff" />
                  </View>
                  <Text style={styles.benefitText}>{b}</Text>
                </View>
              ))}
            </View>

            {/* Seleção de ciclo */}
            <View style={styles.cycleRow}>
              <Pressable
                style={[styles.cycleCard, ciclo === 'mensal' && styles.cycleCardActive]}
                onPress={() => setCiclo('mensal')}
                accessibilityRole="button"
                accessibilityState={{ selected: ciclo === 'mensal' }}
              >
                <Text style={[styles.cycleLabel, ciclo === 'mensal' && styles.cycleLabelActive]}>Mensal</Text>
                <Text style={[styles.cyclePrice, ciclo === 'mensal' && styles.cyclePriceActive]}>
                  {fmt(monthly)}<Text style={styles.cyclePer}>/mês</Text>
                </Text>
                <Text style={styles.cycleHint}>no cartão</Text>
              </Pressable>

              <Pressable
                style={[styles.cycleCard, ciclo === 'anual' && styles.cycleCardActive]}
                onPress={() => setCiclo('anual')}
                accessibilityRole="button"
                accessibilityState={{ selected: ciclo === 'anual' }}
              >
                <View style={styles.cycleBadge}><Text style={styles.cycleBadgeText}>-17%</Text></View>
                <Text style={[styles.cycleLabel, ciclo === 'anual' && styles.cycleLabelActive]}>Anual</Text>
                <Text style={[styles.cyclePrice, ciclo === 'anual' && styles.cyclePriceActive]}>
                  {fmt(annual)}<Text style={styles.cyclePer}>/ano</Text>
                </Text>
                <Text style={styles.cycleHint}>no Pix · 2 meses grátis</Text>
              </Pressable>
            </View>

            {/* Reasseguramento — reduz risco percebido na decisão (conversão). */}
            <View style={styles.reassureRow}>
              <Icon name="shield" size={12} color={colors.success} />
              <Text style={styles.reassureText}>
                Cancele quando quiser · você mantém o acesso até o fim do período pago
              </Text>
            </View>

            {!!erro && <Text style={styles.errText}>{erro}</Text>}

            {/* CTA */}
            <Pressable
              style={({ pressed }) => [styles.btnPrimary, (pressed || loading) && { opacity: 0.85 }]}
              onPress={handleSubscribe}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel={ctaLabel || `Assinar plano ${planLabel}`}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Icon name="zap" size={16} color="#fff" />
                  <Text style={styles.btnPrimaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{ctaLabel || `Assinar ${planLabel}`}</Text>
                </>
              )}
            </Pressable>

            <Pressable style={styles.btnSecondary} onPress={onClose} disabled={loading} accessibilityRole="button">
              <Text style={styles.btnSecondaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Agora não</Text>
            </Pressable>
          </ScrollView>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  lojaAviso: {
    fontSize: 11,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    lineHeight: 16,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  lojaLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.xs,
  },
  lojaLink: {
    fontSize: 12,
    fontFamily: fontFamily.medium,
    color: colors.primary,
    textDecorationLine: 'underline',
    paddingVertical: 6,
  },
  lojaLinkSep: { fontSize: 12, color: colors.textSecondary },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '92%',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...Platform.select({
      web: { boxShadow: '0 24px 70px rgba(0,0,0,0.28)' },
      default: { elevation: 16 },
    }),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  iconCircle: {
    width: 48,
    height: 44,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary + '14',
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  planTagText: {
    fontSize: 11,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.primary,
    letterSpacing: 0.5,
  },
  title: {
    fontSize: fonts.title,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.text,
    marginTop: spacing.xs,
  },
  message: {
    fontSize: fonts.small,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    marginTop: 4,
    lineHeight: 20,
  },
  benefitsCard: {
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.md,
    gap: 10,
  },
  benefitsTitle: {
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 2,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  benefitCheck: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  benefitText: {
    flex: 1,
    fontSize: fonts.small,
    fontFamily: fontFamily.regular,
    color: colors.text,
    lineHeight: 19,
  },
  cycleRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: spacing.md,
  },
  cycleCard: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  cycleCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary + '0F',
  },
  cycleBadge: {
    position: 'absolute',
    top: -9,
    backgroundColor: colors.success,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  cycleBadgeText: {
    fontSize: 10,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: '#fff',
  },
  cycleLabel: {
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  cycleLabelActive: {
    color: colors.primary,
  },
  cyclePrice: {
    fontSize: 20,
    fontFamily: fontFamily.bold,
    fontWeight: '800',
    color: colors.text,
    marginTop: 2,
  },
  cyclePriceActive: {
    color: colors.primary,
  },
  cyclePer: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.medium,
    color: colors.textSecondary,
  },
  cycleHint: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
  errText: {
    fontSize: fonts.small,
    fontFamily: fontFamily.regular,
    color: colors.error || colors.danger || '#e11d48',
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  reassureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  reassureText: {
    flex: 1,
    fontSize: fonts.tiny,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  btnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    paddingVertical: 11,
    minHeight: 44,
    marginTop: spacing.md,
  },
  btnPrimaryText: {
    fontSize: fonts.regular,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: '#fff',
  },
  recado: {
    fontSize: fonts.small,
    color: colors.textSecondary,
    lineHeight: 18,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  btnOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: borderRadius.md,
    paddingVertical: 12,
    marginBottom: spacing.sm,
  },
  btnOutlineText: {
    color: colors.primary,
    fontSize: fonts.regular,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
  },
  btnSecondary: {
    paddingVertical: 12,
    marginTop: 4,
    alignItems: 'center',
  },
  btnSecondaryText: {
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    color: colors.textSecondary,
  },
});
