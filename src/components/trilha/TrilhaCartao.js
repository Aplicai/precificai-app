/**
 * Cartões embaixo do mapa da trilha (mock aprovado em 22/12/2026):
 *
 * - TrilhaCartao: a fala da Precí sobre a parada da vez (negrito), o porquê
 *   em uma linha e UM botão com a ação específica ("Definir meu salário").
 *   Parada que pode ser pulada ganha o "Não uso isso".
 * - TrilhaEmDia: a trilha completa sai da Home e vira o cartão da dica da vez.
 * - TrilhaFechamento: o cartão grande do dia 1º, "Fechamento de <mês>", com a
 *   Precí e a lista de 4 itens; cada item abre a sua tela.
 *
 * Sem caixa-alta, DM Sans, cores do theme.js (trilhaCores).
 */
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Icon from '../Icon';
import PreciSvg, { PreciSegura } from '../preci/PreciSvg';
import { SomeComJanela } from '../preci/usePreciVisivel';
import PreciReacao from '../preci/PreciReacao';
import { fontFamily } from '../../utils/theme';
import { verboDoAparelho } from '../../utils/verboToque';

/**
 * Tour v5 (316 "não entendi as etapas"): o cartão diz onde a pessoa está
 * ("Etapa 2, seus ingredientes · faltam 2 paradas"), o nome da parada e a fala
 * da Precí num balão que aponta para ela na faixa (rabo em cima, à direita).
 * Sem o "porquê" repetido embaixo da fala. "Não uso isso, pular" nas paradas
 * que dá para pular.
 */
// Tour v6 (098/145): com parada na trilha a Home ficava sem dica da Precí.
// `dica` = a dica da vez (catálogo 'home'), numa linha embaixo do cartão,
// falada pela mesma Precí da faixa (continua uma Precí só).
// UX 1.0.1 (foco na trilha): `destaque` = a Home escureceu o resto; o cartão
// da parada da vez ganha a borda amarela da parada atual (a mesma cor do disco).
export function TrilhaCartao({ parada, fala, posicao, comemora, cores, onAcao, onPular, rabo = false, dica = null, destaque = false }) {
  if (!parada) return null;
  const texto = fala || parada.porque;
  return (
    <View style={[s.cartao, { backgroundColor: cores.cartao, borderColor: cores.cartaoBorda }, destaque && [s.cartaoDestaque, { borderColor: cores.atual }]]}>
      {rabo ? <View style={[s.rabo, { backgroundColor: cores.cartao, borderColor: destaque ? cores.atual : cores.cartaoBorda }]} /> : null}
      {comemora ? <Text style={[s.comemora, { color: cores.link }]} accessibilityLiveRegion="polite">{comemora}</Text> : null}
      {posicao ? <Text style={[s.posicao, { color: cores.textoSecundario }]}>{posicao}</Text> : null}
      <Text style={[s.titulo, { color: cores.texto }]} accessibilityRole="header">{parada.titulo}</Text>
      {texto ? <Text style={[s.fala, { color: cores.texto }]} accessibilityLabel={`Precí: ${verboDoAparelho(texto)}`}>{verboDoAparelho(texto)}</Text> : null}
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
          <Text style={[s.pularTexto, { color: cores.textoSecundario }]}>Não uso isso, pular</Text>
        </Pressable>
      ) : null}
      {dica ? (
        <View style={[s.dica, { borderTopColor: cores.cartaoBorda }]}>
          <Icon name="zap" size={15} color={cores.link} />
          <Text style={[s.dicaTexto, { color: cores.textoSecundario }]} accessibilityLabel={`Dica da Precí: ${verboDoAparelho(dica)}`}>
            <Text style={{ fontFamily: fontFamily.bold, color: cores.texto }}>Dica da Precí: </Text>{verboDoAparelho(dica)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Trilha completa (22/12/2026): ela sai da Home e fica este cartão com a
 * Precí. Tour v5 (112, 258): aqui a Precí dá a dica da vez (catálogo 'home',
 * reação de cada dica), com os links da parada do mês e da trilha embaixo.
 */
export function TrilhaEmDia({ fala, reacao = 'feliz', cores, pendente, onPendente, onVerTrilha, aberta = false, semPreci = false }) {
  // semPreci: no computador a Precí grande fica ao lado da trilha (Trilha.js).
  return (
    <View style={[s.cartao, s.emDia, semPreci && s.emDiaSemPreci, { backgroundColor: cores.cartao, borderColor: cores.cartaoBorda }]}>
      {semPreci ? null : <PreciReacao reacao={reacao} tamanho={72} fundoEscuro={!!cores.escuro} espelhar />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[s.emDiaRotulo, { color: cores.textoSecundario }]}>Dica da Precí</Text>
        <Text style={[s.emDiaFala, { color: cores.texto }]} accessibilityLabel={`Precí: ${verboDoAparelho(fala)}`}>{verboDoAparelho(fala)}</Text>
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

export function TrilhaFechamento({ fechamento, fala, cores, gatilho, onItem, semPreci = false }) {
  if (!fechamento) return null;
  return (
    <View style={[s.cartao, s.fechamento, { backgroundColor: cores.cartao, borderColor: cores.cartaoBorda }]}>
      <View style={s.fechTopo}>
        {semPreci ? null : (
          <SomeComJanela>
            <PreciSegura>
              <PreciSvg tamanho={64} pose="falando" gatilho={gatilho} fundoEscuro={!!cores.escuro} style={s.preciEspelho} />
            </PreciSegura>
          </SomeComJanela>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.fechTitulo, { color: cores.texto }]} accessibilityRole="header">{`Fechamento de ${fechamento.nomeMes}`}</Text>
          <Text style={[s.fechConta, { color: cores.textoSecundario }]}>{`${fechamento.feitos} de ${fechamento.total} feitos`}</Text>
        </View>
      </View>
      {fala ? <Text style={[s.fechFala, { color: cores.texto }]} accessibilityLabel={`Precí: ${verboDoAparelho(fala)}`}>{verboDoAparelho(fala)}</Text> : null}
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
  cartaoDestaque: { borderWidth: 2, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  fala: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 21, marginTop: 4 },
  titulo: { fontFamily: fontFamily.extraBold, fontSize: 18, lineHeight: 23, marginTop: 2 },
  posicao: { fontFamily: fontFamily.semiBold, fontSize: 12.5, lineHeight: 16 },
  comemora: { fontFamily: fontFamily.bold, fontSize: 14, lineHeight: 18, marginBottom: 4 },
  // Rabo do balão: aponta para a Precí de pé no fim da faixa (direita).
  rabo: {
    position: 'absolute', top: -8, right: 34, width: 14, height: 14,
    borderLeftWidth: 1.5, borderTopWidth: 1.5, transform: [{ rotate: '45deg' }],
  },
  porque: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 18, marginTop: 4 },
  dica: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 12, paddingTop: 10, borderTopWidth: 1 },
  dicaTexto: { flex: 1, fontFamily: fontFamily.medium, fontSize: 13.5, lineHeight: 19 },
  botao: { marginTop: 12, borderRadius: 12, minHeight: 44, paddingVertical: 11, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  botaoTexto: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 19, textAlign: 'center' },
  pular: { alignSelf: 'center', marginTop: 10, paddingVertical: 4 },
  pularTexto: { fontFamily: fontFamily.medium, fontSize: 13, textDecorationLine: 'underline' },
  fechamento: { paddingTop: 12 },
  emDia: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 12 },
  emDiaSemPreci: { paddingHorizontal: 16 },
  emDiaRotulo: { fontFamily: fontFamily.semiBold, fontSize: 12, lineHeight: 16 },
  emDiaFala: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 20, marginTop: 1 },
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
