/**
 * ComoCalculadoModal — APP-19, APP-24b, APP-25 (transparência de cálculo)
 *
 * Modal acionado pelo botão "Como esse preço foi calculado?" em qualquer
 * tela que mostre preço sugerido (produto, combo, delivery).
 *
 * Recebe o objeto retornado pelas funções de `precificacao.js` e renderiza
 * a quebra completa: CMV, lucro, custos fixos, custos variáveis (com
 * subdivisão delivery quando aplicável), preço final, validação.
 *
 * Pedagogia: serve também pra ensinar o usuário a fórmula do método
 * Precificaí (markup divisor) — addresses APP-24b "tela educativa".
 */
import React from 'react';
import { View, Text, ScrollView, Modal, TouchableOpacity, StyleSheet, Platform, Pressable } from 'react-native';
import Icon from './Icon';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import PreciDica from './preci/PreciDica';
import { hitSlopPara } from '../utils/alvoToque';

const fmt = (n) => {
  const x = Number(n);
  return Number.isFinite(x) ? x.toFixed(2).replace('.', ',') : '0,00';
};
const pct = (n) => {
  const x = Number(n);
  return Number.isFinite(x) ? (x * 100).toFixed(1).replace('.', ',') + '%' : '0%';
};

export default function ComoCalculadoModal({ visible, onClose, resultado, modo = 'balcao', titulo }) {
  // Tour v6 (209/212): a explicação técnica (CMV, fórmula) virou uma fala da
  // Precí; a conta em palavras fica em "Ver detalhes".
  const [detalhes, setDetalhes] = React.useState(false);
  if (!resultado) return null;

  const c = resultado.composicao;
  const v = resultado.validacao;
  const isInviavel = v && v.nivel === 'inviavel';
  const corValidacao =
    v?.nivel === 'inviavel' ? colors.error :
    v?.nivel === 'critico' ? colors.error :
    v?.nivel === 'aviso' ? colors.warning : colors.success;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        {/* Rodada 2 Android: tocar fora da folha fecha. */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Fechar" />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Como esse preço foi calculado?</Text>
              {titulo ? <Text style={styles.subtitle}>{titulo}</Text> : null}
              {/* Tour v6 (209): cada parte aqui é do preço sugerido, não do preço de hoje. */}
              {resultado.preco > 0 ? <Text style={styles.subtitle}>{`Partes do preço sugerido de R$ ${fmt(resultado.preco)}`}</Text> : null}
            </View>
            <TouchableOpacity hitSlop={hitSlopPara(34)} onPress={onClose} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Fechar">
              <Icon name="x" size={22} color={colors.text} />
            </TouchableOpacity>
          </View>

          {/* H40: a folha só tem min/maxHeight; flex: 1 (base 0) no Android limitava a rolagem ao mínimo. */}
          <ScrollView style={{ flexGrow: 1, flexShrink: 1 }} contentContainerStyle={{ padding: spacing.md }}>
            {/* Diagnóstico */}
            {v && v.mensagem ? (
              <View style={[styles.alertBox, { borderLeftColor: corValidacao, backgroundColor: corValidacao + '12' }]}>
                <Icon
                  name={v.nivel === 'ok' ? 'check-circle' : v.nivel === 'inviavel' ? 'x-circle' : 'alert-triangle'}
                  size={16}
                  color={corValidacao}
                  style={{ marginRight: 8 }}
                />
                <Text style={[styles.alertText, { color: corValidacao }]}>{v.mensagem}</Text>
              </View>
            ) : null}

            {!isInviavel && c ? (
              <>
                <PreciDica naJanela reacao="estudiosa" texto="Cada parte aqui já está dentro do preço, então vendendo por ele tudo se paga e sobra lucro." style={{ marginBottom: spacing.sm }} />
                {/* Quebra detalhada em formato tabela */}
                <View style={styles.table}>
                  <Row label="Ingredientes, receitas base e embalagem" value={`R$ ${fmt(c.cmv)}`} pct={pct(c.cmvPercDoPreco)} bold />
                  {c.perdasR > 0 && (
                    <Row label="+ Perdas (desperdício, quebra)" value={`R$ ${fmt(c.perdasR)}`} pct={pct(resultado.preco > 0 ? c.perdasR / resultado.preco : 0)} />
                  )}
                  {c.custosAbsolutos > 0 && (
                    <Row label="+ Custos absolutos (cupons, frete subsidiado)" value={`R$ ${fmt(c.custosAbsolutos)}`} />
                  )}
                  <Row label="Lucro desejado" value={`R$ ${fmt(c.lucroR)}`} pct={pct(resultado.lucroPerc)} />
                  {/* Tour v6 (209): mesmos nomes de "Para onde vão os R$" (detalhes do custo).
                      Lá as partes são do preço que a pessoa cobra hoje; aqui, do
                      preço sugerido (por isso R$ 0,71 aqui e R$ 0,24 lá). */}
                  <Row label="Contas do mês e seu salário" value={`R$ ${fmt(c.fixoR)}`} pct={pct(resultado.fixoPerc)} />

                  {modo === 'delivery' && c.delivery ? (
                    <>
                      <Row label="    Imposto" value={`R$ ${fmt(c.delivery.impostoR)}`} sub />
                      <Row label="    Comissão da plataforma" value={`R$ ${fmt(c.delivery.comissaoR)}`} sub />
                      <Row label="    Taxa de pagamento online" value={`R$ ${fmt(c.delivery.taxaPagamentoOnlineR)}`} sub />
                    </>
                  ) : (
                    <Row label="Imposto e taxas da venda" value={`R$ ${fmt(c.variavelR)}`} pct={pct(resultado.variavelPerc)} />
                  )}

                  <View style={styles.divider} />
                  <Row label="Preço de venda sugerido" value={`R$ ${fmt(resultado.preco)}`} pct="100%" big />
                </View>

                {/* Explicação (APP-24b), agora em "Ver detalhes" e sem jargão (tour v6, 209/212). */}
                <TouchableOpacity onPress={() => setDetalhes((d) => !d)} style={styles.detalhesBtn} accessibilityRole="button" accessibilityState={{ expanded: detalhes }}>
                  <Text style={styles.detalhesBtnText}>{detalhes ? 'Esconder detalhes' : 'Ver detalhes'}</Text>
                  <Icon name={detalhes ? 'chevron-up' : 'chevron-down'} size={16} color={colors.primary} />
                </TouchableOpacity>
                {detalhes ? (
                  <View style={styles.explainBox}>
                    <Text style={styles.explainText}>
                      O lucro, as contas do mês e as taxas são partes do preço, em %. O que sobra dos 100% paga os ingredientes, a receita base e a embalagem.
                    </Text>
                    <Text style={[styles.explainText, { marginBottom: 0 }]}>
                      Por isso o preço sai do custo dividido pelo que sobra: assim cada venda paga a parte dela de tudo.
                    </Text>
                  </View>
                ) : null}
              </>
            ) : null}
          </ScrollView>

          <TouchableOpacity style={styles.bottomBtn} onPress={onClose} activeOpacity={0.8}>
            <Text style={styles.bottomBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Entendi</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function Row({ label, value, pct, bold, big, sub }) {
  return (
    <View style={[styles.row, sub && { paddingVertical: 4 }]}>
      <Text style={[styles.rowLabel, bold && styles.rowLabelBold, big && styles.rowLabelBig, sub && styles.rowLabelSub]} numberOfLines={2}>
        {label}
      </Text>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={[styles.rowValue, bold && styles.rowValueBold, big && styles.rowValueBig]}>{value}</Text>
        {pct ? <Text style={styles.rowPct}>{pct}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: borderRadius.lg,
    borderTopRightRadius: borderRadius.lg,
    maxHeight: '90%',
    minHeight: '60%',
  },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.sm,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  title: { fontSize: 16, fontFamily: fontFamily.bold, color: colors.text },
  subtitle: { fontSize: fonts.small, color: colors.textSecondary, marginTop: 2 },
  closeBtn: { padding: 6 },
  alertBox: {
    flexDirection: 'row', alignItems: 'flex-start',
    borderLeftWidth: 3, borderRadius: borderRadius.sm,
    padding: spacing.sm, marginBottom: spacing.md,
  },
  alertText: { flex: 1, fontSize: fonts.small, lineHeight: 18, fontFamily: fontFamily.medium },
  table: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  rowLabel: { flex: 1, fontSize: fonts.small, color: colors.text, fontFamily: fontFamily.regular, marginRight: 8 },
  rowLabelBold: { fontFamily: fontFamily.semiBold },
  rowLabelBig: { fontFamily: fontFamily.bold, fontSize: fonts.body },
  rowLabelSub: { color: colors.textSecondary, fontSize: fonts.tiny },
  rowValue: { fontSize: fonts.small, color: colors.text, fontFamily: fontFamily.semiBold },
  rowValueBold: { fontFamily: fontFamily.bold },
  rowValueBig: { fontSize: 16, color: colors.primary },
  rowPct: { fontSize: fonts.tiny, color: colors.textSecondary, marginTop: 1 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 8 },
  detalhesBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 4, paddingVertical: 10, minHeight: 44 },
  detalhesBtnText: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.primary },
  explainBox: {
    backgroundColor: colors.primary + '08',
    borderRadius: borderRadius.md,
    padding: spacing.md,
  },
  explainTitle: { fontSize: fonts.body, fontFamily: fontFamily.bold, color: colors.text, marginBottom: 6 },
  explainText: { fontSize: fonts.small, color: colors.text, lineHeight: 19, marginBottom: 8 },
  formulaBox: {
    backgroundColor: '#fff',
    borderRadius: borderRadius.sm,
    padding: spacing.sm + 2,
    marginVertical: 6,
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
  },
  formulaText: {
    fontSize: fonts.small,
    fontFamily: Platform.select({ ios: 'Courier', android: 'monospace', default: 'monospace' }),
    color: colors.text,
    lineHeight: 20,
  },
  bottomBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 10, paddingHorizontal: spacing.lg,
    margin: spacing.md, borderRadius: borderRadius.md,
    alignItems: 'center', justifyContent: 'center', minHeight: 40,
  },
  bottomBtnText: { color: '#fff', fontFamily: fontFamily.bold, fontSize: fonts.body },
});
