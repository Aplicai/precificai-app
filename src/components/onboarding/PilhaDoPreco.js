/**
 * Pilha do preço (onboarding v2): fica fixa no topo da entrada. Cada fase
 * respondida acende uma camada (entra animada), o preço sobe contando e
 * ganha uma estrela. Camadas ainda não respondidas ficam cinza ("falta").
 *
 * Recebe o resultado de `pilhaDoPreco(estado)` (src/utils/onboardingV2.js):
 * { camadas: [{ chave, rotulo, valor, pendente }], preco, avisos }.
 * Animações com Animated (driver JS no web).
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { fontFamily } from '../../utils/theme';
import { formatCurrency } from '../../utils/calculations';
import { EstrelaPulo } from './Comemoracao';

const NATIVO = Platform.OS !== 'web';

export const COR_CAMADA = {
  ingredientes: '#00c9a7',
  embalagem: '#72dbd3',
  perdas: '#f8db89',
  salario: '#e3b842',
  contas: '#ea8262',
  impostos_taxas: '#c7a4f0',
  lucro: '#ffffff',
};

export const EXPLICA_CAMADA = {
  ingredientes: 'O que vai na receita, dividido por unidade.',
  embalagem: 'Forminha, pote, copo ou caixa de cada um.',
  perdas: 'Uma folga para o que sobra ou estraga.',
  salario: 'Sua parte em cada venda, para fechar o mês com o que você quer ganhar.',
  contas: 'Aluguel, luz, água, gás, internet e o DAS do MEI, divididos pelas vendas.',
  impostos_taxas: 'Taxa da maquininha e imposto sobre a venda.',
  lucro: 'O que sobra para o negócio crescer, depois de pagar tudo.',
};

// Fundo claro (pilha e resultado): o lucro branco some, vira verde.
const corClara = (chave) => (chave === 'lucro' ? '#004d47' : COR_CAMADA[chave] || '#004d47');

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Preço que sobe contando até o valor novo. */
export function PrecoContando({ valor, style }) {
  const alvo = num(valor);
  const v = useRef(new Animated.Value(alvo)).current;
  const [mostra, setMostra] = useState(alvo);
  useEffect(() => {
    const id = v.addListener(({ value }) => setMostra(value));
    return () => v.removeListener(id);
  }, [v]);
  useEffect(() => {
    Animated.timing(v, { toValue: alvo, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [alvo, v]);
  return <Text style={style} accessibilityLabel={formatCurrency(alvo)}>{formatCurrency(mostra)}</Text>;
}

/** Barra empilhada: largura de cada camada ∝ valor; pendentes em cinza no fim. */
function BarraEmpilhada({ camadas, preco }) {
  const [largura, setLargura] = useState(0);
  const anims = useRef({}).current;
  const pend = camadas.filter((c) => c.pendente || !(num(c.valor) > 0));
  const feitas = camadas.filter((c) => !c.pendente && num(c.valor) > 0);
  const GRIS = 12;
  const util = Math.max(0, largura - pend.length * (GRIS + 2));
  const total = feitas.reduce((a, c) => a + num(c.valor), 0) || num(preco) || 1;
  useEffect(() => {
    if (!largura) return;
    const lista = camadas.map((c) => {
      if (!anims[c.chave]) anims[c.chave] = new Animated.Value(0);
      const ativa = !c.pendente && num(c.valor) > 0;
      const alvo = ativa ? Math.max(4, (num(c.valor) / total) * util) : feitas.length ? GRIS : (largura - (camadas.length - 1) * 2) / camadas.length;
      return Animated.timing(anims[c.chave], { toValue: alvo, duration: 550, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    });
    Animated.parallel(lista).start();
  }, [camadas, largura, util, total]); // eslint-disable-line react-hooks/exhaustive-deps
  const ordem = [...feitas, ...pend];
  return (
    <View style={styles.barra} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      {largura ? ordem.map((c) => {
        if (!anims[c.chave]) anims[c.chave] = new Animated.Value(0);
        const ativa = !c.pendente && num(c.valor) > 0;
        return (
          <Animated.View
            key={c.chave}
            style={[styles.segmento, { width: anims[c.chave], backgroundColor: ativa ? corClara(c.chave) : '#e8eeec' }]}
          />
        );
      }) : null}
    </View>
  );
}

/** Uma linha da lista de camadas; entra deslizando quando deixa de ser pendente. */
function LinhaCamada({ c, explicar, escuro }) {
  const ativa = !c.pendente;
  const v = useRef(new Animated.Value(ativa ? 1 : 0)).current;
  const antes = useRef(ativa);
  useEffect(() => {
    if (ativa && !antes.current) {
      v.setValue(0);
      Animated.timing(v, { toValue: 1, duration: 450, easing: Easing.out(Easing.back(1.6)), useNativeDriver: NATIVO }).start();
    }
    if (!ativa) v.setValue(0);
    antes.current = ativa;
  }, [ativa, v]);
  const corTexto = escuro ? '#e3f1ee' : '#1B2A27';
  return (
    <Animated.View
      style={[
        styles.linha,
        !ativa && { opacity: 0.55 },
        ativa && { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }), transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) }] },
      ]}
    >
      <View style={[styles.ponto, { backgroundColor: ativa ? (COR_CAMADA[c.chave] || '#fff') : escuro ? '#ffffff33' : '#d6dedb' }, !escuro && c.chave === 'lucro' && ativa && { backgroundColor: '#004d47' }]} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.linhaRotulo, { color: corTexto }]}>{c.rotulo}</Text>
        {explicar ? <Text style={[styles.linhaExplica, { color: escuro ? '#bfe0da' : '#5F706E' }]}>{EXPLICA_CAMADA[c.chave] || ''}</Text> : null}
      </View>
      <Text style={[styles.linhaValor, { color: ativa ? corTexto : escuro ? '#ffffff88' : '#8a929c' }]}>
        {ativa ? formatCurrency(num(c.valor)) : 'falta'}
      </Text>
    </Animated.View>
  );
}

export function ListaCamadas({ camadas, explicar = false, escuro = false }) {
  return (
    <View style={{ gap: explicar ? 12 : 6 }}>
      {(camadas || []).map((c) => <LinhaCamada key={c.chave} c={c} explicar={explicar} escuro={escuro} />)}
    </View>
  );
}

/**
 * Pilha fixa do topo.
 * props: pilha, estrelas (fases concluídas, 0-5), frase ({ id, texto } da
 * última conquista), porcao (rótulo singular), vazio (antes da receita).
 */
export default function PilhaDoPreco({ pilha, estrelas = 0, frase, porcao = 'unidade', vazio = false }) {
  const [aberta, setAberta] = useState(false);
  const camadas = Array.isArray(pilha?.camadas) ? pilha.camadas : [];
  const preco = num(pilha?.preco);
  const algo = !vazio && camadas.some((c) => !c.pendente && num(c.valor) > 0);
  const fraseV = useRef(new Animated.Value(0)).current;
  const [fraseTexto, setFraseTexto] = useState(null);

  useEffect(() => {
    if (!frase?.texto) return undefined;
    setFraseTexto(frase.texto);
    fraseV.setValue(0);
    const anim = Animated.sequence([
      Animated.timing(fraseV, { toValue: 1, duration: 320, easing: Easing.out(Easing.back(1.4)), useNativeDriver: NATIVO }),
      Animated.delay(2600),
      Animated.timing(fraseV, { toValue: 0, duration: 300, useNativeDriver: NATIVO }),
    ]);
    anim.start(({ finished }) => { if (finished) setFraseTexto(null); });
    return () => anim.stop();
  }, [frase?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={styles.caixa} accessibilityLiveRegion="polite">
      <Pressable
        onPress={() => setAberta((a) => !a)}
        disabled={!algo}
        accessibilityRole="button"
        accessibilityLabel={algo ? `Seu preço até agora: ${formatCurrency(preco)}. ${aberta ? 'Esconder' : 'Ver'} as partes do preço` : 'Seu preço vai se montar aqui'}
        style={styles.topo}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.rotulo}>{algo ? `Seu preço por ${porcao}, até agora` : 'Seu preço vai se montar aqui'}</Text>
          {algo ? <PrecoContando valor={preco} style={styles.preco} /> : <Text style={[styles.preco, { color: '#c4ccca' }]}>R$ 0,00</Text>}
        </View>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <View style={styles.estrelas}>
            {[0, 1, 2, 3, 4].map((i) => <EstrelaPulo key={i} ativa={i < estrelas} tamanho={15} />)}
          </View>
          {algo ? (
            <View style={styles.verMais}>
              <Text style={styles.verMaisTexto}>{aberta ? 'Fechar' : 'Ver partes'}</Text>
              <Feather name={aberta ? 'chevron-up' : 'chevron-down'} size={14} color="#004d47" />
            </View>
          ) : null}
        </View>
      </Pressable>
      <BarraEmpilhada camadas={vazio ? camadas.map((c) => ({ ...c, pendente: true })) : camadas} preco={preco} />
      {aberta && algo ? <View style={{ marginTop: 10 }}><ListaCamadas camadas={camadas} escuro={false} /></View> : null}
      {fraseTexto ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.frase, { opacity: fraseV, transform: [{ translateY: fraseV.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}
        >
          <Text style={styles.fraseEstrela}>★</Text>
          <Text style={styles.fraseTexto}>{fraseTexto}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Fundo claro: o verde-escuro sólido fica só no botão principal da tela.
  caixa: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8e6', borderRadius: 20, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, overflow: 'hidden' },
  topo: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  rotulo: { fontSize: 12.5, fontFamily: fontFamily.regular, color: '#5d6673' },
  preco: { fontSize: 28, fontFamily: fontFamily.extraBold || fontFamily.bold, color: '#003833', fontVariant: ['tabular-nums'], marginTop: 1 },
  estrelas: { flexDirection: 'row', gap: 2 },
  verMais: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 24 },
  verMaisTexto: { fontSize: 12.5, fontFamily: fontFamily.semiBold, color: '#004d47' },
  barra: { flexDirection: 'row', gap: 2, height: 12, marginTop: 10, borderRadius: 6, overflow: 'hidden' },
  segmento: { height: 12 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 22 },
  ponto: { width: 12, height: 12, borderRadius: 4 },
  linhaRotulo: { fontSize: 14, fontFamily: fontFamily.regular },
  linhaExplica: { fontSize: 12.5, fontFamily: fontFamily.regular, marginTop: 1, lineHeight: 17 },
  linhaValor: { fontSize: 14, fontFamily: fontFamily.semiBold, fontVariant: ['tabular-nums'] },
  // Sobreposta (absolute): a frase aparece e some sozinha; se ocupasse espaço,
  // a tela subiria ao sumir e o toque cairia na opção de baixo (bug 17/12).
  frase: { position: 'absolute', left: 8, right: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#e3f8f4', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7 },
  fraseEstrela: { color: '#e3b842', fontSize: 15 },
  fraseTexto: { flex: 1, color: '#003833', fontSize: 13.5, fontFamily: fontFamily.semiBold },
});
