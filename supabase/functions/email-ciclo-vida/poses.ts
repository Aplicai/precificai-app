// Poses da Precí nos e-mails. PNGs em precificai-site/assets/email/preci/<pose>.png (2x),
// gerados por scripts/email-preci-png.mjs a partir de docs/marketing/mascote/cabaca-svg.
// Mudou o desenho? Seguir docs/marketing/mascote/ONDE-ESTA-A-PRECI.md.
// Quando usar cada uma: docs/marketing/mascote/PRECI-REACOES.md.
// [largura, altura] de exibição: todas na mesma escala, com os pés na base.
export const POSES = {
  acena: [118, 155], amor: [108, 174], aponta: [127, 166], bora: [119, 166], calcula: [136, 166], certo: [138, 166],
  comadre: [94, 155], cozinha: [135, 166], desconfia: [104, 166], dica: [139, 166], entrega: [137, 166], espera: [136, 166],
  falando: [94, 155], feliz: [127, 155], festa: [168, 172], fraco: [131, 174], grafico: [138, 166], lembrete: [139, 166],
  lista: [136, 166], lucro: [137, 166], lupa: [106, 166], ops: [111, 166], pensa: [120, 174], pisca: [103, 166],
  preocupa: [102, 166], presente: [139, 166], sono: [121, 176], triste: [102, 166], trofeu: [140, 166], uau: [110, 166],
} as const;
export type Pose = keyof typeof POSES;
