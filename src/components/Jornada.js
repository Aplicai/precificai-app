/**
 * Jornada (novo onboarding, docs/onboarding/contrato-v2.md): o ÚNICO
 * "o que fazer agora" da Home. Substitui InicioSimples, EscadaSimples,
 * OnboardingChecklist, MobileOnboardingOverlay e o "Como começar a precificar".
 *
 * - Anel "X de 5", lista das 5 missões com selo nas feitas.
 * - A próxima missão em destaque, com UM botão.
 * - Confete uma vez por missão nova (marcado em `jornada_missoes.dados`).
 * - Sem castigo: nada trava, nada some por falta de uso.
 * - Jornada completa: não renderiza nada (a Home volta ao painel normal).
 *
 * Progresso = linhas de `jornada_missoes` ∪ o que os dados da conta já provam
 * (missoesDerivadas), então contas antigas veem o progresso certo.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, Easing, Platform } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Icon from './Icon';
import Svg, { Circle } from 'react-native-svg';
import { getDatabase } from '../database/database';
import { useAuth } from '../contexts/AuthContext';
import {
  MISSOES, lerJornada, missoesDerivadas, concluirMissao, marcarCelebradas, progressoJornada, filaDoCardapio, textoTresPrecos, idsComRascunho,
} from '../services/jornada';
import { pendentesDaFila, itemDoProduto, ordenarComRascunho } from '../utils/cardapio';
import { criarLeituraAntecipada } from '../utils/leituraAntecipada';
import { lerProdutosSemReceita, migrarFilaCardapio } from '../services/produtosCardapioService';
import { notifyDataChanged, subscribeDataChanged } from '../utils/dataSync';
import { pedirComemoracaoProduto } from './ComemoracaoProduto';
import { escolherComemoracao } from '../utils/comemoracaoProduto';
import { useReduzirMovimento } from './onboarding/Comemoracao';
import { lucroPorVendaDoProduto } from '../services/lucroProduto';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import PreciInline from './preci/PreciInline';
import { preciNaJornada } from './preci/regras';
import { fala } from '../data/preciFalas';

// Precí no cartão da missão (fase A): uma variação de fala por sessão do app.
const SEMENTE_PRECI = Math.floor(Math.random() * 1000);

// Tour 13 (A31a): o esqueleto do "Seu próximo passo" era ~45 px mais baixo
// que o cartão real (o cartão do 1º acesso tem a faixa "Missão feita") e a
// Home inteira descia quando ele chegava. A altura do cartão real é medida e
// guardada; o esqueleto usa a última medida (sem medida: a altura do cartão
// com a faixa, que é o caso do 1º acesso depois do onboarding).
const CHAVE_ALTURA = 'jornada_altura_cartao';
let alturaCartao = null;
AsyncStorage.getItem(CHAVE_ALTURA).then((v) => {
  const n = Number(v);
  if (alturaCartao == null && n > 80 && n < 600) alturaCartao = n;
}).catch(() => {});
function guardarAlturaCartao(h) {
  const n = Math.round(Number(h) || 0);
  if (!(n > 80 && n < 600) || n === alturaCartao) return;
  alturaCartao = n;
  AsyncStorage.setItem(CHAVE_ALTURA, String(n)).catch(() => {});
}

// Copy: PT-BR, "você", sem travessão, sem jargão.
const COPY = {
  entrada: {
    titulo: 'Seu primeiro preço',
    texto: 'Escreva o que você vende e o app monta o preço com tudo dentro.',
    botao: 'Calcular meu primeiro preço',
    selo: 'Primeiro preço',
    icone: 'tag',
  },
  tres_precos: {
    // Título de missão FEITA (selo, comemoração). A pendente usa
    // textoTresPrecos: "Faça 3 preços (1 de 3)".
    titulo: '3 preços prontos',
    texto: 'Mais 2 produtos e sua tabela de preços para o WhatsApp fica completa.',
    botao: 'Calcular o próximo produto',
    selo: 'Cardápio na mão',
    icone: 'list',
  },
  conferir_precos: {
    titulo: 'Conferir os preços dos ingredientes',
    texto: 'Alguns preços são a média do mercado. Troque pelo que você paga e o seu preço fica exato.',
    botao: 'Conferir ingredientes',
    secundario: 'Já conferi',
    selo: 'Preço exato',
    icone: 'check-square',
  },
  negocio_whatsapp: {
    titulo: 'Nome do negócio e WhatsApp',
    texto: 'Coloque o nome do seu negócio e o seu WhatsApp. A sua tabela de preços sai com o seu nome.',
    botao: 'Completar meu perfil',
    selo: 'Negócio com nome',
    icone: 'message-circle',
  },
  lista_compras: {
    titulo: 'Lista de compras',
    texto: 'Veja quanto comprar de cada ingrediente e quanto você vai gastar.',
    botao: 'Ver minha lista de compras',
    selo: 'Compra certa',
    icone: 'shopping-cart',
  },
};

/** Copy da missão; 'tres_precos' pendente ganha a contagem ao vivo. */
function copyDa(chave, { feita = false, precos = null } = {}) {
  const c = COPY[chave];
  if (chave !== 'tres_precos' || feita) return c;
  return { ...c, ...textoTresPrecos(precos) };
}

// Celebrações já mostradas nesta sessão do app: se a gravação falhar (rede,
// tabela ainda não criada), o confete não repete a cada volta à Home.
const celebradasNaSessao = new Set();

// Comemoração do 2º/3º produto (X72): quantos produtos com preço a Home viu por
// último NESTA sessão. Subiu para 2 ou 3 → pede a comemoração (o host deduplica
// por aparelho; a Entrada pode pedir antes, com o lucro já calculado).
let precosNaSessao = null;

/**
 * Tudo o que o cartão precisa, lido de uma vez (tour 16, rodada 17). A
 * jornada e os produtos sem receita saem juntos; as missões derivadas saem
 * logo depois da jornada (dependem dela) e reaproveitam as leituras iguais
 * em voo (produto_ingredientes etc.). → { jornada, derivadas, contagem, semReceita }.
 */
async function lerDadosJornada() {
  const semReceitaP = (async () => {
    try { return await lerProdutosSemReceita(await getDatabase()); } catch (_) { return null; }
  })();
  const jornada = await lerJornada();
  if (jornada.erro) return { jornada, derivadas: new Set(), contagem: {}, semReceita: [] };
  const contagem = {};
  // 'conferir_precos' pelo dado só com leitura OK e conta sem linha
  // 'entrada' (contas antigas). Quem passou pela Entrada tem preços médios
  // do mercado com valor_pago > 0: precisa tocar em "Já conferi".
  const derivadasP = (async () => {
    try {
      return await missoesDerivadas(await getDatabase(), { conferirPeloDado: !jornada.temLinhaEntrada, contagem });
    } catch (_) { return new Set(); /* só o que está gravado */ }
  })();
  let semReceita = await semReceitaP;
  // A fila antiga do cardápio vira produto, uma vez (contas antigas).
  if (pendentesDaFila(filaDoCardapio(jornada.dados.cardapio)).length) {
    try {
      const db = await getDatabase();
      const criados = await migrarFilaCardapio(db);
      if (criados > 0) {
        semReceita = await lerProdutosSemReceita(db);
        migrouAgora = true;
        notifyDataChanged('produtos');
        migrouAgora = false;
      }
    } catch (_) { /* segue com a lista que tem */ }
  }
  const derivadas = await derivadasP;
  // Produto do cardápio com progresso guardado vem primeiro, como "Continuar".
  const lista = ordenarComRascunho((semReceita || []).map(itemDoProduto), idsComRascunho(jornada));
  return { jornada, derivadas, contagem, semReceita: lista };
}

let migrouAgora = false;
const antecipada = criarLeituraAntecipada({ ler: lerDadosJornada, validadeMs: 10000 });
// Dado mudou depois da leitura antecipada: a Jornada lê de novo ao montar.
subscribeDataChanged((t) => {
  if (migrouAgora) return;
  if (t === 'jornada_missoes' || t === 'produtos' || t === 'produto_ingredientes' || t === 'produto_preparos' || t === 'produto_embalagens') antecipada.descartar();
});

/**
 * A Home chama ao abrir, junto com a carga dela: quando a Jornada monta
 * (depois da Home carregar), os dados já estão chegando. → promessa.
 */
export function anteciparJornada(uid = null) {
  return antecipada.iniciar(uid || null);
}

/** Tour 19 (rodada 20): conta saiu ou trocou — a leitura antecipada não vale mais. */
export function descartarJornadaAntecipada() {
  antecipada.descartar();
}

const USA_DRIVER_NATIVO = Platform.OS !== 'web';

function AnelProgresso({ feitas, total, tamanho = 64 }) {
  const traco = 6;
  const raio = (tamanho - traco) / 2;
  const circ = 2 * Math.PI * raio;
  const frac = total > 0 ? Math.min(1, feitas / total) : 0;
  return (
    <View style={{ width: tamanho, height: tamanho }} accessible accessibilityLabel={`${feitas} de ${total} missões feitas`}>
      <Svg width={tamanho} height={tamanho}>
        <Circle cx={tamanho / 2} cy={tamanho / 2} r={raio} stroke={colors.border} strokeWidth={traco} fill="none" />
        <Circle
          cx={tamanho / 2}
          cy={tamanho / 2}
          r={raio}
          stroke={colors.success}
          strokeWidth={traco}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circ} ${circ}`}
          strokeDashoffset={circ * (1 - frac)}
          transform={`rotate(-90 ${tamanho / 2} ${tamanho / 2})`}
        />
      </Svg>
      <View style={styles.anelCentro} pointerEvents="none">
        <Text style={styles.anelNumero}>{feitas} de {total}</Text>
      </View>
    </View>
  );
}

/**
 * Linha simples da Home (estilo Nubank, 16/12/2026): ícone, título curto,
 * detalhe cinza e seta. Sem caixa; separadas por linha fina.
 */
export function LinhaHome({ icone, cor = colors.primary, titulo, detalhe, onPress, acao }) {
  return (
    <TouchableOpacity style={styles.linhaHome} onPress={onPress} activeOpacity={0.6} accessibilityRole="button" accessibilityLabel={`${titulo}. ${detalhe || ''}`}>
      <Icon name={icone} size={20} color={cor} style={{ width: 24 }} />
      <View style={{ flex: 1 }}>
        <Text style={styles.linhaTitulo} numberOfLines={1}>{titulo}</Text>
        {detalhe ? <Text style={styles.linhaDetalhe} numberOfLines={1}>{detalhe}</Text> : null}
      </View>
      {acao ? (
        <TouchableOpacity onPress={acao.onPress} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button">
          <Text style={styles.linhaAcao}>{acao.label}</Text>
        </TouchableOpacity>
      ) : <Icon name="chevron-right" size={18} color={colors.disabled} />}
    </TouchableOpacity>
  );
}

const CORES_CONFETE = [colors.primary, colors.success, colors.yellow, colors.coral, colors.primarySoft];

/** Confete leve (Animated, sem lib), uma rajada de ~1,6 s. */
function Confete({ chave }) {
  // Com "reduzir movimento" (ou ainda sem saber): sem confete.
  const reduzir = useReduzirMovimento();
  const pecas = useMemo(() => Array.from({ length: 22 }, (_, i) => ({
    x: Math.random(),
    atraso: Math.random() * 250,
    giro: (Math.random() - 0.5) * 720,
    cor: CORES_CONFETE[i % CORES_CONFETE.length],
    larg: 6 + Math.round(Math.random() * 4),
    anim: new Animated.Value(0),
  })), [chave]);
  const [visivel, setVisivel] = useState(true);
  useEffect(() => {
    if (reduzir !== false) return;
    setVisivel(true);
    Animated.parallel(pecas.map((p) => Animated.timing(p.anim, {
      toValue: 1,
      duration: 1400,
      delay: p.atraso,
      easing: Easing.out(Easing.quad),
      useNativeDriver: USA_DRIVER_NATIVO,
    }))).start(() => setVisivel(false));
  }, [pecas, reduzir]);
  if (!visivel || reduzir !== false) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {pecas.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            top: -10,
            left: `${Math.round(p.x * 96)}%`,
            width: p.larg,
            height: p.larg * 1.6,
            borderRadius: 2,
            backgroundColor: p.cor,
            opacity: p.anim.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
            transform: [
              { translateY: p.anim.interpolate({ inputRange: [0, 1], outputRange: [0, 260] }) },
              { rotate: p.anim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.giro}deg`] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

/**
 * Produtos sem receita (o cardápio entra em Produtos na hora, a receita vem
 * depois). Um toque abre a Entrada já com o próximo; "Ver todos" abre
 * Produtos filtrado em "Falta a receita".
 */
function FilaCardapio({ pendentes, onCalcular, onVerTodos, sozinha, destaque }) {
  const n = pendentes.length;
  const proximo = pendentes[0];
  if (destaque) {
    // Início enxuto: é O próximo passo — título, uma frase e um botão cheio.
    return (
      <View style={[styles.missao, styles.missaoAtual, styles.semCaixa]}>
        <View style={styles.missaoLinha}>
          <View style={[styles.bolinha, styles.bolinhaAtual]}>
            <Icon name="book-open" size={14} color="#fff" />
          </View>
          <Text style={[styles.missaoTitulo, { color: colors.primary }]}>
            {n === 1 ? '1 produto sem receita' : `${n} produtos sem receita`}
          </Text>
        </View>
        <Text style={styles.missaoTexto}>{proximo.emAndamento
          ? `Você já começou a receita de ${proximo.nome}. Continue de onde parou.`
          : 'Monte a receita e descubra se o preço que você cobra dá lucro. Leva cerca de 1 minuto.'}</Text>
        <TouchableOpacity
          style={styles.botao}
          onPress={onCalcular}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`${proximo.emAndamento ? 'Continuar' : 'Calcular'} ${proximo.nome}`}
        >
          <Text style={styles.botaoTexto} numberOfLines={1}>{proximo.emAndamento ? 'Continuar' : 'Calcular'} {proximo.nome}</Text>
          <Icon name="arrow-right" size={16} color="#fff" style={{ marginLeft: 8 }} />
        </TouchableOpacity>
        {n > 1 && onVerTodos ? (
          <TouchableOpacity onPress={onVerTodos} style={styles.secundario} accessibilityRole="button">
            <Text style={styles.link}>Ver os {n} produtos</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }
  return (
    <View style={[styles.fila, sozinha && styles.filaSozinha]}>
      <View style={styles.missaoLinha}>
        <View style={[styles.bolinha, styles.bolinhaFila]}>
          <Icon name="book-open" size={13} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.missaoTitulo}>
            {n === 1 ? '1 produto sem receita' : `${n} produtos sem receita`}
          </Text>
          <Text style={styles.filaProximo} numberOfLines={1}>{proximo.emAndamento ? 'Em andamento' : 'Próximo'}: {proximo.nome}</Text>
        </View>
      </View>
      <TouchableOpacity
        style={styles.filaBotao}
        onPress={onCalcular}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`Calcular o próximo: ${proximo.nome}`}
      >
        <Text style={styles.filaBotaoTexto}>Calcular o próximo</Text>
        <Icon name="arrow-right" size={16} color={colors.primary} style={{ marginLeft: 6 }} />
      </TouchableOpacity>
      {n > 1 && onVerTodos ? (
        <TouchableOpacity onPress={onVerTodos} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Ver todos os produtos sem receita" style={{ alignSelf: 'center', paddingVertical: 8 }}>
          <Text style={styles.link}>Ver todos</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/**
 * @param {object} props
 * @param {(estado: { completa: boolean, feitas: number, total: number, erro: boolean }) => void} [props.onEstado]
 * @param {boolean} [props.soFila] com `linhas`: só a linha "Falta a receita" (a trilha da Home faz o resto)
 */
export default function Jornada({ onEstado, compacto = false, linhas = false, soFila = false }) {
  const navigation = useNavigation();
  // compacto (Início, 16/12/2026): só "Seu próximo passo" + uma linha de
  // progresso; "Ver todas" abre a lista das 6 missões.
  const [aberta, setAberta] = useState(false);
  const [estado, setEstado] = useState(null); // { concluidas: Set }
  const [pendentesCardapio, setPendentesCardapio] = useState([]);
  const [celebracao, setCelebracao] = useState(null); // { chave, texto }
  // Tour 12 (A31/C18): leitura com erro e nada na tela: sem esqueleto (fica vazio).
  const [erroLeitura, setErroLeitura] = useState(false);
  // Cada volta à Home: a Precí acena de novo no cartão.
  const [visita, setVisita] = useState(0);
  const seqRef = useRef(0);
  // Tour 19 (rodada 20): a leitura antecipada só vale para a mesma conta.
  const { user: userJornada } = useAuth() || {};
  const uidRef = useRef(null);
  uidRef.current = userJornada?.id || null;
  const onEstadoRef = useRef(onEstado);
  onEstadoRef.current = onEstado;

  const carregar = useCallback(async () => {
    const seq = ++seqRef.current;
    // Tour 16 (rodada 17): a leitura que a Home começou junto com a dela.
    let dados = null;
    try { dados = await (antecipada.tomar(uidRef.current) || lerDadosJornada()); } catch (_) { dados = null; }
    if (!dados) dados = { jornada: { erro: true, concluidas: new Set(), dados: {} }, derivadas: new Set(), contagem: {}, semReceita: [] };
    const { jornada, derivadas, contagem, semReceita } = dados;
    // Tour 12 (H10i): leitura com erro (servidor fora) não pode virar "jornada
    // do zero" (1ª missão, atalhos de conta nova). Mantém o que já estava na
    // tela; sem nada carregado ainda, não mostra a Jornada.
    if (jornada.erro) {
      if (seq !== seqRef.current) return;
      setErroLeitura(true);
      try { onEstadoRef.current && onEstadoRef.current({ completa: false, feitas: 0, total: 0, erro: true, temPasso: false }); } catch (_) {}
      setCelebracao(null);
      return;
    }
    if (seq !== seqRef.current) return;
    if (contagem.precos != null) {
      const antes = precosNaSessao;
      precosNaSessao = contagem.precos;
      // Tour v5 (198): conta só produto com "preço certo" (sem prejuízo) e
      // não comemora se o último salvo dá prejuízo (escolherComemoracao). Com
      // mais de 3 preços pode haver 3 certos e 1 com prejuízo: lê até 6.
      if (antes != null && contagem.precos > antes && contagem.precos >= 2 && contagem.precos <= 6) {
        (async () => {
          let escolha = null;
          try {
            const db = await getDatabase();
            const rows = await db.getAllAsync('SELECT id, nome, preco_venda FROM produtos WHERE preco_venda > 0 ORDER BY id DESC LIMIT 6');
            const produtos = [];
            for (const r of (Array.isArray(rows) ? rows : [])) {
              if (!r || !r.nome) continue;
              // Lucro por unidade junto do preço (mesma conta da Home).
              let lucro = null;
              try { lucro = await lucroPorVendaDoProduto(db, r.id); } catch (_) { lucro = null; }
              produtos.push({ id: r.id, nome: r.nome, preco: Number(r.preco_venda) || 0, lucro });
            }
            escolha = escolherComemoracao(produtos);
          } catch (_) { escolha = null; }
          // Tour v5 (198): a festa abria atrasada, por cima do toque no sino
          // (outra tela). Só mostra se a Home ainda está na frente.
          let naFrente = true;
          try { naFrente = !navigation || typeof navigation.isFocused !== 'function' || navigation.isFocused(); } catch (_) { naFrente = true; }
          if (escolha && naFrente) pedirComemoracaoProduto(escolha);
        })();
      }
    }
    const concluidas = new Set([...jornada.concluidas, ...derivadas]);
    const novoEstado = { concluidas, precos: contagem.precos != null ? contagem.precos : null };
    // "Calcular" num produto sem receita (semReceita, lido acima) também faz o 1º preço.
    if (seq !== seqRef.current) return;
    // Tour 12 (A31/C18): estado e fila do cardápio no MESMO render (antes o
    // cartão aparecia com a missão e trocava para "Calcular X" logo depois).
    setEstado(novoEstado);
    setPendentesCardapio(semReceita);
    setErroLeitura(false);
    const prog = progressoJornada(concluidas);
    try {
      onEstadoRef.current && onEstadoRef.current({
        completa: !prog.proxima, feitas: prog.feitas, total: prog.total, erro: !!jornada.erro,
        temPasso: !!prog.proxima || semReceita.length > 0,
      });
    } catch (_) {}

    // Leitura com erro: não sabemos o que já foi comemorado nem dá para gravar.
    // Nada de confete nem de marcarCelebradas (tenta de novo na próxima volta).
    if (jornada.erro) {
      setCelebracao(null);
      return;
    }

    // 'entrada' concluída pela tela da Entrada já teve a comemoração lá.
    const novas = MISSOES.filter((m) => concluidas.has(m)
      && !(jornada.dados[m] && jornada.dados[m].celebrada_em)
      && !(m === 'entrada' && jornada.concluidas.has('entrada'))
      && !celebradasNaSessao.has(m));
    if (!novas.length) {
      setCelebracao(null);
    } else {
      novas.forEach((m) => celebradasNaSessao.add(m));
      setCelebracao({
        chave: novas.join(','),
        texto: novas.length === 1 ? `Missão feita: ${COPY[novas[0]].titulo}!` : `${novas.length} missões feitas!`,
      });
      // Grava também as derivadas como concluídas (progresso vai junto para outro aparelho).
      marcarCelebradas(novas);
    }
  }, []);

  useFocusEffect(useCallback(() => { carregar(); setVisita((v) => v + 1); }, [carregar]));
  // Tour 10 (F12): a missão da Entrada pode terminar depois que a Home abriu.
  useEffect(() => subscribeDataChanged((t) => { if (t === 'jornada_missoes') carregar(); }), [carregar]);

  if (!estado) {
    // Tour 12 (A31/C18): na Home do começo o cartão chegava ~0,1-0,2 s depois
    // e empurrava o resto para baixo. Agora o lugar dele fica guardado.
    if (compacto && !erroLeitura) {
      return (
        <View style={[styles.cartao, styles.esqueleto, alturaCartao ? { minHeight: alturaCartao } : null]} accessibilityLabel="Carregando o próximo passo">
          <View style={[styles.esqBarra, { width: '40%', height: 10 }]} />
          <View style={[styles.esqBarra, { width: '100%', height: 6, marginTop: 12 }]} />
          {!alturaCartao ? <View style={[styles.esqBarra, { width: '100%', height: 33, marginTop: 8 }]} /> : null}
          <View style={[styles.esqBarra, { width: '70%', height: 16, marginTop: 16 }]} />
          <View style={[styles.esqBarra, { width: '90%', height: 12, marginTop: 10 }]} />
          <View style={[styles.esqBarra, { width: '100%', height: 44, marginTop: 21, borderRadius: 12 }]} />
        </View>
      );
    }
    return null;
  }
  const { feitas, total, proxima } = progressoJornada(estado.concluidas);

  function calcularProximoDoCardapio() {
    const item = pendentesCardapio[0];
    if (!item) return;
    try { navigation.navigate('Entrada', { modo: 'proximo', itemCardapio: item, k: Date.now() }); } catch (_) { /* fica na Home */ }
  }
  function verSemReceita() {
    try { navigation.navigate('Produtos', { screen: 'ProdutosList', params: { filtro: 'sem_receita', k: Date.now() } }); } catch (_) { /* fica na Home */ }
  }

  // Home estilo Nubank: o próximo passo e a fila viram linhas simples.
  if (linhas) {
    const n = pendentesCardapio.length;
    return (
      <>
        {/* soFila (trilha da Home, 22/12/2026): a missão da vez virou parada da
            trilha; aqui fica só "Falta a receita" (produtos do cardápio). */}
        {proxima && !soFila ? (
          <LinhaHome
            icone={COPY[proxima].icone}
            titulo={copyDa(proxima, { precos: estado.precos }).titulo}
            detalhe={`Próximo passo · ${feitas + 1} de ${total}`}
            onPress={() => irPara(proxima)}
            acao={proxima === 'conferir_precos' ? { label: 'Já conferi', onPress: jaConferi } : null}
          />
        ) : null}
        {n ? (
          <LinhaHome icone="book-open" titulo="Falta a receita" detalhe={n === 1 ? '1 produto' : `${n} produtos`} onPress={verSemReceita} />
        ) : null}
      </>
    );
  }

  // Jornada completa: só a fila do cardápio, se tiver.
  if (!proxima) {
    if (!pendentesCardapio.length) return null;
    return compacto ? (
      <View style={styles.cartao}>
        <Text style={styles.passoRotulo}>SEU PRÓXIMO PASSO</Text>
        <FilaCardapio pendentes={pendentesCardapio} onCalcular={calcularProximoDoCardapio} onVerTodos={verSemReceita} destaque />
      </View>
    ) : <View style={styles.cartao}><FilaCardapio pendentes={pendentesCardapio} onCalcular={calcularProximoDoCardapio} onVerTodos={verSemReceita} sozinha /></View>;
  }

  function irPara(chave) {
    try {
      switch (chave) {
        case 'entrada': navigation.navigate('Entrada'); break;
        case 'tres_precos': navigation.navigate('Entrada', { modo: 'proximo' }); break;
        case 'conferir_precos': navigation.navigate('Insumos', { screen: 'MateriasPrimas' }); break;
        case 'negocio_whatsapp': navigation.navigate('Perfil'); break;
        case 'lista_compras':
          // Ver a lista é a própria missão.
          concluirMissao('lista_compras');
          navigation.navigate('ListaCompras');
          break;
        default: break;
      }
    } catch (_) { /* rota indisponível: fica na Home */ }
  }

  async function jaConferi() {
    await concluirMissao('conferir_precos');
    carregar();
  }

  // Missão da vez: título, texto e um botão (o mesmo bloco da lista completa).
  const missaoAtual = (chave, { simples = false } = {}) => {
    const c = copyDa(chave, { precos: estado.precos });
    // A Precí fala a missão (pula de alegria junto da comemoração); sem fala, o texto de sempre.
    const falaPreci = preciNaJornada(chave) ? fala(`jornada.${chave}`, SEMENTE_PRECI) : '';
    return (
      <View key={chave} style={[styles.missao, styles.missaoAtual, simples && styles.semCaixa]}>
        <View style={styles.missaoLinha}>
          <View style={[styles.bolinha, styles.bolinhaAtual]}>
            <Icon name={c.icone} size={14} color="#fff" />
          </View>
          <Text style={[styles.missaoTitulo, { color: colors.primary }]}>{c.titulo}</Text>
        </View>
        {falaPreci ? (
          <PreciInline
            texto={falaPreci}
            pose={celebracao ? 'comemorando' : 'acenando'}
            gatilho={celebracao ? celebracao.chave : visita}
            tamanho={52}
            compacto
            style={styles.preci}
          />
        ) : <Text style={styles.missaoTexto}>{c.texto}</Text>}
        <TouchableOpacity
          style={styles.botao}
          onPress={() => irPara(chave)}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={c.botao}
        >
          <Text style={styles.botaoTexto}>{c.botao}</Text>
          <Icon name="arrow-right" size={16} color="#fff" style={{ marginLeft: 8 }} />
        </TouchableOpacity>
        {c.secundario ? (
          <TouchableOpacity onPress={jaConferi} style={styles.secundario} accessibilityRole="button">
            <Text style={styles.secundarioTexto}>{c.secundario}</Text>
          </TouchableOpacity>
        ) : null}
        {chave === 'conferir_precos' && !simples ? (
          <TouchableOpacity onPress={() => { try { navigation.navigate('ImportarNota'); } catch (_) {} }} style={styles.secundario} accessibilityRole="button">
            <Text style={styles.link}>Subir uma nota de compra</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  };

  // Início enxuto: UM próximo passo. Produto sem receita vem antes da missão
  // (é o preço, o coração do app); a jornada vira uma linha "3 de 6".
  // Início "o mais simples possível" (16/12/2026): UM cartão com o próximo
  // passo e um botão. Nada de lista de missões, selos ou anel na Home; só um
  // "Passo X de Y" discreto. Produto sem receita vem antes da missão.
  if (compacto) {
    return (
      <View style={styles.cartao} onLayout={(ev) => guardarAlturaCartao(ev?.nativeEvent?.layout?.height)}>
        <View style={styles.passoTopo}>
          <Text style={styles.passoRotulo}>SEU PRÓXIMO PASSO</Text>
          {!pendentesCardapio.length ? <Text style={styles.passoContagem}>{feitas + 1} de {total}</Text> : null}
        </View>
        {!pendentesCardapio.length ? (
          <View style={styles.barra} accessible accessibilityLabel={`Passo ${feitas + 1} de ${total}`}>
            <View style={[styles.barraCheia, { width: `${Math.max(4, Math.round((feitas / total) * 100))}%` }]} />
          </View>
        ) : null}
        {celebracao ? (
          <View style={styles.celebracao} accessibilityLiveRegion="polite">
            <Icon name="award" size={16} color={colors.success} style={{ marginRight: 6 }} />
            <Text style={styles.celebracaoTexto}>{celebracao.texto}</Text>
          </View>
        ) : null}
        {pendentesCardapio.length
          ? <FilaCardapio pendentes={pendentesCardapio} onCalcular={calcularProximoDoCardapio} onVerTodos={verSemReceita} destaque />
          : missaoAtual(proxima, { simples: true })}
      </View>
    );
  }

  const subtitulo = feitas === 0
    ? 'Uma coisa de cada vez. Comece pelo seu primeiro preço.'
    : `Próxima: ${copyDa(proxima, { precos: estado.precos }).titulo.toLowerCase()}.`;

  return (
    <View style={styles.cartao}>
      <View style={styles.topo}>
        <AnelProgresso feitas={feitas} total={total} />
        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <Text style={styles.titulo}>Sua jornada</Text>
          <Text style={styles.sub}>{subtitulo}</Text>
        </View>
      </View>

      {celebracao ? (
        <View style={styles.celebracao} accessibilityLiveRegion="polite">
          <Icon name="award" size={16} color={colors.success} style={{ marginRight: 6 }} />
          <Text style={styles.celebracaoTexto}>{celebracao.texto}</Text>
        </View>
      ) : null}

      {MISSOES.map((chave, i) => {
        const feita = estado.concluidas.has(chave);
        const c = copyDa(chave, { feita, precos: estado.precos });
        const atual = chave === proxima;
        if (atual) return missaoAtual(chave);
        return (
          <View key={chave} style={[styles.missao, styles.missaoLinha]}>
            {feita ? (
              <View style={[styles.bolinha, styles.bolinhaFeita]}>
                <Icon name="award" size={13} color="#fff" />
              </View>
            ) : (
              <View style={styles.bolinha}>
                <Text style={styles.bolinhaNumero}>{i + 1}</Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.missaoTitulo, feita && styles.missaoTituloFeita]}>{c.titulo}</Text>
              {feita ? <Text style={styles.selo}>Selo: {c.selo}</Text> : null}
            </View>
            {feita && chave === 'tres_precos' ? (
              <TouchableOpacity onPress={() => { try { navigation.navigate('TabelaPrecos'); } catch (_) {} }} accessibilityRole="button">
                <Text style={styles.link}>Ver tabela</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        );
      })}

      {pendentesCardapio.length ? <FilaCardapio pendentes={pendentesCardapio} onCalcular={calcularProximoDoCardapio} onVerTodos={verSemReceita} /> : null}

      {compacto ? (
        <TouchableOpacity onPress={() => setAberta(false)} style={{ alignSelf: 'center', paddingVertical: 10 }} accessibilityRole="button">
          <Text style={styles.link}>Mostrar menos</Text>
        </TouchableOpacity>
      ) : null}

      {celebracao ? <Confete chave={celebracao.chave} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cartao: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: 12,
    marginBottom: 12,
    overflow: 'hidden',
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  esqueleto: { minHeight: 150 },
  esqBarra: { backgroundColor: colors.border, opacity: 0.55, borderRadius: 6 },
  topo: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  anelCentro: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  anelNumero: { fontSize: fonts.tiny, fontFamily: fontFamily.bold, color: colors.text },
  titulo: { fontSize: 16, fontFamily: fontFamily.bold, color: colors.text },
  sub: { fontSize: 13, lineHeight: 19, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2 },
  celebracao: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.success + '14',
    borderRadius: borderRadius.sm, paddingVertical: 8, paddingHorizontal: spacing.sm, marginBottom: spacing.sm,
  },
  celebracaoTexto: { flex: 1, fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.success },
  missao: { paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border },
  missaoLinha: { flexDirection: 'row', alignItems: 'center' },
  missaoAtual: {
    borderTopWidth: 0, borderWidth: 2, borderColor: colors.primary, borderRadius: borderRadius.md,
    padding: 10, marginVertical: spacing.xs,
  },
  bolinha: {
    width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm, backgroundColor: colors.surface,
  },
  bolinhaFeita: { backgroundColor: colors.success, borderColor: colors.success },
  bolinhaAtual: { backgroundColor: colors.primary, borderColor: colors.primary },
  bolinhaNumero: { fontSize: fonts.tiny, fontFamily: fontFamily.semiBold, color: colors.textSecondary },
  missaoTitulo: { flex: 1, fontSize: 14, fontFamily: fontFamily.semiBold, color: colors.text },
  missaoTituloFeita: { color: colors.textSecondary },
  selo: { fontSize: fonts.tiny, fontFamily: fontFamily.medium, color: colors.success, marginTop: 1 },
  preci: { marginTop: 6, marginBottom: 10 },
  missaoTexto: {
    fontSize: 13, lineHeight: 19, fontFamily: fontFamily.regular, color: colors.textSecondary,
    marginTop: 4, marginBottom: 8,
  },
  botao: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.primary, borderRadius: 12, minHeight: 40, paddingHorizontal: spacing.md,
  },
  botaoTexto: { color: '#fff', fontSize: 14, fontFamily: fontFamily.bold },
  secundario: { alignItems: 'center', paddingTop: spacing.sm },
  secundarioTexto: { color: colors.textSecondary, fontSize: 13, fontFamily: fontFamily.medium, textDecorationLine: 'underline' },
  fila: { paddingTop: spacing.sm, marginTop: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border },
  filaSozinha: { paddingTop: 0, marginTop: 0, borderTopWidth: 0 },
  bolinhaFila: { backgroundColor: colors.primary + '14', borderColor: colors.primary + '40' },
  filaProximo: { fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 1 },
  filaBotao: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 36,
    borderWidth: 1.5, borderColor: colors.primary, borderRadius: borderRadius.md, marginTop: spacing.sm, paddingHorizontal: spacing.md,
  },
  filaBotaoTexto: { color: colors.primary, fontSize: 13, fontFamily: fontFamily.bold },
  link: { color: colors.primary, fontSize: 13, fontFamily: fontFamily.semiBold, textDecorationLine: 'underline' },
  linhaHome: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border, minHeight: 48 },
  linhaTitulo: { fontSize: 14, fontFamily: fontFamily.semiBold, color: colors.text },
  linhaDetalhe: { fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 1 },
  linhaAcao: { fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.primary },
  semCaixa: { borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0, paddingVertical: 0, marginHorizontal: 0, marginVertical: 0 },
  passoTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.xs },
  barra: { height: 6, borderRadius: 3, backgroundColor: colors.border, marginBottom: spacing.sm, overflow: 'hidden' },
  barraCheia: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
  passoContagem: { fontSize: 12, fontFamily: fontFamily.semiBold, color: colors.textSecondary },
  passoRotulo: { fontSize: 12, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.textSecondary, letterSpacing: 0.6 },
  progressoLinha: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border, minHeight: 36 },
  pontos: { flexDirection: 'row', gap: 4 },
  ponto: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  pontoFeito: { backgroundColor: colors.success },
  progressoTexto: { flex: 1, fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.text },
});
