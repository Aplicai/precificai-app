import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Sidebar from './Sidebar';
import WebHeader from './WebHeader';
import { colors } from '../../utils/theme';

// Web re-check v3 (14, 15): o MainTabs trocava <WebLayout> por <> ao cruzar
// 1024 px; o Tab.Navigator desmontava e o React Navigation limpava o estado das
// pilhas (o Mais perdia a pilha: aba presa no Delivery; na volta ao computador
// a tela atual virava Financeiro). Agora a moldura fica montada no navegador e
// só a barra lateral e o cabeçalho somem no celular — os filhos seguem na
// MESMA posição da árvore (nada remonta).
export default function WebLayout({ children, notifCount, onNotifPress, initialTab, moldura = true }) {
  const navigation = useNavigation();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <View style={styles.container}>
      {moldura ? (
        <Sidebar
          navigation={navigation}
          initialTab={initialTab}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed(!collapsed)}
        />
      ) : null}
      <View style={styles.main}>
        {moldura ? (
          <WebHeader
            navigation={navigation}
            initialTab={initialTab}
            notifCount={notifCount}
            onNotifPress={onNotifPress}
          />
        ) : null}
        <View style={styles.content}>
          {children}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
  },
  main: {
    flex: 1,
  },
  content: {
    flex: 1,
    // Refinamento visual 09/09: fundo quente único para todas as telas web
    // (evita cada tela hardcodar seu próprio cinza de fundo).
    backgroundColor: colors.background,
  },
});
