import React, { useState, useCallback, useRef, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet, TextInput, Keyboard, Pressable, TouchableOpacity, Image, Platform, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../components/Icon';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { getDatabase } from '../database/database';
import { firstOrThrow } from '../database/dbResult';
import { notifyDataChanged } from '../utils/dataSync';
import { colors, spacing, fonts, fontFamily, borderRadius, compact } from '../utils/theme';
import { hitSlopPara } from '../utils/alvoToque';
import { useAuth } from '../contexts/AuthContext';
import { guardarNomeNegocioSessao } from '../utils/nomeNegocioSessao';
import BackToSettings from '../components/BackToSettings';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import { LARGURA_DESKTOP } from '../utils/layoutDesktop';
import { TelaComTeclado } from '../components/TecladoNoModal';
import { formatarTelefoneBR, digitosTelefone, telefoneBRValido } from '../utils/telefoneBR';
import {
  SEGMENTOS_SETUP, SEGMENTO_OUTRO, CHAVE_PERFIL_SETUP, chipDoSegmento, segmentoDoChip,
  negocioSetupValido,
} from '../utils/perfilSetup';
import { rotaDepoisDoNegocio } from '../utils/initialRoute';
import { estadoFormPerfil, faltasDoPerfil, falaPerfilIncompleto } from '../utils/perfilCarga';
import PreciDica from '../components/preci/PreciDica';
import SaveStatus from '../components/SaveStatus';
import useDicaDaVez from '../hooks/useDicaDaVez';
import { supabase } from '../config/supabase';
import useAvatar, { salvarAvatar, removerAvatar } from '../hooks/useAvatar';
import { StatusBar } from 'expo-status-bar';
import { VERDE, VERDE_ESC } from '../components/onboarding/CartaoEscolha';

// Tour v5 (#026): "Seu negócio" com o mesmo topo da Entrada (o "p" no meio).
const LOGO_P_SETUP = require('../../assets/images/logo-p-green.png');


// Foto de perfil: store compartilhado com a Home (src/hooks/useAvatar.js), por
// conta (`avatar_uri_<userId>`). No app instalado a foto é copiada para a pasta
// de documentos. Sem userId, não persiste nada — evita vazamento entre contas.

// Aceita apenas formatos comuns de imagem; tamanho máx 2MB (validação best-effort
// via fileSize do ImagePicker quando disponível).
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_PREFIX = 'image/';

// Auditoria 09/09 — "Voltar para Configurações" só faz sentido quando a
// tela foi mesmo aberta a partir de Configurações (mesma lógica do
// SuporteScreen). Sem `route.params.from` explícito, inferimos olhando a
// rota anterior na pilha de navegação.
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

// Telefone salvo com 10/11 dígitos aparece com máscara; outro formato (ex.:
// número estrangeiro) fica como foi salvo, para não cortar dígitos.
function telefoneParaExibir(valor) {
  const bruto = String(valor || '');
  const n = digitosTelefone(bruto).length;
  return n === 10 || n === 11 ? formatarTelefoneBR(bruto) : bruto;
}

export default function PerfilScreen(props) {
  const isSetup = props.route?.params?.setup || props.route?.name === 'ProfileSetup';
  // Rodada 6 (18/12/2026): no primeiro acesso, "Seu negócio" vem antes do onboarding de preço.
  return isSetup ? <NegocioSetup {...props} /> : <PerfilNormal {...props} />;
}

/**
 * Primeiro acesso (rodada 6): nome do negócio (obrigatório), seu nome,
 * WhatsApp e cidade. O segmento continua sendo escolhido na Entrada.
 * Grava em `perfil` (nome_negocio, telefone; o segmento fica como está);
 * seu nome e a cidade vão para o user_metadata (a tabela `perfil` não tem
 * essas colunas). Depois segue para a Entrada.
 */
function NegocioSetup({ navigation }) {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [nome, setNome] = useState('');
  const [dono, setDono] = useState('');
  const [tel, setTel] = useState('');
  const [cidade, setCidade] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);
  const carregou = useRef(false);
  // Rodada 19 (tour 18): id do perfil lido ao abrir; o Continuar grava direto
  // (sem reler), uma ida a menos ao servidor — logo depois de reconectar cada
  // ida podia levar segundos.
  const perfilIdRef = useRef(null);
  // Teclado aberto: a fala da Precí sai (sobra área para os campos), igual à Entrada.
  const [teclado, setTeclado] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const a = Keyboard.addListener('keyboardDidShow', () => setTeclado(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setTeclado(false));
    return () => { try { a.remove(); b.remove(); } catch (_) {} };
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (carregou.current) return undefined;
      carregou.current = true;
      let vivo = true;
      (async () => {
        try {
          const db = await getDatabase();
          const row = await db.getFirstAsync('SELECT * FROM perfil LIMIT 1');
          if (row && row.id != null) perfilIdRef.current = row.id;
          if (!vivo || !row) return;
          if (row.nome_negocio) setNome(String(row.nome_negocio));
          if (row.telefone) setTel(telefoneParaExibir(row.telefone));
        } catch (_) { /* campos vazios */ }
      })();
      const m = user?.user_metadata || {};
      const nomePessoa = [m.full_name, m.name].find((v) => typeof v === 'string' && v.trim() && !v.includes('@'));
      if (nomePessoa) setDono(nomePessoa.trim());
      if (typeof m.cidade === 'string') setCidade(m.cidade);
      return () => { vivo = false; };
    }, [user?.id])
  );

  const telDigitos = digitosTelefone(tel);
  const telInvalido = telDigitos.length > 0 && !telefoneBRValido(tel);
  const pode = negocioSetupValido({ nomeNegocio: nome }) && !telInvalido && !salvando;

  async function continuar() {
    if (!pode) return;
    setSalvando(true);
    setErro(null);
    // Tour 10 (F12): a rota seguinte não depende do nome que está sendo
    // gravado (sem nome também vai para a Entrada), então é lida em paralelo
    // com a gravação em vez de depois dela.
    const rotaP = rotaDepoisDoNegocio().catch(() => 'Entrada');
    try {
      const db = await getDatabase();
      const nomeNeg = nome.trim();
      const telefone = telDigitos ? formatarTelefoneBR(tel) : '';
      // Tour 12: leitura com erro (null) não pode virar um 2º perfil (INSERT).
      const existing = perfilIdRef.current != null ? { id: perfilIdRef.current } : await firstOrThrow(db, 'SELECT id FROM perfil LIMIT 1');
      if (existing) {
        await db.runAsync('UPDATE perfil SET nome_negocio = ?, telefone = ? WHERE id = ?', [nomeNeg, telefone, existing.id]);
      } else {
        await db.runAsync('INSERT INTO perfil (nome_negocio, segmento, telefone) VALUES (?, ?, ?)', [nomeNeg, '', telefone]);
      }
      // Rodada 17: a Home já abre com o nome no topo (sem esperar a leitura do perfil).
      guardarNomeNegocioSessao(user?.id, nomeNeg);
    } catch (e) {
      console.error('[NegocioSetup.salvar]', e);
      setErro('Não deu para salvar agora. Confira a internet e toque em Continuar de novo.');
      setSalvando(false);
      return;
    }
    // Seu nome e cidade: sem coluna em `perfil`, ficam no cadastro (best-effort,
    // em segundo plano: não segura a pessoa nesta tela).
    try {
      const m = user?.user_metadata || {};
      const dados = {};
      if (dono.trim() && dono.trim() !== m.full_name) dados.full_name = dono.trim();
      if (cidade.trim() !== (m.cidade || '')) dados.cidade = cidade.trim();
      // Tour 11 (velocidade): o updateUser segura a trava da sessão do
      // Supabase por ~1 s, e TODAS as leituras da tela seguinte (Entrada)
      // esperavam por ele. Vai uns segundos depois, com a abertura já na tela.
      if (Object.keys(dados).length) setTimeout(() => { supabase.auth.updateUser({ data: dados }).catch(() => {}); }, 4000);
    } catch (_) { /* não segura a pessoa aqui */ }
    try { await AsyncStorage.setItem(CHAVE_PERFIL_SETUP, 'true'); } catch (_) {}
    const rota = await rotaP;
    navigation.replace(rota);
  }

  const campo = (rotulo, opcional, input) => (
    <View style={setupStyles.campo}>
      <Text style={setupStyles.rotulo}>
        {rotulo}
        {opcional ? <Text style={setupStyles.opcional}> (opcional)</Text> : null}
      </Text>
      {input}
    </View>
  );

  return (
    <TelaComTeclado>
      <View style={[setupStyles.tela, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        <View style={setupStyles.topo}>
          <Image source={LOGO_P_SETUP} style={setupStyles.logoP} resizeMode="contain" accessibilityLabel="Precificaí" />
        </View>
        <ScrollView contentContainerStyle={setupStyles.conteudo} keyboardShouldPersistTaps="handled">
          <Text style={setupStyles.titulo} accessibilityRole="header">Conte sobre o seu negócio</Text>
          <View style={setupStyles.cartao}>
            {campo('Nome do negócio', false, (
              <CampoSetup
                value={nome}
                onChangeText={setNome}
                placeholder="Ex.: Doces da Maria"
                placeholderTextColor={colors.placeholder}
                accessibilityLabel="Nome do negócio"
                autoCapitalize="words"
                returnKeyType="next"
                maxLength={60}
              />
            ))}
            {campo('Seu nome', false, (
              <CampoSetup
                value={dono}
                onChangeText={setDono}
                placeholder="Ex.: Maria"
                placeholderTextColor={colors.placeholder}
                accessibilityLabel="Seu nome"
                autoCapitalize="words"
                maxLength={60}
              />
            ))}
            {campo('WhatsApp', false, (
              <CampoSetup
                erro={telInvalido}
                value={tel}
                onChangeText={(v) => setTel(formatarTelefoneBR(v))}
                placeholder="(00) 00000-0000"
                placeholderTextColor={colors.placeholder}
                keyboardType="phone-pad"
                accessibilityLabel="WhatsApp com DDD"
                maxLength={15}
              />
            ))}
            {telInvalido ? <Text style={setupStyles.erroCampo}>Confira o número: DDD e mais 8 ou 9 dígitos.</Text> : null}
            {campo('Cidade e estado', false, (
              <CampoSetup
                value={cidade}
                onChangeText={setCidade}
                placeholder="Ex.: Recife, PE"
                placeholderTextColor={colors.placeholder}
                accessibilityLabel="Cidade e estado"
                autoCapitalize="words"
                maxLength={60}
              />
            ))}
          </View>
          {erro ? <Text style={setupStyles.erro} accessibilityLiveRegion="polite">{erro}</Text> : null}
        </ScrollView>
        {/* Tour v5 (#026): a explicação é a Precí falando, no mesmo lugar da Entrada (acima do rodapé). */}
        {!teclado ? (
          <View style={setupStyles.preci}>
            <PreciDica reacao="perfil" texto="O nome do negócio aparece no app e nas fichas que você mandar." />
          </View>
        ) : null}
        <View style={[setupStyles.rodape, { paddingBottom: Math.max(16, insets.bottom + 8) }]}>
          <TouchableOpacity
            style={[setupStyles.botao, !pode && setupStyles.botaoOff]}
            activeOpacity={0.85}
            onPress={continuar}
            disabled={!pode}
            accessibilityRole="button"
            accessibilityState={{ disabled: !pode }}
            accessibilityLabel="Continuar"
          >
            <Text style={setupStyles.botaoTexto} numberOfLines={1}>{salvando ? 'Salvando…' : 'Continuar'}</Text>
            {!salvando ? <Icon name="arrow-right" size={16} color="#fff" duotone={false} /> : null}
          </TouchableOpacity>
        </View>
      </View>
    </TelaComTeclado>
  );
}

function PerfilNormal({ navigation, route }) {
  const isSetup = false;
  const cameFromConfig = veioDeConfiguracoes(navigation, route);
  const { user } = useAuth();
  // Sessão 29 — "Minhas Lojas" oculto no mobile (feature multi-loja parked).
  // Não removemos a seção nem useLojas; só não renderizamos no mobile.
  const { isMobile, isDesktop } = useResponsiveLayout();
  const [perfil, setPerfil] = useState({
    nome_negocio: '',
    segmento: '',
    telefone: '',
  });
  const [saveStatus, setSaveStatus] = useState(null);
  const [focoNome, setFocoNome] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [loaded, setLoaded] = useState(false);
  // Setup (31/10/2026): chip "Outro" aberto mostra o campo de texto livre.
  const [outroAberto, setOutroAberto] = useState(false);
  // Avatar: uri local (file:// ou data:) persistida em AsyncStorage por usuário.
  const avatarUri = useAvatar(user?.id);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState(null);
  // Tour 7 (H72): "Seu nome" e "Cidade" da 1ª tela (NegocioSetup) ficam no
  // user_metadata (a tabela `perfil` não tem essas colunas). Aqui dá para ver
  // e corrigir; grava no cadastro 800 ms depois de parar de digitar.
  const [pessoa, setPessoa] = useState({ dono: '', cidade: '' });
  // Tour v5 (292/310): uma Precí só no Perfil. Faltando dado, ela pede para
  // completar (e diz por quê); completo, acena com a dica da vez.
  const dicaDaVez = useDicaDaVez('perfil');
  const pessoaTimerRef = useRef(null);
  const pessoaPendenteRef = useRef(null);
  const saveTimerRef = useRef(null);
  // Dados digitados que ainda esperam o autosave (600 ms). null = nada pendente.
  const pendenteRef = useRef(null);
  const perfilRef = useRef(perfil);
  perfilRef.current = perfil;

  useFocusEffect(
    useCallback(() => {
      loadPerfil();
      loadPessoa();
      return () => {
        if (pessoaTimerRef.current) clearTimeout(pessoaTimerRef.current);
        pessoaTimerRef.current = null;
        const pessoaPendente = pessoaPendenteRef.current;
        pessoaPendenteRef.current = null;
        if (pessoaPendente) salvarPessoa(pessoaPendente);
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
        // Saiu da tela antes dos 600 ms: grava o que foi digitado (antes se perdia).
        const pendente = pendenteRef.current;
        pendenteRef.current = null;
        if (pendente) autoSave(pendente);
      };
    }, [user?.id])
  );

  async function pickAvatar() {
    if (!user?.id) {
      setAvatarError('Faça login para personalizar a foto.');
      return;
    }
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setAvatarError('Permissão de acesso à galeria negada.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });
      if (result.canceled || !result.assets || !result.assets[0]) return;

      const asset = result.assets[0];
      // Best-effort: nem toda plataforma popula mimeType / fileSize.
      if (asset.mimeType && !asset.mimeType.startsWith(ALLOWED_MIME_PREFIX)) {
        setAvatarError('Arquivo selecionado não é uma imagem.');
        return;
      }
      if (typeof asset.fileSize === 'number' && asset.fileSize > MAX_AVATAR_BYTES) {
        setAvatarError('Imagem maior que 2MB. Escolha outra.');
        return;
      }

      await salvarAvatar(user.id, asset.uri);
    } catch (e) {
      console.error('[Perfil.avatar]', e);
      setAvatarError('Não foi possível atualizar a foto. Tente de novo.');
    } finally {
      setAvatarBusy(false);
    }
  }

  async function removeAvatar() {
    if (!user?.id) return;
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      await removerAvatar(user.id);
    } catch (e) {
      console.error('[Perfil.avatar]', e);
      setAvatarError('Falha ao remover a foto.');
    } finally {
      setAvatarBusy(false);
    }
  }

  async function loadPerfil() {
    try {
      setLoadError(null);
      const db = await getDatabase();
      // Tour 12 (H10i): erro de leitura mostra o aviso, não campos vazios
      // (que, editados, gravariam por cima).
      const row = await firstOrThrow(db, 'SELECT * FROM perfil LIMIT 1');
      if (row) {
        setPerfil({
          nome_negocio: row.nome_negocio || '',
          segmento: row.segmento || '',
          telefone: telefoneParaExibir(row.telefone),
        });
        // Segmento em texto livre (não é nenhum chip): abre o campo "Outro".
        if (chipDoSegmento(row.segmento) === SEGMENTO_OUTRO) setOutroAberto(true);
      }
    } catch (err) {
      // Audit P0: silent catch original mascarava falhas de DB. Agora loga e
      // mostra banner para o usuário poder reagir (tentar de novo).
      console.error('[Perfil.loadPerfil]', err);
      setLoadError('Sem conexão com o servidor. Seus dados estão salvos. Toque para tentar de novo.');
      return;
    }
    setLoaded(true);
  }

  function loadPessoa() {
    const m = user?.user_metadata || {};
    const dono = [m.full_name, m.name].find((v) => typeof v === 'string' && v.trim() && !v.includes('@'));
    setPessoa({ dono: dono ? dono.trim() : '', cidade: typeof m.cidade === 'string' ? m.cidade : '' });
  }

  async function salvarPessoa(dados) {
    try {
      const m = user?.user_metadata || {};
      const mudou = {};
      const dono = String(dados.dono || '').trim();
      const cidade = String(dados.cidade || '').trim();
      if (dono && dono !== m.full_name) mudou.full_name = dono;
      if (cidade !== (m.cidade || '')) mudou.cidade = cidade;
      if (!Object.keys(mudou).length) return;
      setSaveStatus('saving');
      const { error } = await supabase.auth.updateUser({ data: mudou });
      if (error) throw error;
      setSaveStatus('saved');
      // Tour v6 (094): o avatar do topo (web) usa a letra do nome do negócio.
      try { notifyDataChanged('perfil'); } catch (_) {}
      setTimeout(() => setSaveStatus(null), 1500);
    } catch (e) {
      console.error('[Perfil.salvarPessoa]', e);
      setSaveStatus('error');
      setTimeout(() => setSaveStatus(null), 3500);
    }
  }

  function updatePessoa(key, value) {
    setPessoa((p) => {
      const nova = { ...p, [key]: value };
      pessoaPendenteRef.current = nova;
      return nova;
    });
    if (pessoaTimerRef.current) clearTimeout(pessoaTimerRef.current);
    pessoaTimerRef.current = setTimeout(() => {
      pessoaTimerRef.current = null;
      const dados = pessoaPendenteRef.current;
      pessoaPendenteRef.current = null;
      if (dados) salvarPessoa(dados);
    }, 800);
  }

  function updateField(key, value) {
    setPerfil(p => ({ ...p, [key]: value }));
    if (!loaded) return;
    pendenteRef.current = { ...(pendenteRef.current || perfilRef.current), [key]: value };
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      const dados = pendenteRef.current || { ...perfilRef.current, [key]: value };
      pendenteRef.current = null;
      autoSave(dados);
    }, 600);
  }

  async function autoSave(data) {
    setSaveStatus('saving');
    try {
      const db = await getDatabase();
      // Try update first (Supabase has auto-generated id)
      // Tour 12: leitura com erro (null) não pode virar um 2º perfil (INSERT).
      const existing = await firstOrThrow(db, 'SELECT id FROM perfil LIMIT 1');
      if (existing) {
        await db.runAsync(
          'UPDATE perfil SET nome_negocio = ?, segmento = ?, telefone = ? WHERE id = ?',
          [data.nome_negocio, data.segmento, data.telefone, existing.id]
        );
      } else {
        await db.runAsync(
          'INSERT INTO perfil (nome_negocio, segmento, telefone) VALUES (?, ?, ?)',
          [data.nome_negocio, data.segmento, data.telefone]
        );
      }
      setSaveStatus('saved');
      // Tour v6 (094): o avatar do topo (web) usa a letra do nome do negócio.
      try { notifyDataChanged('perfil'); } catch (_) {}
      setTimeout(() => setSaveStatus(null), 1500);
    } catch (e) {
      // Audit P0: autoSave silencioso fazia o usuário perder dados sem perceber.
      console.error('[Perfil.autoSave]', e);
      setSaveStatus('error');
      setTimeout(() => setSaveStatus(null), 3500);
    }
  }

  // Setup (31/10/2026): nada é obrigatório. 68 de 326 cadastros paravam aqui
  // (nome + segmento exigidos) e nenhum voltou. "Continuar" e "Pular por agora"
  // marcam o setup como visto, então a pessoa nunca é mandada de volta.
  async function marcarSetupVisto() {
    try { await AsyncStorage.setItem(CHAVE_PERFIL_SETUP, 'true'); } catch (_) {}
  }

  async function onContinuePress() {
    // Grava já: o autosave espera 600 ms e o replace desmonta a tela, então a
    // última digitação (às vezes o segmento inteiro) se perdia.
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    pendenteRef.current = null;
    const dados = {
      ...perfil,
      nome_negocio: perfil.nome_negocio.trim(),
      segmento: perfil.segmento.trim(),
    };
    // Nada escolhido: não grava nada, só segue.
    if (dados.nome_negocio || dados.segmento) await autoSave(dados);
    await marcarSetupVisto();
    // 16/10/2026: o Kit de Início saiu do primeiro acesso (ninguém que pegou
    // chegou a um preço) e ficou em Configurações. No lugar, o Preço rápido.
    navigation.replace('PrecoRapido');
  }

  async function onPularPress() {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    pendenteRef.current = null;
    await marcarSetupVisto();
    navigation.replace('PrecoRapido');
  }

  // Chip tocado vira a palavra em `perfil.segmento` (o Preço rápido e o
  // Montar receita já entendem essas palavras). "Outro" abre o texto livre.
  function onChipPress(chip) {
    if (chip === SEGMENTO_OUTRO) {
      setOutroAberto(true);
      if (chipDoSegmento(perfil.segmento) !== SEGMENTO_OUTRO) updateField('segmento', '');
      return;
    }
    setOutroAberto(false);
    updateField('segmento', segmentoDoChip(chip));
  }
  const chipAtivo = outroAberto ? SEGMENTO_OUTRO : chipDoSegmento(perfil.segmento);
  const segmentoEscolhido = !!perfil.segmento.trim();

  // Sem nome do negócio: ícone neutro (antes aparecia um "N" ao lado de "Seu Negócio").
  const nomeNegocio = String(perfil.nome_negocio || '').trim();
  const inicial = nomeNegocio ? nomeNegocio.charAt(0).toUpperCase() : null;
  // Tour v5 (prints 310/311): aberto pelo avatar, o Perfil mostrava 2–3 s de
  // campos VAZIOS com o selo "Salvo automaticamente" (e o que se digitava ali
  // nunca era gravado). Agora: "Carregando…" até a leitura voltar; com erro,
  // só a faixa de tentar de novo; campos e autosave só com os dados na tela.
  const estadoForm = estadoFormPerfil({ loaded, loadError });

  return (
    <TelaComTeclado>
    <View style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView style={styles.container} contentContainerStyle={[styles.content, isDesktop && styles.contentDesktop]} keyboardShouldPersistTaps="handled">
      {/* APP-12/Auditoria 09/09: só mostra "Voltar para Configurações" quando a
          tela foi mesmo aberta a partir de Configurações (exceto no fluxo de setup). */}
      {!isSetup && cameFromConfig && <BackToSettings navigation={navigation} />}

      {/* Auditoria 09/09 — Perfil salva automaticamente (autoSave, debounce de
          600ms) mas não tinha nem botão "Salvar" nem indicação disso pro
          usuário; ele achava que precisava de um botão. Legenda no mesmo
          estilo usado no Financeiro. */}
      {/* Rodada UX 1.0.1: gravando/gravou aparece aqui (com pulso no "Salvo");
          parado, a legenda de sempre. */}
      {!isSetup && estadoForm === 'pronto' && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.sm, paddingHorizontal: 4, minHeight: 22 }} accessibilityLiveRegion="polite">
          {saveStatus ? (
            <SaveStatus status={saveStatus} variant="badge" />
          ) : (
            <>
              <Icon name="check-circle" size={13} color={colors.success} />
              <Text style={{ fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary }}>
                Salvo automaticamente.
              </Text>
            </>
          )}
        </View>
      )}

      {!isSetup && estadoForm === 'pronto' && (() => {
        const fala = falaPerfilIncompleto(faltasDoPerfil({ perfil, pessoa }));
        const texto = fala || dicaDaVez?.texto;
        if (!texto) return null;
        return (
          <PreciDica
            texto={texto}
            reacao={fala ? 'ensina' : (dicaDaVez?.reacao || 'perfil')}
            style={{ marginBottom: spacing.sm, alignSelf: 'center', width: '100%' }}
          />
        );
      })()}

      {/* Audit P0: banner de erro de carregamento (antes era silent) */}
      {loadError ? (
        <TouchableOpacity style={styles.errorBanner} onPress={loadPerfil} activeOpacity={0.8}>
          <Icon name="alert-circle" size={16} color="#dc2626" style={{ marginRight: 8 }} />
          <Text style={styles.errorBannerText}>{loadError}</Text>
        </TouchableOpacity>
      ) : null}

      {/* Setup (31/10/2026): um passo só, sem foto nem campos obrigatórios. */}
      {isSetup && (
        <View style={styles.setupHeader}>
          <Text style={styles.setupTitle} accessibilityRole="header">O que você vende?</Text>
          <Text style={styles.setupLead}>Isso ajuda o app a sugerir receitas e preços do seu ramo.</Text>
        </View>
      )}

      {/* Avatar (só no Perfil normal) */}
      {!isSetup && (
      <View style={styles.avatarSection}>
        {avatarUri ? (
          <Image
            source={{ uri: avatarUri }}
            style={styles.avatarImage}
            accessibilityLabel={`Foto de perfil de ${perfil.nome_negocio || 'seu negócio'}`}
          />
        ) : (
          <View
            style={[styles.avatar, styles.avatarInitial]}
            accessibilityLabel={inicial ? `Avatar com inicial ${inicial}` : 'Avatar sem foto'}
          >
            {inicial
              ? <Text style={styles.avatarInitialText}>{inicial}</Text>
              : <Icon name="briefcase" size={30} color={colors.primary} />}
          </View>
        )}
        <Text style={styles.avatarName}>{estadoForm === 'pronto' ? (perfil.nome_negocio || 'Seu negócio') : ' '}</Text>
        {perfil.segmento ? <Text style={styles.avatarSub}>{perfil.segmento}</Text> : null}

        <View style={styles.avatarActions}>
          <TouchableOpacity
            style={[styles.avatarBtn, avatarBusy && styles.avatarBtnDisabled]}
            onPress={pickAvatar}
            disabled={avatarBusy}
            accessibilityRole="button"
            accessibilityLabel="Trocar foto de perfil"
            activeOpacity={0.8}
          >
            <Icon name="camera" size={14} color={colors.primary} style={{ marginRight: 6 }} />
            <Text style={styles.avatarBtnText}>Trocar foto</Text>
          </TouchableOpacity>
          {avatarUri ? (
            <TouchableOpacity
              style={[styles.avatarBtn, styles.avatarBtnGhost, avatarBusy && styles.avatarBtnDisabled]}
              onPress={removeAvatar}
              disabled={avatarBusy}
              accessibilityRole="button"
              accessibilityLabel="Remover foto de perfil"
              activeOpacity={0.8}
            >
              <Icon name="trash-2" size={14} color={colors.textSecondary} style={{ marginRight: 6 }} />
              <Text style={styles.avatarBtnGhostText}>Remover</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        {avatarError ? (
          <Text style={styles.avatarErrorText} accessibilityLiveRegion="polite">{avatarError}</Text>
        ) : null}
      </View>
      )}

      {/* Form */}
      {estadoForm === 'carregando' ? (
        <View style={[styles.card, styles.carregandoCard]} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.carregandoTexto}>Carregando seus dados…</Text>
        </View>
      ) : estadoForm === 'pronto' ? (
      <View style={styles.card}>
        {isSetup ? (
          <View style={styles.field}>
            <View style={styles.chipsWrap} accessibilityRole="radiogroup">
              {SEGMENTOS_SETUP.map((chip) => {
                const ativo = chipAtivo === chip;
                return (
                  <Pressable
                    key={chip}
                    onPress={() => onChipPress(chip)}
                    style={[styles.chip, ativo && styles.chipAtivo]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: ativo }}
                    accessibilityLabel={chip}
                  >
                    <Text style={[styles.chipText, ativo && styles.chipTextAtivo]}>{chip}</Text>
                  </Pressable>
                );
              })}
            </View>
            {outroAberto ? (
              <TextInput
                style={[styles.input, { marginTop: spacing.sm }]}
                value={perfil.segmento}
                onChangeText={(v) => updateField('segmento', v)}
                placeholder="Ex.: Açaí, Sushi, Petiscos"
                placeholderTextColor={colors.placeholder}
                accessibilityLabel="Qual é o seu ramo"
                autoFocus
              />
            ) : null}
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={styles.label}>
            {isSetup ? 'Nome do negócio ' : 'Nome do negócio'}

          </Text>
          <TextInput
            style={styles.input}
            value={perfil.nome_negocio}
            onChangeText={(v) => updateField('nome_negocio', v)}
            // Tour v6 (264): no Android mostrava o fim do nome longo; fora do foco, cursor no início.
            selection={!focoNome && Platform.OS === 'android' ? { start: 0, end: 0 } : undefined}
            onFocus={() => setFocoNome(true)}
            onBlur={() => setFocoNome(false)}
            placeholder="Ex.: Doces da Maria"
            placeholderTextColor={colors.placeholder}
            accessibilityLabel="Nome do negócio"
          />
        </View>

        {!isSetup && (
          <View style={styles.field}>
            <Text style={styles.label}>Seu nome</Text>
            <TextInput
              style={styles.input}
              value={pessoa.dono}
              onChangeText={(v) => updatePessoa('dono', v)}
              placeholder="Ex.: Maria"
              placeholderTextColor={colors.placeholder}
              autoCapitalize="words"
              accessibilityLabel="Seu nome"
            />
          </View>
        )}

        {!isSetup && (
          <View style={styles.field}>
            <Text style={styles.label}>O que você vende</Text>
            <TextInput
              style={styles.input}
              value={perfil.segmento}
              onChangeText={(v) => updateField('segmento', v)}
              placeholder="Ex.: Confeitaria, Marmitas"
              placeholderTextColor={colors.placeholder}
              accessibilityLabel="O que você vende"
            />
          </View>
        )}

        {/* Telefone fica fora do setup: o WhatsApp é pedido no Primeiro preço. */}
        {!isSetup && (
          <View style={styles.field}>
            <Text style={styles.label}>WhatsApp</Text>
            <TextInput
              style={styles.input}
              value={perfil.telefone}
              onChangeText={(v) => updateField('telefone', formatarTelefoneBR(v))}
              placeholder="(00) 00000-0000"
              placeholderTextColor={colors.placeholder}
              keyboardType="phone-pad"
            />
          </View>
        )}

        {!isSetup && (
          <View style={styles.field}>
            <Text style={styles.label}>Cidade</Text>
            <TextInput
              style={styles.input}
              value={pessoa.cidade}
              onChangeText={(v) => updatePessoa('cidade', v)}
              placeholder="Ex.: Campinas"
              placeholderTextColor={colors.placeholder}
              autoCapitalize="words"
              accessibilityLabel="Cidade"
            />
          </View>
        )}
      </View>
      ) : null}

      {/* TODO: hidden feature — reativar quando user pedir explicitamente.
          Componente e service (useLojas, lojaContext) preservados para uso futuro. */}
      {/* {!isSetup && !isMobile && <LojasSection userId={user?.id} />} */}

      {isSetup && (
        <>
          <TouchableOpacity
            style={[styles.continueBtn, !segmentoEscolhido && styles.continueBtnApagado]}
            activeOpacity={0.8}
            onPress={onContinuePress}
            accessibilityRole="button"
            accessibilityLabel="Continuar"
          >
            <Text style={styles.continueBtnText}>Continuar</Text>
            <Icon name="arrow-right" size={18} color="#fff" style={{ marginLeft: 8 }} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.skipBtn}
            activeOpacity={0.7}
            onPress={onPularPress}
            accessibilityRole="button"
            accessibilityLabel="Pular por agora"
          >
            <Text style={styles.skipBtnText}>Pular por agora</Text>
          </TouchableOpacity>
        </>
      )}

      <View style={{ height: 40 }} />
    </ScrollView>

    {/* Auto-save feedback (audit P0: agora trata erro também) */}
    {saveStatus && (
      <View style={[styles.toast, saveStatus === 'error' && styles.toastError]}>
        {saveStatus === 'saving' ? (
          <>
            <Icon name="loader" size={13} color="#fff" style={{ marginRight: 6 }} />
            <Text style={styles.toastText}>Salvando...</Text>
          </>
        ) : saveStatus === 'error' ? (
          <>
            <Icon name="alert-circle" size={13} color="#fff" style={{ marginRight: 6 }} />
            <Text style={styles.toastText}>Falha ao salvar. Tente de novo.</Text>
          </>
        ) : (
          <>
            <Icon name="check-circle" size={13} color="#fff" style={{ marginRight: 6 }} />
            <Text style={styles.toastText}>Salvo</Text>
          </>
        )}
      </View>
    )}
    </View>
    </TelaComTeclado>
  );
}

const styles = StyleSheet.create({
  carregandoCard: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    paddingVertical: spacing.xl,
  },
  carregandoTexto: { fontSize: fonts.small, fontFamily: fontFamily.medium, color: colors.textSecondary },
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, maxWidth: 520, alignSelf: 'center', width: '100%' },
  // Revisão desktop (23/12/2026): coluna padrão de formulário/configuração.
  contentDesktop: { maxWidth: LARGURA_DESKTOP.formulario },

  avatarSection: { alignItems: 'center', paddingVertical: spacing.lg },
  avatar: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center',
    marginBottom: spacing.sm,
    shadowColor: colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 6,
  },
  // Variante "inicial" usa fundo translúcido (alpha 14 hex ≈ 8%) para parecer
  // chip e não competir visualmente com a foto real quando ela existe.
  avatarInitial: {
    backgroundColor: colors.primary + '14',
    shadowOpacity: 0,
    elevation: 0,
  },
  avatarInitialText: { fontSize: 32, fontWeight: '800', color: colors.primary, fontFamily: fontFamily.bold },
  avatarImage: {
    width: 80, height: 80, borderRadius: 40, marginBottom: spacing.sm,
    backgroundColor: colors.primary + '14',
  },
  avatarText: { fontSize: 32, fontWeight: '800', color: '#fff', fontFamily: fontFamily.bold },
  avatarActions: {
    flexDirection: 'row', marginTop: spacing.sm, gap: spacing.sm,
  },
  avatarBtn: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.primary + '14',
    borderWidth: 1, borderColor: colors.primary + '33',
  },
  avatarBtnGhost: {
    backgroundColor: 'transparent',
    borderColor: colors.border,
  },
  avatarBtnDisabled: { opacity: 0.5 },
  avatarBtnText: { color: colors.primary, fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600' },
  avatarBtnGhostText: { color: colors.textSecondary, fontSize: fonts.small, fontFamily: fontFamily.medium },
  avatarErrorText: {
    color: '#dc2626', fontSize: fonts.tiny, marginTop: spacing.xs,
    textAlign: 'center', maxWidth: 280,
  },
  avatarName: {
    fontSize: fonts.title, fontWeight: '800', fontFamily: fontFamily.bold,
    color: colors.text, marginBottom: 2,
  },
  avatarSub: { fontSize: fonts.small, color: colors.textSecondary },

  card: {
    backgroundColor: colors.surface, borderRadius: borderRadius.md,
    padding: spacing.md,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 6, elevation: 2,
  },
  field: { marginBottom: spacing.md },
  label: {
    fontSize: fonts.small, fontWeight: '600', color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  input: {
    backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border,
    borderRadius: borderRadius.sm, paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.sm, fontSize: fonts.regular, color: colors.text,
  },
  optionalHint: { color: colors.textSecondary, fontWeight: '400' },

  // Setup (31/10/2026): "O que você vende?" com chips de segmento.
  setupHeader: { paddingTop: spacing.md, paddingBottom: spacing.md },
  setupTitle: {
    fontSize: fonts.title, fontWeight: '800', fontFamily: fontFamily.bold,
    color: colors.text, marginBottom: 4,
  },
  setupLead: { fontSize: fonts.small, color: colors.textSecondary, lineHeight: 19 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.inputBg,
  },
  chipAtivo: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: fonts.small, color: colors.text, fontFamily: fontFamily.medium },
  chipTextAtivo: { color: '#fff', fontFamily: fontFamily.semiBold },
  continueBtnApagado: { opacity: 0.55 },
  skipBtn: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 16, marginTop: spacing.xs },
  skipBtnText: { fontSize: fonts.small, color: colors.textSecondary, fontFamily: fontFamily.medium, textDecorationLine: 'underline' },
  // Audit P0: banner de falha no load com borda lateral vermelha (acessibilidade daltonismo).
  errorBanner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fef2f2', padding: 10, borderRadius: borderRadius.sm,
    borderLeftWidth: 3, borderLeftColor: '#dc2626',
    marginBottom: spacing.sm,
  },
  errorBannerText: { color: '#dc2626', fontSize: fonts.small, flex: 1, fontFamily: fontFamily.regular },
  toast: {
    // Sessão 28 — Audit mobile-web: bottom: 20 ficava encoberto pelo BottomTab (66pt).
    // 90 garante visibilidade em iOS (88), Android (66) e web mobile (66).
    position: 'absolute', bottom: 90, alignSelf: 'center',
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.primary, borderRadius: 20,
    paddingHorizontal: 16, paddingVertical: 8,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2, shadowRadius: 4, elevation: 4,
  },
  // Variante de erro do toast (audit P0).
  toastError: { backgroundColor: '#dc2626' },
  toastText: { color: '#fff', fontSize: fonts.small, fontWeight: '600' },

  continueBtn: {
    backgroundColor: colors.primary, borderRadius: borderRadius.md,
    paddingVertical: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    marginTop: spacing.lg,
  },
  continueBtnText: { color: '#fff', fontSize: 16, fontWeight: '600', fontFamily: fontFamily.semiBold },
});

// Rodada 6: tela "Seu negócio" do primeiro acesso, no tamanho compacto (regra nº 1).
// Tour 20 (rodada 21): "Seu negócio" sem borda de foco. Mesmo destaque dos
// campos da Entrada (borda verde só no campo em foco; sai quando o teclado
// fecha pelo voltar do Android, que não tira o foco).
function CampoSetup({ erro = false, onFocus, onBlur, ...rest }) {
  const [foco, setFoco] = useState(false);
  useEffect(() => {
    if (!foco || Platform.OS === 'web') return undefined;
    const sub = Keyboard.addListener('keyboardDidHide', () => setFoco(false));
    return () => { try { sub.remove(); } catch (_) {} };
  }, [foco]);
  return (
    <TextInput
      {...rest}
      style={[setupStyles.input, foco && setupStyles.inputFoco, erro && { borderColor: colors.error }]}
      onFocus={(e) => { setFoco(true); if (onFocus) onFocus(e); }}
      onBlur={(e) => { setFoco(false); if (onBlur) onBlur(e); }}
    />
  );
}

// Tour v5 (#026): mesmas medidas e cores da Entrada (EntradaScreen: s.tela,
// s.topo, s.h1, s.caixaTexto, s.rodape, s.btn), para a passagem não mudar de cara.
const setupStyles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: '#f4f6f5' },
  topo: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingTop: 6, paddingBottom: 10 },
  logoP: { width: 30, height: 40 },
  conteudo: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 24, maxWidth: 520, width: '100%', alignSelf: 'center' },
  titulo: { fontSize: 20, lineHeight: 26, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC, letterSpacing: -0.2, marginBottom: 14 },
  cartao: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8e6', padding: 12, gap: 10 },
  campo: { gap: 4 },
  rotulo: { fontSize: 13, lineHeight: 18, fontFamily: fontFamily.semiBold, color: '#3d4650' },
  opcional: { fontFamily: fontFamily.regular, color: '#8a929c' },
  input: {
    minHeight: 46, borderWidth: 1.5, borderColor: '#dbe3e0', borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 8, fontSize: 15, fontFamily: fontFamily.semiBold,
    color: colors.text, backgroundColor: '#fff',
    ...Platform.select({ web: { outlineStyle: 'none' } }),
  },
  // Mesma cor do campo em foco da Entrada (EntradaScreen s.campoFoco).
  inputFoco: { borderColor: '#00c9a7' },
  erroCampo: { fontSize: 12, lineHeight: 16, color: colors.error, marginTop: -4 },
  erro: { fontSize: 13, lineHeight: 18, color: colors.error, marginTop: 12 },
  preci: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 6, width: '100%', maxWidth: 520, alignSelf: 'center' },
  rodape: { paddingHorizontal: 24, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#e2e8e6', backgroundColor: '#f4f6f5' },
  botao: {
    minHeight: 44, borderRadius: 12, backgroundColor: VERDE, flexDirection: 'row', gap: 8, paddingHorizontal: 14,
    alignItems: 'center', justifyContent: 'center', maxWidth: 472, width: '100%', alignSelf: 'center',
  },
  botaoOff: { opacity: 0.4 },
  botaoTexto: { color: '#fff', fontSize: 14, fontFamily: fontFamily.semiBold },
});

// ─────────────────────────────────────────────────────────────────────────────
// Sessão 28.22: Multi-loja — componente de gerenciamento + seleção da loja atual
// ─────────────────────────────────────────────────────────────────────────────
import useLojas from '../hooks/useLojas';

function LojasSection({ userId }) {
  const { lojas, currentId, current, adicionar, renomear, remover, selecionar } = useLojas(userId);
  const [novaNome, setNovaNome] = React.useState('');
  const [renameId, setRenameId] = React.useState(null);
  const [renameVal, setRenameVal] = React.useState('');

  return (
    <View style={lojasStyles.section}>
      <View style={lojasStyles.header}>
        <View style={lojasStyles.headerIcon}>
          <Icon name="home" size={18} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={lojasStyles.title}>Minhas lojas</Text>
          <Text style={lojasStyles.subtitle}>Cadastre suas unidades e escolha a que você está usando agora</Text>
        </View>
      </View>

      {/* Loja atual em destaque */}
      {current && (
        <View style={lojasStyles.currentCard}>
          <Icon name="check-circle" size={14} color={colors.success} />
          <Text style={lojasStyles.currentText}>
            Trabalhando na loja: <Text style={{ fontFamily: fontFamily.bold, color: colors.text }}>{current.nome}</Text>
          </Text>
        </View>
      )}

      {/* Lista de lojas */}
      {lojas.length > 0 && (
        <View style={{ marginTop: spacing.sm }}>
          {lojas.map(loja => {
            const isAtual = loja.id === currentId;
            const isRenaming = renameId === loja.id;
            return (
              <View key={loja.id} style={[lojasStyles.lojaRow, isAtual && lojasStyles.lojaRowAtual]}>
                {isRenaming ? (
                  <>
                    <TextInput
                      style={lojasStyles.input}
                      value={renameVal}
                      onChangeText={setRenameVal}
                      autoFocus
                      placeholder="Nome da loja"
                      onSubmitEditing={async () => {
                        if (renameVal.trim()) await renomear(loja.id, renameVal.trim());
                        setRenameId(null); setRenameVal('');
                      }}
                    />
                    <TouchableOpacity onPress={async () => {
                      if (renameVal.trim()) await renomear(loja.id, renameVal.trim());
                      setRenameId(null); setRenameVal('');
                    }} hitSlop={hitSlopPara(18)} accessibilityRole="button" accessibilityLabel="Salvar nome">
                      <Icon name="check" size={18} color={colors.success} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => { setRenameId(null); setRenameVal(''); }} hitSlop={hitSlopPara(18)} accessibilityRole="button" accessibilityLabel="Cancelar">
                      <Icon name="x" size={18} color={colors.textSecondary} />
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <TouchableOpacity
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}
                      onPress={() => !isAtual && selecionar(loja.id)}
                      activeOpacity={0.7}
                    >
                      <View style={[
                        lojasStyles.radio,
                        isAtual && { backgroundColor: colors.primary, borderColor: colors.primary },
                      ]}>
                        {isAtual && <View style={lojasStyles.radioInner} />}
                      </View>
                      <Text style={[lojasStyles.lojaName, isAtual && { fontFamily: fontFamily.bold }]} numberOfLines={1}>
                        {loja.nome}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => { setRenameId(loja.id); setRenameVal(loja.nome); }} style={{ padding: 6 }}>
                      <Icon name="edit-2" size={14} color={colors.textSecondary} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => remover(loja.id)} style={{ padding: 6 }}>
                      <Icon name="trash-2" size={14} color={colors.error} />
                    </TouchableOpacity>
                  </>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Adicionar loja */}
      <View style={lojasStyles.addRow}>
        <TextInput
          style={lojasStyles.input}
          placeholder="Nome da nova loja (ex: Filial Centro)"
          placeholderTextColor={colors.placeholder}
          value={novaNome}
          onChangeText={setNovaNome}
          onSubmitEditing={async () => {
            if (novaNome.trim()) {
              await adicionar(novaNome.trim());
              setNovaNome('');
            }
          }}
        />
        <TouchableOpacity
          style={[lojasStyles.addBtn, !novaNome.trim() && { opacity: 0.5 }]}
          onPress={async () => {
            if (novaNome.trim()) {
              await adicionar(novaNome.trim());
              setNovaNome('');
            }
          }}
          disabled={!novaNome.trim()}
          activeOpacity={0.85}
        >
          <Icon name="plus" size={16} color="#fff" />
          <Text style={{ color: '#fff', fontFamily: fontFamily.bold }}>Adicionar</Text>
        </TouchableOpacity>
      </View>

      {/* Aviso sobre roadmap */}
      <View style={lojasStyles.note}>
        <Icon name="info" size={12} color={colors.textSecondary} />
        <Text style={lojasStyles.noteText}>
          Por enquanto, a seleção de loja é apenas um marcador visual. A separação completa de dados (insumos, produtos etc) por loja vem na próxima atualização.
        </Text>
      </View>
    </View>
  );
}

const lojasStyles = StyleSheet.create({
  section: {
    backgroundColor: colors.surface, padding: spacing.md,
    borderRadius: borderRadius.md, marginTop: spacing.lg,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: spacing.sm },
  headerIcon: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.primary + '14',
    alignItems: 'center', justifyContent: 'center',
  },
  title: { fontSize: fonts.regular, fontFamily: fontFamily.bold, color: colors.text },
  subtitle: { fontSize: fonts.small, color: colors.textSecondary, marginTop: 2 },
  currentCard: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.success + '14', padding: 10,
    borderRadius: borderRadius.sm, marginTop: spacing.sm,
  },
  currentText: { fontSize: fonts.small, color: '#065F46' },
  lojaRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingVertical: 10, paddingHorizontal: 8,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  lojaRowAtual: { backgroundColor: colors.primary + '06' },
  radio: {
    width: 18, height: 18, borderRadius: 9,
    borderWidth: 2, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  radioInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' },
  lojaName: { fontSize: fonts.regular, color: colors.text, flex: 1 },
  input: {
    flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.sm,
    paddingHorizontal: 10, paddingVertical: 8, fontSize: fonts.regular, color: colors.text,
    backgroundColor: '#fff',
  },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.md },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.primary, paddingVertical: 10, paddingHorizontal: 14,
    borderRadius: borderRadius.sm,
  },
  note: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 6,
    marginTop: spacing.sm, padding: 8,
    backgroundColor: colors.background, borderRadius: borderRadius.sm,
  },
  noteText: { flex: 1, fontSize: 11, color: colors.textSecondary, lineHeight: 15 },
});
