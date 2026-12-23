/**
 * PreparoFormScreen — rota "PreparoForm" (receita base).
 *
 * Tour v6 (Frente A, item 1; prints 200/205/206): havia dois editores de
 * receita base com layouts diferentes — a folha (EntityCreateModal, aberta pelo
 * "+" e pela lista de Receitas) e esta tela cheia (aberta pela trilha, pela
 * página do produto e pelo "Ficha técnica"). Agora existe um editor só: o
 * EntityCreateModal em modo 'preparo', que ganhou a ficha técnica (modo de
 * preparo, validade, como guardar) e a troca de unidade com conversão dos
 * usos que só existiam aqui.
 *
 * A rota continua registrada (trilha, ProdutoForm, links antigos e o estado de
 * navegação salvo no web apontam para ela) e apenas abre esse mesmo editor
 * por cima da tela de onde a pessoa veio. Fechar ou salvar volta para lá. O
 * "Descartar?" ao sair com dados (126) é o do próprio modal.
 *
 * params: { id?: number } — com id edita; sem id cria.
 */
import React, { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import EntityCreateModal from '../components/EntityCreateModal';

export default function PreparoFormScreen({ route, navigation }) {
  const editId = route?.params?.id || null;
  const [visivel, setVisivel] = useState(true);
  const saiu = useRef(false);

  const fechar = useCallback(() => {
    if (saiu.current) return;
    saiu.current = true;
    setVisivel(false);
    try {
      if (navigation?.canGoBack?.()) navigation.goBack();
      else navigation?.navigate?.('MainTabs', { screen: 'Preparos', params: { screen: 'Preparos' } });
    } catch (_) { /* fica onde está */ }
  }, [navigation]);

  return (
    <View style={{ flex: 1, backgroundColor: 'transparent' }} pointerEvents="box-none">
      <EntityCreateModal
        visible={visivel}
        mode="preparo"
        editId={editId}
        onClose={fechar}
      />
    </View>
  );
}
