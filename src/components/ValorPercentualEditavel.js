/**
 * ValorPercentualEditavel — o número do meio de um "−  3,5%  +" que também
 * é um campo (teste da v4 no Android, 12/2026: as taxas só mudavam pelos
 * botões, de 5% em 5% ou de 0,5% em 0,5%).
 *
 * Toca no número → teclado decimal com o número selecionado (digitar troca
 * tudo, como o preço do cartão na Entrada). Enquanto digita, cada número
 * válido já vai para o pai (o − e o + continuam a partir do que foi
 * digitado); ao sair do campo ou tocar em OK, o texto vira o valor gravado
 * (até 2 casas, dentro de [min, max]). Campo vazio ou inválido volta ao
 * valor de antes. Lógica pura em src/utils/percentualEditavel.js.
 *
 * Props: valor (fração), onValor(fração), rotulo (acessibilidade),
 * min/max (fração, padrão 0–1), desligado, style (texto do número),
 * estiloCaixa (a caixa em volta).
 */
import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { PROPS_ARRASTE_ROLA_PAGINA, useSoltarAoFecharTeclado } from './CampoNumero';
import { selecionarTudoAoFocarProps } from '../utils/selecionarAoFocar';
import { fmtPercEditavel, lerPercDigitado, valorParaAvisarAoDigitar } from '../utils/percentualEditavel';
import { colors } from '../utils/theme';
import { aceitarDigitacaoPercentual } from '../utils/calculations';

export default function ValorPercentualEditavel({
  valor, onValor, rotulo, min = 0, max = 1, desligado = false, style, estiloCaixa,
}) {
  // null = fora do foco (mostra o valor do pai formatado)
  const [texto, setTexto] = useState(null);
  const textoRef = useRef(null);
  textoRef.current = texto;
  const inputRef = useRef(null);
  // Voltar do Android fecha o teclado sem tirar o foco: solta o campo (confirma).
  useSoltarAoFecharTeclado(inputRef, !desligado);

  // O pai mudou o valor por fora (− / +, chips) com o campo em foco: mostra o novo.
  useEffect(() => {
    const atual = textoRef.current;
    if (atual === null) return;
    const n = lerPercDigitado(atual, { min, max });
    if (n === null || Math.abs(n - (Number(valor) || 0)) > 1e-9) setTexto(fmtPercEditavel(valor));
  }, [valor]); // eslint-disable-line react-hooks/exhaustive-deps

  const avisar = (n) => {
    if (n !== null && Math.abs(n - (Number(valor) || 0)) > 1e-9) onValor(n);
  };
  // Tour v5: "0" no meio da digitação (1ª tecla de "0,99") não vai para o
  // pai; só vale ao sair do campo (senão o Pix zerava e o campo sumia).
  const mudarTexto = (bruto) => {
    // 2ª rodada web 26/12: só dígitos e uma vírgula, no máximo 2 casas.
    const anterior = textoRef.current !== null ? textoRef.current : fmtPercEditavel(valor);
    const t = aceitarDigitacaoPercentual(anterior, bruto);
    setTexto(t);
    avisar(valorParaAvisarAoDigitar(t, { min, max }));
  };
  const confirmar = () => {
    const atual = textoRef.current;
    if (atual === null) return;
    setTexto(null);
    avisar(lerPercDigitado(atual, { min, max }));
  };

  const { onFocus: selOnFocus, ...selResto } = selecionarTudoAoFocarProps(Platform.OS);
  const valorTexto = texto !== null ? texto : fmtPercEditavel(valor);
  return (
    <View style={[st.caixa, estiloCaixa]}>
      <TextInput
        ref={inputRef}
        {...PROPS_ARRASTE_ROLA_PAGINA}
        {...selResto}
        value={valorTexto}
        onFocus={(e) => { setTexto(fmtPercEditavel(valor)); if (selOnFocus) selOnFocus(e); }}
        onChangeText={mudarTexto}
        onBlur={confirmar}
        onSubmitEditing={confirmar}
        keyboardType="decimal-pad"
        inputMode="decimal"
        returnKeyType="done"
        maxLength={6}
        editable={!desligado}
        style={[style, st.input]}
        accessibilityLabel={`${rotulo}, ${fmtPercEditavel(valor, { sufixo: true })}. Toque para digitar outro valor`}
      />
      <Text style={[style, st.sufixo]} importantForAccessibility="no" accessibilityElementsHidden>%</Text>
    </View>
  );
}

const st = StyleSheet.create({
  // Sublinhado discreto: mostra que o número dá para tocar e digitar.
  caixa: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minWidth: 64,
    borderBottomWidth: 1, borderBottomColor: colors.border || '#d6dedb', marginHorizontal: 2,
  },
  input: {
    minWidth: 28, paddingVertical: 4, paddingHorizontal: 0, textAlign: 'right',
    // o estilo do número vem com minWidth/textAlign do Text antigo; o campo encolhe
    ...(Platform.OS === 'web' ? { outlineStyle: 'none', width: 46 } : null),
  },
  sufixo: { minWidth: 0, paddingLeft: 1, textAlign: 'left' },
});
