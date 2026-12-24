import React from 'react';
import { View, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import AppNavigator from './src/navigation/AppNavigator';
import { AuthProvider } from './src/contexts/AuthContext';
import { initErrorReporter, wrap as wrapWithSentry } from './src/utils/errorReporter';
import GlobalToastHost from './src/components/GlobalToastHost';
import TutorialVideoHost from './src/components/TutorialVideoHost';
import InstalarAppHost from './src/components/InstalarAppHost';
import ErrorBoundary from './src/components/ErrorBoundary';
import TelaAbertura from './src/components/TelaAbertura';
import { segurarSplash } from './src/utils/splashApp';

// Abertura (22/12/2026): a abertura nativa fica até a 1ª tela de verdade
// desenhar (liberarSplash na Home, Login, Entrada...), com prazo de 6 s.
segurarSplash();

// Inicializa o reporter de erros (P0-01). No-op se DSN ausente.
initErrorReporter();

// App instalado: handler de notificação em primeiro plano + canais do Android.
// Não pede permissão (isso fica para um momento "merecido"); erros engolidos.
if (Platform.OS !== 'web') {
  try { require('./src/services/push').iniciarNotificacoes().catch(() => {}); } catch (_) {}
}

// Web: ao voltar para a aba, limpa o cache de leitura (não há "puxar para
// atualizar"); mudanças feitas em outro aparelho aparecem na hora.
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  try {
    const { instalarLimpezaAoVoltar } = require('./src/database/limparAoVoltar');
    // supabaseDb só é carregado na hora (como no AuthContext), sem mexer na
    // ordem de carga dos módulos na abertura.
    instalarLimpezaAoVoltar({ doc: document, limpar: () => require('./src/database/supabaseDb').clearQueryCache() });
  } catch (_) {}
}

// Remove browser default outline on all inputs (web only)
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = `
    input, textarea, select, [contenteditable] {
      outline: none !important;
      -webkit-tap-highlight-color: transparent;
    }
    input:focus, textarea:focus, select:focus {
      outline: none !important;
      box-shadow: none !important;
    }
  `;
  document.head.appendChild(style);
}

function App() {
  const [fontsLoaded] = useFonts({
    'DMSans-Regular': require('./assets/fonts/DMSans-Regular.ttf'),
    'DMSans-Medium': require('./assets/fonts/DMSans-Medium.ttf'),
    'DMSans-SemiBold': require('./assets/fonts/DMSans-SemiBold.ttf'),
    'DMSans-Bold': require('./assets/fonts/DMSans-Bold.ttf'),
    'DMSans-ExtraBold': require('./assets/fonts/DMSans-ExtraBold.ttf'),
  });

  if (!fontsLoaded) {
    // Mesma cara da abertura nativa (fica por baixo dela no caminho normal).
    return <TelaAbertura />;
  }

  return (
    <SafeAreaProvider>
    <ErrorBoundary>
      <AuthProvider>
        <View style={{ flex: 1 }}>
          <StatusBar style="light" />
          <AppNavigator />
          {/* Sessão 28.53 — toast bus global p/ feedback após ações que encerram a tela */}
          <GlobalToastHost />
          {/* Vídeo tutorial: qualquer tela abre via abrirTutorial(capitulo). */}
          <TutorialVideoHost />
          {/* "Instale o app": tira do navegador do Instagram e ensina a instalar (Android e iPhone). */}
          <InstalarAppHost />
        </View>
      </AuthProvider>
    </ErrorBoundary>
    </SafeAreaProvider>
  );
}

// Boundary global do Sentry — captura erros não tratados em qualquer lugar do app
export default wrapWithSentry(App);
