// Peças visuais dos e-mails do Precificaí: cores, fonte, componentes e moldura.
// Puro (sem Deno/rede): roda também no Node para testes e prévia.
// Desde 23/12/2026: tons pastel do site novo e a Precí falando em todo e-mail.

import { POSES } from './poses.ts';
import type { Pose } from './poses.ts';
export type { Pose } from './poses.ts';

export const APP = 'https://app.precificaiapp.com/';
export const VIDEO = 'https://youtu.be/qG2BFhvEFkU';

export type Estagio = 'sem_perfil' | 'sem_ingrediente' | 'kit_sem_preco' | 'sem_produto' | 'produto_sem_preco' | 'ativo';

// Imagens servidas pela landing (precificai-site/assets/email/).
export const IMG = 'https://precificaiapp.com/assets/email';

// Capítulos do vídeo "Primeiros passos" (mesmos de src/config/tutorial.js).
export const CAP = {
  abertura: { t: 0, titulo: 'Do primeiro acesso ao primeiro preço' },
  primeiroAcesso: { t: 17, titulo: 'Primeiro acesso e Kit de Início' },
  ingrediente: { t: 173, titulo: 'Cadastrando o primeiro ingrediente' },
  produto: { t: 211, titulo: 'Montando o produto e vendo o preço sugerido' },
  proximos: { t: 265, titulo: 'Próximos passos' },
};
export type Capitulo = (typeof CAP)[keyof typeof CAP];

// Jornada até o primeiro preço. `passo` = quantos já foram feitos.
export const JORNADA = ['Seu negócio', 'Ingredientes', 'Produto', 'Preço'];

// Ícones do app (Streamline Freehand duotone + desenhos próprios no mesmo traço),
// em PNG 96 px (o Gmail não mostra SVG). Ficam em precificai-site/assets/email/icones/.
// Licença CC BY 4.0: crédito no rodapé (CREDITO_ICONES).
export const ICONES = `${IMG}/icones`;
export const ICONE_PASSO = ['shop', 'apple', 'cake', 'tags-double'];
export const CREDITO_ICONES = 'Ícones: Streamline (CC BY 4.0)';
export function icone(nome: string, px: number, extra = ''): string {
  return `<img src="${ICONES}/${nome}.png" width="${px}" height="${px}" alt="" style="display:block;width:${px}px;height:${px}px;border:0;${extra}">`;
}

/** A Precí numa pose, com os pés na base. Decorativa (alt vazio): quem fala é o balão. */
export function preci(pose: Pose, escala = 1, extra = ''): string {
  const [w, h] = POSES[pose].map((n) => Math.round(n * escala));
  return `<img class="preci" src="${IMG}/preci/${pose}.png" width="${w}" height="${h}" alt="" style="display:block;width:${w}px;height:auto;border:0;${extra}">`;
}

/** Balão de fala da Precí. `rabicho`: de que lado ela está. */
export function balao(fala: string, rabicho: 'cima' | 'esquerda' = 'cima'): string {
  const caixa = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="${COR.amareloClaro}" style="background-color:${COR.amareloClaro};border:1px solid ${COR.bordaBalao};border-radius:18px;padding:14px 18px;font-family:${FONTE};font-size:17px;line-height:25px;font-weight:600;color:${COR.verdeEscuro};"><span style="font-size:13px;line-height:18px;font-weight:700;color:${COR.coralTexto};">Precí</span><br>${fala}</td></tr></table>`;
  if (rabicho === 'esquerda') return caixa;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px 0;">
    <tr><td align="right" style="padding:0 58px 0 0;font-size:0;line-height:0;"><div style="width:0;height:0;border-left:11px solid transparent;border-right:11px solid transparent;border-bottom:13px solid ${COR.bordaBalao};font-size:0;line-height:0;display:inline-block;">&#8203;</div></td></tr>
    <tr><td>${caixa}</td></tr>
  </table>`;
}

/** Situação da conta (public.email_acesso): `pendente` = ganhou 7 dias que começam quando entrar no app. */
export type Acesso = 'livre' | 'pendente' | 'leitura';

export function htmlAcesso(a: Acesso): string {
  return a === 'leitura' ? htmlLeitura() : a === 'pendente' ? htmlPendente() : '';
}

function htmlPendente(): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px 0;border:1px solid ${COR.borda};border-radius:16px;"><tr><td style="padding:14px 18px;font-family:${FONTE};font-size:15px;line-height:23px;color:${COR.corpo};"><b style="color:${COR.verdeEscuro};">Sua conta ganhou 7 dias com tudo liberado.</b> Eles só começam a contar quando você entrar no app, e não precisa de cartão. O que você já cadastrou está lá.</td></tr></table>`;
}

/** Conta só para leitura (teste acabou): diz a verdade antes do botão. Fica fora da voz da Precí. */
function htmlLeitura(): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px 0;border:1px solid ${COR.borda};border-radius:16px;"><tr><td style="padding:14px 18px;font-family:${FONTE};font-size:15px;line-height:23px;color:${COR.corpo};"><b style="color:${COR.verdeEscuro};">Sua conta está só para leitura.</b> Você pode entrar e ver tudo o que cadastrou. Para cadastrar e mudar preços, é preciso assinar o Pro: R$ 29,90 por mês ou R$ 299,00 por ano.</td></tr></table>`;
}

export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Textos de ETAPAS/PRO/NOVIDADES são nossos e podem ter <b>; no texto puro, sai a marcação. */
export function semTags(s: string): string {
  return s.replace(/<[^>]+>/g, '');
}

export function tempo(seg: number): string {
  return `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`;
}

export function urlVideo(c: Capitulo): string {
  return `${VIDEO}${c.t > 0 ? `?t=${c.t}` : ''}`;
}

export const FONTE = "'DM Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
export const COR = {
  verde: '#004d47', verdeEscuro: '#003733', menta: '#cde7da', amarelo: '#e3b842', amareloClaro: '#fcf2d2',
  fundo: '#fbf7ef', texto: '#1f2a28', corpo: '#3d4a48', suave: '#4b5855', borda: '#e6e0d2', verdeClaro: '#e5f2eb',
  pessego: '#fdeadf', coral: '#e3704d', coralTexto: '#a8421f', bordaBalao: '#ecd68f',
};

export const par = (t: string, extra = '') =>
  `<p style="margin:0 0 16px 0;font-family:${FONTE};font-size:16px;line-height:26px;color:${COR.corpo};${extra}">${t}</p>`;

export function htmlLista(itens: string[], numerada: boolean): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:4px 0 20px 0;">${itens
    .map((item, i) => `<tr>
      <td width="38" valign="top" style="padding:0 0 12px 0;">
        ${numerada
          ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td width="26" height="26" align="center" valign="middle" style="width:26px;height:26px;border-radius:13px;background-color:${COR.verde};font-family:${FONTE};font-size:13px;font-weight:700;line-height:26px;color:#ffffff;">${i + 1}</td></tr></table>`
          : icone('check-circle', 26)}
      </td>
      <td valign="top" style="padding:1px 0 12px 0;font-family:${FONTE};font-size:16px;line-height:24px;color:${COR.corpo};">${item}</td>
    </tr>`).join('')}</table>`;
}

export function htmlJornada(passo: number): string {
  const celulas = JORNADA.map((nome, i) => {
    const feito = i < passo;
    const atual = i === passo;
    // Feito: bola verde com ✓ branco. Atual: ícone do passo em amarelo-claro. Depois: ícone em cinza-claro.
    const bola = feito
      ? `background-color:${COR.verde};`
      : atual
        ? `background-color:${COR.amareloClaro};border:2px solid ${COR.amarelo};`
        : `background-color:#ffffff;border:2px solid ${COR.borda};`;
    const tam = feito ? 48 : 44; // com borda de 2px, todas ficam com 48px
    return `<td width="25%" align="center" valign="top" style="padding:0 2px;">
      <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td width="${tam}" height="${tam}" align="center" valign="middle" style="width:${tam}px;height:${tam}px;border-radius:24px;${bola}">${icone(feito ? 'check-branco' : ICONE_PASSO[i], feito ? 24 : 28, 'margin:0 auto;')}</td></tr></table>
      <div style="margin-top:6px;font-family:${FONTE};font-size:12px;line-height:16px;font-weight:${atual ? 700 : 500};color:${feito || atual ? COR.verdeEscuro : COR.suave};">${nome}</div>
    </td>`;
  }).join('');
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 28px 0;background-color:${COR.fundo};border-radius:16px;"><tr><td style="padding:16px 8px 14px 8px;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>${celulas}</tr></table>
  </td></tr></table>`;
}

export function htmlExemplo(e: { frase: string; resultado: string }): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px 0;border:1px solid ${COR.borda};border-radius:16px;"><tr><td style="padding:18px 20px;">
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:8px;"><tr><td valign="middle" style="padding-right:8px;">${icone('edit-pencil', 22)}</td><td valign="middle" style="font-family:${FONTE};font-size:12px;line-height:16px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${COR.suave};">Você escreve</td></tr></table>
    <div style="font-family:${FONTE};font-size:20px;line-height:28px;color:${COR.texto};">${e.frase}</div>
    <div style="height:1px;line-height:1px;font-size:1px;background-color:${COR.borda};margin:14px 0;">&nbsp;</div>
    <div style="font-family:${FONTE};font-size:15px;line-height:22px;color:${COR.verde};font-weight:600;">${e.resultado}</div>
  </td></tr></table>`;
}

export function htmlDica(t: string): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px 0;"><tr>
    <td width="48" valign="top" style="width:48px;padding:14px 0 14px 16px;background-color:${COR.amareloClaro};border-radius:16px 0 0 12px;">${icone('star', 28)}</td>
    <td style="padding:14px 18px 14px 4px;background-color:${COR.amareloClaro};border-radius:0 16px 16px 0;font-family:${FONTE};font-size:15px;line-height:23px;color:${COR.verdeEscuro};">${t}</td>
  </tr></table>`;
}

export function htmlPreco(): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px 0;border:1px solid ${COR.borda};border-radius:16px;"><tr>
    <td width="50%" valign="top" style="padding:16px 18px;border-right:1px solid ${COR.borda};">
      <div style="font-family:${FONTE};font-size:12px;line-height:16px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${COR.suave};">Mensal no cartão</div>
      <div style="font-family:${FONTE};font-size:24px;line-height:32px;font-weight:700;color:${COR.texto};margin-top:4px;">R$ 29,90</div>
      <div style="font-family:${FONTE};font-size:13px;line-height:18px;color:${COR.suave};">por mês</div>
    </td>
    <td width="50%" valign="top" style="padding:16px 18px;">
      <div style="font-family:${FONTE};font-size:12px;line-height:16px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${COR.suave};">Anual no Pix</div>
      <div style="font-family:${FONTE};font-size:24px;line-height:32px;font-weight:700;color:${COR.texto};margin-top:4px;">R$ 299,00</div>
      <div style="font-family:${FONTE};font-size:13px;line-height:18px;color:${COR.suave};">por ano, sai R$ 24,92 por mês</div>
    </td>
  </tr></table>`;
}

// ---------- régua: componentes novos e moldura com 6 formatos ----------

export type Formato = 'passo' | 'painel' | 'tela' | 'carta' | 'mito' | 'checklist';

/** Números grandes (formato painel). Até 3 por linha. */
export function htmlNumeros(itens: { valor: string; rotulo: string; destaque?: boolean }[]): string {
  const w = Math.floor(100 / itens.length);
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px 0;"><tr>${itens
    .map((n) => `<td width="${w}%" valign="top" style="padding:0 4px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:${n.destaque ? COR.amareloClaro : COR.verdeClaro};border-radius:14px;"><tr><td align="center" style="padding:20px 8px 18px 8px;">
        <div style="font-family:${FONTE};font-size:38px;line-height:44px;font-weight:700;color:${n.destaque ? COR.verdeEscuro : COR.verde};">${esc(n.valor)}</div>
        <div style="margin-top:6px;font-family:${FONTE};font-size:13px;line-height:18px;font-weight:600;color:${COR.corpo};">${esc(n.rotulo)}</div>
      </td></tr></table>
    </td>`).join('')}</tr></table>`;
}

/** Mito x verdade (formato mito). Textos nossos, podem ter <b>. */
export function htmlMito(mito: string, verdade: string): string {
  const caixa = (rotulo: string, cor: string, fundo: string, t: string, riscado: boolean) => `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 14px 0;background-color:${fundo};border-radius:16px;"><tr><td style="padding:18px 20px;">
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:8px;"><tr><td valign="middle" style="padding-right:8px;">${icone(riscado ? 'x-circle' : 'check-circle', 24)}</td><td valign="middle" style="font-family:${FONTE};font-size:12px;line-height:16px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${cor};">${rotulo}</td></tr></table>
      <div style="font-family:${FONTE};font-size:18px;line-height:27px;color:${COR.texto};${riscado ? 'text-decoration:line-through;text-decoration-color:${COR.coral};' : ''}">${t}</div>
    </td></tr></table>`;
  return caixa('Mito', COR.coralTexto, COR.pessego, mito, true) + caixa('Verdade', COR.verde, COR.verdeClaro, verdade, false) + '<div style="height:10px;line-height:10px;font-size:1px;">&nbsp;</div>';
}

/** Lista feito / falta (formato checklist). */
export function htmlChecklist(itens: { feito: boolean; texto: string }[]): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px 0;border:1px solid ${COR.borda};border-radius:16px;">${itens
    .map((it, i) => `<tr><td style="padding:14px 18px;${i ? `border-top:1px solid ${COR.borda};` : ''}">
      <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
        <td width="40" valign="middle">${icone(it.feito ? 'check-circle' : 'circle', 28)}</td>
        <td valign="middle" style="font-family:${FONTE};font-size:16px;line-height:23px;color:${it.feito ? COR.suave : COR.texto};font-weight:${it.feito ? 400 : 600};">${it.texto}</td>
      </tr></table>
    </td></tr>`).join('')}</table>`;
}

/** Print de tela clicável (formato tela). */
export function htmlTela(arquivo: string, alt: string, link: string, legenda?: string): string {
  return `<a href="${link}" style="text-decoration:none;display:block;margin:0 0 ${legenda ? 12 : 24}px 0;">
      <img src="${IMG}/telas/${arquivo}" width="520" alt="${esc(alt)}" style="display:block;width:100%;max-width:520px;height:auto;border:1px solid ${COR.borda};border-radius:16px;">
    </a>${legenda ? `<p style="margin:0 0 24px 0;font-family:${FONTE};font-size:14px;line-height:21px;color:${COR.suave};">${legenda}</p>` : ''}`;
}

/** Cartão de vídeo do YouTube (capa genérica + título do tutorial). */
export function htmlVideo(url: string, titulo: string, duracao: string): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px 0;border:1px solid ${COR.borda};border-radius:16px;"><tr>
    <td width="64" valign="middle" style="padding:14px 0 14px 16px;"><a href="${url}" style="text-decoration:none;"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td>${icone('play-circle', 48)}</td></tr></table></a></td>
    <td valign="middle" style="padding:14px 16px;">
      <div style="font-family:${FONTE};font-size:12px;line-height:16px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${COR.suave};">Vídeo · ${esc(duracao)}</div>
      <a href="${url}" style="font-family:${FONTE};font-size:16px;line-height:23px;font-weight:700;color:${COR.verde};text-decoration:none;">${esc(titulo)}</a>
    </td>
  </tr></table>`;
}

export interface Moldura {
  formato: Formato;
  assunto: string;
  previa: string;
  selo: string;
  titulo: string;
  corpo: string;          // HTML já montado
  link: string;           // destino do botão
  cta: string;
  /** Pose da Precí e o que ela diz (texto nosso ou já escapado; até 110 caracteres). */
  pose: Pose;
  fala: string;
  /** Tamanho da Precí no cabeçalho (1 = 155 px de altura). */
  escalaPreci?: number;
  /** Descadastro. Sem ele (confirmação, senha, link pedido no app), o rodapé usa `motivo`. */
  linkSair?: string;
  motivo?: string;
  /** HTML logo abaixo do botão (ex.: link para copiar). */
  depois?: string;
  /** false tira "Responda este e-mail" (e-mails de conta). */
  convite?: boolean;
}

export const INSTAGRAM = 'https://www.instagram.com/precificai.app/';
export const EMPRESA = 'APLICAI CONSULTORIA E TREINAMENTO LTDA · CNPJ 53.054.196/0001-63';

/**
 * Moldura única de todos os e-mails: logo, cabeçalho pastel com a Precí em pé na borda,
 * balão de fala, miolo, botão, assinatura e rodapé. O formato muda a cor e o arranjo:
 *   passo/tela → amarelo · painel/checklist → menta · mito → pêssego
 *   carta      → sem cabeçalho colorido: a Precí assina no fim
 */
export function moldura(m: Moldura): string {
  const fundoCab = { passo: '#f9e6ae', tela: '#f9e6ae', painel: COR.menta, checklist: COR.menta, mito: '#f8cfbb', carta: '' }[m.formato];
  const carta = m.formato === 'carta';
  const logo = `<a href="${m.link}" style="text-decoration:none;"><img src="${IMG}/logo-email-halo.png" width="126" height="26" alt="Precificaí" style="display:block;width:126px;height:auto;border:0;margin:0 0 0 -2px;color:${COR.verde};font-family:${FONTE};font-size:20px;font-weight:700;"></a>`;
  const titulo = `<h1 class="titulo" style="margin:0;font-family:${FONTE};font-size:31px;line-height:37px;font-weight:800;letter-spacing:-0.6px;color:${COR.verdeEscuro};">${esc(m.titulo)}</h1>`;
  const selo = m.selo
    ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 12px 0;"><tr><td bgcolor="#ffffff" style="background-color:#ffffff;border-radius:999px;padding:5px 12px;font-family:${FONTE};font-size:13px;line-height:18px;font-weight:700;color:${COR.verdeEscuro};">${esc(m.selo)}</td></tr></table>` : '';

  const cabecalho = carta
    ? `<tr><td bgcolor="#ffffff" class="px" style="background-color:#ffffff;border-radius:24px 24px 0 0;padding:32px 40px 0 40px;">
        ${logo}
        <div style="height:24px;line-height:24px;font-size:1px;">&nbsp;</div>
        ${titulo}
      </td></tr>`
    : `<tr><td bgcolor="${fundoCab}" class="px" style="background-color:${fundoCab};border-radius:24px 24px 0 0;padding:28px 40px 0 40px;">
        ${logo}
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
          <td valign="middle" style="padding:20px 12px 26px 0;">${selo}${titulo}</td>
          <td class="cab-preci" width="150" align="right" valign="bottom" style="padding:14px 0 0 0;">${preci(m.pose, m.escalaPreci ?? 1, 'margin:0 0 0 auto;')}</td>
        </tr></table>
      </td></tr>`;

  const convite = m.convite === false ? '' : par('Ficou com dúvida? É só responder este e-mail que a gente ajuda.', 'margin:0 0 8px 0;font-size:15px;line-height:23px;');
  const nomes = `Um abraço,<br><b style="color:${COR.verdeEscuro};">Precí e a equipe Precificaí</b>`;
  const assinatura = carta
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
        <td class="cab-preci" width="112" valign="bottom">${preci(m.pose, 0.72)}</td>
        <td valign="middle" style="padding:0 0 0 14px;">${balao(m.fala, 'esquerda')}<div style="height:12px;line-height:12px;font-size:1px;">&nbsp;</div>${par(nomes, 'margin:0;font-size:15px;line-height:23px;')}</td>
      </tr></table>
      <div style="height:18px;line-height:18px;font-size:1px;">&nbsp;</div>${convite}`
    : `<div style="height:1px;line-height:1px;font-size:1px;background-color:${COR.borda};margin:0 0 22px 0;">&nbsp;</div>${convite}${par(nomes, 'margin:0;font-size:15px;line-height:23px;')}`;

  const rodape = m.linkSair
    ? `Você recebe este e-mail porque criou uma conta no Precificaí.<br><a href="${m.linkSair}" style="color:${COR.suave};text-decoration:underline;">Não quero mais receber dicas</a>`
    : esc(m.motivo || 'Você recebe este e-mail porque tem uma conta no Precificaí.');

  return `<!DOCTYPE html>
<html lang="pt-BR" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(m.assunto)}</title>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  body { margin:0; padding:0; -webkit-text-size-adjust:100%; }
  a { color:${COR.verde}; }
  @media (max-width:600px) {
    .px { padding-left:22px !important; padding-right:22px !important; }
    .titulo { font-size:25px !important; line-height:30px !important; }
    .cab-preci { width:108px !important; }
    .cab-preci .preci { width:108px !important; }
    .botao a { display:block !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:${COR.fundo};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(m.previa)}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:${COR.fundo};">
<tr><td align="center" style="padding:28px 12px 40px 12px;">
  <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;">
    ${cabecalho}
    <tr><td style="background-color:#ffffff;border-radius:0 0 24px 24px;" bgcolor="#ffffff">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tr><td class="px" style="padding:${carta ? '18px' : '14px'} 40px 4px 40px;">${carta ? '' : balao(m.fala)}${m.corpo}</td></tr>
        <tr><td class="px botao" style="padding:4px 40px ${m.depois ? '20px' : '32px'} 40px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" bgcolor="${COR.verde}" style="background-color:${COR.verde};border-radius:999px;border-bottom:4px solid ${COR.verdeEscuro};">
            <a href="${m.link}" style="display:inline-block;padding:15px 32px 13px 32px;font-family:${FONTE};font-size:17px;line-height:22px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">${esc(m.cta)}</a>
          </td></tr></table>
        </td></tr>
        ${m.depois ? `<tr><td class="px" style="padding:0 40px 26px 40px;">${m.depois}</td></tr>` : ''}
        <tr><td class="px" style="padding:0 40px 34px 40px;">${assinatura}</td></tr>
      </table>
    </td></tr>
    <tr><td align="center" class="px" style="padding:26px 40px 0 40px;">
      <p style="margin:0 0 8px 0;font-family:${FONTE};font-size:13px;line-height:19px;color:${COR.suave};">Dicas de preço todo dia no Instagram: <a href="${INSTAGRAM}" style="color:${COR.verde};font-weight:700;text-decoration:none;">@precificai.app</a></p>
      <p style="margin:0 0 8px 0;font-family:${FONTE};font-size:12px;line-height:19px;color:${COR.suave};">${rodape}</p>
      <p style="margin:0;font-family:${FONTE};font-size:11px;line-height:17px;color:${COR.suave};">${EMPRESA}<br>Juiz de Fora, MG<br>${CREDITO_ICONES}</p>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`.replace(/R\$ (?=\d)/g, () => 'R$&nbsp;') // "R$" nunca fica sozinho no fim da linha
    .replace(/\b(e|carro)-(mails?|chefe)\b/gi, '$1\u2011$2'); // nem "e-mail" quebra no meio
}

/** HTML do miolo → texto puro (versão text/plain). */
export function paraTexto(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|tr|h1|h2|div)>/gi, '\n')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href, txt) => {
      const t = txt.replace(/<[^>]+>/g, '').trim();
      return t ? `${t} (${href})` : '';
    })
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&rsaquo;/g, '>').replace(/&middot;/g, '·').replace(/&#8203;/g, '')
    .replace(/&#10003;/g, '[x]').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n\n');
}

/** Versão em texto da moldura inteira. */
export function textoMoldura(m: Moldura): string {
  return [
    m.titulo, `Precí: "${paraTexto(m.fala)}"`, paraTexto(m.corpo), `${m.cta}: ${m.link}`, m.depois ? paraTexto(m.depois) : '',
    m.convite === false ? '' : 'Ficou com dúvida? É só responder este e-mail que a gente ajuda.',
    'Um abraço,\nPrecí e a equipe Precificaí',
    `Dicas de preço todo dia no Instagram: @precificai.app (${INSTAGRAM})`,
    m.linkSair ? `Não quer mais receber dicas? ${m.linkSair}` : (m.motivo || ''),
    EMPRESA,
  ].filter(Boolean).join('\n\n');
}

/** Assunto + HTML + texto de uma moldura. */
export function montar(m: Moldura): { assunto: string; html: string; texto: string } {
  return { assunto: m.assunto, html: moldura(m), texto: textoMoldura(m) };
}
