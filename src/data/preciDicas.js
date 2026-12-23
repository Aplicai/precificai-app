/**
 * Dicas da Precí por tela (faixas e telas sem nada urgente a dizer). Pedido do
 * Erick (23/12/2026): MUITAS, para ninguém achar que repetem. Mínimo 20 por
 * tela. Escolhidas sem repetir por src/hooks/useDicaDaVez.js.
 *
 * Cada item: { texto, reacao? } (reacao: chave das 80, ver
 * src/components/preci/reacoes.js; sem reacao = 'dica').
 *
 * Voz (src/data/preciFalas.js): comadre do ramo, "você", sem jargão (nunca
 * CMV, markup, margem), sem travessão, até 96 caracteres. Uma frase só, ou
 * duas ligadas por vírgula/"e"/"que": NUNCA duas frases curtas separadas por
 * ponto (o Erick achou "cara de ChatGPT").
 */
import entrada from './dicas/entrada';
import home from './dicas/home';
import cadastros from './dicas/cadastros';
import gestao from './dicas/gestao';
import conta from './dicas/conta';

/** Uma área por arquivo (src/data/dicas/*.js); chave = tela. */
export const DICAS = { ...entrada, ...home, ...cadastros, ...gestao, ...conta };
