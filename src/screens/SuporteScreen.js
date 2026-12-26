import React, { useState, useMemo, useRef } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Linking, TextInput, Platform, ActivityIndicator } from 'react-native';
import { TelaComTeclado, TOQUES_COM_TECLADO } from '../components/TecladoNoModal';
import Constants from 'expo-constants';
import Icon from '../components/Icon';
import { colors, spacing, fonts, fontFamily, borderRadius, layout } from '../utils/theme';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import { LARGURA_DESKTOP } from '../utils/layoutDesktop';
import { abrirTutorial } from '../utils/tutorialBus';
import { CAPITULOS, ORDEM_CAPITULOS, TUTORIAL_TITULO, TUTORIAL_DURACAO, formatarTempo } from '../config/tutorial';
import usePersistedState from '../hooks/usePersistedState';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../config/supabase';
import { getDatabase } from '../database/database';
import BackToSettings from '../components/BackToSettings';
import PreciDica from '../components/preci/PreciDica';
import useDicaDaVez from '../hooks/useDicaDaVez';
import BotoesRolagem, { useRolagemWeb } from '../components/web/BotoesRolagem';
import { hitSlopPara } from '../utils/alvoToque';
import { normalizeSearch } from '../utils/calculations';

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
  'Primeiros passos': 'play-circle',
  'Precificação': 'dollar-sign',
  'Gestão': 'briefcase',
  'Recursos': 'tool',
};

// Rodada 4 (B96/B97): FAQ do fluxo novo (onboarding em 3 partes, Montar com
// IA, cardápio, nota fiscal), sem jargão e com a resposta em tópicos curtos.
const FAQ_ITEMS = [
  // — Primeiros Passos —
  {
    category: 'Primeiros passos',
    question: 'Como começar a usar o Precificaí?',
    answer: [
      'Na primeira vez, o app pergunta o que você vende e monta o primeiro produto com você, em três partes.',
      'Na primeira parte entra a receita, com os ingredientes e a embalagem.',
      'Na segunda, o seu salário, as contas do mês, quanto você vende e as taxas.',
      'Na terceira aparece o preço de venda, com o lucro de cada unidade.',
      'Depois é só repetir para os outros produtos, pela aba Produtos.',
    ],
  },
  {
    question: 'Como coloco os outros produtos sem digitar tudo?',
    answer: [
      'Em Produtos, toque em “Montar com a nossa IA” e escreva o produto do seu jeito, por exemplo “brigadeiro de 25 g”; a IA monta a receita e você confere.',
      'Se você já tem cardápio, use “Importar cardápio” com uma foto ou um PDF; a IA lista os produtos e você escolhe quais entram.',
    ],
  },
  {
    question: 'Como atualizo o preço dos ingredientes?',
    answer: [
      'Em Ingredientes, toque no ingrediente e mude quanto você pagou na última compra.',
      'Se comprou muita coisa de uma vez, em Ingredientes > Filtrar use “Importar nota fiscal” com a foto ou o arquivo da nota.',
      'O app recalcula o custo de todos os produtos que usam aquele ingrediente.',
    ],
  },
  // — Precificação —
  {
    category: 'Precificação',
    question: 'Como o app chega no preço de venda?',
    answer: [
      'Soma o custo dos ingredientes e da embalagem de uma unidade.',
      'Acrescenta a parte do seu salário e das contas do mês que cabe em cada venda.',
      'Acrescenta as taxas da maquininha, o imposto e as perdas.',
      'Por fim, coloca o lucro do negócio que você escolheu no Financeiro (a maioria usa 15%).',
    ],
  },
  {
    question: 'Por que o preço ficou bem mais alto que o custo dos ingredientes?',
    answer: [
      'Porque o preço precisa pagar o seu salário e as contas do mês, não só os ingredientes.',
      'Quanto mais unidades você vende por mês, menor fica a parte das contas em cada uma, e o preço baixa.',
      'Confira em Financeiro se o quanto você vende por mês está certo.',
    ],
  },
  {
    question: 'Como cobro no iFood sem perder dinheiro?',
    answer: [
      'Em Delivery, adicione a plataforma com a comissão e a taxa que ela cobra.',
      'O app mostra, para cada produto, quanto cobrar lá para ganhar o mesmo lucro que você tem vendendo direto.',
    ],
  },
  // — Gestão —
  {
    category: 'Gestão',
    question: 'O que entra nas contas do mês e nos custos por venda?',
    answer: [
      'Contas do mês são o que você paga mesmo sem vender, como seu salário, aluguel, energia, gás e internet.',
      'Quem produz em casa coloca só a parte da conta que vai para a produção, por exemplo um terço do gás.',
      'Custos por venda saem de cada venda, como a taxa da maquininha, o imposto e a comissão.',
    ],
  },
  {
    question: 'Quanto preciso vender para não ter prejuízo?',
    answer: [
      'Em Relatórios, logo no topo, aparece quanto você precisa vender por dia para pagar tudo.',
      'Abaixo disso o mês fecha no prejuízo; acima, sobra lucro.',
    ],
  },
  // — Recursos —
  {
    category: 'Recursos',
    question: 'Como gerar a lista de compras?',
    answer: [
      'Em Lista de compras, diga quantas unidades vai fazer de cada produto.',
      'O app junta os ingredientes de todos, inclusive os das receitas base, com a quantidade e o custo.',
      'Dá para salvar em PDF ou mandar pelo WhatsApp.',
    ],
  },
  {
    question: 'Posso imprimir as fichas técnicas?',
    answer: [
      'Sim, em Fichas técnicas escolha os produtos ou as receitas base e toque em Exportar PDF.',
      'A ficha traz os ingredientes com as quantidades, o custo e o preço de cada produto.',
    ],
  },
  {
    question: 'Meus dados estão seguros?',
    answer: [
      'Ficam guardados em servidores protegidos, e só você vê os seus dados.',
      'Você pode baixar tudo em Configurações > Exportar dados.',
    ],
  },
];

const textoResposta = (a) => (Array.isArray(a) ? a.join(' ') : String(a || ''));

const GUIDE_STEPS = [
  'Faça o primeiro produto com o passo a passo do começo, que já pergunta as contas do mês.',
  'Coloque os outros produtos com “Montar com a nossa IA” ou importando o seu cardápio.',
  'Quando comprar ingredientes, atualize o preço ou importe a nota fiscal.',
  'Confira em Relatórios quanto sobra de cada R$ 100 que você vende.',
  'Se vende no iFood, cadastre a plataforma em Delivery para ver o preço certo lá.',
];

export default function SuporteScreen({ navigation, route }) {
  // Revisão desktop (23/12/2026): telas de configuração na coluna padrão de 760.
  const { isDesktop: larguraDesktop } = useResponsiveLayout();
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
  // Tour v5 (278): setas de rolagem no web (a Ajuda é longa).
  const rolagem = useRolagemWeb(scrollRef);
  // Tour v5 (304): a Precí é a porta-voz da Ajuda, com a dica da vez.
  const dicaDaVez = useDicaDaVez('ajuda');
  const suggestionInputRef = useRef(null);
  const suggestionBoxY = useRef(0);

  // H54: o "Enviar e-mail" do topo abre a caixa como pedido de SUPORTE (não sugestão).
  const [tipoMensagem, setTipoMensagem] = useState('sugestao');
  const ehSuporte = tipoMensagem === 'suporte';

  function irParaSugestao(tipo = 'suporte') {
    setTipoMensagem(tipo);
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
      setSuggestionError('Escreva sua mensagem antes de enviar.');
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
        // `tipo` só vai para a função (assunto do e-mail); a tabela não tem a coluna.
        const { data, error: fnError } = await supabase.functions.invoke('send-feedback-email', { body: { ...fnPayload, tipo: tipoMensagem } });
        if (fnError) {
          emailErrMsg = fnError.message || String(fnError);
          console.warn('[Suporte.feedback] edge function error:', fnError);
        } else {
          emailOk = data?.emailSent === true;
        }
      } catch (e) {
        emailErrMsg = (e && e.message) || String(e);
        console.warn('[Suporte.feedback] edge function exception:', e);
      }

      // Sucesso parcial: se ALGUM dos dois deu certo, considera enviado.
      if (insertOk && !emailOk) {
        // Guardada no banco, mas o e-mail não saiu: a pessoa precisa saber.
        setSuggestion('');
        setSuggestionError('Sua mensagem ficou guardada, mas o aviso por e-mail não saiu agora. Se for urgente, escreva para contato@precificaiapp.com.');
        setTimeout(() => setSuggestionError(null), 12000);
      } else if (insertOk || emailOk) {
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
    // 2ª rodada web 26/12: ignora acento e ç ("preco" acha "preço").
    const term = normalizeSearch(searchText);
    return FAQ_ITEMS.filter(
      item => normalizeSearch(item.question).includes(term) || normalizeSearch(textoResposta(item.answer)).includes(term)
    );
  }, [searchText]);

  return (
    <TelaComTeclado>
    <View style={{ flex: 1 }}>
    <ScrollView ref={scrollRef} style={styles.container} contentContainerStyle={[styles.content, larguraDesktop && larguraFormDesktop]} keyboardShouldPersistTaps={TOQUES_COM_TECLADO} {...rolagem.props()}>
      {/* APP-12/Auditoria 09/09: só mostra "Voltar para Configurações" quando a
          tela foi mesmo aberta a partir de Configurações. */}
      {cameFromConfig && <BackToSettings navigation={navigation} />}
      {/* Rodada 5 (H50): sem o título repetido da barra ("Suporte" / "Central de Suporte"). */}
      {/* Uma Precí só: busca sem resultado mostra a dela (ops) lá embaixo, então esta some. */}
      {dicaDaVez && !(searchText.trim() && filteredFaqItems.length === 0) ? (
        <PreciDica texto={dicaDaVez.texto} reacao={dicaDaVez.reacao || 'ajuda'} style={{ marginBottom: 10 }} />
      ) : null}

      {/* Vídeo tutorial 01 (YouTube): abre embutido; cada capítulo pula direto pro ponto. */}
      <View style={{
        backgroundColor: colors.surface,
        borderRadius: 12,
        padding: 12,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: colors.border,
      }}>
        <TouchableOpacity
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
          onPress={() => abrirTutorial('abertura')}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Assistir o vídeo de primeiros passos"
        >
          <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="play" size={14} color="#fff" duotone={false} />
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
        <View style={{ marginTop: 8, gap: 0 }}>
          {ORDEM_CAPITULOS.map((k) => (
            <TouchableOpacity
              key={k}
              onPress={() => abrirTutorial(k)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}
              accessibilityRole="button"
              accessibilityLabel={`Assistir: ${CAPITULOS[k].titulo}`}
            >
              <Text style={{ width: 36, fontSize: 12, fontFamily: fontFamily.bold, color: colors.primary }}>{formatarTempo(CAPITULOS[k].t)}</Text>
              <Text style={{ flex: 1, fontSize: 13, color: colors.text }}>{CAPITULOS[k].titulo}</Text>
              <Icon name="play-circle" size={14} color={colors.textSecondary} />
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
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.primary + '0F', borderRadius: 10, height: 40, borderWidth: 1, borderColor: colors.primary + '40' }}
          onPress={() => irParaSugestao('suporte')}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Ir para a caixa de sugestão e mensagem"
        >
          <Icon name="mail" size={16} color={colors.primary} />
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
          <Icon name="alert-circle" size={16} color="#dc2626" />
          <Text style={styles.errorBannerText}>{linkError}</Text>
        </View>
      )}

      {/* Search bar */}
      <View style={styles.searchBar}>
        <Icon name="search" size={16} color={colors.textSecondary} />
        <TextInput
          style={[styles.searchInput, Platform.OS === 'web' && { outlineStyle: 'none' }]}
          placeholder="Buscar nas perguntas frequentes..."
          placeholderTextColor={colors.placeholder}
          value={searchText}
          onChangeText={setSearchText}
          accessibilityLabel="Buscar nas perguntas frequentes"
        />
        {searchText.length > 0 && (
          <TouchableOpacity hitSlop={hitSlopPara(16)}
            onPress={() => setSearchText('')}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Limpar busca"
          >
            <Icon name="x" size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      {/* Section 1: FAQ */}
      <Text style={styles.sectionTitle}>Perguntas frequentes</Text>
      <View style={styles.card}>
        {filteredFaqItems.length === 0 ? (
          <View style={{ paddingVertical: spacing.sm }}>
            <PreciDica
              reacao="semResultado"
              texto={`Ops, não achei nada sobre “${searchText.trim()}”, tenta outra palavra ou me manda a sua dúvida`}
              botao={{ texto: 'Mandar a dúvida', onPress: () => irParaSugestao('suporte') }}
            />
          </View>
        ) : (
          filteredFaqItems.map((item, index) => (
            <View key={item.question}>
              {item.category && (
                <View style={[styles.faqCategoryRow, index > 0 && { marginTop: spacing.md }]}>
                  <View style={styles.faqCategoryIcon}>
                    <Icon name={CATEGORY_ICONS[item.category] || 'help-circle'} size={14} color={colors.primary} />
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
                  <Icon
                    name={expandedFaq === index ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={colors.textSecondary}
                  />
                </View>
                {expandedFaq === index && (
                  <View style={styles.faqAnswerList}>
                    {(Array.isArray(item.answer) ? item.answer : [item.answer]).map((linha, i) => (
                      <View key={i} style={styles.faqBulletRow}>
                        <Text style={styles.faqBullet}>{'\u2022'}</Text>
                        <Text style={styles.faqAnswer}>{linha}</Text>
                      </View>
                    ))}
                  </View>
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
          <Icon name="help-circle" size={20} color={colors.primary} />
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
            <Icon name="mail" size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.contactLabel}>E-mail</Text>
            <Text style={styles.contactValue}>contato@precificaiapp.com</Text>
          </View>
          <Icon name="external-link" size={16} color={colors.textSecondary} />
        </TouchableOpacity>

        <View style={styles.faqDivider} />

        {/* Sessão 28.7 — Caixa de sugestões: texto livre → mailto pré-preenchido */}
        <View style={styles.suggestionBox}>
          <View style={styles.suggestionHeader}>
            <Icon name="message-square" size={16} color={colors.primary} />
            <Text style={styles.suggestionTitle}>{ehSuporte ? 'Fale com a gente' : 'Tem uma sugestão?'}</Text>
          </View>
          <Text style={styles.suggestionDesc}>
            {ehSuporte
              ? 'Conte o que aconteceu ou qual é a sua dúvida, e a resposta chega no seu e-mail.'
              : 'Escreva abaixo e a mensagem vai direto para a nossa equipe.'}
          </Text>
          <TextInput
            ref={suggestionInputRef}
            style={[styles.suggestionInput, Platform.OS === 'web' && { outlineStyle: 'none' }]}
            placeholder={ehSuporte ? 'Escreva sua dúvida ou o problema' : 'O que podemos melhorar?'}
            placeholderTextColor={colors.placeholder}
            value={suggestion}
            onChangeText={setSuggestion}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            maxLength={1000}
            accessibilityLabel={ehSuporte ? 'Mensagem para o suporte' : 'Caixa de sugestão'}
          />
          <View style={styles.suggestionFooter}>
            <Text style={styles.suggestionCounter}>{suggestion.length}/1000</Text>
            <TouchableOpacity
              style={[styles.suggestionBtn, (!suggestion.trim() || sending) && styles.suggestionBtnDisabled]}
              activeOpacity={0.7}
              onPress={enviarSugestao}
              disabled={!suggestion.trim() || sending}
              accessibilityRole="button"
              accessibilityLabel={ehSuporte ? 'Enviar mensagem' : 'Enviar sugestão'}
              accessibilityState={{ disabled: !suggestion.trim() || sending, busy: sending }}
            >
              {sending ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Icon name="send" size={14} color="#fff" />
                  <Text style={styles.suggestionBtnText}>Enviar</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
          {suggestionError && (
            <View style={styles.suggestionErrorBox} accessibilityLiveRegion="polite">
              <Icon name="alert-circle" size={14} color="#dc2626" />
              <Text style={styles.suggestionErrorText}>{suggestionError}</Text>
            </View>
          )}
          {suggestionSent && (
            <View style={styles.suggestionSuccess} accessibilityLiveRegion="polite">
              <Icon name="check-circle" size={14} color={colors.success || colors.primary} />
              <Text style={styles.suggestionSuccessText}>
                Recebemos sua mensagem e respondemos em até 1 dia útil.
              </Text>
            </View>
          )}
        </View>

        <View style={styles.faqDivider} />

        <View style={styles.responseTimeRow}>
          <Icon name="clock" size={16} color={colors.success || colors.primary} />
          <Text style={styles.responseTimeText}>Responderemos em até 1 dia útil</Text>
        </View>
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
    <BotoesRolagem rolagem={rolagem} />
    </View>
    </TelaComTeclado>
  );
}

// Computador: coluna padrão de configuração/formulário (utils/layoutDesktop).
const larguraFormDesktop = { maxWidth: LARGURA_DESKTOP.formulario };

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
    paddingHorizontal: layout.screenX,
    paddingTop: spacing.md,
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
    fontSize: 15,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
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
    fontSize: 14,
    fontFamily: fontFamily.regular,
    color: colors.text,
    paddingVertical: 8,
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
  faqAnswerList: { marginTop: spacing.sm, gap: 6 },
  faqBulletRow: { flexDirection: 'row', gap: 8 },
  faqBullet: { fontSize: 13, lineHeight: 19, color: colors.primary },
  faqAnswer: {
    flex: 1,
    fontSize: 13,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    lineHeight: 19,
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
    fontSize: 14,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.primary,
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
