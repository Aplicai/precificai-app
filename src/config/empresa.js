/**
 * Identificação da empresa responsável pelo Precificaí (Termos, Privacidade,
 * rodapés). Dados do cadastro na Receita Federal — mudou o CNPJ,
 * troque aqui e nas páginas públicas (public/terms, public/privacy e o
 * rodapé da landing em precificai-site).
 */
export const EMPRESA = {
  razaoSocial: 'APLICAI CONSULTORIA E TREINAMENTO LTDA',
  nome: 'Aplicaí',
  cnpj: '53.054.196/0001-63',
  email: 'contato@precificaiapp.com',
};

// Rodada 4 (B92/B93): só razão social e CNPJ; o endereço saiu a pedido do Erick.
export const EMPRESA_IDENTIFICACAO =
  `${EMPRESA.razaoSocial}, CNPJ ${EMPRESA.cnpj}`;
