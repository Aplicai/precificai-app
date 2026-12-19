/**
 * Resumo dos Termos de Uso e da Política de Privacidade — uma fonte só para as
 * telas Termos/Privacidade e para as janelas do cadastro (RegisterScreen), que
 * antes tinham um texto fixo antigo contradizendo a política publicada.
 *
 * A versão que vale é a publicada em app.precificaiapp.com/terms e /privacy.
 */
import { Linking, Platform } from 'react-native';
import { EMPRESA, EMPRESA_IDENTIFICACAO } from './empresa';
import { vendePeloSite } from '../utils/vendaNoApp';

export const TERMOS_URL = 'https://app.precificaiapp.com/terms';
export const POLITICA_URL = 'https://app.precificaiapp.com/privacy';
export const VERSAO_POLITICA = 'Versão 2.4 · 18 de dezembro de 2026';
// Tour 10 (H43): os Termos também mostram versão e data (iguais a public/terms).
export const VERSAO_TERMOS = 'Versão 2.3 · Última atualização: 18 de dezembro de 2026';

export const RESUMO_TERMOS = [
  { icon: 'briefcase', texto: `O Precificaí é oferecido pela ${EMPRESA_IDENTIFICACAO}.` },
  { icon: 'database', texto: 'Os dados que você cadastra (ingredientes, receitas, preços, custos) são seus.' },
  { icon: 'info', texto: 'Os preços sugeridos são cálculos a partir do que você informa. A decisão final de preço é sua.' },
  { icon: 'credit-card', texto: 'Toda conta nova tem 7 dias de teste com tudo liberado. Depois, a conta fica só para leitura até a assinatura do plano Pro, e os dados não são apagados. Você pode cancelar quando quiser e mantém o acesso até o fim do período pago.' },
  { icon: 'mail', texto: `Suporte e pedidos sobre a conta: ${EMPRESA.email}.` },
];

export const RESUMO_PRIVACIDADE = [
  { icon: 'briefcase', texto: `Responsável pelos seus dados: ${EMPRESA_IDENTIFICACAO}.` },
  { icon: 'database', texto: 'Os dados do seu negócio (ingredientes, receitas, preços, custos) são seus. Não vendemos nem compartilhamos com anunciantes.' },
  // Rodada 5 (H47): a lista de parceiros saiu do resumo; continua na política completa (public/privacy).
  // Rodada 6 (H42): sem nomes de ferramentas no resumo; os operadores (Supabase,
  // Google Gemini...) continuam listados na política completa (public/privacy).
  { icon: 'cpu', texto: 'Quando você usa a IA para montar uma receita ou ler um cardápio, uma nota de compra ou suas vendas, a foto ou o arquivo é usado só para essa leitura; não guardamos as fotos nem os arquivos que você envia.' },
  { icon: 'target', texto: 'No site, com o seu aceite no aviso de cookies, a Meta mede nossos anúncios e mostra anúncios do Precificaí a quem já nos visitou.' },
  { icon: 'mail', texto: `Podemos usar seu e-mail, embaralhado, para anúncios do Precificaí no Facebook e Instagram. Para não participar, escreva para ${EMPRESA.email} com o assunto “Não usar meu e-mail em anúncios”.` },
  { icon: 'user-check', texto: 'Você pode pedir a qualquer momento acesso, correção ou exclusão dos seus dados pelo mesmo e-mail.' },
];

/**
 * URL dos Termos completos. No app instalado (sem venda no app) vai com
 * `?app=1`: a página pública pode esconder a seção de preços/pagamento quando
 * vier esse parâmetro (pendente em public/terms — sem isso, o parâmetro é
 * ignorado e a página abre como hoje).
 */
export function urlTermos() {
  return vendePeloSite() ? TERMOS_URL : `${TERMOS_URL}?app=1`;
}

function abrirUrl(url) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  Linking.openURL(url).catch(() => {});
}

export function abrirTermosCompletos() { abrirUrl(urlTermos()); }
export function abrirPoliticaCompleta() { abrirUrl(POLITICA_URL); }
