/**
 * Cartões embaixo do mapa da trilha (mock aprovado em 22/12/2026):
 *
 * - TrilhaCartao: a fala da Precí sobre a parada da vez (negrito), o porquê
 *   em uma linha e UM botão com a ação específica ("Definir meu salário").
 *   Parada que pode ser pulada ganha o "Não uso isso".
 * - TrilhaEmDia: a trilha completa sai da Home e vira este cartão pequeno.
 * - TrilhaFechamento: o cartão grande do dia 1º, "Fechamento de <mês>", com a
 *   Precí e a lista de 4 itens; cada item abre a sua tela.
 *
 * Sem caixa-alta, DM Sans, cores do theme.js (trilhaCores).
 */
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Icon from '../Icon';
import PreciSvg, { PreciSegura } from '../preci/PreciSvg';
import { fontFamily } from '../../utils/theme';

export function TrilhaCartao({ parada, fala, cores, onAcao, onPular }) {
  if (!parada) return null;
  return (
    <View style={[s.cartao, { backgroundColor: cores.cartao, borderColor: cores.cartaoBorda }]}>
      <Text style={[s.fala, { color: cores.texto }]} accessibilityLabel={`Precí: ${fala || parada.titulo}`}>{fala || parada.titulo}</Text>
      {parada.porque ? <Text style={[s.porque, { color: cores.textoSecundario }]}>{parada.porque}</Text> : null}
      <Pressable
        onPress={onAcao}
        style={({ pressed }) => [s.botao, { backgroundColor: cores.botao }, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
        accessibilityLabel={parada.botao}
      >
        <Text style={[s.botaoTexto, { color: cores.botaoTexto }]}>{parada.botao}</Text>
      </Pressable>
      {parada.podePular && onPular ? (
        <Pressable onPress={onPular} hitSlop={10} style={s.pular} accessibilityRole="button" accessibilityLabel={`Não uso isso: pular ${parada.titulo}`}>
          <Text style={[s.pularTexto, { color: cores.textoSecundario }]}>Não uso isso</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Trilha completa (22/12/2026): ela sai da Home e fica este cartão pequeno, com
 * a Precí, uma linha e o link "Ver a trilha". Parada do mês ainda aberta
 * (vendas ou ranking): o link dela vem antes.
 */
export function TrilhaEmDia({ fala, cores, gatilho, pendente, onPendente, onVerTrilha, aberta = false }) {
  return (
    <View style={[s.cartao, s.emDia, { backgroundColor: cores.cartao, borderColor: cores.cartaoBorda }]}>
      <PreciSegura>
        <PreciSvg tamanho={48} pose="parada" gatilho={gatilho} fundoEscuro={!!cores.escuro} sombra={false} style={s.preciEspelho} />
      </PreciSegura>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[s.emDiaFala, { color: cores.texto }]} accessibilityLabel={`Precí: ${fala}`}>{fala}</Text>
        <View style={s.emDiaLinks}>
          {pendente && onPendente ? (
            <Pressable onPress={onPendente} hitSlop={8} accessibilityRole="button" accessibilityLabel={pendente.botao}>
              <Text style={[s.emDiaLink, { color: cores.link }]}>{pendente.botao}</Text>
            </Pressable>
          ) : null}
          {onVerTrilha ? (
            <Pressable onPress={onVerTrilha} hitSlop={8} accessibilityRole="button" accessibilityLabel={aberta ? 'Fechar a trilha' : 'Ver a trilha'}>
              <Text style={[s.emDiaLink, { color: cores.link }]}>{aberta ? 'Fechar a trilha' : 'Ver a trilha'}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export function TrilhaFechamento({ fechamento, fala, cores, gatilho, onItem }) {
  if (!fechamento) return null;
  return (
    <View style={[s.cartao, s.fechamento, { backgroundColor: cores.cartao, borderColor: cores.cartaoBorda }]}>
      <View style={s.fechTopo}>
        <PreciSegura>
          <PreciSvg tamanho={64} pose="falando" gatilho={gatilho} fundoEscuro={!!cores.escuro} style={s.preciEspelho} />
        </PreciSegura>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.fechTitulo, { color: cores.texto }]} accessibilityRole="header">{`Fechamento de ${fechamento.nomeMes}`}</Text>
          <Text style={[s.fechConta, { color: cores.textoSecundario }]}>{`${fechamento.feitos} de ${fechamento.total} feitos`}</Text>
        </View>
      </View>
      {fala ? <Text style={[s.fechFala, { color: cores.texto }]} accessibilityLabel={`Precí: ${fala}`}>{fala}</Text> : null}
      <View style={s.lista}>
        {fechamento.itens.map((it, i) => (
          <Pressable
            key={it.key}
            onPress={() => onItem && onItem(it)}
            style={({ pressed }) => [s.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: cores.cartaoBorda }, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityState={{ checked: it.feito }}
            accessibilityLabel={`${it.titulo}${it.feito ? ', feito' : ''}`}
          >
            <View style={[s.check, it.feito
              ? { backgroundColor: cores.feita, borderColor: cores.feita }
              : { borderColor: cores.futuraLabio }]}
            >
              {it.feito ? <Icon name="check" size={15} color={cores.feitaIcone} duotone={false} /> : null}
            </View>
            <Text style={[s.itemTexto, { color: it.feito ? cores.textoSecundario : cores.texto }]}>{it.titulo}</Text>
            <Icon name="chevron-right" size={18} color={cores.textoSecundario} duotone={false} />
          </Pressable>
        ))}
      </View>
      <Text style={[s.porque, { color: cores.textoSecundario, marginTop: 8 }]}>Com os 4 conferidos, o mês fica fechado.</Text>
    </View>
  );
}

const s = StyleSheet.create({
  cartao: { borderRadius: 18, borderWidth: 1.5, paddingVertical: 14, paddingHorizontal: 16, marginTop: 12 },
  fala: { fontFamily: fontFamily.bold, fontSize: 17, lineHeight: 21 },
  porque: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 18, marginTop: 4 },
  botao: { marginTop: 12, borderRadius: 12, minHeight: 44, paddingVertical: 11, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  botaoTexto: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 19, textAlign: 'center' },
  pular: { alignSelf: 'center', marginTop: 10, paddingVertical: 4 },
  pularTexto: { fontFamily: fontFamily.medium, fontSize: 13, textDecorationLine: 'underline' },
  fechamento: { paddingTop: 12 },
  emDia: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12 },
  emDiaFala: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 19 },
  emDiaLinks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4, marginTop: 3 },
  emDiaLink: { fontFamily: fontFamily.semiBold, fontSize: 13, lineHeight: 18, textDecorationLine: 'underline' },
  fechTopo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // Espelhada: olha para o texto.
  preciEspelho: { transform: [{ scaleX: -1 }] },
  fechTitulo: { fontFamily: fontFamily.extraBold, fontSize: 21, lineHeight: 25 },
  fechConta: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 17, marginTop: 2 },
  fechFala: { fontFamily: fontFamily.bold, fontSize: 16, lineHeight: 21, marginTop: 8 },
  lista: { marginTop: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingVertical: 8 },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  itemTexto: { flex: 1, fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 19 },
});
