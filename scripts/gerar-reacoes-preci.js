#!/usr/bin/env node
/**
 * Gera src/components/preci/reacoesSvg.js a partir dos 80 desenhos aprovados
 * (docs/marketing/mascote/cabaca-svg/preci-frente-<chave>[-escuro].svg).
 * Rodar de novo sempre que um desenho mudar: node scripts/gerar-reacoes-preci.js
 */
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'docs', 'marketing', 'mascote', 'cabaca-svg');
const SAIDA = path.join(__dirname, '..', 'src', 'components', 'preci', 'reacoesSvg.js');

const limpar = (xml) => xml
  .replace(/<\?xml[^>]*>/g, '')
  .replace(/\s(role|aria-label)="[^"]*"/g, '')
  .replace(/>\s+</g, '><')
  .trim();

const chaves = fs.readdirSync(DIR)
  .filter((f) => /^preci-frente-[a-z]+\.svg$/.test(f))
  .map((f) => f.replace(/^preci-frente-/, '').replace(/\.svg$/, ''))
  .sort();

const linhas = chaves.map((k) => {
  const claro = limpar(fs.readFileSync(path.join(DIR, `preci-frente-${k}.svg`), 'utf8'));
  const fEsc = path.join(DIR, `preci-frente-${k}-escuro.svg`);
  const escuro = fs.existsSync(fEsc) ? limpar(fs.readFileSync(fEsc, 'utf8')) : claro;
  return `  ${k}: [${JSON.stringify(claro)}, ${JSON.stringify(escuro)}],`;
});

fs.writeFileSync(SAIDA, `/* eslint-disable */
// GERADO por scripts/gerar-reacoes-preci.js — não editar à mão.
// As ${chaves.length} reações aprovadas da Precí (docs/marketing/mascote/PRECI-REACOES.md).
// [claro, escuro]: escuro para fundo escuro.
export const REACOES_SVG = {
${linhas.join('\n')}
};

export const REACOES = Object.keys(REACOES_SVG);
`);
console.log(`${chaves.length} reações → ${path.relative(process.cwd(), SAIDA)}`);
