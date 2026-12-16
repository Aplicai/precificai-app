import React, { useState, useMemo, useRef } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Linking, TextInput, Platform, ActivityIndicator } from 'react-native';
import { TelaComTeclado, TOQUES_COM_TECLADO } from '../components/TecladoNoModal';
import Constants from 'expo-constants';
import { Feather } from '@expo/vector-icons';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import { abrirTutorial } from '../utils/tutorialBus';
import { CAPITULOS, ORDEM_CAPITULOS, TUTORIAL_TITULO, TUTORIAL_DURACAO, formatarTempo } from '../config/tutorial';
import usePersistedState from '../hooks/usePersistedState';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../config/supabase';
import { getDatabase } from '../database/database';
import BackToSettings from '../components/BackToSettings';

// Auditoria 09/09 — "Voltar para Configurações" só faz sentido quando o
// usuário realmente veio de Configurações (senão é um link "voltar" pra
// lugar nenhum). Sem `route.params.from` explícito (nenhuma tela navega
// passando isso hoje), inferimos olhando a rota anterior na pilha.
function veioDeConfiguracoes(navigation, route) {
  if (route?.params?.from === 'config') return true;
  try {
    const state = navigation?.getState ? navigation.getState() : null;
    if (!state || !Array.isArray(state.routes)) return false;
    const idx = typeof state.index === 'number' ? state.index : state.routes.length - 1;
    const prev = state.routes[idx - 1];
    return prev?.name === 'Configuracoes';
  } catch (_) {
    return false;
  }
}

async function openExternal(url, onError) {
  try {
    // No Android 11+ canOpenURL('mailto:') dá false sem <queries> no manifesto,
    // mesmo com app de e-mail instalado. No app: abre direto e trata o erro.
    if (Platform.OS === 'web') {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        onError?.('Não foi possível abrir este link no seu dispositivo.');
        return;
      }
    }
    await Linking.openURL(url);
  } catch (e) {
    console.error('[SuporteScreen.openExternal]', url, e);
    onError?.('Não foi possível abrir o link. Tente novamente.');
  }
}

const CATEGORY_ICONS = {
  'Primeiros Passos': 'play-circle',
  'Precificação': 'dollar-sign',
  'Gestão': 'briefcase',
  'Recursos': 'tool',
};

const FAQ_ITEMS = [
  // — Primeiros Passos —
  {
    category: 'Primeiros Passos',
    question: 'Como começar a usar o Precificaí?',
    answer: 'Siga 5 passos simples: 1) Configure o Financeiro (margem, faturamento, despesas), 2) Cadastre seus ingredientes com preços, 3) Crie receitas base (receitas intermediárias), 4) Monte seus produtos finais, 5) Analise resultados no Painel.',
  },
  {
    question: 'Preciso cadastrar todos os ingredientes?',
    answer: 'Sim, quanto mais completo o cadastro, mais preciso será o cálculo do custo. Comece pelos itens de maior impacto no custo e vá adicionando aos poucos. Use o Kit de Início para agilizar.',
  },
  {
    question: 'O que é o Kit de Início e como funciona?',
    answer: 'São modelos pré-configurados para diferentes tipos de negócio (confeitaria, hamburgueria, pizzaria, etc) com categorias e ingredientes mais comuns já cadastrados. Acesse em Configurações.',
  },
  // — Precificação —
  {
    category: 'Precificação',
    question: 'Como definir o preço de venda ideal?',
    answer: 'O Precificaí calcula automaticamente usando a fórmula: Preço = Custo / (1 - Margem% - Desp.Fixas% - Desp.Variáveis%). Configure sua margem desejada no Financeiro e o preço sugerido aparece em cada produto.',
  },
  {
    question: 'Quanto do preço pode ir para ingredientes? (o tal do CMV)',
    answer: 'É quanto você gasta em ingredientes por produto (nos livros de gestão, CMV: Custo de Mercadoria Vendida). O ideal para alimentação é entre 28% e 35% do preço de venda. Acima de 35% indica que seus preços estão baixos ou seus custos altos.',
  },
  {
    question: 'Qual a diferença entre margem e markup?',
    answer: 'Margem é o percentual de lucro sobre o preço de venda (ex: vende a R$100 com custo de R$60 = margem de 40%). Markup é o multiplicador sobre o custo (ex: custo R$60 × markup 1.67 = R$100). O app calcula ambos automaticamente.',
  },
  {
    question: 'Como precificar para delivery sem ter prejuízo?',
    answer: 'No módulo Delivery, cadastre as taxas da plataforma (comissão, frete, cupons). O Simulador de Preço calcula quanto cobrar para manter sua margem. Lembre: o preço no delivery geralmente precisa ser 20-30% maior que no balcão.',
  },
  // — Gestão —
  {
    category: 'Gestão',
    question: 'O que são custos do mês e custos por venda?',
    answer: 'Custos do mês são contas que você paga TODO mês, mesmo sem vender nada: aluguel, energia, funcionários, internet. Custos por venda mudam conforme o volume de vendas: impostos (Simples), taxas de cartão/PIX, comissões. Cadastre ambos no Financeiro para um cálculo preciso.',
  },
  {
    question: 'Como usar a Engenharia do Cardápio?',
    answer: 'Informe a quantidade vendida por mês de cada produto. O app classifica em 4 grupos: Estrelas (manter e promover), Mina de Ouro (otimizar custos), Apostas (divulgar mais), Repensar (reformular ou retirar). Atualize mensalmente.',
  },
  {
    question: 'Como interpretar o Ponto de Equilíbrio?',
    answer: 'É o faturamento mínimo mensal para cobrir todos os custos. Se seu ponto de equilíbrio é R$15.000/mês, faturar abaixo disso significa prejuízo. O Painel mostra se você está acima ou abaixo.',
  },
  // — Recursos —
  {
    category: 'Recursos',
    question: 'Como gerar a lista de compras?',
    answer: 'Em Lista de Compras, informe quantas unidades pretende produzir de cada produto. O app consolida todos os ingredientes necessários (incluindo das receitas base) com quantidades e custos estimados. Pode exportar em PDF.',
  },
  {
    question: 'Posso exportar fichas técnicas?',
    answer: 'Sim! Em Exportar PDF, selecione os produtos ou receitas base desejados. O PDF inclui: ingredientes com quantidades, custos, composição do preço e informações adicionais. Ideal para padronização e treinamento.',
  },
  {
    question: 'Meus dados estão seguros?',
    answer: 'Seus dados são armazenados em servidores seguros (Supabase/AWS). Cada usuário só acessa seus próprios dados. Você pode baixar um CSV com tudo em Configurações > Exportar Dados.',
  },
];

const GUIDE_STEPS = [
  'Configure o Financeiro com sua margem, faturamento e despesas.',
  'Cadastre ingredientes com preços de compra.',
  'Crie receitas base (receitas intermediárias como massas e recheios).',
  'Monte produtos finais com ingredientes, receitas base e embalagens.',
  'Analise margens no Painel e ajuste preços se necessário.',
  'Use a Engenharia de Cardápio para otimizar seu mix de produtos.',
  'Configure o Delivery para precificar corretamente nas plataformas.',
];

export default function SuporteScreen({ navigation, route }) {
  const { user } = useAuth();
  const [expandedFaq, setExpandedFaq] = useState(null);
  const [searchText, setSearchText] = usePersistedState('suporte.busca', '');
  const [linkError, setLinkError] = useState(null);
  const cameFromConfig = veioDeConfiguracoes(navigation, route);
  // Auditoria 09/09 — "Enviar e-mail" no topo não dava feedback nenhum no
  // desktop (mailto: sem cliente configurado = nada visível acontece).
  // Agora ele rola até a caixa de sugestão (ação com feedback real dentro
  // do app) e foca o textarea; o mailto vira link secundário de texto.
  const scrollRef = useRef(null);
  const suggestionInputRef = useRef(null);
  const suggestionBoxY = useRef(0);

  function irParaSugestao() {
    try {
      scrollRef.current?.scrollTo({ y: Math.max(0, suggestionBoxY.current - 12), animated: true });
    } catch (_) {}
    setTimeout(() => {
      try { suggestionInputRef.current?.focus(); } catch (_) {}
    }, Platform.OS === 'web' ? 250 : 400);
  }
  // Sessão 28.7 — Caixa de sugestões: salva no Supabase + dispara email
  // via Edge Function (Resend). NÃO abre cliente de email do usuário.
  // user_id, email, nome_negocio e segmento vêm de auth + perfil local.
  const [suggestion, setSuggestion] = useState('');
  const [suggestionSent, setSuggestionSent] = useState(false);
  const [suggestionError, setSuggestionError] = useState(null);
  const [sending, setSending] = useState(false);

  const handleLink = (url) => openExternal(url, (msg) => {
    setLinkError(msg);
    setTimeout(() => setLinkError(null), 4000);
  });

  const enviarSugestao = async () => {
    const text = suggestion.trim();
    setSuggestionError(null);
    if (!text) {
      setSuggestionError('Escreva sua sugestão antes de enviar.');
      setTimeout(() => setSuggestionError(null), 3000);
      return;
    }
    if (sending) return;
    setSending(true);
    try {
      // 1) Lê dados do perfil local (nome_negocio, segmento) — best-effort
      let nomeNegocio = '';
      let segmento = '';
      try {
        const db = await getDatabase();
        const row = await db.getFirstAsync('SELECT nome_negocio, segmento FROM perfil LIMIT 1');
        if (row) {
          nomeNegocio = row.nome_negocio || '';
          segmento = row.segmento || '';
        }
      } catch (_e) {
        // sem bloqueio — segue sem perfil
      }

      const payload = {
        user_id: user?.id || null,
        user_email: user?.email || null,
        nome_negocio: nomeNegocio || null,
        segmento: segmento || null,
        mensagem: text,
        app_versao: Constants?.expoConfig?.version || Constants?.manifest?.version || null,
        plataforma: Platform.OS + (Platform.OS === 'web' ? '-web' : ''),
      };

      // 2) Insere na tabela feedback (best-effort — se RLS bloquear, segue
      //    pra Edge Function que ainda envia o email)
      let insertOk = false;
      let insertErrMsg = null;
      try {
        const { error: insertError } = await supabase.from('feedback').insert([payload]);
        if (insertError) {
          insertErrMsg = insertError.message || String(insertError);
          console.warn('[Suporte.feedback] insert falhou:', insertError);
        } else {
          insertOk = true;
        }
      } catch (e) {
        insertErrMsg = (e && e.message) || String(e);
        console.warn('[Suporte.feedback] insert exception:', e);
      }

      // 3) Dispara email via Edge Function (sempre tenta, mesmo se INSERT falhar)
      let emailOk = false;
      let emailErrMsg = null;
      try {
        // Audit A3: e-mail do remetente vem do JWT no servidor — nunca do body.
        const { user_email: _omit, ...fnPayload } = payload;
        const { data, error: fnError } = await supabase.functions.invoke('send-feedback-email', { body: fnPayload });
        if (fnError) {
          emailErrMsg = fnError.message || String(fnError);
          console.warn('[Suporte.feedback] edge function error:', fnError);
        } else {
          emailOk = !!(data?.ok);
        }
      } catch (e) {
        emailErrMsg = (e && e.message) || String(e);
        console.warn('[Suporte.feedback] edge function exception:', e);
      }

      // Sucesso parcial: se ALGUM dos dois deu certo, considera enviado.
      if (insertOk || emailOk) {
        setSuggestionSent(true);
        setSuggestion('');
        setTimeout(() => setSuggestionSent(false), 5000);
      } else {
        // AMBOS falharam → mostra erro detalhado pra debug
        const partes = [];
        if (insertErrMsg) partes.push(`Banco: ${insertErrMsg}`);
        if (emailErrMsg) partes.push(`Email: ${emailErrMsg}`);
        const detalhe = partes.length ? ` (${partes.join(' | ')})` : '';
        setSuggestionError(`Não foi possível enviar agora.${detalhe}`);
        setTimeout(() => setSuggestionError(null), 8000);
      }
    } catch (err) {
      console.error('[Suporte.enviarSugestao]', err);
      setSuggestionError(`Erro inesperado: ${(err && err.message) || String(err)}`);
      setTimeout(() => setSuggestionError(null), 8000);
    } finally {
      setSending(false);
    }
  };

  const toggleFaq = (index) => {
    setExpandedFaq(expandedFaq === index ? null : index);
  };

  const filteredFaqItems = useMemo(() => {
    if (!searchText.trim()) return FAQ_ITEMS;
    const term = searchText.toLowerCase().trim();
    return FAQ_ITEMS.filter(
      item => item.question.toLowerCase().includes(term) || item.answer.toLowerCase().includes(term)
    );
  }, [searchText]);

  return (
    <TelaComTeclado>
    <ScrollView ref={scrollRef} style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps={TOQUES_COM_TECLADO}>
      {/* APP-12/Auditoria 09/09: só mostra "Voltar para Configurações" quando a
          tela foi mesmo aberta a partir de Configurações. */}
      {cameFromConfig && <BackToSettings navigation={navigation} />}
      <Text style={styles.header} accessibilityRole="header">Central de Suporte</Text>

      {/* Vídeo tutorial 01 (YouTube): abre embutido; cada capítulo pula direto pro ponto. */}
      <View style={{
        backgroundColor: colors.surface,
        borderRadius: 12,
        padding: 16,
        marginBottom: 12,
        borderLeftWidth: 3,
        borderLeftColor: colors.primary,
      }}>
        <TouchableOpacity
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
          onPress={() => abrirTutorial('abertura')}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Assistir o vídeo de primeiros passos"
        >
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="play" size={24} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontFamily: fontFamily.bold, color: colors.text, marginBottom: 2 }}>
              Vídeo: {TUTORIAL_TITULO}
            </Text>
            <Text style={{ fontSize: 12, color: colors.textSecondary, lineHeight: 16 }}>
              Do primeiro acesso ao primeiro produto com preço sugerido, em {TUTORIAL_DURACAO}.
            </Text>
          </View>
        </TouchableOpacity>
        <View style={{ marginTop: 12, gap: 2 }}>
          {ORDEM_CAPITULOS.map((k) => (
            <TouchableOpacity
              key={k}
              onPress={() => abrirTutorial(k)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}
              accessibilityRole="button"
              accessibilityLabel={`Assistir: ${CAPITULOS[k].titulo}`}
            >
              <Text style={{ width: 36, fontSize: 12, fontFamily: fontFamily.bold, color: colors.primary }}>{formatarTempo(CAPITULOS[k].t)}</Text>
              <Text style={{ flex: 1, fontSize: 13, color: colors.text }}>{CAPITULOS[k].titulo}</Text>
              <Feather name="play-circle" size={14} color={colors.textSecondary} />
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* APP-54 — atalho de contato (WhatsApp removido a pedido do user).
          Auditoria 09/09: o botão principal chamava mailto: direto, que no
          desktop sem cliente de e-mail configurado não dava feedback nenhum
          (parecia que não tinha feito nada). Agora ele leva pra caixa de
          sugestão (dentro do próprio app, com feedback visível); o mailto:
          fica como link secundário de texto abaixo. */}
      <View style={{ marginBottom: 12 }}>
        <TouchableOpacity
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.primary + '15', borderRadius: 10, paddingVertical: 12, borderWidth: 1, borderColor: colors.primary + '40' }}
          onPress={irParaSugestao}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Ir para a caixa de sugestão e mensagem"
        >
          <Feather name="mail" size={16} color={colors.primary} />
          <Text style={{ fontSize: 13, color: colors.primary, fontFamily: fontFamily.semiBold }}>Enviar e-mail · resposta em até 1 dia útil</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => handleLink('mailto:contato@precificaiapp.com?subject=Suporte%20Precifica%C3%AD')}
          activeOpacity={0.7}
          style={{ alignSelf: 'center', marginTop: 6, paddingVertical: 4 }}
          accessibilityRole="link"
          accessibilityLabel="Ou escreva para contato@precificaiapp.com pelo seu cliente de e-mail"
        >
          <Text style={{ fontSize: 12, color: colors.textSecondary, textDecorationLine: 'underline' }}>
            ou escreva para contato@precificaiapp.com
          </Text>
        </TouchableOpacity>
      </View>

      {linkError && (
        <View style={styles.errorBanner} accessibilityLiveRegion="polite">
          <Feather name="alert-circle" size={16} color="#dc2626" />
          <Text style={styles.errorBannerText}>{linkError}</Text>
        </View>
      )}

      {/* Search bar */}
      <View style={styles.searchBar}>
        <Feather name="search" size={16} color={colors.textSecondary} />
        <TextInput
          style={[styles.searchInput, Platform.OS === 'web' && { outlineStyle: 'none' }]}
          placeholder="Buscar nas perguntas frequentes..."
          placeholderTextColor={colors.placeholder}
          value={searchText}
          onChangeText={setSearchText}
          accessibilityLabel="Buscar nas perguntas frequentes"
        />
        {searchText.length > 0 && (
          <TouchableOpacity
            onPress={() => setSearchText('')}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Limpar busca"
          >
            <Feather name="x" size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      {/* Section 1: FAQ */}
      <Text style={styles.sectionTitle}>Perguntas Frequentes</Text>
      <View style={styles.card}>
        {filteredFaqItems.length === 0 ? (
          <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
            <Feather name="search" size={32} color={colors.disabled} />
            <Text style={{ fontSize: fonts.small, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: spacing.sm }}>
              Nenhuma pergunta encontrada para "{searchText}"
            </Text>
          </View>
        ) : (
          filteredFaqItems.map((item, index) => (
            <View key={item.question}>
              {item.category && (
                <View style={[styles.faqCategoryRow, index > 0 && { marginTop: spacing.md }]}>
                  <View style={styles.faqCategoryIcon}>
                    <Feather name={CATEGORY_ICONS[item.category] || 'help-circle'} size={14} color={colors.primary} />
                  </View>
                  <Text style={styles.faqCategory}>
                    {item.category}
                  </Text>
                </View>
              )}
              {index > 0 && !item.category && <View style={styles.faqDivider} />}
              <TouchableOpacity
                style={styles.faqItem}
                activeOpacity={0.7}
                onPress={() => toggleFaq(index)}
                accessibilityRole="button"
                accessibilityLabel={item.question}
                accessibilityState={{ expanded: expandedFaq === index }}
              >
                <View style={styles.faqHeader}>
                  <Text style={styles.faqQuestion}>{item.question}</Text>
                  <Feather
                    name={expandedFaq === index ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={colors.textSecondary}
                  />
                </View>
                {expandedFaq === index && (
                  <Text style={styles.faqAnswer}>{item.answer}</Text>
                )}
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>

      {/* Section 2: Guide */}
      <Text style={styles.sectionTitle}>Como utilizar</Text>
      <View style={styles.card}>
        {GUIDE_STEPS.map((step, index) => (
          <View key={index} style={styles.stepRow}>
            <View style={styles.stepNumber}>
              <Text style={styles.stepNumberText}>{index + 1}</Text>
            </View>
            <Text style={styles.stepText}>{step}</Text>
          </View>
        ))}
      </View>

      {/* Section 3: Contact - highlighted card */}
      <View
        style={styles.contactCard}
        onLayout={(e) => { suggestionBoxY.current = e.nativeEvent.layout.y; }}
      >
        <View style={styles.contactCardHeader}>
          <Feather name="help-circle" size={20} color={colors.primary} />
          <Text style={styles.contactCardTitle}>Não encontrou sua resposta?</Text>
        </View>
        <Text style={styles.contactCardDesc}>
          Entre em contato com nossa equipe. Estamos prontos para ajudar!
        </Text>

        <TouchableOpacity
          style={styles.contactRow}
          activeOpacity={0.7}
          onPress={() => handleLink('mailto:contato@precificaiapp.com?subject=Suporte%20Precifica%C3%AD')}
          accessibilityRole="link"
          accessibilityLabel="Enviar e-mail para contato@precificaiapp.com"
        >
          <View style={[styles.contactIcon, { backgroundColor: colors.primary + '12' }]}>
            <Feather name="mail" size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.contactLabel}>E-mail</Text>
            <Text style={styles.contactValue}>contato@precificaiapp.com</Text>
          </View>
          <Feather name="external-link" size={16} color={colors.textSecondary} />
        </TouchableOpacity>

        <View style={styles.faqDivider} />

        {/* Sessão 28.7 — Caixa de sugestões: texto livre → mailto pré-preenchido */}
        <View style={styles.suggestionBox}>
          <View style={styles.suggestionHeader}>
            <Feather name="message-square" size={16} color={colors.primary} />
            <Text style={styles.suggestionTitle}>Tem uma sugestão?</Text>
          </View>
          <Text style={styles.suggestionDesc}>
            Escreva abaixo e enviaremos direto para nossa equipe.
          </Text>
          <TextInput
            ref={suggestionInputRef}
            style={[styles.suggestionInput, Platform.OS === 'web' && { outlineStyle: 'none' }]}
            placeholder="O que podemos melhorar?"
            placeholderTextColor={colors.placeholder}
            value={suggestion}
            onChangeText={setSuggestion}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            maxLength={1000}
            accessibilityLabel="Caixa de sugestão"
          />
          <View style={styles.suggestionFooter}>
            <Text style={styles.suggestionCounter}>{suggestion.length}/1000</Text>
            <TouchableOpacity
              style={[styles.suggestionBtn, (!suggestion.trim() || sending) && styles.suggestionBtnDisabled]}
              activeOpacity={0.7}
              onPress={enviarSugestao}
              disabled={!suggestion.trim() || sending}
              accessibilityRole="button"
              accessibilityLabel="Enviar sugestão"
              accessibilityState={{ disabled: !suggestion.trim() || sending, busy: sending }}
            >
              {sending ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Feather name="send" size={14} color="#fff" />
                  <Text style={styles.suggestionBtnText}>Enviar</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
          {suggestionError && (
            <View style={styles.suggestionErrorBox} accessibilityLiveRegion="polite">
              <Feather name="alert-circle" size={14} color="#dc2626" />
              <Text style={styles.suggestionErrorText}>{suggestionError}</Text>
            </View>
          )}
          {suggestionSent && (
            <View style={styles.suggestionSuccess} accessibilityLiveRegion="polite">
              <Feather name="check-circle" size={14} color={colors.success || colors.primary} />
              <Text style={styles.suggestionSuccessText}>
                Sugestão enviada! Nossa equipe lê todas e responde em até 1 dia útil.
              </Text>
            </View>
          )}
        </View>

        <View style={styles.faqDivider} />

        <View style={styles.responseTimeRow}>
          <Feather name="clock" size={16} color={colors.success || colors.primary} />
          <Text style={styles.responseTimeText}>Responderemos em até 1 dia útil</Text>
        </View>
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
    </TelaComTeclado>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  errorBanner: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: '#fef2f2', padding: spacing.md,
    borderRadius: borderRadius.md, marginBottom: spacing.md,
    borderLeftWidth: 3, borderLeftColor: '#dc2626',
  },
  errorBannerText: {
    flex: 1, fontSize: fonts.small, color: '#991b1b',
    fontFamily: fontFamily.regular, lineHeight: 18,
  },
  content: {
    padding: spacing.md,
    paddingBottom: 100,
    maxWidth: 900,
    alignSelf: 'center',
    width: '100%',
  },
  header: {
    fontSize: 20,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    fontSize: fonts.regular,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 12 : 0,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: fonts.regular,
    fontFamily: fontFamily.regular,
    color: colors.text,
    paddingVertical: 10,
  },
  faqItem: {
    paddingVertical: spacing.sm,
  },
  faqHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  faqQuestion: {
    flex: 1,
    fontSize: fonts.small,
    fontFamily: fontFamily.medium,
    fontWeight: '500',
    color: colors.text,
    marginRight: spacing.sm,
  },
  faqAnswer: {
    fontSize: fonts.small,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    lineHeight: 20,
    marginTop: spacing.sm,
  },
  faqCategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: spacing.xs,
    paddingTop: spacing.xs,
  },
  faqCategoryIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary + '12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  faqCategory: {
    fontSize: fonts.small,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  faqDivider: {
    height: 1,
    backgroundColor: colors.border,
  },
  guideIntro: {
    fontSize: fonts.small,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    lineHeight: 20,
    marginBottom: spacing.md,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  stepNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
    marginTop: 1,
  },
  stepNumberText: {
    fontSize: 12,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: '#fff',
  },
  stepText: {
    flex: 1,
    fontSize: fonts.small,
    fontFamily: fontFamily.regular,
    color: colors.text,
    lineHeight: 20,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  contactIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  contactLabel: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.medium,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  contactValue: {
    fontSize: fonts.small,
    fontFamily: fontFamily.medium,
    fontWeight: '500',
    color: colors.primary,
  },
  responseTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingTop: spacing.md,
  },
  responseTimeText: {
    fontSize: fonts.small,
    fontFamily: fontFamily.medium,
    color: colors.success || colors.primary,
    marginLeft: spacing.sm,
  },
  // Sessão 28.7 — caixa de sugestões
  suggestionBox: {
    paddingVertical: spacing.md,
  },
  suggestionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  suggestionTitle: {
    fontSize: fonts.regular,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.text,
  },
  suggestionDesc: {
    fontSize: fonts.small,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    lineHeight: 18,
  },
  suggestionInput: {
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: fonts.small,
    fontFamily: fontFamily.regular,
    color: colors.text,
    minHeight: 80,
    maxHeight: 200,
  },
  suggestionFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  suggestionCounter: {
    fontSize: 11,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
  },
  suggestionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: borderRadius.sm,
    minHeight: 40,
  },
  suggestionBtnDisabled: {
    opacity: 0.5,
  },
  suggestionBtnText: {
    color: '#fff',
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
  },
  suggestionSuccess: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: (colors.success || colors.primary) + '12',
    borderRadius: borderRadius.sm,
  },
  suggestionSuccessText: {
    fontSize: 12,
    fontFamily: fontFamily.medium,
    color: colors.success || colors.primary,
    flex: 1,
  },
  suggestionErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#fef2f2',
    borderRadius: borderRadius.sm,
    borderLeftWidth: 3,
    borderLeftColor: '#dc2626',
  },
  suggestionErrorText: {
    fontSize: 12,
    fontFamily: fontFamily.medium,
    color: '#991b1b',
    flex: 1,
  },
  contactCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginTop: spacing.md,
    borderWidth: 2,
    borderColor: colors.primary,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  contactCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: spacing.sm,
  },
  contactCardTitle: {
    fontSize: fonts.regular,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.primary,
  },
  contactCardDesc: {
    fontSize: fonts.small,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    lineHeight: 20,
    marginBottom: spacing.md,
  },
});
