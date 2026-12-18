/**
 * Text e TextInput padrão do Precificaí no Android (efeito colateral).
 *
 * PRECISA ser o PRIMEIRO import do index.js. Tour 7 (A00/B16/H72/H64/H49):
 * o wrapper antigo morava no corpo do index.js, mas o Expo SDK 54 compila
 * `import { Text } from 'react-native'` para `var Text = require('react-native').Text`
 * (experimentalImportSupport), lido quando cada tela carrega. Como os imports
 * sobem para o topo, todas as telas (via `import App`) já tinham guardado o
 * Text original antes do wrapper existir — ele nunca valia. Rodando aqui,
 * antes de qualquer tela e antes do Animated (Animated.Text embrulha o Text
 * que existir quando ele carrega), todo Text/TextInput pega o wrapper.
 *
 * O que o wrapper faz (só Android; web e iOS não mudam):
 * - Fonte: sem fontFamily (ou 'System'/'Roboto') → DM Sans pelo peso;
 *   negrito (700+) → família Bold/ExtraBold e fontWeight neutro (senão o
 *   Android cai no Roboto Bold). Ver src/utils/fonteDmSans.js.
 * - Text: quebra de linha "simple" (a "highQuality" reparte palavras:
 *   "Salvar alt/erações") e letra do sistema até 1,5×.
 * Props passadas pela tela sempre ganham. Se o módulo não deixar trocar,
 * segue o padrão (nada quebra).
 */
import { aplicarDmSans } from './fonteDmSans';

function embrulhar(caminho, fazerProps) {
  const mod = caminho();
  const Original = mod && mod.default;
  if (typeof Original !== 'function' || Original.__padraoPrecificai) return;
  const React = require('react');
  const Embrulhado = (props) => React.createElement(Original, fazerProps(props || {}, React));
  Object.keys(Original).forEach((k) => {
    try { Embrulhado[k] = Original[k]; } catch (_) { /* estática somente leitura */ }
  });
  Embrulhado.displayName = Original.displayName || 'Text';
  Embrulhado.__padraoPrecificai = true;
  try { mod.default = Embrulhado; } catch (_) { /* export somente leitura */ }
}

try {
  const { Platform, StyleSheet } = require('react-native');
  if (Platform.OS === 'android') {
    let Ancestral = null;
    try {
      const ctx = require('react-native/Libraries/Text/TextAncestorContext');
      Ancestral = (ctx && (ctx.default || ctx)) || null;
    } catch (_) { Ancestral = null; }

    const comFonte = (style, aninhado) => {
      try {
        return aplicarDmSans(style, StyleSheet.flatten(style) || {}, { aninhado });
      } catch (_) {
        return style; // mantém o estilo da tela
      }
    };

    embrulhar(() => require('react-native/Libraries/Text/Text'), (props, React) => {
      // Text dentro de Text herda a fonte do pai.
      const aninhado = Ancestral && Ancestral.$$typeof ? React.useContext(Ancestral) : false;
      return {
        textBreakStrategy: 'simple',
        maxFontSizeMultiplier: 1.5,
        ...props,
        style: comFonte(props.style, aninhado),
      };
    });

    embrulhar(() => require('react-native/Libraries/Components/TextInput/TextInput'), (props) => ({
      maxFontSizeMultiplier: 1.5,
      ...props,
      style: comFonte(props.style, false),
    }));
  }
} catch (_) { /* mantém o Text padrão */ }
