/**
 * Arquivo do cardápio (onboarding, "Tenho cardápio (foto ou PDF)").
 *
 * escolherCardapio({ fonte }) → { base64, mime, nome } | null
 *   - fonte 'camera' | 'galeria': foto (src/services/arquivoIA.escolherArquivo).
 *   - fonte 'pdf' no celular: expo-document-picker + expo-file-system (base64).
 *   - fonte 'arquivo' na web: a janela do navegador (foto ou PDF).
 *   - null = a pessoa cancelou.
 *   - PDF acima de ~4 MB lança Error com codigo 'pdf_grande' (a função
 *     ler-cardapio recusa corpo maior que 6 MB; base64 = 4/3 do arquivo).
 *   - Outros problemas: Error com codigo 'arquivo' | 'permissao' (igual ao arquivoIA).
 */
import { escolherArquivo, erroArquivo, LIMITE_BASE64, mimePelaAssinatura, semPrefixoDataUrl } from './arquivoIA';
import { pdfGrandeDemais } from '../utils/cardapio';
import { rowsOrThrow } from '../database/dbResult';

async function escolherPdfNoCelular() {
  // require tardio: só o app nativo carrega o seletor de documentos.
  const DocumentPicker = require('expo-document-picker'); // eslint-disable-line global-require
  const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false });
  if (!r || r.canceled || !Array.isArray(r.assets) || !r.assets[0]) return null;
  const a = r.assets[0];
  if (pdfGrandeDemais(a.size)) throw erroArquivo('pdf_grande', 'PDF grande demais');
  const { File } = require('expo-file-system'); // eslint-disable-line global-require
  let b64 = '';
  try {
    b64 = semPrefixoDataUrl(await new File(a.uri).base64());
  } catch (_) {
    throw erroArquivo('arquivo', 'Não consegui ler o PDF');
  }
  if (!b64) throw erroArquivo('arquivo', 'PDF vazio');
  if (b64.length > LIMITE_BASE64) throw erroArquivo('pdf_grande', 'PDF grande demais');
  if (mimePelaAssinatura(b64) !== 'application/pdf') throw erroArquivo('arquivo', 'Não é PDF');
  return { base64: b64, mime: 'application/pdf', nome: a.name || 'cardapio.pdf' };
}

export async function escolherCardapio({ fonte } = {}) {
  // require tardio: o módulo também roda nos testes em Node (sem react-native).
  const { Platform } = require('react-native'); // eslint-disable-line global-require
  if (Platform.OS !== 'web' && fonte === 'pdf') return escolherPdfNoCelular();
  try {
    return await escolherArquivo({ aceitar: Platform.OS === 'web' ? ['imagem', 'pdf'] : ['imagem'], fonte });
  } catch (e) {
    // Web: PDF acima do limite volta como 'arquivo' com a mensagem "grande demais".
    if (e?.codigo === 'arquivo' && /^Arquivo grande demais/.test(String(e?.message || ''))) throw erroArquivo('pdf_grande', e.message);
    throw e;
  }
}

// ── Receitas base e ingredientes do cardápio (rodada 5, C09) ─────────────
// O cardápio lido pela IA separa o que é vendido (produtos), o que a casa faz
// para usar dentro dos produtos (pão, massa de pizza, molho: receitas base,
// que ficam para montar depois) e o que se compra pronto (ingredientes, com
// o preço em branco para a pessoa completar). Nome que já existe não duplica.

const POR_UNIDADE = /\b(pao|paes|ovo|ovos|lata|latas|garrafa|garrafas|unidade|unidades|tortilha|tortilhas|pita|bisnaga|baguete|disco|discos)\b/;

function chave(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

async function linhasOuErro(db, sql) {
  // `[]` do wrapper pode ser erro: lança, senão "nada na conta" duplicaria tudo.
  return rowsOrThrow(await db.getAllAsync(sql));
}

/**
 * Grava as receitas base (preparos sem ingredientes, para montar depois) e os
 * ingredientes comprados (materias_primas sem preço). Itens com nome que já
 * existe na conta não duplicam.
 * → { bases: [{ id, nome, existia }], ingredientes: [{ id, nome, existia }] }
 */
export async function salvarBasesEIngredientesDoCardapio(db, { bases = [], ingredientes = [] } = {}) {
  const out = { bases: [], ingredientes: [] };
  const listaB = (Array.isArray(bases) ? bases : []).filter((b) => b && String(b.nome || '').trim());
  const listaI = (Array.isArray(ingredientes) ? ingredientes : []).filter((i) => i && String(i.nome || '').trim());
  if (listaB.length) {
    const ja = new Map((await linhasOuErro(db, 'SELECT id, nome FROM preparos')).map((p) => [chave(p.nome), p]));
    for (const b of listaB) {
      const nome = String(b.nome).trim().slice(0, 80);
      const k = chave(nome);
      const existe = ja.get(k);
      if (existe) { out.bases.push({ id: Number(existe.id), nome: existe.nome, existia: true }); continue; }
      const r = await db.runAsync(
        'INSERT INTO preparos (nome, categoria_id, rendimento_total, unidade_medida, custo_total, custo_por_kg) VALUES (?,?,?,?,?,?)',
        [nome, null, 0, 'g', 0, 0],
      );
      const id = r?.lastInsertRowId;
      if (!id) throw new Error('Não consegui salvar as receitas base. Tente de novo.');
      ja.set(k, { id, nome });
      out.bases.push({ id: Number(id), nome, existia: false });
    }
  }
  if (listaI.length) {
    const ja = new Map((await linhasOuErro(db, 'SELECT id, nome FROM materias_primas')).map((m) => [chave(m.nome), m]));
    for (const i of listaI) {
      const nome = String(i.nome).trim().slice(0, 80);
      const k = chave(nome);
      const existe = ja.get(k);
      if (existe) { out.ingredientes.push({ id: Number(existe.id), nome: existe.nome, existia: true }); continue; }
      const un = POR_UNIDADE.test(k) ? 'un' : 'g';
      const qtd = un === 'un' ? 1 : 1000;
      const r = await db.runAsync(
        'INSERT INTO materias_primas (nome, marca, categoria_id, quantidade_bruta, quantidade_liquida, fator_correcao, unidade_medida, valor_pago, preco_por_kg) VALUES (?,?,?,?,?,?,?,?,?)',
        [nome, '', null, qtd, qtd, 1, un, 0, 0],
      );
      const id = r?.lastInsertRowId;
      if (!id) throw new Error('Não consegui salvar os ingredientes. Tente de novo.');
      ja.set(k, { id, nome });
      out.ingredientes.push({ id: Number(id), nome, existia: false });
    }
  }
  return out;
}
