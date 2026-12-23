import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, View, Text, ScrollView, InteractionManager } from 'react-native';
import Icon from './Icon';
import PreciReacao from './preci/PreciReacao';
import { colors, spacing, fontFamily } from '../utils/theme';
import { tituloAvisoMargem } from '../utils/avisoMargemIngrediente';

/**
 * Tour 11 (F06b): "Margem em risco" depois de subir o preço de um
 * ingrediente. O "Salvar e voltar" fecha na hora e a conta da margem roda por
 * trás; quando ela termina, a janela aparece por cima da tela em que a pessoa
 * está (lista de ingredientes, produto...). Antes era um toast verde, cortado
 * com reticências. Mesmo desenho do "Trocar a unidade?" (cor de alerta).
 *
 *   import { pedirAvisoMargem } from '../components/AvisoMargemHost';
 *   pedirAvisoMargem(['Brigadeiro 25 g: margem de 15,0% para 9,2%']);
 *
 * O host fica montado uma vez no MainTabs (AppNavigator, junto da comemoração).
 */
let pendente = null;
const ouvintes = new Set();

/** Tour v6 (337): aviso da conta que saiu não abre para a próxima. */
export function descartarAvisoMargem() { pendente = null; }

export function pedirAvisoMargem(itens) {
  const lista = (Array.isArray(itens) ? itens : []).map((x) => String(x || '').trim()).filter(Boolean);
  if (!lista.length) return false;
  pendente = { itens: lista, k: Date.now() };
  ouvintes.forEach((fn) => { try { fn(pendente); } catch (_) {} });
  return true;
}

/** @param {{ navigation: object }} props navigation do RootStack (MainTabs) */
// Tour 13 (F04c): a janela abria no meio da saída da tela de edição (3
// camadas: edição esmaecendo, lista e um "fantasma" da janela) e piscava
// quando o mesmo aviso chegava de novo. Agora espera a transição terminar
// para abrir e ignora o mesmo aviso repetido com a janela já aberta.
const ESPERA_TRANSICAO_MS = 450;

function mesmoAviso(a, b) {
  return !!a && !!b && a.itens.length === b.itens.length && a.itens.every((x, i) => x === b.itens[i]);
}

export default function AvisoMargemHost({ navigation }) {
  const [atual, setAtual] = useState(null);
  const timer = useRef(null);
  useEffect(() => {
    const ouvir = (p) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        InteractionManager.runAfterInteractions(() => {
          if (pendente !== p) return; // fechado ou trocado no meio
          setAtual((a) => (mesmoAviso(a, p) ? a : p));
        });
      }, ESPERA_TRANSICAO_MS);
    };
    ouvintes.add(ouvir);
    if (pendente) ouvir(pendente);
    return () => { ouvintes.delete(ouvir); clearTimeout(timer.current); };
  }, []);

  const fechar = () => { pendente = null; setAtual(null); };
  const verProdutos = () => {
    fechar();
    try { navigation && navigation.navigate('MainTabs', { screen: 'Produtos', params: { screen: 'ProdutosList' } }); } catch (_) {}
  };
  const itens = atual?.itens || [];

  return (
    <Modal visible={!!atual} transparent animationType="fade" onRequestClose={fechar}>
      <Pressable style={s.fundo} onPress={fechar} accessibilityLabel="Fechar">
        <Pressable style={s.caixa} onPress={() => {}}>
          {/* Tour v5: sem jargão ("Margem em risco") e com a Precí preocupada. */}
          <PreciReacao naJanela reacao="preocupa" tamanho={80} style={{ alignSelf: 'center', marginBottom: 6 }} />
          <Text style={s.titulo} accessibilityRole="header">Lucro apertado</Text>
          <Text style={s.texto}>{tituloAvisoMargem(itens.length)}</Text>
          <ScrollView style={s.lista} contentContainerStyle={{ gap: 6 }}>
            {itens.slice(0, 8).map((l) => (
              <Text key={l} style={s.item}>{l}</Text>
            ))}
            {itens.length > 8 ? <Text style={s.item}>{`e mais ${itens.length - 8}`}</Text> : null}
          </ScrollView>
          <Text style={[s.texto, { marginTop: 10 }]}>Vale rever o preço de venda.</Text>
          <Pressable
            style={({ pressed }) => [s.botao, pressed && { opacity: 0.85 }]}
            onPress={verProdutos}
            accessibilityRole="button"
            accessibilityLabel="Ver produtos"
          >
            <Text style={s.botaoTexto}>Ver produtos</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [s.cancelar, pressed && { opacity: 0.7 }]}
            onPress={fechar}
            accessibilityRole="button"
            accessibilityLabel="Fechar"
          >
            <Text style={s.cancelarTexto}>Fechar</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = {
  fundo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  caixa: { width: '100%', maxWidth: 380, maxHeight: '85%', backgroundColor: colors.surface, borderRadius: 16, padding: 20, alignItems: 'center' },
  icone: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.yellow + '33', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  titulo: { fontSize: 18, lineHeight: 24, fontFamily: fontFamily.bold, color: colors.text, textAlign: 'center' },
  texto: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.regular, color: colors.textSecondary, textAlign: 'center', marginTop: 6 },
  lista: { alignSelf: 'stretch', marginTop: 10, flexGrow: 0 },
  item: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.semiBold, color: colors.warningDark, backgroundColor: colors.yellow + '26', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  botao: { alignSelf: 'stretch', minHeight: 48, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  botaoTexto: { fontSize: 15, fontFamily: fontFamily.bold, color: '#fff' },
  cancelar: { alignSelf: 'stretch', minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  cancelarTexto: { fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.textSecondary },
};
