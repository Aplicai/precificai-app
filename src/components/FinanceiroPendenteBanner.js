import React, { useState, useCallback, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useFocusEffect, useNavigation, useRoute, getFocusedRouteNameFromRoute } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from './Icon';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import { colors, spacing, fonts, borderRadius } from '../utils/theme';
import { getFinanceiroStatusRecente, textoPendenciaFinanceiro, assinarStatusFinanceiro } from '../utils/financeiroStatus';
import { getDatabase } from '../database/database';
import { countOrThrow } from '../database/dbResult';
import { hitSlopPara } from '../utils/alvoToque';

// Dispensa por 24 h (mesmo padrão do PrecosZeradosBanner). A faixa aparece em
// várias pilhas ao mesmo tempo (uma por aba): o valor em memória faz as outras
// sumirem já na próxima renderização/foco, sem esperar o AsyncStorage.
const DISMISS_KEY = 'financeiro_pendente_banner_dismiss_until';
const DISPENSA_MS = 24 * 60 * 60 * 1000;
let dispensadoAteMem = 0;
const ouvintesDispensa = new Set();

// Primeiro preço antes do Financeiro (15/10/2026): enquanto nenhum produto tem
// preço de venda, o aviso fica escondido para não puxar a pessoa para o
// Financeiro antes de ela ver o primeiro resultado. Erro de leitura = mostra.
async function temProdutoComPreco() {
  try {
    const db = await getDatabase();
    return (await countOrThrow(db, 'SELECT COUNT(*) as n FROM produtos WHERE preco_venda > 0')) > 0;
  } catch {
    return true;
  }
}

/**
 * Aparece quando falta qualquer etapa do Financeiro (`completo` do
 * financeiroStatus): margem, faturamento, custos do mês ou custos por venda —
 * todas obrigatórias desde 14/10/2026. Tom informativo (cor da marca), não de erro.
 */
export default function FinanceiroPendenteBanner({ ocultarNaTela = null }) {
  const navigation = useNavigation();
  const route = useRoute();
  // Celular: uma linha (título + seta). Computador: com a explicação.
  const { isMobile } = useResponsiveLayout();
  const [dispensado, setDispensado] = useState(() => Date.now() < dispensadoAteMem);
  const [pendente, setPendente] = useState(false);
  const [faltando, setFaltando] = useState('');
  const seqRef = useRef(0);

  // Só o status MAIS RECENTE vale. Antes um status antigo ("incompleto"), que
  // ainda esperava a contagem de produtos, chegava DEPOIS do "completo" do
  // salvar/Concluir e religava o aviso, que ficava na tela com tudo preenchido.
  const aplicar = useCallback(async (s) => {
    const meu = ++seqRef.current;
    const completo = !!s.completo;
    setFaltando(textoPendenciaFinanceiro(s));
    if (completo) { setPendente(false); return; }
    const temPreco = await temProdutoComPreco();
    if (meu === seqRef.current) setPendente(temPreco);
  }, []);

  // Atualiza a cada leitura de status em qualquer tela (salvar no Financeiro,
  // concluir o wizard, Home) — antes só lia na montagem e ficava "Falta: …"
  // mesmo depois de tudo preenchido.
  useEffect(() => assinarStatusFinanceiro(aplicar), [aplicar]);

  useFocusEffect(useCallback(() => {
    getFinanceiroStatusRecente().then(aplicar).catch(() => {});
    let cancelado = false;
    AsyncStorage.getItem(DISMISS_KEY)
      .then((ate) => {
        const n = Number(ate) || 0;
        if (n > dispensadoAteMem) dispensadoAteMem = n;
        if (!cancelado) setDispensado(Date.now() < dispensadoAteMem);
      })
      .catch(() => {});
    return () => { cancelado = true; };
  }, [aplicar]));

  // Dispensou numa aba: as faixas das outras abas também somem.
  useEffect(() => {
    const fn = () => setDispensado(true);
    ouvintesDispensa.add(fn);
    return () => { ouvintesDispensa.delete(fn); };
  }, []);

  // A tela que já tem o próprio aviso (Início: card "Configuração pendente")
  // não empilha este. Rota indefinida = tela inicial da pilha.
  // Aceita uma lista (a 1ª é a tela inicial da pilha): no Início também o
  // Financeiro aberto pelos atalhos da Home não repete a faixa sobre ele mesmo.
  const ocultar = Array.isArray(ocultarNaTela) ? ocultarNaTela : ocultarNaTela ? [ocultarNaTela] : null;
  const telaAtual = ocultar ? (getFocusedRouteNameFromRoute(route) ?? ocultar[0]) : null;
  if (dispensado || !pendente || (ocultar && ocultar.includes(telaAtual))) return null;

  function dispensar() {
    dispensadoAteMem = Date.now() + DISPENSA_MS;
    AsyncStorage.setItem(DISMISS_KEY, String(dispensadoAteMem)).catch(() => {});
    ouvintesDispensa.forEach((fn) => { try { fn(); } catch (_) {} });
  }

  function goToFinanceiro() {
    try {
      // Cross-tab navigation: go up to tab navigator, then into Ferramentas > FinanceiroMain
      const parent = navigation.getParent();
      const tabNav = parent?.getParent?.() || parent;
      if (tabNav) {
        tabNav.navigate('Mais', { screen: 'FinanceiroMain', initial: false });
      } else {
        navigation.navigate('FinanceiroMain');
      }
    } catch {
      navigation.navigate('FinanceiroMain');
    }
  }

  return (
    <View style={[styles.banner, isMobile && styles.bannerCompacto]}>
      <TouchableOpacity
        style={styles.toque}
        activeOpacity={0.8}
        onPress={goToFinanceiro}
        accessibilityRole="button"
        accessibilityLabel={`Deixe seu preço mais certo. ${faltando ? `${faltando} ` : ''}Abrir o Financeiro`}
      >
        <Icon name="info" size={isMobile ? 16 : 18} color={colors.primary} style={styles.icon} />
        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={isMobile ? 1 : undefined}>Deixe seu preço mais certo</Text>
          {!isMobile && (
            <Text style={styles.desc}>{faltando ? `${faltando} ` : ''}Complete o Financeiro para o preço sugerido incluir seus custos do mês.</Text>
          )}
        </View>
        <Icon name="chevron-right" size={18} color={colors.primary} />
      </TouchableOpacity>
      <TouchableOpacity hitSlop={hitSlopPara(44)}
        onPress={dispensar}
        style={styles.dismissBtn}
        accessibilityRole="button"
        accessibilityLabel="Dispensar este aviso por 24 horas"
      >
        <Icon name="x" size={16} color={colors.textSecondary} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.primary + '0F',
    borderWidth: 1, borderColor: colors.primary + '40',
    borderRadius: borderRadius.sm,
    paddingVertical: spacing.sm, paddingLeft: spacing.sm,
    marginHorizontal: spacing.md, marginTop: spacing.sm,
  },
  // Celular: uma linha só (~44 dp), para não roubar espaço das listas.
  bannerCompacto: { paddingVertical: 0, marginTop: spacing.xs, marginBottom: spacing.xs },
  toque: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  icon: { marginRight: spacing.sm },
  body: { flex: 1, marginRight: spacing.xs },
  dismissBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: fonts.small, fontWeight: '700', color: colors.primary, marginBottom: 1 },
  desc: { fontSize: fonts.tiny, color: colors.textSecondary, lineHeight: 16 },
});
