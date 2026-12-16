/**
 * vendaNoApp — liga a regra de venda à plataforma atual.
 *
 * Navegador: vende pelo site (Asaas). Android com a chave do RevenueCat: vende
 * pela Google Play (vendePelaLoja). iOS por enquanto: sem preço, sem checkout,
 * sem botão de assinar (política da App Store).
 * Regras e textos puros em vendaNoAppRegras.js.
 */
import { Platform } from 'react-native';
import { definirVendaNoApp, canalDaPlataforma, vendeNoApp } from './vendaNoAppRegras';
import { lojaConfigurada } from '../services/assinaturaLoja';

definirVendaNoApp(canalDaPlataforma(Platform.OS, lojaConfigurada()));

/** Há como assinar de dentro do app (site no navegador, Google Play no Android). */
export function podeVenderNoApp() {
  return vendeNoApp();
}

export {
  canalDeVenda,
  vendePeloSite,
  vendePelaLoja,
  AVISO_EM_BREVE,
  MSG_SOMENTE_LEITURA_APP,
  frasePrevia,
  mensagemRecursoSemVenda,
  semVenda,
} from './vendaNoAppRegras';
