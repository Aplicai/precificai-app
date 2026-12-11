/**
 * vendaNoApp — liga a regra de venda à plataforma atual.
 *
 * podeVenderNoApp() === false no Android/iOS: sem preço, sem checkout, sem
 * botão de assinar (política da Google Play / App Store). Quando a compra pela
 * loja (RevenueCat) chegar, é aqui que a regra muda.
 * Regras e textos puros em vendaNoAppRegras.js.
 */
import { Platform } from 'react-native';
import { definirVendaNoApp, podeVenderNaPlataforma, vendeNoApp } from './vendaNoAppRegras';

definirVendaNoApp(podeVenderNaPlataforma(Platform.OS));

export function podeVenderNoApp() {
  return vendeNoApp();
}

export {
  AVISO_EM_BREVE,
  MSG_SOMENTE_LEITURA_APP,
  frasePrevia,
  mensagemRecursoSemVenda,
  semVenda,
} from './vendaNoAppRegras';
