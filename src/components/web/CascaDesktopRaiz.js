import React, { useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Sidebar from './Sidebar';
import WebHeader from './WebHeader';
import { colors } from '../../utils/theme';

/**
 * Tour desktop v6 (#008, #009, #011, #040–#043): Novo produto, Importar nota,
 * Importar cardápio e Tabela de preços são telas da pilha RAIZ (fora das abas),
 * então no computador abriam em tela cheia, sem a sidebar nem a barra verde.
 * Esta casca desenha a mesma moldura do WebLayout em volta delas.
 *
 * A sidebar e o menu da conta navegam por nome de aba ('Início', 'Mais'...).
 * Daqui (pilha raiz) esses nomes não existem, então o `navigation` entregue a
 * eles traduz para `MainTabs` → aba. O `dispatch` (reset da aba que a sidebar
 * faz) não se aplica aqui: navegar para MainTabs já volta para a aba.
 */
const ABAS = new Set(['Início', 'Insumos', 'Preparos', 'Embalagens', 'Produtos', 'Mais']);

export function navegacaoParaAbas(navigation) {
  return {
    ...navigation,
    navigate: (nome, params) => {
      if (ABAS.has(nome)) return navigation.navigate('MainTabs', { screen: nome, params });
      return navigation.navigate(nome, params);
    },
    dispatch: () => {},
  };
}

/** Estado das abas (MainTabs) guardado na pilha raiz, para a sidebar marcar o item. */
export function estadoDasAbas(rootState) {
  const main = rootState?.routes?.find?.((r) => r.name === 'MainTabs');
  return main?.state || null;
}

export default function CascaDesktopRaiz({ navigation, titulo, children }) {
  const [collapsed, setCollapsed] = useState(false);
  const nav = useMemo(() => navegacaoParaAbas(navigation), [navigation]);
  // Lido uma vez: a aba de onde a pessoa veio não muda enquanto a tela está aberta.
  const [tabState] = useState(() => {
    try { return estadoDasAbas(navigation.getState()); } catch (_) { return null; }
  });

  return (
    <View style={styles.container}>
      <Sidebar
        navigation={nav}
        tabStateExterno={tabState}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed(!collapsed)}
      />
      <View style={styles.main}>
        <WebHeader navigation={nav} tituloFixo={titulo} />
        <View style={styles.content}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, flexDirection: 'row' },
  main: { flex: 1 },
  content: { flex: 1, backgroundColor: colors.background },
});
