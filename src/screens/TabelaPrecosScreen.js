/**
 * Tabela de preços (escada dos 3 preços, 17/10/2026): a recompensa do 3º
 * produto com preço e atalho em "Mais".
 *
 * Os produtos com preço num texto pronto para o WhatsApp (wa.me abre o app ou
 * o WhatsApp Web; "Copiar" é o plano B). Aqui também:
 *   - o aviso "Instale o app" é liberado (antes era no 1º preço);
 *   - no celular, o cartão "No computador você vê tudo" (copiar o link ou
 *     receber no próprio e-mail, edge function `enviar-link-computador`).
 *
 * Texto: src/utils/escadaPrecos.js.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator, Platform, Linking, Share, Dimensions } from 'react-native';
import { larguraColunaTelaCheia } from '../utils/layoutDesktop';
import { useTopoSeguro, StatusBarDaTela } from '../components/TelaSemCabecalho';
import Icon from '../components/Icon';
import { CommonActions, useFocusEffect } from '@react-navigation/native';
import { colors, spacing, fonts, fontFamily, borderRadius, layout, compact } from '../utils/theme';
import Botao from '../components/Botao';
import { formatCurrency } from '../utils/calculations';
import { textoTabelaPrecos, etapaEscada, LINK_APP } from '../utils/escadaPrecos';
import { getDatabase } from '../database/database';
import { rowsOrThrow, isErrorResult } from '../database/dbResult';
import { supabase } from '../config/supabase';
import { trackEvent } from '../utils/marketing';
import { showToast } from '../utils/toastBus';
import { liberarAvisoInstalar, ocultarAvisoTopo } from '../utils/avisoInstalar';
import { canInstall, isInstalled, promptInstall } from '../utils/pwaInstall';
import { ehIPhone, deveOferecerChrome, deveOferecerSafari, urlAbrirNoChrome } from '../utils/navegadorInterno';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import PreciDica from '../components/preci/PreciDica';
import { falaTabelaPrecos } from '../utils/preciGestao';
import BotoesRolagem, { useRolagemWeb } from '../components/web/BotoesRolagem';

function userAgent() {
  try { return (typeof navigator !== 'undefined' && navigator.userAgent) || ''; } catch { return ''; }
}

/** Celular de verdade: app nativo ou navegador de iPhone/Android em tela estreita. */
function ehCelular(isMobile) {
  if (Platform.OS !== 'web') return true;
  const ua = userAgent();
  return isMobile && (ehIPhone(ua) || /Android/i.test(ua));
}

/**
 * Copia para a área de transferência. Tour 7 (D08/D09): no app nativo abria a
 * folha de compartilhar com o botão dizendo "Copiar". O Clipboard do núcleo do
 * React Native (ClipboardModule) continua registrado no RN 0.81; vem pelo
 * caminho interno para não disparar o aviso de "extraído do núcleo". Se não
 * existir, cai no compartilhar (melhor do que não fazer nada).
 */
async function copiarTexto(texto) {
  if (Platform.OS !== 'web') {
    try {
      const mod = require('react-native/Libraries/Components/Clipboard/Clipboard');
      const Clipboard = (mod && (mod.default || mod)) || null;
      if (Clipboard && typeof Clipboard.setString === 'function') {
        Clipboard.setString(texto);
        return true;
      }
    } catch { /* sem área de transferência: compartilha */ }
    try { await Share.share({ message: texto }); return 'compartilhado'; } catch { return false; }
  }
  try {
    if (navigator?.clipboard?.writeText) { await navigator.clipboard.writeText(texto); return true; }
  } catch { /* tenta o jeito antigo */ }
  try {
    const el = document.createElement('textarea');
    el.value = texto;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch { return false; }
}

/**
 * Tour 16 (rodada 17): o toast "Copiado" ainda cobria "Copiar link" / "Link
 * por e-mail". O retorno agora fica no próprio botão tocado: "Copiado ✓" por
 * 1,5 s (o erro, que tem o que ler, continua no toast).
 */
export const COPIADO_MS = 1500;
// Tour 17 (rodada 18): o botão já mostra o ícone de check; o rótulo vai sem ✓.
export const ROTULO_COPIADO = 'Copiado';

export default function TabelaPrecosScreen({ navigation, route }) {
  const pronta = !!route?.params?.pronta;
  const topoSeguro = useTopoSeguro();
  // Tour v5 (278): setas de rolagem no web (nem todo mundo tem mouse com bolinha).
  const rolagem = useRolagemWeb();
  const { isMobile } = useResponsiveLayout();
  const celular = ehCelular(isMobile);
  const [produtos, setProdutos] = useState([]);
  const [combos, setCombos] = useState([]);
  const [nomeNegocio, setNomeNegocio] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState(false);
  const [email, setEmail] = useState({ estado: 'livre', texto: null }); // livre | enviando | feito | erro
  // Botão que acabou de copiar ('tabela' | 'link'): mostra "Copiado ✓" no lugar do rótulo.
  const [copiado, setCopiado] = useState(null);
  const copiadoTimer = useRef(null);
  useEffect(() => () => clearTimeout(copiadoTimer.current), []);
  function marcarCopiado(qual) {
    clearTimeout(copiadoTimer.current);
    setCopiado(qual);
    copiadoTimer.current = setTimeout(() => setCopiado(null), COPIADO_MS);
  }
  const [instalar, setInstalar] = useState(() => Platform.OS === 'web' && !isInstalled());
  const [instalarAjuda, setInstalarAjuda] = useState(null);

  // Esta tela tem o próprio cartão "Salve o app": sem o aviso do topo.
  useEffect(() => ocultarAvisoTopo(), []);

  useEffect(() => {
    // O aviso "Instale o app" sai do 1º preço e passa para cá.
    liberarAvisoInstalar();
    if (pronta) trackEvent('TabelaPrecosPronta', { content_name: 'tabela_precos' });
  }, [pronta]);

  const carregar = useCallback(async () => {
    setErroCarga(false);
    try {
      const db = await getDatabase();
      const [prods, perfil] = await Promise.all([
        db.getAllAsync('SELECT id, nome, preco_venda FROM produtos WHERE preco_venda > 0 ORDER BY nome'),
        db.getAllAsync('SELECT nome_negocio FROM perfil LIMIT 1'),
      ]);
      setProdutos(rowsOrThrow(prods).map((p) => ({ id: p.id, nome: p.nome, preco: Number(p.preco_venda) || 0 })));
      setNomeNegocio((Array.isArray(perfil) && perfil[0]?.nome_negocio ? String(perfil[0].nome_negocio) : '').trim());
      // Tour 10 (H24): combos com preço numa seção "Combos". Falha aqui não
      // derruba a tabela (combo é extra).
      try {
        const cs = await db.getAllAsync('SELECT id, nome, preco_venda FROM delivery_combos WHERE preco_venda > 0 ORDER BY nome');
        setCombos(isErrorResult(cs) || !Array.isArray(cs) ? [] : cs.map((c) => ({ id: c.id, nome: c.nome, preco: Number(c.preco_venda) || 0 })).filter((c) => c.preco > 0));
      } catch (_) { setCombos([]); }
    } catch (e) {
      console.error('[TabelaPrecos.carregar]', e);
      setErroCarga(true);
    } finally {
      setCarregando(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  const texto = textoTabelaPrecos(nomeNegocio, produtos, combos);
  const escada = etapaEscada(produtos.length);

  function irParaPainel() {
    navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'MainTabs', params: { initialTab: 'Início' } }] }));
  }

  async function enviarWhatsApp() {
    trackEvent('TabelaPrecosEnviada', { content_name: 'whatsapp' });
    try {
      await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(texto)}`);
    } catch {
      showToast('Não abriu o WhatsApp. Toque em Copiar e cole na conversa.', 'alert-circle', 3500);
    }
  }

  async function copiarTabela() {
    trackEvent('TabelaPrecosEnviada', { content_name: 'copiar' });
    const ok = await copiarTexto(texto);
    if (ok === 'compartilhado') return;
    // Tour 16 (rodada 17): o "Copiado" fica no botão (nenhum toast por cima dos outros botões).
    if (ok) { marcarCopiado('tabela'); return; }
    showToast('Não deu para copiar. Selecione o texto e copie.', 'alert-circle', undefined, { alto: true });
  }

  async function copiarLink() {
    trackEvent('LinkComputadorPedido', { content_name: 'copiar' });
    const ok = await copiarTexto(LINK_APP);
    if (ok === 'compartilhado') return;
    if (ok) { marcarCopiado('link'); return; }
    showToast(`Não deu para copiar. O link é ${LINK_APP.replace('https://', '')}`, 'alert-circle', 3500, { alto: true });
  }

  async function mandarLinkEmail() {
    if (email.estado === 'enviando') return;
    trackEvent('LinkComputadorPedido', { content_name: 'email' });
    setEmail({ estado: 'enviando', texto: null });
    try {
      const { data, error } = await supabase.functions.invoke('enviar-link-computador', { body: {} });
      let corpo = data;
      if (error) {
        try { corpo = error.context && (await error.context.json?.()); } catch (_) { corpo = null; }
      }
      if (corpo?.ok) {
        setEmail({ estado: 'feito', texto: corpo.email ? `Enviamos o link para ${corpo.email}.` : 'Enviamos o link para o seu e-mail.' });
      } else if (corpo?.error === 'limite') {
        setEmail({ estado: 'feito', texto: 'Já enviamos o link hoje. Procure no seu e-mail (veja também o spam).' });
      } else if (corpo?.motivo === 'confirmar_email') {
        setEmail({ estado: 'erro', texto: 'Confirme seu e-mail para receber o link. Enquanto isso, copie o link.' });
      } else {
        setEmail({ estado: 'erro', texto: 'Não deu para enviar agora. Copie o link.' });
      }
    } catch {
      setEmail({ estado: 'erro', texto: 'Não deu para enviar agora. Copie o link.' });
    }
  }

  async function salvarApp() {
    const ua = userAgent();
    // Dentro do Instagram/Facebook não dá para instalar: Android abre no Chrome.
    if (deveOferecerChrome(ua)) {
      trackEvent('AbrirNoChrome', { content_name: 'tabela_precos' });
      window.location.href = urlAbrirNoChrome(window.location.href);
      return;
    }
    if (deveOferecerSafari(ua)) {
      setInstalarAjuda('Toque em ⋯ no canto de cima e em “Abrir no navegador externo”. No Safari, toque em Compartilhar e em “Adicionar à Tela de Início”.');
      return;
    }
    if (canInstall()) {
      const r = await promptInstall();
      if (r === 'accepted') {
        trackEvent('InstalouApp', { content_name: 'tabela_precos' });
        setInstalar(false);
        return;
      }
      if (r === 'dismissed') return;
    }
    setInstalarAjuda(ehIPhone(userAgent())
      ? 'No Safari, toque em Compartilhar e em “Adicionar à Tela de Início”.'
      : 'Toque no menu ⋮ do navegador e em “Instalar app” ou “Adicionar à tela inicial”.');
  }

  return (
    <View style={{ flex: 1 }}>
    <ScrollView ref={rolagem.ref} style={[styles.tela, { paddingTop: topoSeguro }]} contentContainerStyle={styles.conteudo} {...rolagem.props()}>
      <StatusBarDaTela />
      <View style={styles.coluna}>
        {!pronta && navigation.canGoBack() ? (
          <TouchableOpacity style={styles.voltar} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Voltar">
            <Icon name="arrow-left" size={18} color={colors.primary} style={{ marginRight: 6 }} />
            <Text style={styles.linkTexto}>Voltar</Text>
          </TouchableOpacity>
        ) : null}

        {pronta ? <View style={styles.selo}><Icon name="award" size={14} color={colors.primary} style={{ marginRight: 6 }} /><Text style={styles.seloTexto}>{escada.meta} de {escada.meta} preços</Text></View> : null}
        <Text style={styles.titulo}>{pronta ? 'Sua tabela de preços está pronta' : 'Sua tabela de preços'}</Text>
        {/* Tour v5 (254/315/338): a explicação é a Precí falando, uma por tela. */}
        {!carregando && !erroCarga ? (() => {
          const f = falaTabelaPrecos({ vazia: produtos.length === 0, pronta });
          return <PreciDica texto={f.texto} reacao={f.reacao} tamanho={isMobile ? 56 : 64} style={styles.preci} />;
        })() : null}

        {carregando ? (
          <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.xl }} />
        ) : erroCarga ? (
          <View style={styles.cartao}>
            <Text style={styles.erro}>Não conseguimos carregar seus produtos. Verifique a internet.</Text>
            <Botao texto="Tentar de novo" tipo="secundario" onPress={() => { setCarregando(true); carregar(); }} />
          </View>
        ) : produtos.length === 0 ? (
          <View style={styles.vazio}>
            <Botao texto="Calcular um preço" onPress={() => navigation.navigate('PrecoRapido', { proximo: true })} />
          </View>
        ) : (
          <>
            <View style={styles.cartao}>
              {nomeNegocio ? <Text style={styles.negocio}>{nomeNegocio}</Text> : null}
              {produtos.map((p, i) => (
                <View key={p.id} style={[styles.linha, i > 0 && styles.linhaBorda]}>
                  <Text style={styles.linhaNome} numberOfLines={2}>{p.nome}</Text>
                  <Text style={styles.linhaPreco}>{formatCurrency(p.preco)}</Text>
                </View>
              ))}
              {combos.length ? (
                <>
                  <Text style={styles.secaoCombos}>Combos</Text>
                  {combos.map((c, i) => (
                    <View key={`combo-${c.id}`} style={[styles.linha, i > 0 && styles.linhaBorda]}>
                      <Text style={styles.linhaNome} numberOfLines={2}>{c.nome}</Text>
                      <Text style={styles.linhaPreco}>{formatCurrency(c.preco)}</Text>
                    </View>
                  ))}
                </>
              ) : null}
            </View>

            <Botao texto="Mandar a tabela no WhatsApp" icone="send" onPress={enviarWhatsApp} style={styles.botaoWhats} />
            <Botao texto={copiado === 'tabela' ? ROTULO_COPIADO : 'Copiar a tabela'} tipo="secundario" icone={copiado === 'tabela' ? 'check' : 'copy'} onPress={copiarTabela} accessibilityLabel={copiado === 'tabela' ? 'Copiado. Cole no WhatsApp.' : 'Copiar a tabela'} style={{ marginTop: spacing.sm }} />
          </>
        )}

        {instalar && celular ? (
          <View style={styles.aviso}>
            <Icon name="smartphone" size={18} color={colors.primary} style={{ marginRight: spacing.sm, marginTop: 2 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.avisoTexto}>Salve o app para atualizar sua tabela quando os preços mudarem.</Text>
              {instalarAjuda ? <Text style={styles.avisoAjuda}>{instalarAjuda}</Text> : (
                <TouchableOpacity onPress={salvarApp} accessibilityRole="button" style={{ marginTop: 6 }}>
                  <Text style={styles.linkTexto}>Salvar o app</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ) : null}

        {celular ? (
          <View style={styles.computador}>
            <View style={styles.computadorTopo}>
              <View style={styles.computadorIcone}><Icon name="monitor" size={18} color={colors.primary} /></View>
              <Text style={styles.computadorTitulo}>No computador você vê tudo</Text>
            </View>
            <Text style={styles.cartaoTexto}>Na tela grande aparecem o painel completo, os relatórios e a receita de cada produto, ingrediente por ingrediente. É só entrar com o mesmo e-mail em {LINK_APP.replace('https://', '')}.</Text>
            <View style={styles.computadorBotoes}>
              <Botao texto={copiado === 'link' ? ROTULO_COPIADO : 'Copiar link'} tipo="secundario" icone={copiado === 'link' ? 'check' : 'link'} onPress={copiarLink} accessibilityLabel={copiado === 'link' ? 'Link copiado' : 'Copiar link'} style={styles.botaoMetade} />
              <Botao texto="Link por e-mail" tipo="secundario" icone="mail" onPress={mandarLinkEmail} carregando={email.estado === 'enviando'} disabled={email.estado === 'feito'} accessibilityLabel="Me mandar o link por e-mail" style={styles.botaoMetade} />
            </View>
            {email.texto ? (
              <Text style={[styles.emailRetorno, email.estado === 'erro' && { color: colors.error }]} accessibilityLiveRegion="polite">{email.texto}</Text>
            ) : null}
          </View>
        ) : null}

        <TouchableOpacity style={styles.painel} onPress={irParaPainel} accessibilityRole="button">
          <Text style={styles.painelTexto}>Ir para o início</Text>
          <Icon name="arrow-right" size={16} color={colors.primary} style={{ marginLeft: 6 }} />
        </TouchableOpacity>
      </View>
    </ScrollView>
    <BotoesRolagem rolagem={rolagem} />
    </View>
  );
}

// Tour desktop v6: no computador a coluna vai à largura de formulário (760).
const COLUNA = (base) => larguraColunaTelaCheia(base, { web: Platform.OS === 'web', largura: Dimensions.get('window').width });
const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: layout.screenX, paddingTop: spacing.md, paddingBottom: spacing.xl * 2 },
  coluna: { maxWidth: COLUNA(520), width: '100%', alignSelf: 'center' },
  preci: { marginTop: layout.titleGap, marginBottom: spacing.md },
  vazio: { marginTop: spacing.xs },
  voltar: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingVertical: spacing.sm },
  selo: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: colors.primary + '14', borderRadius: borderRadius.full, paddingHorizontal: 10, paddingVertical: 4, marginTop: spacing.md },
  seloTexto: { fontSize: fonts.tiny + 1, fontFamily: fontFamily.semiBold, color: colors.primary },
  titulo: { fontSize: compact.screenTitle, lineHeight: 28, fontFamily: fontFamily.bold, color: colors.text, marginTop: spacing.sm },
  cartao: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.lg, padding: spacing.md, marginBottom: spacing.sm + 4 },
  cartaoTexto: { fontSize: fonts.small + 1, lineHeight: 21, fontFamily: fontFamily.regular, color: colors.textSecondary, marginBottom: spacing.sm },
  negocio: { fontSize: fonts.medium, fontFamily: fontFamily.bold, color: colors.text, marginBottom: spacing.xs },
  linha: { flexDirection: 'row', alignItems: 'center', paddingVertical: compact.listItemPaddingV },
  linhaBorda: { borderTopWidth: 1, borderTopColor: colors.border },
  secaoCombos: { fontSize: fonts.small, fontFamily: fontFamily.bold, color: colors.textSecondary, marginTop: spacing.md, marginBottom: spacing.xs },
  linhaNome: { flex: 1, fontSize: fonts.regular, fontFamily: fontFamily.medium, color: colors.text, marginRight: spacing.sm },
  linhaPreco: { fontSize: fonts.regular, fontFamily: fontFamily.bold, color: colors.primary },
  erro: { fontSize: fonts.small, fontFamily: fontFamily.medium, color: colors.error, marginBottom: spacing.sm },
  botao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, borderRadius: borderRadius.md, minHeight: 52, paddingHorizontal: spacing.md },
  // Tour desktop v6 (#011): o verde-claro do WhatsApp (#25D366) com texto branco
  // tinha contraste 2:1; o verde de sucesso do tema passa de 4,5:1.
  botaoWhats: { backgroundColor: colors.success, borderColor: colors.success },
  botaoTexto: { color: '#fff', fontSize: fonts.medium, fontFamily: fontFamily.bold },
  botaoSecundario: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.primary, borderRadius: borderRadius.md, minHeight: 46, paddingHorizontal: spacing.sm, marginTop: spacing.sm },
  botaoSecundarioTexto: { color: colors.primary, fontSize: fonts.small + 1, fontFamily: fontFamily.semiBold, textAlign: 'center' },
  // Passada final web 1.0.1 (print 060): com 130 px "Link por e-mail" cortava no
  // celular; com 160 px os dois botões descem um embaixo do outro quando não cabem.
  botaoMetade: { flex: 1, minWidth: 160 },
  aviso: { flexDirection: 'row', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.lg, padding: spacing.md, marginTop: spacing.md },
  avisoTexto: { fontSize: fonts.small + 1, lineHeight: 21, fontFamily: fontFamily.medium, color: colors.text },
  avisoAjuda: { fontSize: fonts.small, lineHeight: 20, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 6 },
  // Rodada 4: o Erick gostou deste bloco; ganha fundo verde suave da marca.
  computador: { backgroundColor: colors.primary + '0F', borderWidth: 1, borderColor: colors.primary + '33', borderRadius: 14, padding: spacing.md, marginTop: spacing.lg },
  computadorTopo: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm, gap: spacing.sm },
  computadorIcone: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  computadorTitulo: { flexShrink: 1, fontSize: 16, lineHeight: 22, fontFamily: fontFamily.bold, color: colors.text },
  computadorBotoes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  emailRetorno: { fontSize: fonts.small, lineHeight: 20, fontFamily: fontFamily.medium, color: colors.primary, marginTop: spacing.sm },
  painel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.md, marginTop: spacing.md },
  painelTexto: { color: colors.primary, fontSize: fonts.regular, fontFamily: fontFamily.semiBold, textDecorationLine: 'underline' },
  linkTexto: { color: colors.primary, fontSize: fonts.small, fontFamily: fontFamily.semiBold, textDecorationLine: 'underline' },
});
