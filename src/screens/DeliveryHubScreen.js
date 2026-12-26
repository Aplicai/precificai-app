import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, Switch,
  ActivityIndicator, TextInput,
} from 'react-native';
// Sessão 28.29: styles extraídos pra arquivo dedicado (eram 238 linhas inline)
import { deliveryHubStyles as styles } from './styles/deliveryHub.styles';
import { useFocusEffect } from '@react-navigation/native';
import { getDatabase } from '../database/database';
import { clearQueryCache } from '../database/supabaseDb';
import Icon from '../components/Icon';
import { useSoltarAoFecharTeclado } from '../components/CampoNumero';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import Loader from '../components/Loader';
import PreciDica from '../components/preci/PreciDica';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import { formatCurrency, getDivisorRendimento, calcCustoIngrediente, calcCustoPreparo, safeNum, parseMoneyBR, aceitarDigitacaoDinheiro } from '../utils/calculations';
// Conta única do "mesmo lucro do balcão" (mesma da Visão geral e de Preços do Delivery).
import { dicaPrecoNaPlataforma } from '../utils/deliveryPricing';
import { lerTaxaDigitada, textoDaTaxa } from '../utils/deliveryTaxasPlataforma';
// Sessão 28.12 (D-22b): adapter pra extrair imposto% das despesas variáveis
import { buildContextoFinanceiro, custoDelivery, embalagemDeliveryDoProduto } from '../utils/deliveryAdapter';
// Sessão 28.26: service unificado de upsert do "preço delivery cobrado pelo user"
import { upsertPrecoDelivery } from '../services/precoDeliveryService';
// D-24: simulador em lote renderiza inline dentro do hub
import SimuladorLoteScreen from './SimuladorLoteScreen';
import usePlan from '../hooks/usePlan';
import UpgradeModal from '../components/UpgradeModal';
import ProPreviewBanner from '../components/ProPreviewBanner';
import { mensagemErroSalvar } from '../utils/planGate';
import {
  taxasPadraoDaPlataforma, avisoDaPlataforma, comissaoPendente, plataformaPadraoPorNome,
} from '../utils/deliveryPlataformasPadrao';
import { custosPorUnidadeDaPlataforma } from '../utils/deliveryAdapter';
import { TelaComTeclado, TOQUES_COM_TECLADO } from '../components/TecladoNoModal';
import BotoesRolagem, { useRolagemWeb } from '../components/web/BotoesRolagem';
import { juntarPorId } from '../utils/juntarLinhas';

// Whitelist de campos numéricos editáveis em delivery_config (defesa contra SQL injection no UPDATE dinâmico)
const PLAT_NUMERIC_FIELDS = Object.freeze([
  'taxa_plataforma', 'taxa_entrega', 'comissao_app', 'desconto_promocao',
  'itens_por_pedido', 'mensalidade', 'unidades_mes',
]);

/**
 * Campo de taxa da plataforma. Guarda o texto digitado (a vírgula não some) e
 * grava ao sair do campo a partir desse texto — no Android o onBlur não traz
 * `e.nativeEvent.text`, então ler do evento nunca salvava.
 */
function CampoTaxaPlataforma({ valor, campo, onSalvar, placeholder = '0', erro = false }) {
  const [texto, setTexto] = useState(() => textoDaTaxa(valor, campo));
  const editandoRef = useRef(false);
  const textoRef = useRef(texto);
  const timerRef = useRef(null);
  const onSalvarRef = useRef(onSalvar);
  onSalvarRef.current = onSalvar;
  // Valor salvo mudou por fora (recarga, outra tela) → atualiza se não está digitando.
  useEffect(() => {
    if (!editandoRef.current) {
      const t = textoDaTaxa(valor, campo);
      textoRef.current = t;
      setTexto(t);
    }
  }, [valor, campo]);
  // Android: fechar o teclado com o "voltar" NÃO tira o foco (sem onBlur/
  // onEndEditing) e sair da tela perdia o valor digitado. Grava também 800 ms
  // depois da última tecla e, se ainda houver pendência, ao desmontar.
  async function gravar() {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    if (!editandoRef.current) return; // grava uma vez só por edição
    editandoRef.current = false;
    const ok = await onSalvarRef.current(textoRef.current);
    if (!ok) {
      const t = textoDaTaxa(valor, campo);
      textoRef.current = t;
      setTexto(t);
    }
  }
  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (editandoRef.current) {
      editandoRef.current = false;
      onSalvarRef.current(textoRef.current);
    }
  }, []);
  // Tour 17 (rodada 18): borda verde no campo em foco (os de "Mais ajustes" não mostravam nada).
  const [foco, setFoco] = useState(false);
  // Tour 19 (rodada 20): fechar o teclado (gesto/voltar) tira o foco de vez
  // (antes só a borda saía e o cursor ficava no campo); o onBlur grava.
  const inputRef = useRef(null);
  useSoltarAoFecharTeclado(inputRef, foco);
  return (
    <TextInput
      ref={inputRef}
      style={[styles.platInput, foco && { borderColor: colors.primary }, erro && !foco && { borderColor: colors.yellow }]}
      value={texto}
      onFocus={() => { editandoRef.current = true; setFoco(true); }}
      onChangeText={(t) => {
        editandoRef.current = true;
        textoRef.current = t;
        setTexto(t);
        if (timerRef.current) clearTimeout(timerRef.current);
        // Só grava sozinho quando o texto já é um valor válido (campo vazio ou
        // "12," no meio da digitação não dispara erro nem volta o valor antigo).
        timerRef.current = setTimeout(() => {
          if (String(textoRef.current).trim() !== '' && lerTaxaDigitada(campo, textoRef.current).ok) { editandoRef.current = true; gravar(); }
        }, 800);
      }}
      onEndEditing={gravar}
      onBlur={() => { setFoco(false); gravar(); }}
      keyboardType="decimal-pad"
      placeholder={placeholder}
      placeholderTextColor={colors.placeholder}
    />
  );
}

// Tour v5 (274): os 3 passos que a Precí ensina na aba Plataformas.
// Uma linha por passo (até 96 caracteres, sem duas frases com ponto).
export const PASSOS_DELIVERY = [
  '1) Ligue os apps em que você vende e confira se as taxas de dez/2026 batem com o seu contrato',
  // Passada final web 1.0.1 (print 044): sem app ligado não havia app "aqui embaixo".
  '2) Toque num app que você ligou e veja quanto cobrar lá para ganhar o mesmo que no balcão',
  '3) Digite quanto você cobra lá e compare tudo junto em Visão geral',
].join('\n');

// Tour v5 (276): quantos produtos aparecem antes do "Ver todos".
const PRECOS_VISIVEIS = 8;

/**
 * Tour v5 (276): "Quanto você cobra no <app>" direto no cartão da plataforma,
 * uma linha curta por produto (nome, quanto cobrar para ganhar o mesmo do
 * balcão e o campo). Antes era um botão que abria uma janela com um cartão
 * alto por produto. O "próximo" do teclado pula para o produto seguinte.
 * Grava 800 ms depois da última tecla, ao sair do campo e ao fechar o cartão
 * (o id da plataforma vai junto, nunca se perde a última digitação).
 */
function PrecosNaPlataforma({ plat, produtosComCusto, contexto, bloqueado, onErro }) {
  const platId = plat.id;
  const [lista, setLista] = useState(null); // null = carregando
  const [valores, setValores] = useState({}); // { produtoId: texto }
  const [verTodos, setVerTodos] = useState(false);
  const valoresRef = useRef({});
  const pendentes = useRef(new Set());
  const timers = useRef({});
  const campos = useRef({});
  const onErroRef = useRef(onErro);
  onErroRef.current = onErro;

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const db = await getDatabase();
        const [prods, ppds] = await Promise.all([
          db.getAllAsync('SELECT id, nome, preco_venda FROM produtos ORDER BY nome'),
          db.getAllAsync('SELECT produto_id, preco_venda FROM produto_preco_delivery WHERE plataforma_id = ?', [platId]).catch(() => []),
        ]);
        if (!vivo) return;
        const map = {};
        (ppds || []).forEach((r) => {
          const v = Number(r.preco_venda);
          if (Number.isFinite(v) && v > 0) map[r.produto_id] = v.toFixed(2).replace('.', ',');
        });
        valoresRef.current = map;
        setValores(map);
        setLista(prods || []);
      } catch (e) {
        console.warn('[DeliveryHub.PrecosNaPlataforma.load]', e?.message || e);
        if (vivo) setLista([]);
      }
    })();
    return () => { vivo = false; };
  }, [platId]);

  async function gravar(produtoId) {
    if (timers.current[produtoId]) { clearTimeout(timers.current[produtoId]); delete timers.current[produtoId]; }
    if (!pendentes.current.has(produtoId)) return;
    pendentes.current.delete(produtoId);
    try {
      const db = await getDatabase();
      // Sessão 28.26: service unificado (aceita "12,50", "1.200,50"; vazio apaga).
      const r = await upsertPrecoDelivery(db, { produtoId, plataformaId: platId, precoVenda: valoresRef.current[produtoId] ?? '' });
      if (!r.ok) onErroRef.current?.(r.planRejected ? r.error : 'Não foi possível salvar esse preço. Tente de novo.');
    } catch (e) {
      onErroRef.current?.('Não foi possível salvar esse preço. Tente de novo.');
    }
  }

  // Fechou o cartão ou saiu da tela: grava o que ainda estava pendente.
  useEffect(() => () => {
    Array.from(pendentes.current).forEach((id) => { gravar(id); });
  }, [platId]);

  function mudar(produtoId, digitado) {
    // 2ª rodada web 26/12: uma vírgula e 2 casas, senão mantém o anterior.
    const texto = aceitarDigitacaoDinheiro(valoresRef.current[produtoId] || '', digitado);
    valoresRef.current = { ...valoresRef.current, [produtoId]: texto };
    setValores(valoresRef.current);
    pendentes.current.add(produtoId);
    if (timers.current[produtoId]) clearTimeout(timers.current[produtoId]);
    timers.current[produtoId] = setTimeout(() => gravar(produtoId), 800);
  }

  if (lista === null) {
    return <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.sm }} />;
  }
  if (lista.length === 0) return null;

  const visiveis = verTodos ? lista : lista.slice(0, PRECOS_VISIVEIS);
  return (
    <View style={styles.precosBloco}>
      <Text style={styles.precosTitulo}>Quanto você cobra no {plat.plataforma}</Text>
      {visiveis.map((p, i) => {
        const prod = produtosComCusto.find((x) => x.id === p.id);
        // Tour v8 (d-light-59 × 60): o preço do balcão vinha da lista desta
        // janela (lida uma vez ao abrir o cartão) e o custo de produtosComCusto
        // (relido a cada foco). Com o preço mudado no meio (outro aparelho, ou a
        // leitura guardada), o Pudim saía "abaixo de R$ 11,21" (balcão R$ 8,50
        // antigo) aqui e R$ 10,55 na Visão geral (R$ 8,00). Agora os dois vêm da
        // MESMA linha do produto.
        const balcao = safeNum(prod ? prod.preco_venda : p.preco_venda);
        const custoNoDelivery = prod ? (Number.isFinite(prod.custoDelivery) ? prod.custoDelivery : prod.custoUnit) : null;
        // "Mesmo lucro": mesma conta da Visão geral e de Preços do Delivery.
        // Tour v6 (item 10): em prejuízo no balcão não há lucro para igualar;
        // a dica vira o mínimo (paga todos os custos no delivery).
        const dica = prod
          ? dicaPrecoNaPlataforma({ precoBalcao: balcao, cmvBalcao: prod.custoUnit, cmvDelivery: custoNoDelivery, plat, contexto })
          : { tipo: null, preco: null };
        const sugerido = dica.preco;
        const ehMinimo = dica.tipo === 'minimo';
        const texto = valores[p.id] || '';
        const num = parseMoneyBR(texto);
        const tem = Number.isFinite(num) && num > 0;
        const abaixo = tem && sugerido != null && num < sugerido - 0.005;
        const ultimo = i === visiveis.length - 1;
        const proximo = ultimo ? null : visiveis[i + 1].id;
        return (
          <View key={p.id} style={[styles.precoLinha, i > 0 && styles.precoLinhaDivisor]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.precoNome} numberOfLines={1}>{p.nome}</Text>
              {abaixo ? (
                <Text style={[styles.precoSub, { color: colors.warningDark }]} numberOfLines={2}>
                  {ehMinimo
                    ? `Abaixo de ${formatCurrency(sugerido)} cada venda dá prejuízo`
                    : `Abaixo de ${formatCurrency(sugerido)} você ganha menos que no balcão`}
                </Text>
              ) : (
                <Text style={styles.precoSub} numberOfLines={2}>
                  {balcao > 0 ? `Balcão ${formatCurrency(balcao)}` : 'Sem preço no balcão'}
                  {sugerido != null ? (
                    <Text>{ehMinimo ? `${balcao > 0 ? ' dá prejuízo' : ''} · sem prejuízo a partir de ` : ' · ganha o mesmo com '}<Text style={styles.precoSugerido}>{formatCurrency(sugerido)}</Text></Text>
                  ) : null}
                </Text>
              )}
            </View>
            <Text style={styles.precoRS}>R$</Text>
            <TextInput
              ref={(el) => { campos.current[p.id] = el; }}
              style={[
                styles.precoInput,
                tem && { borderColor: abaixo ? colors.warningDark : colors.success, fontFamily: fontFamily.semiBold },
              ]}
              value={texto}
              onChangeText={(t) => mudar(p.id, t)}
              onFocus={() => { if (bloqueado()) campos.current[p.id]?.blur(); }}
              onBlur={() => gravar(p.id)}
              onSubmitEditing={() => { gravar(p.id); if (proximo != null) campos.current[proximo]?.focus(); }}
              returnKeyType={ultimo ? 'done' : 'next'}
              blurOnSubmit={ultimo}
              keyboardType="decimal-pad"
              placeholder="0,00"
              placeholderTextColor={colors.placeholder}
              accessibilityLabel={`Quanto você cobra de ${p.nome} no ${plat.plataforma}${sugerido != null ? (ehMinimo ? `, para não ter prejuízo: ${formatCurrency(sugerido)}` : `, para ganhar o mesmo do balcão: ${formatCurrency(sugerido)}`) : ''}`}
            />
          </View>
        );
      })}
      {!verTodos && lista.length > PRECOS_VISIVEIS && (
        <TouchableOpacity onPress={() => setVerTodos(true)} style={styles.precosVerTodos} accessibilityRole="button">
          <Text style={styles.maisAjustesText}>Ver os {lista.length} produtos</Text>
          <Icon name="chevron-down" size={14} color={colors.primary} duotone={false} />
        </TouchableOpacity>
      )}
    </View>
  );
}

// A aba "Visão geral" é o SimuladorLoteScreen (conta completa: custos do mês,
// imposto, comissão, taxa online, outras taxas, cupom, frete). O simulador
// antigo e a visão geral antiga deste arquivo (conta sem custos do mês nem
// imposto, cupom contado duas vezes e margem fixa de 30%) estavam desligados e
// foram removidos na auditoria 12/2026.
// Rodada 5: "Mais ajustes" abre sozinho quando a plataforma já tem algum
// desses valores salvos (cupom, entrega, unidades no pedido > 1, mensalidade).
function temAjustesSalvos(plat) {
  return safeNum(plat.desconto_promocao) > 0 || safeNum(plat.taxa_entrega) > 0
    || safeNum(plat.itens_por_pedido) > 1 || safeNum(plat.mensalidade) > 0
    || safeNum(plat.unidades_mes) > 0;
}

const TABS = [
  { key: 'plataformas', label: 'Plataformas', icon: 'smartphone' },
  { key: 'lote', label: 'Visão geral', icon: 'grid' },
];

// Atalhos (nomes de deliveryPlataformasPadrao, taxas de dez/2026). Uber Eats
// saiu: parou de entregar comida de restaurante no Brasil em 2022.
const KNOWN_PLATFORMS = [
  { nome: 'iFood Entrega', match: 'ifood', cor: '#EA1D2C', icon: 'smartphone' },
  { nome: 'iFood Básico — você entrega', match: 'ifood', cor: '#EA1D2C', icon: 'smartphone' },
  { nome: '99Food — entrega da 99', match: '99', cor: '#FFCC00', icon: 'package' },
  { nome: 'Rappi', match: 'rappi', cor: '#FF6B00', icon: 'zap' },
  { nome: 'Keeta', match: 'keeta', cor: '#FFC400', icon: 'package' },
  { nome: 'Site próprio / WhatsApp', match: 'whatsapp', cor: colors.primary, icon: 'shopping-bag' },
];

export default function DeliveryHubScreen({ navigation }) {
  // Tour v5 (278): setas de rolagem no web (nem todo mundo tem mouse com bolinha).
  // É esta rolagem que anda: a Visão geral (SimuladorLote embutido) vem dentro dela.
  const rolagem = useRolagemWeb();
  const [activeTab, setActiveTab] = useState('plataformas');
  const [loading, setLoading] = useState(true);
  const carregouRef = useRef(false);
  const recarregarRef = useRef(false);
  const [loadError, setLoadError] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const isLoadingRef = useRef(false);

  // Plataformas state
  const [plataformas, setPlataformas] = useState([]);
  const [editingPlat, setEditingPlat] = useState(null);
  // Rodada 5: bloco "Mais ajustes" por plataforma ({ [id]: aberto }); sem escolha, abre se já tem valor.
  const [maisAjustes, setMaisAjustes] = useState({});
  const [newPlatNome, setNewPlatNome] = useState('');
  // Tour 19 (rodada 20): o cursor sai do campo quando o teclado fecha.
  const novaPlatRef = useRef(null);
  useSoltarAoFecharTeclado(novaPlatRef);
  const [deleteModal, setDeleteModal] = useState(null);

  // Custos dos produtos (para a coluna "Mesmo lucro" da janela "Quanto cobro")
  const [produtos, setProdutos] = useState([]);
  // Sessão 28.12 (D-22b): contexto financeiro — usa MESMA fórmula do balcão (lucro + custos fixos + variáveis + impostos)
  const [contextoFin, setContextoFin] = useState({ lucroPerc: 0.15, fixoPerc: 0, variavelPerc: 0, impostoPerc: 0 });
  // Tour v5 (274): os 3 passos da Precí abertos? Sem plataforma, sempre abertos.
  const [passosAbertos, setPassosAbertos] = useState(false);
  // Planos: quem está no Grátis VÊ o Delivery com os próprios dados (abas,
  // plataformas, visão geral). Só gravar — plataforma, taxa, preço — é Pro.
  const { hasFeature } = usePlan();
  const [upgradeModal, setUpgradeModal] = useState(null);
  // Retorna true (e abre o popup) quando o plano NÃO inclui o Delivery.
  function gateDelivery() {
    if (hasFeature('delivery')) return false;
    setUpgradeModal({
      requiredPlan: 'pro',
      title: 'Delivery é um recurso Pro',
      message: 'Ver a simulação é grátis. Para salvar plataformas, taxas e preços, assine:',
      highlights: ['Módulo Delivery completo (iFood, Rappi, próprio)', 'Lista de compras, Relatórios, PDF e mais'],
    });
    return true;
  }

  // Tour v8: igual à Visão geral (SimuladorLoteScreen), lê do servidor ao
  // abrir — as duas abas comparam o mesmo preço do balcão e o mesmo custo.
  useFocusEffect(useCallback(() => { clearQueryCache(); loadData(); }, []));

  async function loadData() {
    // Pedido no meio de outra carga: roda de novo no fim (senão a plataforma
    // recém-adicionada ficava sem margem até a próxima abertura).
    if (isLoadingRef.current) { recarregarRef.current = true; return; }
    isLoadingRef.current = true;
    // Tour 10 (H30): recarga depois de adicionar/editar plataforma recalcula
    // por baixo, sem trocar a tela por "Calculando margens…" (perdia a rolagem).
    if (!carregouRef.current) setLoading(true);
    setLoadError(null);
    try {
    const db = await getDatabase();
    // Tour v6 (Frente A, item 2): sem JOIN no SQL. No web cada JOIN eram 2
    // idas em fila (principal, depois a juntada); as tabelas inteiras vão
    // todas juntas e a junção é feita aqui (juntarPorId = INNER JOIN).
    const [plats, prods, piRows, ppRows, peRows, embsAll, cfgRows, fixasRows, varsRows, fatRows, mpRows, prRows] = await Promise.all([
      db.getAllAsync('SELECT * FROM delivery_config ORDER BY id'),
      db.getAllAsync('SELECT * FROM produtos WHERE preco_venda > 0 ORDER BY nome'),
      db.getAllAsync('SELECT produto_id, materia_prima_id, quantidade_utilizada FROM produto_ingredientes'),
      db.getAllAsync('SELECT produto_id, preparo_id, quantidade_utilizada FROM produto_preparos'),
      db.getAllAsync('SELECT produto_id, embalagem_id, quantidade_utilizada FROM produto_embalagens'),
      db.getAllAsync('SELECT id, nome, preco_unitario FROM embalagens'),
      // Sessão 28.12 (D-22b): contexto financeiro — mesma fonte usada no balcão
      db.getAllAsync('SELECT * FROM configuracao'),
      db.getAllAsync('SELECT valor FROM despesas_fixas'),
      db.getAllAsync('SELECT descricao, percentual FROM despesas_variaveis'),
      db.getAllAsync('SELECT valor FROM faturamento_mensal WHERE valor > 0'),
      db.getAllAsync('SELECT id, preco_por_kg, unidade_medida FROM materias_primas'),
      db.getAllAsync('SELECT id, custo_por_kg, unidade_medida FROM preparos'),
    ]);
    const allIngs = juntarPorId(piRows, 'materia_prima_id', mpRows, { preco_por_kg: 'preco_por_kg', unidade_medida: 'unidade_medida' });
    const allPreps = juntarPorId(ppRows, 'preparo_id', prRows, { custo_por_kg: 'custo_por_kg', unidade_medida: 'unidade_medida' });
    const allEmbs = juntarPorId(peRows, 'embalagem_id', embsAll, { preco_unitario: 'preco_unitario' });

    setPlataformas(plats);

    // Sessão 28.26: usa builder unificado em deliveryAdapter (substitui ~10 linhas)
    try {
      setContextoFin(buildContextoFinanceiro({
        cfgRows, fixasRows, varsRows, fatRows,
        options: { usarLucroDelivery: true },
      }));
    } catch (e) {
      console.warn('[DeliveryHubScreen.contextoFin]', e?.message || e);
    }

    // Build product cost data
    const ingsByProd = {};
    allIngs.forEach(i => { (ingsByProd[i.produto_id] = ingsByProd[i.produto_id] || []).push(i); });
    const prepsByProd = {};
    allPreps.forEach(p => { (prepsByProd[p.produto_id] = prepsByProd[p.produto_id] || []).push(p); });
    const embsByProd = {};
    allEmbs.forEach(e => { (embsByProd[e.produto_id] = embsByProd[e.produto_id] || []).push(e); });

    // Produto sem receita (do cardápio, ainda sem ingrediente) fica fora: custo 0 inventaria o preço do delivery.
    const prodData = prods.filter(p => (ingsByProd[p.id] || []).length || (prepsByProd[p.id] || []).length || (embsByProd[p.id] || []).length).map(p => {
      const ings = ingsByProd[p.id] || [];
      const preps = prepsByProd[p.id] || [];
      const embs = embsByProd[p.id] || [];
      const custoIng = ings.reduce((a, ing) => a + calcCustoIngrediente(ing.preco_por_kg || 0, ing.quantidade_utilizada, ing.unidade_medida, ing.unidade_medida || 'g'), 0);
      const custoPr = preps.reduce((a, pp) => a + calcCustoPreparo(pp.custo_por_kg || 0, pp.quantidade_utilizada, pp.unidade_medida || 'g'), 0);
      const custoEmb = embs.reduce((a, pe) => a + (pe.quantidade_utilizada || 0) * (pe.preco_unitario || 0), 0);
      const custoUnit = (custoIng + custoPr + custoEmb) / getDivisorRendimento(p);
      // Custo no delivery = ingredientes + embalagem de delivery do produto
      // (produtos.embalagem_delivery_id × quantidade). Sem embalagem → igual ao custoUnit.
      const embDelivery = embalagemDeliveryDoProduto(p, embsAll || []);
      const custoDeliveryUnit = custoDelivery({ cmv: custoUnit, embalagemDeliveryPreco: embDelivery.preco, embalagemDeliveryQtd: embDelivery.qtd });
      return { ...p, custoUnit, custoDelivery: custoDeliveryUnit, embDeliveryCusto: embDelivery.custo };
    });
    setProdutos(prodData);
    carregouRef.current = true;
    } catch (e) {
      console.error('[DeliveryHubScreen.loadData]', e);
      setLoadError('Não foi possível carregar dados do delivery. Toque para tentar novamente.');
    } finally {
      setLoading(false);
      isLoadingRef.current = false;
      if (recarregarRef.current) { recarregarRef.current = false; loadData(); }
    }
  }

  // ── Plataformas functions ──
  async function togglePlataforma(plat) {
    if (gateDelivery()) return;
    try {
      const db = await getDatabase();
      const newAtivo = plat.ativo ? 0 : 1;
      await db.runAsync('UPDATE delivery_config SET ativo = ? WHERE id = ?', [newAtivo, plat.id]);
      setPlataformas(prev => prev.map(p => p.id === plat.id ? { ...p, ativo: newAtivo } : p));
      // Sessão 28.50: quando ATIVAR uma plataforma, abrir expandida automaticamente
      // pra user já ver os campos de taxa/comissão sem precisar clicar de novo.
      if (newAtivo) setEditingPlat(plat.id);
    } catch (e) {
      console.error('[DeliveryHubScreen.togglePlataforma]', e);
      setSaveError(mensagemErroSalvar(e, 'Não foi possível ativar/desativar essa plataforma.'));
      setTimeout(() => setSaveError(null), 4000);
    }
  }

  // Recebe o TEXTO guardado pelo campo (CampoTaxaPlataforma) — não o evento:
  // no Android o onBlur não traz `nativeEvent.text`. Devolve true se gravou
  // (ou se não mudou nada); false → o campo volta a mostrar o valor salvo.
  async function savePlatField(platId, field, texto) {
    // Validação de field name (defesa contra SQL injection no UPDATE dinâmico)
    if (!PLAT_NUMERIC_FIELDS.includes(field)) {
      console.error('[DeliveryHubScreen.savePlatField] campo não permitido:', field);
      return false;
    }
    const lido = lerTaxaDigitada(field, texto);
    if (!lido.ok) {
      setSaveError(lido.erro);
      setTimeout(() => setSaveError(null), 4000);
      return false;
    }
    const atual = plataformas.find(p => p.id === platId);
    if (atual) {
      const salvoVazio = atual[field] === null || atual[field] === undefined || atual[field] === '';
      if (lido.valor === null ? salvoVazio : (!salvoVazio && Math.abs(safeNum(atual[field]) - lido.valor) < 1e-9)) return true;
    }
    if (gateDelivery()) return false;
    try {
      const db = await getDatabase();
      await db.runAsync(`UPDATE delivery_config SET ${field} = ? WHERE id = ?`, [lido.valor, platId]);
      setPlataformas(prev => prev.map(p => p.id === platId ? { ...p, [field]: lido.valor } : p));
      return true;
    } catch (e) {
      console.error('[DeliveryHubScreen.savePlatField]', field, e);
      setSaveError(mensagemErroSalvar(e, 'Não foi possível salvar essa alteração. Tente novamente.'));
      setTimeout(() => setSaveError(null), 4000);
      return false;
    }
  }

  // Rodada 5 (H35): o atalho (iFood, Rappi...) já adiciona com um toque.
  async function addPlataforma(nomeAtalho) {
    const nome = (typeof nomeAtalho === 'string' ? nomeAtalho : newPlatNome).trim();
    if (!nome) return;
    if (gateDelivery()) return;
    // Plataforma conhecida (iFood, Rappi...) já entra com a comissão e a taxa de
    // pagamento online padrão — antes gravava 0% e 0 mesmo pelo atalho "iFood".
    // Desconhecida (ou Keeta): comissão em branco — a pessoa digita a do contrato.
    // Site Próprio / WhatsApp: pagamento = taxa da maquininha do Financeiro.
    const t = taxasPadraoDaPlataforma(nome, { maquininhaPerc: contextoFin?.maquininhaPerc });
    try {
      const db = await getDatabase();
      const res = await db.runAsync(
        'INSERT INTO delivery_config (plataforma, taxa_plataforma, taxa_entrega, comissao_app, desconto_promocao, ativo) VALUES (?,?,?,?,?,?)',
        [nome, t.taxa_plataforma, t.taxa_entrega, t.comissao_app, t.desconto_promocao, 1]
      );
      setNewPlatNome('');
      // Tour 10 (H30): a plataforma nova aparece na hora (e abre para digitar
      // a comissão, se faltar); as margens recalculam em segundo plano.
      const novoId = res?.lastInsertRowId;
      if (novoId != null) {
        setPlataformas((prev) => (prev.some((p) => p.id === novoId) ? prev : [...prev, {
          id: novoId, plataforma: nome, taxa_plataforma: t.taxa_plataforma, taxa_entrega: t.taxa_entrega,
          comissao_app: t.comissao_app, desconto_promocao: t.desconto_promocao, ativo: 1,
        }]));
        if (!plataformaPadraoPorNome(nome) || comissaoPendente(t)) setEditingPlat(novoId);
        loadData();
      } else {
        await loadData();
        if (!plataformaPadraoPorNome(nome) || comissaoPendente(t)) {
          const rows = await db.getAllAsync('SELECT id FROM delivery_config WHERE plataforma = ?', [nome]);
          if (rows?.[0]?.id != null) setEditingPlat(rows[0].id);
        }
      }
    } catch (e) {
      console.error('[DeliveryHubScreen.addPlataforma]', e);
      setSaveError(mensagemErroSalvar(e, 'Não foi possível adicionar a plataforma.'));
      setTimeout(() => setSaveError(null), 4000);
    }
  }

  async function deletePlataforma(id) {
    try {
      const db = await getDatabase();
      await db.runAsync('DELETE FROM delivery_config WHERE id = ?', [id]);
      setDeleteModal(null);
      loadData();
    } catch (e) {
      console.error('[DeliveryHubScreen.deletePlataforma]', e);
      setSaveError('Não foi possível remover a plataforma.');
      setTimeout(() => setSaveError(null), 4000);
    }
  }

  function getPlatColor(nome) {
    const found = KNOWN_PLATFORMS.find(p => nome.toLowerCase().includes(p.match));
    return found?.cor || colors.primary;
  }

  // ── Render ──
  if (loading) {
    return (
      <View style={styles.container}>
        <Loader message="Calculando margens de delivery..." />
      </View>
    );
  }

  const ativas = plataformas.filter(p => p.ativo);

  return (
    <View style={styles.container}>
      {/* Sessão 25: pageShell centraliza TODO conteúdo no web (alinhado com
          Home/Simulador/Financeiro). Sem isso o conteúdo ficava colado à
          esquerda e destoava do resto do app. */}
      <View style={styles.pageShell}>
      {/* Rodada 5 (H34): sem o cabeçalho "Delivery" repetido (a barra já mostra). */}
      {/* Sessão 25: heroInfoCard removido — redundante com o subtítulo do
          pageHeader e o infoCard contextual de cada tab abaixo. */}
      <ProPreviewBanner feature="delivery" tela="Delivery" acao="salvar plataformas, taxas e preços" />

      {/* Tabs */}
      <View style={styles.tabsRow}>
        {TABS.map(tab => {
          const isActive = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tab, isActive && styles.tabActive]}
              onPress={() => setActiveTab(tab.key)}
              activeOpacity={0.7}
            >
              <Icon name={tab.icon} size={14} color={isActive ? colors.primary : colors.textSecondary} />
              <Text style={[styles.tabText, isActive && styles.tabTextActive]}>{tab.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Antes saveError/loadError eram guardados e nunca mostrados — a pessoa
          não sabia que a taxa não tinha sido salva. */}
      {(saveError || loadError) && (
        <TouchableOpacity
          disabled={!loadError || !!saveError}
          onPress={loadData}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: spacing.md, marginTop: spacing.sm, padding: spacing.sm, borderRadius: borderRadius.md, backgroundColor: colors.error + '14' }}
        >
          <Icon name="alert-triangle" size={14} color={colors.error} />
          <Text style={{ flex: 1, fontSize: fonts.small, color: colors.error, fontFamily: fontFamily.medium }}>{saveError || loadError}</Text>
        </TouchableOpacity>
      )}

      {/* Sessão 25: pageShell já cuida da centralização — ScrollView agora
          só preocupa com padding/paddingBottom interno. */}
      {/* Campos de taxa no app instalado: o teclado não cobre o campo e o 1º
          toque num botão com o teclado aberto já aciona o botão. */}
      <TelaComTeclado>
      <ScrollView ref={rolagem.ref} style={{ flex: 1 }} contentContainerStyle={styles.content} keyboardShouldPersistTaps={TOQUES_COM_TECLADO} {...rolagem.props()}>

        {activeTab === 'plataformas' && (
          <>
            {/* Tour v5 (274): "a parte mais difícil do app" — a Precí ensina em
                3 passos (a caixa cinza com "i" saiu). Sem plataforma os passos
                ficam abertos; depois, uma fala curta e "Ver os 3 passos". */}
            {(plataformas.length === 0 || passosAbertos) ? (
              <PreciDica
                reacao="ensina"
                titulo="O delivery em 3 passos"
                texto={PASSOS_DELIVERY}
                botao={plataformas.length > 0 ? { texto: 'Entendi', onPress: () => setPassosAbertos(false) } : undefined}
                style={styles.preciDica}
              />
            ) : (
              <PreciDica
                reacao="delivery"
                texto="Toque no app aqui embaixo para ver as taxas e pôr quanto você cobra lá, que eu comparo"
                botao={{ texto: 'Ver os 3 passos', onPress: () => setPassosAbertos(true) }}
                style={styles.preciDica}
              />
            )}

            {/* Active count */}
            <Text style={styles.countText}>{ativas.length} plataforma{ativas.length !== 1 ? 's' : ''} ativa{ativas.length !== 1 ? 's' : ''}</Text>

            {/* Plataformas list */}
            {plataformas.map(plat => {
              const isExpanded = editingPlat === plat.id;
              const cor = getPlatColor(plat.plataforma);
              return (
                <View key={plat.id} style={styles.platCard}>
                  <TouchableOpacity
                    style={styles.platHeader}
                    onPress={() => setEditingPlat(isExpanded ? null : plat.id)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.platDot, { backgroundColor: cor }]} />
                    <Text style={styles.platName}>{plat.plataforma}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Switch
                        value={!!plat.ativo}
                        onValueChange={() => togglePlataforma(plat)}
                        trackColor={{ false: colors.border, true: colors.success + '50' }}
                        thumbColor={plat.ativo ? colors.success : colors.disabled}
                        accessibilityRole="switch"
                        accessibilityLabel={`${plat.ativo ? 'Desativar' : 'Ativar'} plataforma ${plat.plataforma}`}
                        accessibilityState={{ checked: !!plat.ativo }}
                      />
                      <Text style={[styles.platStatus, { color: plat.ativo ? colors.success : colors.disabled }]}>
                        {plat.ativo ? 'Ativa' : 'Inativa'}
                      </Text>
                      <Icon name={isExpanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textSecondary} />
                    </View>
                  </TouchableOpacity>

                  {isExpanded && (
                    <View style={styles.platBody}>
                      {/* Auditoria 12/2026: aviso da plataforma e comissão obrigatória. */}
                      {avisoDaPlataforma(plat.plataforma) && (
                        <Text style={styles.platAviso}>{avisoDaPlataforma(plat.plataforma)}</Text>
                      )}
                      {comissaoPendente(plat) && (
                        // Tour 6 (H39): pendência, não erro: aviso em amarelo-escuro, sem vermelho.
                        <Text style={[styles.platAviso, { color: colors.warningDark }]}>
                          Digite a comissão do seu contrato. Sem ela o app não calcula o preço aqui.
                        </Text>
                      )}
                      {/* Rodada 5: só comissão e pagamento online à vista, lado a lado; o resto
                          fica em "Mais ajustes" (fechado, abre sozinho se já tem valor salvo). */}
                      <View style={styles.platTaxasRow}>
                        <View style={styles.platTaxaCol}>
                          <Text style={[styles.platTaxaLabel, comissaoPendente(plat) && { color: colors.warningDark }]}>Comissão do app (%)</Text>
                          <CampoTaxaPlataforma valor={plat.taxa_plataforma} campo="taxa_plataforma" placeholder={comissaoPendente(plat) ? 'Digite' : '0'} erro={comissaoPendente(plat)} onSalvar={(t) => savePlatField(plat.id, 'taxa_plataforma', t)} />
                        </View>
                        <View style={styles.platTaxaCol}>
                          {/* Audit: mesmos campos/colunas da tela Plataformas (antes este editor
                              gravava "Comissão" em comissao_app e "Cupom" em embalagem_extra —
                              semântica oposta à do motor de preço). No WhatsApp/site é a taxa
                              da maquininha, Pix ou link. */}
                          <Text style={styles.platTaxaLabel}>Pagamento online (%)</Text>
                          <CampoTaxaPlataforma valor={plat.comissao_app} campo="comissao_app" onSalvar={(t) => savePlatField(plat.id, 'comissao_app', t)} />
                        </View>
                      </View>
                      {(() => {
                        const aberto = maisAjustes[plat.id] ?? temAjustesSalvos(plat);
                        return (
                          <>
                            <TouchableOpacity
                              style={styles.maisAjustesBtn}
                              onPress={() => setMaisAjustes((m) => ({ ...m, [plat.id]: !aberto }))}
                              activeOpacity={0.7}
                              accessibilityRole="button"
                              accessibilityLabel={`Mais ajustes de ${plat.plataforma}: cupom, entrega e mensalidade`}
                              accessibilityState={{ expanded: aberto }}
                            >
                              <Text style={styles.maisAjustesText}>Mais ajustes (cupom, entrega, mensalidade)</Text>
                              <Icon name={aberto ? 'chevron-up' : 'chevron-down'} size={14} color={colors.primary} duotone={false} />
                            </TouchableOpacity>
                            {aberto && (
                      <View style={styles.platFieldsRow}>
                        <View style={styles.platField}>
                          <Text style={styles.platFieldLabel}>Entrega que você banca, por pedido (R$)</Text>
                          <View style={styles.platFieldInput}>
                          <CampoTaxaPlataforma valor={plat.taxa_entrega} campo="taxa_entrega" onSalvar={(t) => savePlatField(plat.id, 'taxa_entrega', t)} /></View>
                        </View>
                        <View style={styles.platField}>
                          <Text style={styles.platFieldLabel}>Cupom que você banca, por pedido (R$)</Text>
                          <View style={styles.platFieldInput}>
                          <CampoTaxaPlataforma valor={plat.desconto_promocao} campo="desconto_promocao" onSalvar={(t) => savePlatField(plat.id, 'desconto_promocao', t)} /></View>
                        </View>
                        <View style={styles.platField}>
                          <Text style={styles.platFieldLabel}>Unidades num pedido (marmita 1, docinhos uns 10)</Text>
                          <View style={styles.platFieldInput}>
                          <CampoTaxaPlataforma valor={plat.itens_por_pedido} campo="itens_por_pedido" placeholder="1" onSalvar={(t) => savePlatField(plat.id, 'itens_por_pedido', t)} /></View>
                        </View>
                        <View style={styles.platField}>
                          <Text style={styles.platFieldLabel}>Mensalidade (R$ por mês)</Text>
                          <View style={styles.platFieldInput}>
                          <CampoTaxaPlataforma valor={plat.mensalidade} campo="mensalidade" onSalvar={(t) => savePlatField(plat.id, 'mensalidade', t)} /></View>
                        </View>
                        <View style={styles.platField}>
                          <Text style={styles.platFieldLabel}>Unidades vendidas por mês nela</Text>
                          <View style={styles.platFieldInput}>
                          <CampoTaxaPlataforma valor={plat.unidades_mes} campo="unidades_mes" placeholder="—" onSalvar={(t) => savePlatField(plat.id, 'unidades_mes', t)} /></View>
                        </View>
                        {(() => {
                          const porUn = custosPorUnidadeDaPlataforma(plat);
                          if (porUn.mensalidadeSemUnidades) {
                            return <Text style={[styles.platAjuda, { color: colors.error }]}>Ponha as unidades por mês: sem elas a mensalidade fica fora da conta.</Text>;
                          }
                          if (porUn.mensalidadeR > 0) {
                            return <Text style={styles.platAjuda}>Cada unidade carrega {formatCurrency(porUn.mensalidadeR)} de mensalidade.</Text>;
                          }
                          return null;
                        })()}
                      </View>
                            )}
                          </>
                        );
                      })()}
                      {/* Tour v5 (276): os preços ficam aqui mesmo, numa lista curta
                          (antes: um botão que abria uma janela). */}
                      <PrecosNaPlataforma
                        plat={plat}
                        produtosComCusto={produtos}
                        contexto={contextoFin}
                        bloqueado={gateDelivery}
                        onErro={(msg) => { setSaveError(msg); setTimeout(() => setSaveError(null), 6000); }}
                      />
                      <TouchableOpacity
                        style={styles.deleteBtn}
                        onPress={() => setDeleteModal(plat)}
                      >
                        <Icon name="trash-2" size={14} color={colors.error} />
                        <Text style={styles.deleteBtnText}>Excluir plataforma</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })}

            {/* Add platform */}
            <View style={styles.addPlatCard}>
              <Text style={styles.addPlatTitle}>Adicionar plataforma</Text>
              <View style={styles.addPlatRow}>
                <TextInput
                  ref={novaPlatRef}
                  style={[styles.platInput, { flex: 1 }]}
                  value={newPlatNome}
                  onChangeText={setNewPlatNome}
                  placeholder="Ex: iFood, Rappi..."
                  placeholderTextColor={colors.placeholder}
                />
                <TouchableOpacity style={styles.addBtn} onPress={addPlataforma}>
                  <Icon name="plus" size={18} color="#fff" />
                </TouchableOpacity>
              </View>
              {/* Quick add suggestions */}
              {/* Tour 10 (L06): as sugestões sumiam com 3+ plataformas (parecia
                  bug ao reabrir). Mostra sempre as que ainda faltam. */}
              {KNOWN_PLATFORMS.some(kp => !plataformas.some(p => p.plataforma.toLowerCase() === kp.nome.toLowerCase())) && (
                <View style={styles.suggestRow}>
                  {KNOWN_PLATFORMS.filter(kp => !plataformas.some(p => p.plataforma.toLowerCase() === kp.nome.toLowerCase())).map(kp => (
                    <TouchableOpacity
                      key={kp.nome}
                      style={styles.suggestChip}
                      onPress={() => addPlataforma(kp.nome)}
                    >
                      <View style={[styles.suggestDot, { backgroundColor: kp.cor }]} />
                      <Text style={styles.suggestText}>{kp.nome}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          </>
        )}

        {/* D-24: simulador em lote inline (sem trocar de tela) */}
        {activeTab === 'lote' && (
          <SimuladorLoteScreen embutido aoConfigurarPlataformas={() => setActiveTab('plataformas')} />
        )}
      </ScrollView>
      </TelaComTeclado>
      <BotoesRolagem rolagem={rolagem} />
      </View>{/* /pageShell */}

      {/* Delete modal */}
      {/* Tour v5: antes passava onClose/itemName (props que o modal não tem):
          "Cancelar" não fechava e o nome não aparecia. */}
      <ConfirmDeleteModal
        visible={!!deleteModal}
        titulo="Excluir plataforma?"
        nome={deleteModal?.plataforma || ''}
        mensagem={deleteModal ? `Saem também as taxas e os preços que você pôs no ${deleteModal.plataforma}` : null}
        confirmLabel="Excluir"
        onCancel={() => setDeleteModal(null)}
        onConfirm={() => deleteModal && deletePlataforma(deleteModal.id)}
      />

      <UpgradeModal
        visible={!!upgradeModal}
        onClose={() => setUpgradeModal(null)}
        requiredPlan={upgradeModal?.requiredPlan}
        title={upgradeModal?.title}
        message={upgradeModal?.message}
        highlights={upgradeModal?.highlights || []}
      />
    </View>
  );
}
