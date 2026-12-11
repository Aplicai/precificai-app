/**
 * Importar nota fiscal (10/12/2026). Plano: ~/.claude/plans/magical-greeting-harp.md,
 * contrato: docs/ia-importar/contrato.md (frente C).
 *
 * Passos: escolher o arquivo (foto, galeria ou PDF/XML na web) → "Lendo sua
 * nota…" (função `ler-nota`) → revisão item a item (atualizar um ingrediente ou
 * embalagem, criar novo ou ignorar) → gravação de tudo de uma vez, com
 * histórico de preço e recálculo em cascata, como o formulário de ingrediente
 * e o Atualizar Preços.
 *
 * Lógica pura (interpretar, casar, planos de gravação): src/utils/notaFiscal.js.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, Pressable, ScrollView, FlatList, Modal, StyleSheet,
  ActivityIndicator, Platform, Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import { useTopoSeguro, StatusBarDaTela } from '../components/TelaSemCabecalho';
import { formatCurrency, normalizeSearch, parseDecimalBR } from '../utils/calculations';
import { formatDecimalBR } from '../utils/insumoFormHelpers';
import {
  interpretarItemNota, sugerirCorrespondencia, textoVariacao, planoAtualizacaoInsumo,
  planoAtualizacaoEmbalagem, novoInsumoDoItem, novaEmbalagemDoItem, sugerirCategoria, unidadeDoApp,
  agruparLinhasNota, decidirAcaoInicial, aplicarCriarTodos, contarNovosParaCriar, LIMITE_VARIACAO,
} from '../utils/notaFiscal';
import { escolherArquivo, chamarFuncaoIA, formatosDisponiveis } from '../services/arquivoIA';
import { getDatabase } from '../database/database';
import { rowsOrThrow, isErrorResult, firstOrThrow } from '../database/dbResult';
import { exigirEscrita } from '../utils/somenteLeitura';
import { isPlanRejection } from '../utils/planGate';
import TecladoNoModal, { TelaComTeclado } from '../components/TecladoNoModal';

const MAX_ITENS = 150;

const MSG_ERRO = {
  unauthorized: 'Sua sessão expirou. Entre de novo e tente outra vez.',
  arquivo: 'Não deu para ler esse arquivo. Tente uma foto mais nítida, um PDF ou o XML da nota.',
  limite: 'Você chegou ao limite de notas de hoje. Amanhã libera de novo.',
  ia: 'Não deu para entender a nota. Tente uma foto mais nítida, com a nota inteira.',
  rede: 'Sem conexão. Confira a internet e tente de novo.',
  permissao: 'Libere o acesso à câmera ou às fotos nas configurações do celular.',
  vazia: 'Não achei itens nessa nota. Tente outra foto ou o arquivo da nota.',
  erro: 'Algo deu errado. Tente de novo.',
};

const ROTULO_TIPO = { criar_ingrediente: 'Criar ingrediente', criar_embalagem: 'Criar embalagem', ignorar: 'Ignorar' };

const fmtQtd = (q, un) => `${formatDecimalBR(q)} ${unidadeDoApp(un)}`;
const UNIDADES_EDITAR = ['g', 'kg', 'ml', 'L', 'un'];

const variacaoAlta = (p) => !!(p && p.ok && p.pct != null && Math.abs(p.pct) > LIMITE_VARIACAO);

/** Aviso curto embaixo do item, pelo motivo da ação inicial. */
function dicaLinha(l) {
  if (l.acao.tipo !== 'ignorar') return null;
  if (l.motivo === 'unidade' && l.alvoSugerido) return `Unidade diferente de ${l.alvoSugerido.nome}. Ajuste a quantidade ou escolha outro.`;
  if (l.motivo === 'novo') return 'Não está na sua lista.';
  if (l.motivo === 'nao_alimento') return 'Parece limpeza ou higiene.';
  if (l.motivo === 'sem_valor') return 'Sem valor na nota.';
  return null;
}

/** Texto do chip da ação de um item (plano = o do grupo, quando há itens somados). */
function textoAcao(linha, plano) {
  const a = linha.acao;
  const p = plano || linha.plano;
  const comPreco = (nome) => (p && p.ok && p.antigo != null
    ? `${nome} (${formatCurrency(p.antigo)} → ${formatCurrency(p.novo)}, ${textoVariacao(p.pct)})`
    : nome);
  if (a.tipo === 'ignorar' && linha.motivo === 'variacao' && linha.alvoSugerido) {
    return `Confira a quantidade: atualizar ${comPreco(linha.alvoSugerido.nome)}`;
  }
  if (a.tipo !== 'atualizar') return ROTULO_TIPO[a.tipo];
  return `${variacaoAlta(p) ? 'Confira a quantidade. ' : ''}Atualizar: ${comPreco(a.alvo.nome)}`;
}

function planoPara(it, alvo, mapas) {
  if (!alvo) return null;
  if (alvo.tabela === 'materias_primas') return planoAtualizacaoInsumo(it, mapas.mp.get(alvo.id));
  return planoAtualizacaoEmbalagem(it, mapas.emb.get(alvo.id));
}

/** Monta as linhas da revisão a partir da resposta da função. */
function montarLinhas(itens, materias, embalagens) {
  const mapas = { mp: new Map(materias.map((r) => [r.id, r])), emb: new Map(embalagens.map((r) => [r.id, r])) };
  return (itens || []).slice(0, MAX_ITENS).map((bruto, i) => {
    const it = interpretarItemNota(bruto.descricao, bruto.quantidade, bruto.unidade, bruto.valor_total);
    if (!(it.valorPago > 0) && Number(bruto.valor_unitario) > 0) {
      it.valorPago = Math.round(Number(bruto.valor_unitario) * (Number(bruto.quantidade) || 1) * 100) / 100;
    }
    const sug = sugerirCorrespondencia(it, materias, embalagens);
    const row = sug.alvo ? (sug.alvo.tabela === 'materias_primas' ? mapas.mp.get(sug.alvo.id) : mapas.emb.get(sug.alvo.id)) : null;
    const d = decidirAcaoInicial(it, sug, row);
    return {
      key: `${i}-${bruto.descricao}`, descricao: String(bruto.descricao || ''), it,
      acao: d.acao, plano: d.plano, motivo: d.motivo, alvoSugerido: d.alvo, confianca: sug.confianca,
    };
  });
}

export default function ImportarNotaScreen({ navigation }) {
  const [passo, setPasso] = useState('escolher'); // escolher | lendo | revisar | pronto
  const topoSeguro = useTopoSeguro();
  const [erro, setErro] = useState(null);
  const [base, setBase] = useState({ materias: [], embalagens: [], catInsumos: [], ok: false, carregando: true });
  const [linhas, setLinhas] = useState([]);
  const [cabecalho, setCabecalho] = useState({ fornecedor: null, data: null });
  const [picker, setPicker] = useState(null); // índice da linha
  const [editQtd, setEditQtd] = useState(null); // { idx, texto, un }
  const [busca, setBusca] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [resultado, setResultado] = useState(null); // { atualizados, criados, falhas: [linha] }
  const salvandoRef = useRef(false);
  const vivoRef = useRef(true);
  const listaRef = useRef(null);
  // App instalado: o rodapé "Salvar N itens" fica acima da barra de gestos.
  const insetBaixo = useSafeAreaInsets().bottom;
  const recuoRodape = Platform.OS === 'web' ? 0 : insetBaixo;

  // Auditoria Play 12/2026: na revisão, voltar (seta, botão do Android ou gesto)
  // saía sem perguntar e perdia a leitura da IA. Agora pede confirmação.
  useEffect(() => {
    if (passo !== 'revisar' || typeof navigation.addListener !== 'function') return undefined;
    const sair = navigation.addListener('beforeRemove', (e) => {
      if (salvandoRef.current) { e.preventDefault(); return; }
      e.preventDefault();
      Alert.alert(
        'Sair sem salvar?',
        'Os itens lidos da nota ainda não foram salvos. Se sair agora, vai precisar ler a nota de novo.',
        [
          { text: 'Continuar conferindo', style: 'cancel' },
          { text: 'Sair sem salvar', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
        ]
      );
    });
    return sair;
  }, [navigation, passo]);

  /** Ao abrir a edição de quantidade, traz o item para cima (o teclado cobre a parte de baixo). */
  const mostrarItemEditado = useCallback((idx) => {
    setTimeout(() => {
      try { listaRef.current?.scrollToIndex?.({ index: idx, viewPosition: 0.15, animated: true }); } catch (_) {}
    }, 250);
  }, []);

  const voltar = useCallback(() => {
    if (navigation.canGoBack && navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('MainTabs', { screen: 'Insumos', params: { screen: 'MateriasPrimas' } });
  }, [navigation]);

  const carregarBase = useCallback(async () => {
    setBase((b) => ({ ...b, carregando: true }));
    try {
      const db = await getDatabase();
      const materias = rowsOrThrow(await db.getAllAsync(
        'SELECT id, nome, unidade_medida, quantidade_bruta, quantidade_liquida, valor_pago, preco_por_kg FROM materias_primas ORDER BY nome'));
      const embalagens = rowsOrThrow(await db.getAllAsync(
        'SELECT id, nome, unidade_medida, quantidade, preco_embalagem, preco_unitario FROM embalagens ORDER BY nome'));
      // Categoria é só sugestão: erro aqui não trava a tela.
      const ci = await db.getAllAsync('SELECT id, nome FROM categorias_insumos').catch(() => []);
      if (!vivoRef.current) return;
      setBase({
        materias, embalagens,
        catInsumos: isErrorResult(ci) ? [] : (ci || []),
        ok: true, carregando: false,
      });
    } catch (e) {
      if (!vivoRef.current) return;
      setBase((b) => ({ ...b, ok: false, carregando: false }));
    }
  }, []);

  useEffect(() => {
    vivoRef.current = true;
    // Só leitura: abre a assinatura e volta.
    if (!exigirEscrita()) { voltar(); return undefined; }
    carregarBase();
    return () => { vivoRef.current = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const formatos = useMemo(() => formatosDisponiveis(['imagem', 'pdf', 'xml']), []);
  const temArquivo = formatos.includes('pdf') || formatos.includes('xml');

  async function lerArquivo(arq) {
    if (!arq) return; // cancelou
    setPasso('lendo');
    const r = await chamarFuncaoIA('ler-nota', { arquivo: arq.base64, mime: arq.mime });
    if (!vivoRef.current) return;
    if (!r || r.ok !== true) {
      setErro(r && r.motivo === 'confirmar_email'
        ? 'Confirme seu e-mail para usar a leitura de notas.'
        : (MSG_ERRO[r && r.error] || MSG_ERRO.erro));
      setPasso('escolher');
      return;
    }
    const novas = montarLinhas(r.itens, base.materias, base.embalagens);
    if (!novas.length) { setErro(MSG_ERRO.vazia); setPasso('escolher'); return; }
    setCabecalho({ fornecedor: r.fornecedor || null, data: r.data || null });
    setLinhas(novas);
    setPasso('revisar');
  }

  // Na web o seletor só abre num gesto: escolherArquivo é chamado direto, sem await antes.
  function escolher(fonte) {
    if (!exigirEscrita() || base.carregando) return;
    if (!base.ok) { setErro('Não deu para carregar seus ingredientes. Toque em "Tentar de novo".'); return; }
    setErro(null);
    let pedido;
    try {
      pedido = escolherArquivo({ aceitar: fonte === 'arquivo' ? ['pdf', 'xml', 'imagem'] : ['imagem'], fonte });
    } catch (e) {
      setErro(MSG_ERRO[e && e.codigo] || MSG_ERRO.arquivo);
      return;
    }
    Promise.resolve(pedido)
      .then(lerArquivo)
      .catch((e) => {
        if (!vivoRef.current) return;
        setErro(MSG_ERRO[e && e.codigo] || MSG_ERRO.arquivo);
        setPasso('escolher');
      });
  }

  // ---------- revisão ----------

  const mapas = useMemo(() => ({
    mp: new Map(base.materias.map((r) => [r.id, r])),
    emb: new Map(base.embalagens.map((r) => [r.id, r])),
  }), [base.materias, base.embalagens]);

  function mudarAcao(idx, acao) {
    setLinhas((ls) => ls.map((l, i) => {
      if (i !== idx) return l;
      const plano = acao.tipo === 'atualizar' ? planoPara(l.it, acao.alvo, mapas) : null;
      return { ...l, acao, plano, motivo: null }; // escolha da pessoa: sem aviso de dúvida
    }));
    setPicker(null);
    setBusca('');
  }

  function abrirEditQtd(idx) {
    const l = linhas[idx];
    setEditQtd({ idx, texto: formatDecimalBR(l.it.qtdCompra), un: l.it.unidadeCompra });
  }

  /** Quantidade corrigida à mão: refaz o plano e, se era dúvida, reavalia a sugestão. */
  function aplicarEditQtd() {
    if (!editQtd) return;
    const q = parseDecimalBR(editQtd.texto);
    if (!(q > 0)) return;
    setLinhas((ls) => ls.map((l, i) => {
      if (i !== editQtd.idx) return l;
      const it = { ...l.it, qtdCompra: q, unidadeCompra: editQtd.un };
      if (l.acao.tipo === 'atualizar') {
        const plano = planoPara(it, l.acao.alvo, mapas);
        if (plano && plano.ok) return { ...l, it, plano };
        return { ...l, it, acao: { tipo: 'ignorar' }, plano: null, motivo: 'unidade', alvoSugerido: l.acao.alvo };
      }
      if ((l.motivo === 'variacao' || l.motivo === 'unidade') && l.alvoSugerido) {
        const row = l.alvoSugerido.tabela === 'materias_primas' ? mapas.mp.get(l.alvoSugerido.id) : mapas.emb.get(l.alvoSugerido.id);
        const d = decidirAcaoInicial(it, { alvo: l.alvoSugerido }, row);
        return { ...l, it, acao: d.acao, plano: d.plano, motivo: d.motivo };
      }
      return { ...l, it };
    }));
    setEditQtd(null);
  }

  const opcoesPicker = useMemo(() => {
    if (picker == null || !linhas[picker]) return [];
    const it = linhas[picker].it;
    const q = normalizeSearch(busca);
    const todas = [
      ...base.materias.map((r) => ({ tabela: 'materias_primas', id: r.id, nome: r.nome })),
      ...base.embalagens.map((r) => ({ tabela: 'embalagens', id: r.id, nome: r.nome })),
    ];
    const filtradas = q ? todas.filter((o) => normalizeSearch(o.nome).includes(q)) : todas;
    return filtradas.slice(0, 60).map((o) => {
      const p = planoPara(it, o, mapas);
      return { ...o, ok: !!(p && p.ok), motivo: p && !p.ok ? p.motivo : null };
    });
  }, [picker, busca, linhas, base.materias, base.embalagens, mapas]);

  const ativos = linhas.filter((l) => l.acao.tipo !== 'ignorar');
  const nNovos = contarNovosParaCriar(linhas);

  // Itens que vão para o mesmo destino viram uma compra só (uma gravação, um histórico).
  const grupos = useMemo(() => agruparLinhasNota(linhas), [linhas]);
  const grupoDaLinha = useMemo(() => {
    const m = new Map();
    grupos.forEach((g) => {
      if (g.linhas.length < 2) return;
      const plano = g.acao.tipo === 'atualizar' ? planoPara(g.it, g.acao.alvo, mapas) : null;
      g.linhas.forEach((l) => m.set(l.key, { n: g.linhas.length, plano }));
    });
    return m;
  }, [grupos, mapas]);

  // ---------- gravação ----------

  async function salvar() {
    if (salvandoRef.current || !ativos.length) return;
    if (!exigirEscrita()) return;
    salvandoRef.current = true;
    setSalvando(true);
    let atualizados = 0;
    let criados = 0;
    const falhas = [];
    let mudouCusto = false;
    let parou = false;
    try {
      const db = await getDatabase();
      for (const g of grupos) {
        const l = { acao: g.acao, it: g.it };
        if (parou || !g.it) { falhas.push(...g.linhas); continue; }
        try {
          const a = l.acao;
          if (a.tipo === 'atualizar' && a.alvo.tabela === 'materias_primas') {
            // firstOrThrow: erro de leitura lança DbReadError (getFirstAsync o
            // transformava em null, igual a "não existe").
            const row = await firstOrThrow(db, 'SELECT * FROM materias_primas WHERE id = ?', [a.alvo.id]);
            if (!row) throw new Error('nao_encontrado');
            const p = planoAtualizacaoInsumo(l.it, row);
            if (!p.ok) throw new Error(p.motivo);
            await db.runAsync(
              'UPDATE materias_primas SET quantidade_bruta=?, quantidade_liquida=?, fator_correcao=?, valor_pago=?, preco_por_kg=? WHERE id=?',
              [p.quantidade_bruta, p.quantidade_liquida, p.fator_correcao, p.valor_pago, p.preco_por_kg, a.alvo.id]
            );
            const mudou = Math.abs((Number(row.valor_pago) || 0) - p.valor_pago) > 0.001
              || Math.abs((Number(row.preco_por_kg) || 0) - p.preco_por_kg) > 0.0001;
            if (mudou) {
              try {
                await db.runAsync('INSERT INTO historico_precos (materia_prima_id, valor_pago, preco_por_kg) VALUES (?,?,?)',
                  [a.alvo.id, p.valor_pago, p.preco_por_kg]);
              } catch (_) { /* histórico é complemento: o preço já foi gravado */ }
            }
            atualizados += 1;
            mudouCusto = true;
          } else if (a.tipo === 'atualizar' && a.alvo.tabela === 'embalagens') {
            const row = await firstOrThrow(db, 'SELECT * FROM embalagens WHERE id = ?', [a.alvo.id]);
            if (!row) throw new Error('nao_encontrado');
            const p = planoAtualizacaoEmbalagem(l.it, row);
            if (!p.ok) throw new Error(p.motivo);
            await db.runAsync(
              'UPDATE embalagens SET quantidade=?, preco_embalagem=?, preco_unitario=?, updated_at=? WHERE id=?',
              [p.quantidade, p.preco_embalagem, p.preco_unitario, new Date().toISOString(), a.alvo.id]
            );
            atualizados += 1;
            mudouCusto = true;
          } else if (a.tipo === 'criar_ingrediente') {
            const n = novoInsumoDoItem(l.it);
            const cat = sugerirCategoria(n.nome, base.catInsumos);
            const r = await db.runAsync(
              'INSERT INTO materias_primas (nome, marca, categoria_id, quantidade_bruta, quantidade_liquida, fator_correcao, unidade_medida, valor_pago, preco_por_kg) VALUES (?,?,?,?,?,?,?,?,?)',
              [n.nome, '', cat, n.quantidade_bruta, n.quantidade_liquida, n.fator_correcao, n.unidade_medida, n.valor_pago, n.preco_por_kg]
            );
            if (n.valor_pago > 0 && r && r.lastInsertRowId) {
              try {
                await db.runAsync('INSERT INTO historico_precos (materia_prima_id, valor_pago, preco_por_kg) VALUES (?,?,?)',
                  [r.lastInsertRowId, n.valor_pago, n.preco_por_kg]);
              } catch (_) { /* idem */ }
            }
            criados += 1;
          } else if (a.tipo === 'criar_embalagem') {
            const n = novaEmbalagemDoItem(l.it);
            await db.runAsync(
              'INSERT INTO embalagens (nome, marca, categoria_id, quantidade, unidade_medida, preco_embalagem, preco_unitario) VALUES (?,?,?,?,?,?,?)',
              [n.nome, '', null, n.quantidade, n.unidade_medida, n.preco_embalagem, n.preco_unitario]
            );
            criados += 1;
          }
        } catch (e) {
          falhas.push(...g.linhas);
          // Só leitura (ou recusa do servidor): não adianta tentar os outros.
          if (isPlanRejection(e) || (e && e.somenteLeitura)) parou = true;
        }
      }

      try {
        const { clearQueryCache } = await import('../database/supabaseDb');
        clearQueryCache();
      } catch (_) {}
      try {
        const { notifyDataChanged } = await import('../utils/dataSync');
        notifyDataChanged('materias_primas');
        notifyDataChanged('embalagens');
      } catch (_) {}

      // Mesmo recálculo do Atualizar Preços: preparos → combos, em segundo plano.
      if (mudouCusto) {
        (async () => {
          try {
            const { cascadeFromInsumo } = await import('../services/cascadeRecalc');
            await cascadeFromInsumo(db);
            const { notifyDataChanged } = await import('../utils/dataSync');
            notifyDataChanged('preparos');
            notifyDataChanged('produtos');
            notifyDataChanged('delivery_combos');
          } catch (e) { console.warn('[ImportarNota.cascade]', e); }
        })();
      }
    } catch (e) {
      // getDatabase falhou: nada foi gravado.
      ativos.forEach((l) => { if (!falhas.includes(l)) falhas.push(l); });
    } finally {
      salvandoRef.current = false;
      if (vivoRef.current) {
        setSalvando(false);
        setResultado({ atualizados, criados, falhas });
        setPasso('pronto');
      }
    }
  }

  function tentarFalhas() {
    if (!resultado || !resultado.falhas.length) return;
    setLinhas(resultado.falhas);
    setResultado(null);
    carregarBase();
    setPasso('revisar');
  }

  function recomecar() {
    setLinhas([]);
    setResultado(null);
    setErro(null);
    carregarBase();
    setPasso('escolher');
  }

  // ---------- telas ----------

  const titulo = passo === 'revisar' ? 'Confira os itens' : 'Importar nota';

  return (
    <View style={styles.tela}>
      <StatusBarDaTela />
      <View style={[styles.topo, topoSeguro ? { paddingTop: spacing.sm + topoSeguro } : null]}>
        <TouchableOpacity onPress={voltar} style={styles.voltar} accessibilityRole="button" accessibilityLabel="Voltar">
          <Feather name="arrow-left" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.topoTitulo} numberOfLines={1}>{titulo}</Text>
      </View>

      {passo === 'escolher' ? (
        <ScrollView contentContainerStyle={styles.conteudo}>
          <View style={styles.coluna}>
            <Text style={styles.h1}>Suba sua nota de compra</Text>
            <Text style={styles.texto}>O app lê os itens e atualiza o preço dos seus ingredientes e embalagens. Você confere tudo antes de salvar.</Text>
            {erro ? <Text style={styles.erro} accessibilityLiveRegion="polite">{erro}</Text> : null}
            {!base.carregando && !base.ok ? (
              <TouchableOpacity onPress={carregarBase} style={styles.link} accessibilityRole="button">
                <Text style={styles.linkTexto}>Tentar de novo</Text>
              </TouchableOpacity>
            ) : null}
            {Platform.OS === 'web' ? (
              <Opcao icone="image" titulo="Foto ou imagem" sub="Do cupom ou da nota" onPress={() => escolher('galeria')} />
            ) : (
              <>
                <Opcao icone="camera" titulo="Tirar foto" sub="Da nota ou do cupom" onPress={() => escolher('camera')} />
                <Opcao icone="image" titulo="Galeria" sub="Uma foto que você já tirou" onPress={() => escolher('galeria')} />
              </>
            )}
            {temArquivo ? (
              <Opcao icone="file-text" titulo="Arquivo PDF ou XML" sub="O XML da nota fiscal é o mais certinho" onPress={() => escolher('arquivo')} />
            ) : null}
            {base.carregando ? <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.sm }} /> : null}
            <View style={styles.privacidade}>
              <Feather name="lock" size={14} color={colors.textSecondary} style={{ marginRight: 6 }} />
              <Text style={styles.privacidadeTexto}>A IA lê a foto para achar os itens. Nada da nota fica guardado.</Text>
            </View>
          </View>
        </ScrollView>
      ) : null}

      {passo === 'lendo' ? (
        <View style={styles.centro} accessibilityLiveRegion="polite">
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.h2}>Lendo sua nota…</Text>
          <Text style={styles.texto}>Leva alguns segundos.</Text>
        </View>
      ) : null}

      {passo === 'revisar' ? (
        <>
          <TelaComTeclado>
          <FlatList
            ref={listaRef}
            style={{ flex: 1 }}
            onScrollToIndexFailed={() => {}}
            data={linhas}
            keyExtractor={(l) => l.key}
            extraData={[editQtd, grupoDaLinha, nNovos]}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.conteudo}
            ListHeaderComponent={(
              <View style={[styles.coluna, { marginBottom: spacing.sm }]}>
                <Text style={styles.texto}>
                  {cabecalho.fornecedor ? `Compra em ${cabecalho.fornecedor}. ` : ''}
                  {`${linhas.length} ${linhas.length === 1 ? 'item' : 'itens'}. Na dúvida, o item fica em "Ignorar". Toque na ação para mudar.`}
                </Text>
                {nNovos ? (
                  <TouchableOpacity style={styles.criarTodos} onPress={() => setLinhas((ls) => aplicarCriarTodos(ls))} accessibilityRole="button">
                    <Feather name="plus-circle" size={16} color={colors.primary} />
                    <Text style={styles.criarTodosTexto}>Criar todos os itens novos ({nNovos})</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )}
            renderItem={({ item: l, index }) => {
              const grupo = grupoDaLinha.get(l.key);
              return (
              <View style={[styles.coluna, styles.linha]}>
                <Text style={styles.itemNome}>{l.it.nomeLimpo}</Text>
                {editQtd && editQtd.idx === index ? (
                  <View style={styles.editQtd}>
                    <TextInput
                      style={styles.editQtdInput}
                      value={editQtd.texto}
                      onChangeText={(t) => setEditQtd((e) => ({ ...e, texto: t }))}
                      onSubmitEditing={aplicarEditQtd}
                      onFocus={() => mostrarItemEditado(index)}
                      keyboardType="decimal-pad"
                      inputMode="decimal"
                      autoFocus
                      accessibilityLabel={`Quantidade de ${l.it.nomeLimpo}`}
                    />
                    <View style={styles.unChips}>
                      {UNIDADES_EDITAR.map((u) => (
                        <Pressable
                          key={u}
                          style={[styles.unChip, editQtd.un === u && styles.unChipSel]}
                          onPress={() => setEditQtd((e) => ({ ...e, un: u }))}
                          accessibilityRole="button"
                          accessibilityState={{ selected: editQtd.un === u }}
                        >
                          <Text style={[styles.unChipTexto, editQtd.un === u && { color: '#fff' }]}>{unidadeDoApp(u)}</Text>
                        </Pressable>
                      ))}
                    </View>
                    <TouchableOpacity onPress={aplicarEditQtd} style={styles.editQtdOk} accessibilityRole="button">
                      <Text style={styles.editQtdOkTexto}>Pronto</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity onPress={() => abrirEditQtd(index)} accessibilityRole="button" accessibilityLabel={`Quantidade: ${fmtQtd(l.it.qtdCompra, l.it.unidadeCompra)}. Toque para corrigir`} style={styles.qtdLinha}>
                    <Text style={styles.itemSub} numberOfLines={1}>
                      <Text style={styles.qtdEditavel}>{fmtQtd(l.it.qtdCompra, l.it.unidadeCompra)}</Text>
                      {' · '}{l.it.valorPago > 0 ? formatCurrency(l.it.valorPago) : 'sem valor'}
                    </Text>
                    <Feather name="edit-2" size={12} color={colors.textSecondary} style={{ marginLeft: 6 }} />
                  </TouchableOpacity>
                )}
                <Text style={styles.itemNota} numberOfLines={1}>Na nota: {l.descricao}</Text>
                {grupo ? <Text style={styles.somados}>{grupo.n} itens da nota somados</Text> : null}
                {dicaLinha(l) ? <Text style={styles.dica}>{dicaLinha(l)}</Text> : null}
                <TouchableOpacity
                  style={[
                    styles.chip,
                    l.acao.tipo === 'atualizar' && styles.chipAtualizar,
                    l.acao.tipo === 'ignorar' && styles.chipIgnorar,
                    (l.motivo === 'variacao' || (l.acao.tipo === 'atualizar' && variacaoAlta((grupo && grupo.plano) || l.plano))) && styles.chipAlerta,
                  ]}
                  onPress={() => { setBusca(''); setPicker(index); }}
                  accessibilityRole="button"
                  accessibilityLabel={`${textoAcao(l, grupo && grupo.plano)}. Toque para mudar`}
                >
                  <Text style={[styles.chipTexto, l.acao.tipo === 'atualizar' && { color: colors.primary }]} numberOfLines={2}>{textoAcao(l, grupo && grupo.plano)}</Text>
                  <Feather name="chevron-down" size={16} color={colors.textSecondary} style={{ marginLeft: 6 }} />
                </TouchableOpacity>
                {l.motivo === 'variacao' && l.acao.tipo === 'ignorar' && l.alvoSugerido ? (
                  <TouchableOpacity
                    onPress={() => mudarAcao(index, { tipo: 'atualizar', alvo: l.alvoSugerido })}
                    style={styles.confirmar}
                    accessibilityRole="button"
                  >
                    <Text style={styles.linkTexto}>Está certo, atualizar</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              );
            }}
          />
          <View style={[styles.rodape, recuoRodape ? { paddingBottom: spacing.md + recuoRodape } : null]}>
            <TouchableOpacity
              style={[styles.botao, (!ativos.length || salvando) && styles.botaoApagado]}
              onPress={salvar}
              disabled={!ativos.length || salvando}
              accessibilityRole="button"
            >
              {salvando ? <ActivityIndicator color="#fff" /> : (
                <Text style={styles.botaoTexto}>{ativos.length === 1 ? 'Salvar 1 item' : `Salvar ${ativos.length} itens`}</Text>
              )}
            </TouchableOpacity>
          </View>
          </TelaComTeclado>
        </>
      ) : null}

      {passo === 'pronto' && resultado ? (
        <ScrollView contentContainerStyle={styles.conteudo}>
          <View style={[styles.coluna, { alignItems: 'center' }]}>
            <View style={styles.selo}><Feather name="check" size={28} color="#fff" /></View>
            <Text style={[styles.h1, { textAlign: 'center' }]}>
              {resultado.atualizados === 1 ? '1 preço atualizado' : `${resultado.atualizados} preços atualizados`}
            </Text>
            {resultado.criados ? (
              <Text style={[styles.texto, { textAlign: 'center' }]}>
                {resultado.criados === 1 ? '1 item novo criado.' : `${resultado.criados} itens novos criados.`}
              </Text>
            ) : null}
            {resultado.atualizados ? (
              <Text style={[styles.texto, { textAlign: 'center' }]}>Os custos das suas receitas e produtos já estão sendo refeitos.</Text>
            ) : null}
            {resultado.falhas.length ? (
              <View style={styles.falhas}>
                <Text style={styles.erroTitulo}>Não deu para salvar {resultado.falhas.length === 1 ? '1 item' : `${resultado.falhas.length} itens`}:</Text>
                {resultado.falhas.map((l) => <Text key={l.key} style={styles.erroItem}>• {l.it.nomeLimpo}</Text>)}
                <TouchableOpacity onPress={tentarFalhas} style={styles.link} accessibilityRole="button">
                  <Text style={styles.linkTexto}>Tentar de novo</Text>
                </TouchableOpacity>
              </View>
            ) : null}
            <TouchableOpacity
              style={[styles.botao, { alignSelf: 'stretch', marginTop: spacing.md }]}
              onPress={() => navigation.navigate('MainTabs', { screen: 'Insumos', params: { screen: 'MateriasPrimas' } })}
              accessibilityRole="button"
            >
              <Text style={styles.botaoTexto}>Ver ingredientes</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={recomecar} style={styles.link} accessibilityRole="button">
              <Text style={styles.linkTexto}>Subir outra nota</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : null}

      <Modal visible={picker != null} transparent animationType="fade" onRequestClose={() => setPicker(null)}>
        <TecladoNoModal>
        <Pressable style={styles.fundo} onPress={() => setPicker(null)} accessibilityRole="button" accessibilityLabel="Fechar">
          <Pressable style={styles.folha} onPress={() => {}}>
            {picker != null && linhas[picker] ? (
              <>
                <Text style={styles.h2}>{linhas[picker].it.nomeLimpo}</Text>
                <Text style={styles.itemSub}>{fmtQtd(linhas[picker].it.qtdCompra, linhas[picker].it.unidadeCompra)} · {formatCurrency(linhas[picker].it.valorPago)}</Text>
                <View style={styles.acoesFixas}>
                  {['criar_ingrediente', 'criar_embalagem', 'ignorar'].map((t) => (
                    <Pressable
                      key={t}
                      style={[styles.acaoFixa, linhas[picker].acao.tipo === t && styles.acaoFixaSel]}
                      onPress={() => mudarAcao(picker, { tipo: t })}
                      disabled={t !== 'ignorar' && !(linhas[picker].it.valorPago > 0)}
                      accessibilityRole="button"
                    >
                      <Text style={[styles.acaoFixaTexto, linhas[picker].acao.tipo === t && { color: '#fff' }]}>{ROTULO_TIPO[t]}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.rotulo}>Ou atualizar um que você já tem</Text>
                <TextInput
                  style={styles.busca}
                  value={busca}
                  onChangeText={setBusca}
                  placeholder="Buscar ingrediente ou embalagem"
                  placeholderTextColor={colors.placeholder}
                  accessibilityLabel="Buscar ingrediente ou embalagem"
                />
                <ScrollView style={{ maxHeight: 300 }} keyboardShouldPersistTaps="handled">
                  {opcoesPicker.length === 0 ? <Text style={styles.texto}>Nada encontrado.</Text> : null}
                  {opcoesPicker.map((o) => {
                    const sel = linhas[picker].acao.alvo && linhas[picker].acao.alvo.tabela === o.tabela && linhas[picker].acao.alvo.id === o.id;
                    return (
                      <Pressable
                        key={`${o.tabela}-${o.id}`}
                        style={[styles.opcaoLinha, sel && styles.opcaoSel, !o.ok && { opacity: 0.5 }]}
                        disabled={!o.ok}
                        onPress={() => mudarAcao(picker, { tipo: 'atualizar', alvo: { tabela: o.tabela, id: o.id, nome: o.nome } })}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !o.ok, selected: !!sel }}
                      >
                        <Text style={styles.opcaoNome} numberOfLines={1}>{o.nome}</Text>
                        <Text style={styles.opcaoTipo}>
                          {!o.ok && o.motivo === 'unidade' ? 'Unidade diferente' : (o.tabela === 'embalagens' ? 'Embalagem' : 'Ingrediente')}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </>
            ) : null}
          </Pressable>
        </Pressable>
        </TecladoNoModal>
      </Modal>
    </View>
  );
}

function Opcao({ icone, titulo, sub, onPress }) {
  return (
    <TouchableOpacity style={styles.opcao} onPress={onPress} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={titulo}>
      <View style={styles.opcaoIcone}><Feather name={icone} size={20} color={colors.primary} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.opcaoTitulo}>{titulo}</Text>
        <Text style={styles.itemSub}>{sub}</Text>
      </View>
      <Feather name="chevron-right" size={18} color={colors.textSecondary} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  topo: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm },
  voltar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  topoTitulo: { flex: 1, fontSize: fonts.medium, fontFamily: fontFamily.bold, color: colors.text },
  conteudo: { padding: spacing.md, paddingBottom: spacing.xl * 2 },
  coluna: { maxWidth: 560, width: '100%', alignSelf: 'center' },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, gap: spacing.sm },
  h1: { fontSize: fonts.title, fontFamily: fontFamily.bold, color: colors.text, marginBottom: spacing.xs },
  h2: { fontSize: fonts.large, fontFamily: fontFamily.bold, color: colors.text },
  texto: { fontSize: fonts.small + 1, lineHeight: 21, fontFamily: fontFamily.regular, color: colors.textSecondary, marginBottom: spacing.sm },
  erro: { fontSize: fonts.small, fontFamily: fontFamily.medium, color: colors.error, backgroundColor: colors.error + '14', borderRadius: borderRadius.sm, padding: 10, marginBottom: spacing.sm },
  opcao: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, minHeight: 64, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, paddingVertical: 12, marginBottom: spacing.sm },
  opcaoIcone: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceTint, alignItems: 'center', justifyContent: 'center' },
  opcaoTitulo: { fontSize: fonts.regular, fontFamily: fontFamily.semiBold, color: colors.text },
  privacidade: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  privacidadeTexto: { flex: 1, fontSize: fonts.small, fontFamily: fontFamily.regular, color: colors.textSecondary },
  linha: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, padding: 12, marginBottom: spacing.sm },
  itemNome: { fontSize: fonts.regular, fontFamily: fontFamily.semiBold, color: colors.text },
  itemSub: { fontSize: fonts.small, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 1 },
  dica: { fontSize: fonts.tiny, fontFamily: fontFamily.medium, color: colors.warningDark, marginTop: 2 },
  chipAlerta: { borderColor: colors.warning, backgroundColor: colors.yellow + '26', borderStyle: 'solid' },
  confirmar: { minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start' },
  criarTodos: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 40, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.primary, borderRadius: borderRadius.md, backgroundColor: colors.surface },
  criarTodosTexto: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.primary },
  qtdLinha: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: 32 },
  qtdEditavel: { color: colors.primary, fontFamily: fontFamily.semiBold, textDecorationLine: 'underline' },
  editQtd: { marginTop: spacing.xs, gap: spacing.xs },
  editQtdInput: { minHeight: 44, width: 140, borderWidth: 1, borderColor: colors.primary, borderRadius: borderRadius.sm, paddingHorizontal: 12, fontSize: fonts.regular, fontFamily: fontFamily.regular, color: colors.text, backgroundColor: colors.inputBg },
  unChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  unChip: { minWidth: 44, minHeight: 36, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderRadius: borderRadius.sm, borderWidth: 1, borderColor: colors.border },
  unChipSel: { backgroundColor: colors.primary, borderColor: colors.primary },
  unChipTexto: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.text },
  editQtdOk: { minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start' },
  editQtdOkTexto: { color: colors.primary, fontSize: fonts.small + 1, fontFamily: fontFamily.bold },
  somados: { fontSize: fonts.tiny, fontFamily: fontFamily.semiBold, color: colors.primary, marginTop: 2 },
  itemNota: { fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%', minHeight: 40, marginTop: spacing.sm, paddingHorizontal: 12, paddingVertical: 8, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  chipAtualizar: { borderColor: colors.primary, backgroundColor: colors.surfaceTint },
  chipIgnorar: { borderStyle: 'dashed' },
  chipTexto: { flexShrink: 1, fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.text },
  rodape: { padding: spacing.md, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  botao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, borderRadius: borderRadius.md, minHeight: 50, paddingHorizontal: spacing.md, maxWidth: 560, width: '100%', alignSelf: 'center' },
  botaoApagado: { opacity: 0.5 },
  botaoTexto: { color: '#fff', fontSize: fonts.regular, fontFamily: fontFamily.bold },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'center' },
  linkTexto: { color: colors.primary, fontSize: fonts.small + 1, fontFamily: fontFamily.bold },
  selo: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  falhas: { alignSelf: 'stretch', backgroundColor: colors.error + '10', borderRadius: borderRadius.md, padding: 12, marginTop: spacing.sm },
  erroTitulo: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.error, marginBottom: 4 },
  erroItem: { fontSize: fonts.small, fontFamily: fontFamily.regular, color: colors.text },
  fundo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end', alignItems: 'center' },
  folha: { width: '100%', maxWidth: 560, backgroundColor: colors.surface, borderTopLeftRadius: borderRadius.lg, borderTopRightRadius: borderRadius.lg, padding: spacing.md, paddingBottom: spacing.lg },
  acoesFixas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: spacing.sm + 4 },
  acaoFixa: { minHeight: 40, paddingHorizontal: 12, justifyContent: 'center', borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border },
  acaoFixaSel: { backgroundColor: colors.primary, borderColor: colors.primary },
  acaoFixaTexto: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.text },
  rotulo: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.text, marginTop: spacing.md, marginBottom: spacing.xs },
  busca: { minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.sm, paddingHorizontal: 12, fontSize: fonts.regular, fontFamily: fontFamily.regular, color: colors.text, backgroundColor: colors.inputBg, marginBottom: spacing.xs },
  opcaoLinha: { flexDirection: 'row', alignItems: 'center', minHeight: 46, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 8 },
  opcaoSel: { backgroundColor: colors.surfaceTint },
  opcaoNome: { flex: 1, fontSize: fonts.small + 1, fontFamily: fontFamily.medium, color: colors.text },
  opcaoTipo: { fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary },
});
