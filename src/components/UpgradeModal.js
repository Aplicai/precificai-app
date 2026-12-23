import React, { useState, useEffect } from 'react';
import { View, Text, Modal, Pressable, StyleSheet, Platform, ScrollView, ActivityIndicator, useWindowDimensions } from 'react-native';
import Icon from './Icon';
import { colors, spacing, fonts, fontFamily, borderRadius, compact } from '../utils/theme';
import { PLAN_LABELS, PLAN_PRICES, PLAN_PRICES_ANNUAL, PLAN_BENEFITS } from '../config/plans';
import { startCheckout, verificarAtivacao, abrirNovaAba, marcaPlanoLocal } from '../services/checkout';
import usePlan from '../hooks/usePlan';
import { podeVenderNoApp, vendePelaLoja, mensagemRecursoSemVenda } from '../utils/vendaNoApp';
import { buscarPlanosDaLoja, comprarNaLoja, restaurarCompras } from '../services/assinaturaLoja';
import { fraseValorPorDia } from '../utils/lojaRegras';
import { syncPlanFromServer, getSubscriptionInfo as getInfoAssinatura } from '../hooks/usePlan';
import { abrirTermosCompletos, abrirPoliticaCompleta } from '../config/textosLegais';
import PreciReacao from './preci/PreciReacao';
import PreciBalao from './preci/PreciBalao';
import { reacaoDe } from './preci/reacoes';

/**
 * Tour v5 (298): no Plano/Assinar a Precí (cofrinho) é quem explica por que
 * assinar vale a pena. Preço, planos e compra não mudam; só o topo virou ela.
 */
const FALA_PLANO = 'Com a assinatura o app fica todo liberado e você nunca mais vende no prejuízo sem saber';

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
          <ScrollView style={styles.rolagem} showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'stretch' }}>
            <View style={styles.topoAmigavel}>
              <PreciReacao naJanela reacao={reacaoDe('plano')} tamanho={80} style={styles.preciPlano} />
              <Text style={styles.titleAmigavel}>{title || `Isso faz parte da assinatura`}</Text>
              <PreciBalao texto={message || mensagemRecursoSemVenda(planLabel)} rabo="nenhum" compacto style={styles.balaoPlano} />
            </View>
            {benefits.length > 0 && (
              <ListaGanhos />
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
 * Rodada 5 (H45): o que a pessoa ganha, em 4 linhas curtas com ícone. Texto de
 * confeiteira para confeiteira, sem "módulo" nem lista de contrato.
 */
const GANHOS = [
  { icon: 'tag', texto: 'Preço certo para todos os seus produtos' },
  { icon: 'truck', texto: 'Preço para iFood e outros apps de entrega' },
  { icon: 'shopping-cart', texto: 'Lista de compras e fichas técnicas em PDF' },
  { icon: 'bar-chart-2', texto: 'Relatórios: quanto você lucra e o que vende mais' },
];

function ListaGanhos() {
  return (
    <View style={styles.ganhos}>
      {GANHOS.map((g) => (
        <View key={g.icon} style={styles.ganhoLinha}>
          <View style={styles.ganhoIcone}>
            <Icon name={g.icon} size={16} color={colors.primary} duotone={false} />
          </View>
          <Text style={styles.ganhoTexto}>{g.texto}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Android: assinatura pela Google Play (RevenueCat). O preço vem da loja (moeda
 * e impostos da conta Google da pessoa); o anual abre selecionado. Depois da
 * compra o servidor confere no RevenueCat e grava em `subscriptions`; o modal
 * fecha quando o plano pago chega pelo syncPlanFromServer.
 */
function UpgradeModalLoja({ visible, onClose, title, message, ctaLabel }) {
  const [planos, setPlanos] = useState(null); // { mensal, anual, economiaPct }
  const [carregando, setCarregando] = useState(false);
  const [ciclo, setCiclo] = useState('mensal');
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
    setCiclo(r.mensal ? 'mensal' : 'anual');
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
  const precoMes = planos?.mensal?.preco || null;
  // Rodada 6 (H38): preço como vantagem, com o valor real do mês (da loja ou do plano).
  const fraseDia = fraseValorPorDia(planos?.mensal?.valor || PLAN_PRICES.pro);

  return (
    <Modal visible={!!visible} transparent animationType="fade" onRequestClose={ocupado ? undefined : onClose}>
      <Pressable style={styles.overlay} onPress={ocupado ? undefined : onClose}>
        <Pressable style={styles.card} onPress={() => {}}>
          <ScrollView style={styles.rolagem} showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'stretch' }}>
            {/* Rodada 5 (H45): tela de assinatura amigável. Um plano só, o que a
                pessoa ganha, preço por mês claro, 7 dias grátis, sem vermelho. */}
            <View style={styles.topoAmigavel}>
              <PreciReacao naJanela reacao={reacaoDe('plano')} tamanho={80} style={styles.preciPlano} />
              <Text style={styles.titleAmigavel} numberOfLines={2}>{title || 'Precificaí Pro'}</Text>
              {!!fraseDia && <Text style={styles.fraseDia}>{fraseDia}</Text>}
              <PreciBalao texto={message || FALA_PLANO} rabo="nenhum" compacto style={styles.balaoPlano} />
            </View>

            <ListaGanhos />

            {carregando && (
              <View style={{ paddingVertical: 12, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={colors.primary} />
              </View>
            )}

            {!carregando && planos && (
              <View style={styles.precoCaixa}>
                <Text style={styles.precoLinha}>
                  <Text style={styles.precoValor}>{escolhido?.preco || precoMes}</Text>
                  <Text style={styles.precoPer}>{ciclo === 'anual' ? ' por ano' : ' por mês'}</Text>
                </Text>
                <Text style={styles.precoSub}>7 dias grátis com tudo liberado. Cancele quando quiser.</Text>
                {!!planos.mensal && !!planos.anual && (
                  <View style={styles.cicloLinha}>
                    {[
                      { k: 'mensal', rotulo: 'Por mês' },
                      { k: 'anual', rotulo: planos.economiaPct ? `Por ano (−${planos.economiaPct}%)` : 'Por ano' },
                    ].map((c) => (
                      <Pressable
                        key={c.k}
                        style={[styles.cicloPilula, ciclo === c.k && styles.cicloPilulaAtiva]}
                        onPress={() => setCiclo(c.k)}
                        disabled={ocupado}
                        accessibilityRole="button"
                        accessibilityState={{ selected: ciclo === c.k }}
                        accessibilityLabel={c.k === 'anual' ? `Pagar por ano, ${planos.anual.preco}` : `Pagar por mês, ${planos.mensal.preco}`}
                      >
                        <Text style={[styles.cicloPilulaTexto, ciclo === c.k && styles.cicloPilulaTextoAtivo]} numberOfLines={1}>{c.rotulo}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
                {ciclo === 'anual' && planos.anual?.porMes ? (
                  <Text style={styles.precoSub}>Sai a {planos.anual.porMes} por mês.</Text>
                ) : null}
              </View>
            )}

            {/* Rodada 5 (H38): sem o preço da loja (fora da Play Store ou sem
                internet), mostra o preço do plano para a pessoa saber quanto é. */}
            {!carregando && !planos && PLAN_PRICES.pro > 0 && (
              <View style={styles.precoCaixa}>
                <Text style={styles.precoLinha}>
                  <Text style={styles.precoValor}>{`R$ ${PLAN_PRICES.pro.toFixed(2).replace('.', ',')}`}</Text>
                  <Text style={styles.precoPer}> por mês na Play Store</Text>
                </Text>
                <Text style={styles.precoSub}>7 dias grátis com tudo liberado. Cancele quando quiser.</Text>
              </View>
            )}

            {/* Rodada 6 (H38): a compra na loja grava em `subscriptions` (revenuecat-webhook,
                app_user_id = id do Supabase) e o site lê a mesma tabela (usePlan),
                por isso a assinatura vale também no computador. */}
            <View style={styles.webAviso}>
              <Icon name="monitor" size={14} color={colors.textSecondary} duotone={false} />
              <Text style={styles.webAvisoTexto}>
                Use a mesma conta no computador: entre em app.precificaiapp.com com o mesmo e-mail.
              </Text>
            </View>

            {/* Fora da loja (ou sem internet): recado neutro, nada de vermelho. */}
            {!!erro && (
              <View style={styles.recadoNeutro}>
                <Icon name="info" size={16} color={colors.textSecondary} duotone={false} />
                <Text style={styles.recadoNeutroTexto}>{erro}</Text>
              </View>
            )}
            {!!recado && <Text style={styles.recado}>{recado}</Text>}

            {!carregando && !planos ? (
              <Pressable
                style={({ pressed }) => [styles.btnOutline, { marginTop: 12, marginBottom: 0 }, pressed && { opacity: 0.85 }]}
                onPress={carregar}
                accessibilityRole="button"
              >
                <Icon name="refresh-cw" size={15} color={colors.primary} duotone={false} />
                <Text style={styles.btnOutlineText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Tentar de novo</Text>
              </Pressable>
            ) : (
              <Pressable
                style={({ pressed }) => [styles.btnPrimary, (pressed || ocupado || carregando) && { opacity: 0.85 }]}
                onPress={assinar}
                disabled={ocupado || carregando || !escolhido}
                accessibilityRole="button"
                accessibilityLabel={ctaLabel || 'Assinar agora'}
              >
                {comprando ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.btnPrimaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{ctaLabel || 'Assinar agora'}</Text>
                )}
              </Pressable>
            )}

            <Pressable style={styles.btnSecondary} onPress={onClose} disabled={ocupado} accessibilityRole="button">
              <Text style={styles.btnSecondaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Agora não</Text>
            </Pressable>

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
  // Tour desktop v6 (#096): no computador a janela do plano tinha largura de celular.
  const { width: larguraJanela } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && larguraJanela >= 1024;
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
        <Pressable style={[styles.card, desktop && styles.cardDesktop]} onPress={() => {}}>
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
                  : 'Toque em “Abrir pagamento” para abrir a página do Asaas. Depois de pagar, volte aqui.'}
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
          <ScrollView style={styles.rolagem} showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'stretch' }}>
            {/* Rodada 5 (H45): mesmo topo amigável da versão da loja. */}
            <View style={styles.topoAmigavel}>
              <PreciReacao naJanela reacao={reacaoDe('plano')} tamanho={80} style={styles.preciPlano} />
              <Text style={styles.titleAmigavel}>{title || 'Continue com tudo liberado'}</Text>
              <PreciBalao texto={message || FALA_PLANO} rabo="nenhum" compacto style={styles.balaoPlano} />
            </View>

            {highlights && highlights.length > 0 ? (
              <View style={styles.ganhos}>
                {benefits.map((b, i) => (
                  <View key={i} style={styles.ganhoLinha}>
                    <View style={styles.ganhoIcone}>
                      <Icon name="check" size={14} color={colors.primary} duotone={false} />
                    </View>
                    <Text style={styles.ganhoTexto}>{b}</Text>
                  </View>
                ))}
              </View>
            ) : <ListaGanhos />}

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
              <Icon name="shield" size={12} color={colors.success} duotone={false} />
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
              accessibilityLabel={ctaLabel || 'Assinar agora'}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.btnPrimaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{ctaLabel || 'Assinar agora'}</Text>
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
  // Rodada 5 (H45): topo e lista de ganhos amigáveis, compactos.
  topoAmigavel: { alignItems: 'center', marginBottom: 4 },
  preciPlano: { alignSelf: 'center', marginBottom: 2 },
  balaoPlano: { alignSelf: 'stretch', marginTop: 8 },
  iconeAmigavel: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.yellowPale,
    alignItems: 'center', justifyContent: 'center', marginBottom: 8,
  },
  titleAmigavel: {
    // Tour 6 (H47): largura total + sem fontWeight (no Android o peso com o
    // DM Sans caía no Roboto e a 2ª linha do título era cortada).
    fontSize: compact.screenTitle, lineHeight: 26, fontFamily: fontFamily.bold,
    color: colors.text, textAlign: 'center', alignSelf: 'stretch',
  },
  fraseDia: {
    fontSize: 13, lineHeight: 18, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.primary, textAlign: 'center', marginTop: 4,
  },
  webAviso: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 10, paddingHorizontal: 2 },
  webAvisoTexto: { flex: 1, fontSize: 12, lineHeight: 17, fontFamily: fontFamily.regular, color: colors.textSecondary },
  messageAmigavel: {
    fontSize: 13, lineHeight: compact.bodyLineHeight, fontFamily: fontFamily.regular,
    color: colors.textSecondary, textAlign: 'center', marginTop: 4, paddingHorizontal: 4,
  },
  ganhos: { marginTop: 12, gap: 8 },
  ganhoLinha: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ganhoIcone: {
    width: 30, height: 30, borderRadius: 8,
    backgroundColor: colors.primary + '0F',
    alignItems: 'center', justifyContent: 'center',
  },
  ganhoTexto: { flex: 1, fontSize: compact.body, lineHeight: 19, fontFamily: fontFamily.regular, color: colors.text },
  precoCaixa: {
    marginTop: 14, borderRadius: 12, padding: compact.cardPadding,
    backgroundColor: colors.primary + '0F', alignItems: 'center',
  },
  precoLinha: { textAlign: 'center' },
  precoValor: { fontSize: compact.valueHero, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.primary },
  precoPer: { fontSize: 14, fontFamily: fontFamily.medium, color: colors.textSecondary },
  precoSub: { fontSize: 12, lineHeight: 17, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 4, textAlign: 'center' },
  cicloLinha: { flexDirection: 'row', gap: 8, marginTop: 10 },
  cicloPilula: {
    minHeight: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: 'center',
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  cicloPilulaAtiva: { borderColor: colors.primary, backgroundColor: colors.primary },
  cicloPilulaTexto: { fontSize: 12, fontFamily: fontFamily.semiBold, color: colors.textSecondary },
  cicloPilulaTextoAtivo: { color: '#fff' },
  recadoNeutro: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 12,
    backgroundColor: colors.surfaceTint, borderRadius: 10, padding: 10,
  },
  recadoNeutroTexto: { flex: 1, fontSize: 13, lineHeight: 18, fontFamily: fontFamily.regular, color: colors.text },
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
  // Tour 8 (H43): sem encolher, o ScrollView ficava da altura do conteúdo e o
  // quadro (maxHeight 92%) cortava o rodapé legal sem deixar rolar até ele.
  rolagem: { flexGrow: 0, flexShrink: 1 },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  cardDesktop: { maxWidth: 540, padding: 28 },
  card: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '92%',
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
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
    fontSize: compact.screenTitle,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.text,
    marginTop: spacing.xs,
  },
  message: {
    fontSize: 13,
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
    borderRadius: 10,
    paddingVertical: 8,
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
    fontSize: compact.value,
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
    color: colors.text,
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
    paddingVertical: 8,
    minHeight: compact.buttonHeight + 2,
    marginTop: 14,
  },
  btnPrimaryText: {
    fontSize: 15,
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
    paddingVertical: 8,
    minHeight: compact.buttonSecondaryHeight,
    marginBottom: spacing.sm,
  },
  btnOutlineText: {
    color: colors.primary,
    fontSize: 14,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
  },
  btnSecondary: {
    paddingVertical: 10,
    marginTop: 2,
    alignItems: 'center',
  },
  btnSecondaryText: {
    fontSize: 13,
    fontFamily: fontFamily.semiBold,
    color: colors.textSecondary,
  },
});
