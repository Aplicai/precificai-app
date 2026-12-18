/**
 * Entry point — Precificaí
 *
 * Sessão 28.61: bootstrap PWA movido do index.web.js (que não estava sendo
 * carregado porque package.json apontava pra index.js) pra cá. Tudo dentro de
 * `if (typeof document !== 'undefined')` roda APENAS no web — em iOS/Android
 * nativo é noop.
 */
import { registerRootComponent } from 'expo';
import App from './App';

if (typeof document !== 'undefined') {
  // === ALERT SHIM ================================================
  // react-native-web: Alert.alert é NO-OP. Sem isto, validações/confirmações
  // nunca aparecem no navegador (audit 2026-09). Instala antes de tudo.
  try {
    const { Alert } = require('react-native');
    require('./src/utils/webAlert').installWebAlertShim(Alert, window);
  } catch (_) {}

  // === FOCO VISÍVEL (a11y, WCAG 2.4.7) =========================
  // Vários controles do shell web são `<div role="button">` com estilo inline —
  // inline não expressa `:focus-visible`, então o anel de foco vai numa folha
  // de estilo própria. Cobre sidebar, header e menu da conta.
  try {
    const focusCss = document.createElement('style');
    focusCss.setAttribute('data-precificai', 'focus-ring');
    focusCss.textContent =
      '[role="button"]:focus-visible,[role="menuitem"]:focus-visible,a:focus-visible,button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid #004d47;outline-offset:2px;border-radius:6px}' +
      '[role="menuitem"]:focus-visible,[role="button"]:focus-visible{box-shadow:0 0 0 3px rgba(0,77,71,0.25)}';
    document.head.appendChild(focusCss);
  } catch (_) {}

  // === BARRA DE ROLAGEM SEMPRE VISÍVEL =========================
  // Cliente (30/09) filmou a tela: no modal de cadastro de receita base o
  // conteúdo continuava abaixo da dobra e NÃO havia nenhuma pista de que dava
  // pra rolar. Causa: Chrome usa barra "overlay" (Fluent no Windows, overlay no
  // macOS), que fica invisível enquanto ninguém rola — e o app é quase todo
  // feito de ScrollView dentro de modal com altura travada.
  //
  // Declarar ::-webkit-scrollbar tira o Chromium do modo overlay e devolve a
  // barra clássica, que ocupa um sulco e aparece SEMPRE que há o que rolar.
  // Medido no bundle de produção: sulco vai de 0 px para 10 px.
  try {
    const scrollCss = document.createElement('style');
    scrollCss.setAttribute('data-precificai', 'scrollbar');
    scrollCss.textContent =
      // Chrome 121+ dá precedência a `scrollbar-width` sobre ::-webkit-scrollbar,
      // e aí a barra volta a ser overlay. Medido: com as duas regras soltas o
      // sulco fica em 0 px. Por isso as propriedades padrão ficam atrás de um
      // @supports que só casa onde ::-webkit-scrollbar não existe (Firefox).
      '@supports not selector(::-webkit-scrollbar){' +
      '*{scrollbar-width:thin;scrollbar-color:#C9C5BB transparent}}' +
      '::-webkit-scrollbar{width:10px;height:10px}' +
      '::-webkit-scrollbar-track{background:transparent}' +
      '::-webkit-scrollbar-thumb{background-color:#C9C5BB;border-radius:5px;' +
      'border:2px solid transparent;background-clip:content-box}' +
      '::-webkit-scrollbar-thumb:hover{background-color:#A8A49A}' +
      '::-webkit-scrollbar-corner{background:transparent}';
    document.head.appendChild(scrollCss);
  } catch (_) {}

  // === PWA META TAGS ============================================
  function setMeta(name, content, isProperty = false) {
    const attr = isProperty ? 'property' : 'name';
    let el = document.querySelector(`meta[${attr}="${name}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, name);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  }

  // Viewport — sem user-scalable=no (preserva a11y); zoom indevido no Safari iOS
  // é resolvido via font-size mínimo de 16px em inputs (mobileWebFixes.js).
  setMeta('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
  setMeta('theme-color', '#004d47');

  // BLINDAGEM ANTI-TRADUÇÃO (reforço runtime): o Chrome auto-translate reescreve os
  // nós de texto do DOM por fora → o React perde a sincronia e o app "buga tudo".
  // O sinal autoritativo já vai no HTML estático (inject-boot-watchdog.js); isto
  // cobre o dev server e qualquer HTML não-patcheado.
  try {
    document.documentElement.setAttribute('translate', 'no');
    document.documentElement.lang = 'pt-BR';
  } catch (_) {}
  setMeta('google', 'notranslate');
  setMeta('description', 'Precificação inteligente: insumos, fichas técnicas, custo médio, margem, delivery e estoque.');
  setMeta('apple-mobile-web-app-capable', 'yes');
  setMeta('apple-mobile-web-app-status-bar-style', 'black-translucent');
  setMeta('apple-mobile-web-app-title', 'Precificaí');
  setMeta('mobile-web-app-capable', 'yes');
  // Open Graph (compartilhamento WhatsApp/Twitter/etc)
  setMeta('og:title', 'Precificaí — Precificação inteligente', true);
  setMeta('og:description', 'Insumos, fichas técnicas, custo médio, margem, delivery e estoque para confeitarias, padarias e pequenos negócios.', true);
  setMeta('og:type', 'website', true);
  setMeta('og:url', 'https://app.precificaiapp.com', true);
  setMeta('og:image', 'https://app.precificaiapp.com/icon-512.png', true);

  // Document title
  if (!document.title || document.title === 'PrecificaApp') {
    document.title = 'Precificaí';
  }

  // === MANIFEST + ICONS ==========================================
  function setLink(rel, href, attrs = {}) {
    let el = document.querySelector(`link[rel="${rel}"]`);
    if (!el) {
      el = document.createElement('link');
      el.setAttribute('rel', rel);
      document.head.appendChild(el);
    }
    el.setAttribute('href', href);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  }
  // === MEDIÇÃO DE ANÚNCIOS (Meta Pixel + atribuição) ===============
  // O script só carrega o Pixel depois do aceite de cookies; ver
  // public/pcf-tracking.js e src/utils/marketing.js.
  try {
    if (!document.querySelector('script[data-pcf-tracking]')) {
      const tracking = document.createElement('script');
      tracking.src = '/pcf-tracking.js';
      tracking.async = true;
      tracking.setAttribute('data-pcf-tracking', '1');
      document.head.appendChild(tracking);
    }
  } catch (_) {}

  setLink('manifest', '/manifest.json');
  setLink('apple-touch-icon', '/icon-192.png');
  // Apple touch icons em múltiplos tamanhos pra cada device
  ['180', '192'].forEach((size) => {
    const existing = document.querySelector(`link[rel="apple-touch-icon"][sizes="${size}x${size}"]`);
    if (!existing) {
      const link = document.createElement('link');
      link.rel = 'apple-touch-icon';
      link.setAttribute('sizes', `${size}x${size}`);
      link.href = `/icon-${size === '180' ? '192' : size}.png`;
      document.head.appendChild(link);
    }
  });

  // === CSS FIX: input zoom no iOS Safari ========================
  try {
    const injectMobileWebFixes = require('./src/utils/mobileWebFixes').default;
    if (typeof injectMobileWebFixes === 'function') injectMobileWebFixes();
  } catch (_) {}

  // === SERVICE WORKER ===========================================
  // Registro SIMPLES (sem controllerchange→reload). O auto-reload causava LOOP de
  // reload ("tela atualizando constantemente"). O "reabrir = versão nova" já é
  // garantido pelo sw.js (HTML com cache:'reload' → busca fresco a cada abertura),
  // SEM precisar recarregar a página com o app aberto.
  if ('serviceWorker' in navigator) {
    const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (!isLocal) {
      window.addEventListener('load', () => {
        navigator.serviceWorker
          .register('/sw.js')
          .catch((err) => {
            if (typeof console !== 'undefined' && console.warn) console.warn('[SW] register failed', err);
          });
      });
    }
  }

  // === PWA INSTALL PROMPT ======================================
  // UX audit 09/09 (item 15): captura de `beforeinstallprompt`, flag
  // `pwa_installed` e eventos de compat vivem em src/utils/pwaInstall.js —
  // fonte única para o card da Home e o botão em Configurações.
  try {
    require('./src/utils/pwaInstall').setupPwaInstallCapture();
  } catch (_) {}
}

// === TEXTO NO ANDROID (rodada 4, 18/12/2026) =====================
// O Erick viu rótulos quebrando no meio da palavra ("Salvar alt/erações").
// No Android: quebra de linha "simple" (a "highQuality" padrão reparte
// palavras para equilibrar as linhas) e teto de 1,3× para a fonte do sistema
// (com a fonte do celular no máximo, rótulos de botão não cabiam nem numa
// palavra por linha). Ainda aumenta a letra para quem precisa. Props passadas
// pela tela sempre ganham. React 19 ignora defaultProps em componente de
// função, por isso o Text é embrulhado. Se o módulo não deixar trocar, segue
// o padrão (nada quebra). Web e iOS não mudam.
//
// Fonte (rodada 5, E07/D04/H38): Text sem `fontFamily` caía na fonte do
// sistema (Roboto) e destoava do DM Sans. Sem fontFamily no estilo, o
// wrapper escolhe o DM Sans pelo peso pedido (400/500/600/700/800).
const DM_SANS_POR_PESO = {
  '100': 'DMSans-Regular', '200': 'DMSans-Regular', '300': 'DMSans-Regular',
  '400': 'DMSans-Regular', normal: 'DMSans-Regular',
  '500': 'DMSans-Medium',
  '600': 'DMSans-SemiBold',
  '700': 'DMSans-Bold', bold: 'DMSans-Bold',
  '800': 'DMSans-ExtraBold', '900': 'DMSans-ExtraBold',
};
const PESOS_NEGRITO = new Set(['700', 'bold', '800', '900']);
try {
  const { Platform, StyleSheet } = require('react-native');
  if (Platform.OS === 'android') {
    const React = require('react');
    const mod = require('react-native/Libraries/Text/Text');
    const Original = mod && mod.default;
    let Ancestral = null;
    try {
      const ctx = require('react-native/Libraries/Text/TextAncestorContext');
      Ancestral = (ctx && (ctx.default || ctx)) || null;
    } catch (_) { Ancestral = null; }
    if (typeof Original === 'function' && !Original.__padraoPrecificai) {
      const TextoPadrao = (props) => {
        // Text dentro de Text herda a fonte do pai: não sobrescrever.
        const aninhado = Ancestral && Ancestral.$$typeof ? React.useContext(Ancestral) : false;
        let style = props && props.style;
        try {
          const plano = StyleSheet.flatten(style) || {};
          const peso = String(plano.fontWeight || '400');
          const familia = plano.fontFamily;
          const dmSans = !familia || /^DMSans/.test(String(familia));
          if (dmSans && PESOS_NEGRITO.has(peso)) {
            // Tour 6 (A00/B12b/H47): fontWeight >= 700 junto com o DM Sans faz o
            // Android procurar "DMSans-Bold_bold.ttf", não achar e cair no
            // Roboto Bold (e a medida do texto erra, cortando a 2ª linha). O
            // peso vai pela família; o fontWeight fica neutro.
            const escolhida = (!familia || familia === 'DMSans-Regular' || familia === 'DMSans-Medium')
              ? DM_SANS_POR_PESO[peso] : familia;
            style = [style, { fontFamily: escolhida, fontWeight: 'normal' }];
          } else if (!aninhado && !familia) {
            // Text dentro de Text herda a fonte do pai: só o de fora ganha família.
            style = [{ fontFamily: DM_SANS_POR_PESO[peso] || 'DMSans-Regular' }, style];
          }
        } catch (_) { /* mantém o estilo da tela */ }
        return React.createElement(Original, {
          textBreakStrategy: 'simple',
          // Letra grande do sistema: acompanha até 1,5× (cobre "Grande" e
          // "Muito grande" do Android). Acima disso a tela quebraria; botões
          // já encolhem o rótulo sozinhos (adjustsFontSizeToFit).
          maxFontSizeMultiplier: 1.5,
          ...props,
          style,
        });
      };
      TextoPadrao.displayName = 'Text';
      TextoPadrao.__padraoPrecificai = true;
      try { mod.default = TextoPadrao; } catch (_) { /* export somente leitura */ }
    }
  }
} catch (_) { /* mantém o Text padrão */ }

registerRootComponent(App);
