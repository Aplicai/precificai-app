/**
 * "Importar vendas do mês" do Ranking de produtos (rodada 6, H33).
 *
 * Planilha (CSV lida no app; XLSX/PDF pela IA) ou foto das anotações (IA) →
 * lista "produto | quantidade" casada com os produtos e combos cadastrados
 * (utils/vendasImportar) → a pessoa confere, troca o destino ou desliga uma
 * linha → "Preencher" devolve { chave: quantidade } para a tela do Ranking,
 * que grava como se tivesse sido digitado.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, Modal, ScrollView, StyleSheet, TouchableOpacity, TextInput, Platform, ActivityIndicator } from 'react-native';
import Icon from '../components/Icon';
import TecladoNoModal, { TOQUES_COM_TECLADO, RodapeSeguro } from '../components/TecladoNoModal';
import { colors, fontFamily, compact } from '../utils/theme';
import { normalizeSearch, formatNumberBR, aceitarDigitacaoQuantidade } from '../utils/calculations';
import { casarVendas, quantidadesParaPreencher, quantidadeBR } from '../utils/vendasImportar';
import PreciDica from '../components/preci/PreciDica';
import { falaImportarRevisao, FALA_IMPORTAR_ESCOLHER, FALA_IMPORTAR_LENDO } from '../utils/rankingPreci';
import { escolherArquivoVendas, tirarFotoVendas, lerVendas, mensagemErroVendas } from '../services/vendasImportarService';
import { hitSlopPara } from '../utils/alvoToque';

function fmtQtd(q) {
  const n = Number(q) || 0;
  return formatNumberBR(n, Number.isInteger(n) ? 0 : 1);
}

export default function RankingImportarVendas({ visible, onClose, itens, onPreencher, mesNome }) {
  const [etapa, setEtapa] = useState('escolher'); // 'escolher' | 'lendo' | 'revisar'
  const [erro, setErro] = useState(null);
  const [revisao, setRevisao] = useState([]);
  const [pelaIA, setPelaIA] = useState(false);
  const [trocando, setTrocando] = useState(null); // id da linha escolhendo destino
  const [busca, setBusca] = useState('');

  function fechar() {
    setEtapa('escolher'); setErro(null); setRevisao([]); setTrocando(null); setBusca('');
    onClose && onClose();
  }

  async function ler(escolher) {
    setErro(null);
    let arquivo = null;
    try {
      arquivo = await escolher();
    } catch (e) {
      setErro(mensagemErroVendas(e && e.codigo ? e.codigo : 'arquivo'));
      return;
    }
    if (!arquivo) return; // cancelou
    setEtapa('lendo');
    const r = await lerVendas(arquivo);
    if (!r.ok) {
      setEtapa('escolher');
      setErro(mensagemErroVendas(r.error, r.motivo));
      return;
    }
    setPelaIA(!!r.pelaIA);
    setRevisao(casarVendas(r.linhas, itens));
    setEtapa('revisar');
  }

  function atualizarLinha(id, patch) {
    setRevisao((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }

  const preencher = useMemo(() => quantidadesParaPreencher(revisao), [revisao]);
  const totalPreencher = Object.keys(preencher).length;
  const semDestino = revisao.filter((l) => !l.alvo).length;

  const opcoesDestino = useMemo(() => {
    const t = normalizeSearch(busca);
    return (itens || []).filter((it) => !t || normalizeSearch(it.nome).includes(t)).slice(0, 40);
  }, [itens, busca]);

  function renderEscolher() {
    const opcoes = [
      { chave: 'arquivo', icone: 'file-text', titulo: 'PDF ou Excel do seu sistema', sub: 'Relatório de vendas em PDF ou planilha (Excel)', acao: () => ler(escolherArquivoVendas) },
      { chave: 'camera', icone: 'camera', titulo: 'Foto das anotações', sub: 'Do caderno, do bloquinho ou da tela do sistema', acao: () => ler(() => tirarFotoVendas('camera')) },
    ];
    if (Platform.OS !== 'web') {
      opcoes.push({ chave: 'galeria', icone: 'image', titulo: 'Foto da galeria', sub: 'Print ou foto que já está no celular', acao: () => ler(() => tirarFotoVendas('galeria')) });
    }
    return (
      <View>
        {/* Tour v5: a explicação é a Precí falando (uma por janela). */}
        <PreciDica naJanela texto={FALA_IMPORTAR_ESCOLHER.texto} reacao={FALA_IMPORTAR_ESCOLHER.reacao} style={styles.preci} />
        {opcoes.map((o) => (
          <TouchableOpacity key={o.chave} style={styles.opcao} onPress={o.acao} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={o.titulo}>
            <Icon name={o.icone} size={20} color={colors.primary} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.opcaoTitulo} numberOfLines={1}>{o.titulo}</Text>
              <Text style={styles.opcaoSub} numberOfLines={2}>{o.sub}</Text>
            </View>
            <Icon name="chevron-right" size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        ))}
        {!!erro && (
          <View style={styles.erroCaixa} accessibilityRole="alert">
            <Text style={styles.erroTexto}>{erro}</Text>
          </View>
        )}
        <Text style={styles.nota}>
          Fotos, PDFs e planilhas do Excel passam pela nossa IA, que não guarda o arquivo.
        </Text>
      </View>
    );
  }

  function renderRevisar() {
    if (trocando != null) {
      const linha = revisao.find((l) => l.id === trocando);
      return (
        <View>
          <Text style={styles.intro} numberOfLines={2}>Para qual produto vai “{linha ? linha.nomeLido : ''}”?</Text>
          <TextInput
            style={[styles.busca, Platform.OS === 'web' && { outlineStyle: 'none' }]}
            value={busca}
            onChangeText={setBusca}
            placeholder="Buscar produto ou combo"
            placeholderTextColor={colors.placeholder}
            autoFocus={Platform.OS === 'web'}
          />
          {opcoesDestino.map((it) => (
            <TouchableOpacity
              key={String(it.chave)}
              style={styles.destinoLinha}
              onPress={() => { atualizarLinha(trocando, { alvo: { chave: it.chave, nome: it.nome.replace(/\s*\(combo\)\s*$/i, '') }, usar: true }); setTrocando(null); setBusca(''); }}
              accessibilityRole="button"
            >
              <Text style={styles.destinoNome} numberOfLines={1}>{it.nome}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={styles.destinoLinha}
            onPress={() => { atualizarLinha(trocando, { alvo: null, usar: false }); setTrocando(null); setBusca(''); }}
            accessibilityRole="button"
          >
            <Text style={[styles.destinoNome, { color: colors.textSecondary }]}>Ignorar esta linha</Text>
          </TouchableOpacity>
        </View>
      );
    }
    const fala = falaImportarRevisao(revisao.length, semDestino);
    return (
      <View>
        <PreciDica naJanela texto={fala.texto} reacao={fala.reacao} style={styles.preci} />
        {revisao.map((l) => (
          <View key={l.id} style={[styles.linha, !l.usar && { opacity: 0.55 }]}>
            <TouchableOpacity
              onPress={() => (l.alvo ? atualizarLinha(l.id, { usar: !l.usar }) : setTrocando(l.id))}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: !!l.usar }}
              accessibilityLabel={`Usar ${l.nomeLido}`}
            >
              <Icon name={l.usar ? 'check-square' : 'square'} size={18} color={l.usar ? colors.primary : colors.textSecondary} />
            </TouchableOpacity>
            <TouchableOpacity style={{ flex: 1, minWidth: 0 }} onPress={() => setTrocando(l.id)} accessibilityRole="button" accessibilityLabel={`Trocar o produto de ${l.nomeLido}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={[styles.linhaDestino, !l.alvo && { color: colors.primary }]} numberOfLines={1}>
                  {l.alvo ? l.alvo.nome : 'Escolher produto'}
                </Text>
                <Icon name="chevron-down" size={12} color={colors.primary} />
              </View>
              {(!l.alvo || normalizeSearch(l.alvo.nome) !== normalizeSearch(l.nomeLido)) && (
                <Text style={styles.linhaLido} numberOfLines={1}>lido: {l.nomeLido}</Text>
              )}
            </TouchableOpacity>
            <TextInput
              style={[styles.qtdInput, Platform.OS === 'web' && { outlineStyle: 'none' }]}
              value={l.qtdTexto != null ? l.qtdTexto : fmtQtd(l.quantidade)}
              onChangeText={(bruto) => {
                const t = aceitarDigitacaoQuantidade(l.qtdTexto != null ? l.qtdTexto : fmtQtd(l.quantidade), bruto);
                const q = quantidadeBR(t);
                atualizarLinha(l.id, { qtdTexto: t, quantidade: q === null ? 0 : q });
              }}
              keyboardType="numeric"
              accessibilityLabel={`Quantidade de ${l.nomeLido}`}
            />
            <Text style={styles.un}>un</Text>
          </View>
        ))}
      </View>
    );
  }

  return (
    <Modal visible={!!visible} transparent animationType="slide" onRequestClose={fechar}>
      <TecladoNoModal>
        <View style={styles.overlay}>
          {/* Tour 9 (H32/H33): a folha termina acima da barrinha de gestos. */}
          <RodapeSeguro style={styles.folha}>
            <View style={styles.cabecalho}>
              {trocando != null ? (
                <TouchableOpacity onPress={() => { setTrocando(null); setBusca(''); }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel="Voltar">
                  <Icon name="chevron-left" size={18} color={colors.text} />
                </TouchableOpacity>
              ) : null}
              <View style={{ flex: 1 }}>
                <Text style={styles.titulo} numberOfLines={1}>Importar vendas do mês</Text>
                {!!mesNome && <Text style={styles.subtitulo} numberOfLines={1}>{mesNome}</Text>}
              </View>
              <TouchableOpacity hitSlop={hitSlopPara(30)} onPress={fechar} style={styles.fecharBtn} accessibilityRole="button" accessibilityLabel="Fechar">
                <Icon name="x" size={16} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.corpo} contentContainerStyle={{ paddingBottom: 12 }} keyboardShouldPersistTaps={TOQUES_COM_TECLADO}>
              {etapa === 'escolher' && renderEscolher()}
              {etapa === 'lendo' && (
                <View style={styles.lendo}>
                  <PreciDica naJanela texto={FALA_IMPORTAR_LENDO.texto} reacao={FALA_IMPORTAR_LENDO.reacao} style={styles.preci} />
                  <ActivityIndicator color={colors.primary} />
                </View>
              )}
              {etapa === 'revisar' && renderRevisar()}
            </ScrollView>
            {etapa === 'revisar' && trocando == null && (
              <View style={styles.rodape}>
                <TouchableOpacity style={styles.btnSec} onPress={() => { setEtapa('escolher'); setRevisao([]); }} accessibilityRole="button">
                  <Text style={styles.btnSecTexto} numberOfLines={1}>Outro arquivo</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btnPri, totalPreencher === 0 && { opacity: 0.5 }]}
                  disabled={totalPreencher === 0}
                  onPress={() => { onPreencher && onPreencher(preencher); fechar(); }}
                  accessibilityRole="button"
                >
                  <Text style={styles.btnPriTexto} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                    {totalPreencher === 0 ? 'Nada para preencher' : `Preencher ${totalPreencher} ${totalPreencher === 1 ? 'produto' : 'produtos'}`}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </RodapeSeguro>
        </View>
      </TecladoNoModal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end',
    ...Platform.select({ web: { alignItems: 'center', justifyContent: 'center' }, default: {} }),
  },
  folha: {
    backgroundColor: colors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16,
    maxHeight: '88%', width: '100%',
    ...Platform.select({ web: { maxWidth: 520, borderRadius: 16 }, default: {} }),
  },
  cabecalho: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  titulo: { fontSize: compact.sectionTitle, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  subtitulo: { fontSize: compact.small, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 1 },
  fecharBtn: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  corpo: { flexGrow: 0, flexShrink: 1, paddingHorizontal: 16, paddingTop: 12 },
  intro: { fontSize: 13, lineHeight: 19, color: colors.textSecondary, fontFamily: fontFamily.regular, marginBottom: 10 },
  opcao: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56,
    paddingHorizontal: 12, paddingVertical: 8, marginBottom: 8,
    borderWidth: 1, borderColor: colors.border, borderRadius: compact.radius, backgroundColor: colors.surface,
  },
  opcaoTitulo: { fontSize: 14, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  opcaoSub: { fontSize: 12, lineHeight: 16, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 1 },
  erroCaixa: { backgroundColor: colors.coral + '1A', borderRadius: compact.radius, padding: 12, marginTop: 4, marginBottom: 8 },
  erroTexto: { fontSize: 13, lineHeight: 18, color: colors.text, fontFamily: fontFamily.regular },
  nota: { fontSize: 12, lineHeight: 17, color: colors.textSecondary, fontFamily: fontFamily.regular, marginTop: 4 },
  lendo: { paddingVertical: 16, gap: 10 },
  preci: { marginTop: 0, marginBottom: 10 },
  lendoTexto: { fontSize: 13, color: colors.textSecondary, fontFamily: fontFamily.regular, textAlign: 'center' },
  linha: {
    flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  linhaDestino: { flexShrink: 1, fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  linhaLido: { fontSize: 11, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 1 },
  qtdInput: {
    width: 56, height: 34, borderWidth: 1, borderColor: colors.border, borderRadius: 8,
    paddingVertical: 0, paddingHorizontal: 4, includeFontPadding: false, textAlignVertical: 'center',
    textAlign: 'center', fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.text, backgroundColor: colors.inputBg,
  },
  // Tour 8 (H33): "un" colado no campo e afastado da borda direita.
  un: { fontSize: 12, color: colors.textSecondary, fontFamily: fontFamily.regular, marginLeft: -4, marginRight: 8 },
  busca: {
    height: compact.inputHeight, borderWidth: 1, borderColor: colors.border, borderRadius: compact.radius,
    paddingHorizontal: 12, fontSize: compact.inputFont, color: colors.text, backgroundColor: colors.inputBg, marginBottom: 6,
  },
  destinoLinha: { minHeight: 44, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  destinoNome: { fontSize: 14, fontFamily: fontFamily.regular, color: colors.text },
  rodape: {
    flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 12,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  btnSec: {
    flex: 1, minHeight: compact.buttonSecondaryHeight, borderRadius: compact.radius, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8,
  },
  btnSecTexto: { fontSize: compact.buttonSecondaryFont, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.textSecondary },
  btnPri: {
    flex: 2, minHeight: compact.buttonHeight, borderRadius: compact.radius, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8,
  },
  btnPriTexto: { fontSize: compact.buttonFont, fontFamily: fontFamily.semiBold, fontWeight: '600', color: '#fff' },
});

