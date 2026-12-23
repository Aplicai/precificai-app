/**
 * SimuladorLoteScreen — APP-28
 *
 * Simulador em lote: tabela com todos os produtos × todas as plataformas
 * ativas. Permite ver de uma vez o preço sugerido em cada plataforma e
 * comparar com o preço atual.
 *
 * Substitui o fluxo "buscar produto por produto" do SimuladorScreen
 * tradicional. Citação da testadora:
 *   "O simulador de preços no iFood eu tenho que buscar o produto.
 *    Eu tenho que buscar um produto por produto."
 */
import React, { useCallback, useMemo, useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, ActivityIndicator, Modal, Platform } from 'react-native';
import { aoVoltarAoApp } from '../utils/aoVoltarAoApp';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { SimulacaoProdutoContent } from './SimulacaoProdutoScreen';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import Icon from '../components/Icon';
import { getDatabase } from '../database/database';
import { colors, spacing, fonts, fontFamily, borderRadius, layout } from '../utils/theme';
import {
  formatCurrency, calcCustoIngrediente, calcCustoPreparo,
  getDivisorRendimento, safeNum, formatPercentBR,
} from '../utils/calculations';
import { calcPrecoMinimoDelivery, calcPrecoMesmoLucroReais, calcLucroLiquidoBalcao, situacaoDoMeuPrecoDelivery, fraseDaPlataformaSemMesmoLucro } from '../utils/deliveryPricing';
import { calcularPrecoBalcao } from '../utils/precificacao';
import { comissaoPendente } from '../utils/deliveryPlataformasPadrao';
import { buildContextoFinanceiro, custoDelivery, embalagemDeliveryDoProduto, embalagemDeliveryDoCombo } from '../utils/deliveryAdapter';
import { calcCustoComboDosItens } from '../utils/comboPricing';
import { juntarPorId } from '../utils/juntarLinhas';
import ComoCalculadoModal from '../components/ComoCalculadoModal';
import usePersistedState from '../hooks/usePersistedState';
import usePlan from '../hooks/usePlan';
import UpgradeModal from '../components/UpgradeModal';
import PreciDica from '../components/preci/PreciDica';
import EmptyState from '../components/EmptyState';
import TecladoNoModal from '../components/TecladoNoModal';
import BotoesRolagem, { useRolagemWeb } from '../components/web/BotoesRolagem';
import { verboDoAparelho } from '../utils/verboToque';

// Tour v5 (280): a Precí ensinando a Visão geral (antes: "?" + legenda cinza).
export const VISAO_GERAL_FALA = 'Aqui você vê quanto cobrar em cada app para ganhar o mesmo que no balcão';
export const VISAO_GERAL_DETALHES = [
  'Já conto comissão, pagamento online, imposto, contas do mês e embalagem de entrega',
  'Toque no produto para pôr quanto você cobra lá e ver a conta inteira',
];

// Tour desktop final (067–068): a coluna "MÍNIMO" é o preço que paga todos
// os custos com lucro ZERO (calcPrecoMinimoDelivery). Antes mostrava o preço
// da meta de lucro do Financeiro e saía maior que o "Mesmo lucro". É só o
// piso: sem cor de destaque.

// Plataforma de EXEMPLO pra quem está no Grátis e ainda não cadastrou nenhuma:
// a Visão geral mostra o que a pessoa teria (preços sugeridos por produto) em
// vez de um vazio "cadastre uma plataforma" — que ela não pode salvar sem o Pro.
// iFood Plano Entrega (23% + 3,2% online), o mesmo padrão de
// deliveryPlataformasPadrao (taxas de referência de dez/2026).
const PLATAFORMA_EXEMPLO = Object.freeze({
  id: 'exemplo-ifood', plataforma: 'iFood Entrega', exemplo: true,
  taxa_plataforma: 23, taxa_entrega: 0, comissao_app: 3.2, desconto_promocao: 0, outros_perc: 0, ativo: 1,
});

// Rodada 5 (H38): `embutido` = dentro da aba Visão geral do Delivery, que já
// tem margem e título; aqui não repete nenhum dos dois.
export default function SimuladorLoteScreen({ embutido = false, aoConfigurarPlataformas = null } = {}) {
  const navigation = useNavigation();
  // Tour v5 (278): setas de rolagem no web. Embutido no Delivery quem rola é a
  // tela de fora (DeliveryHub já tem as setas), então aqui só na tela própria.
  const rolagem = useRolagemWeb();
  // Planos: a tabela inteira aparece pra quem está no Grátis (com os próprios
  // produtos). Só a ação — editar/salvar o preço por plataforma — é Pro.
  const { hasFeature } = usePlan();
  const temDelivery = hasFeature('delivery');
  const [upgradeModal, setUpgradeModal] = useState(null);
  function abrirSimulacao(produtoId, plataformaId) {
    // Tour 7 (H38): combo não tem simulação por produto — o preço dele se
    // ajusta na tela Combos.
    if (String(produtoId).startsWith('combo-')) {
      navigation.navigate('CombosScreen');
      return;
    }
    if (!temDelivery) {
      setUpgradeModal({
        requiredPlan: 'pro',
        title: 'Delivery é um recurso Pro',
        message: 'Ver os preços sugeridos é grátis. Para simular e salvar o seu preço por plataforma, assine:',
        highlights: ['Módulo Delivery completo (iFood, Rappi, próprio)', 'Lista de compras, Relatórios, PDF e mais'],
      });
      return;
    }
    setPopupSimulacao({ produtoId, plataformaId });
  }
  const { isMobile } = useResponsiveLayout();
  const [loading, setLoading] = useState(true);
  const [produtos, setProdutos] = useState([]);
  const [plataformasDb, setPlataformas] = useState([]);
  // Grátis sem plataforma cadastrada → a tabela usa o iFood de exemplo. Derivado
  // no render (não no carregar) pra reagir quando o plano termina de carregar.
  const plataformas = useMemo(
    () => (plataformasDb.length > 0 || temDelivery) ? plataformasDb : [PLATAFORMA_EXEMPLO],
    [plataformasDb, temDelivery]
  );
  const [contexto, setContexto] = useState({ lucroPerc: 0.15, fixoPerc: 0, impostoPerc: 0, variavelPerc: 0 });
  const [modalCalculo, setModalCalculo] = useState(null);
  // Sessão 28.21: simulação agora abre como POPUP (não nova tela)
  const [popupSimulacao, setPopupSimulacao] = useState(null); // { produtoId, plataformaId }
  // Sessão 28.23: preços cadastrados pelo user em produto_preco_delivery
  const [precosCadastrados, setPrecosCadastrados] = useState({}); // { `prodId-platId`: preco }
  // Audit 09/09 / Tour v5: "Ver detalhes" da Precí, fechado por padrão, persistido.
  const [legendaAberta, setLegendaAberta] = usePersistedState('delivery.legendaAberta', false);

  // Tour v7 desktop (045/047): a tela inteira voltava para "Carregando
  // produtos…" com o popup "Preço no delivery" aberto — o popup sumia e
  // reaparecia (e o X parecia "reabrir"). Causa: toda recarga (foco, voltar à
  // aba do navegador, que no web dispara `visibilitychange`) trocava a tabela
  // pelo carregando, desmontando o Modal; e foco disparava 2 cargas
  // (useFocusEffect + listener 'focus'). Agora: o carregando só na 1ª carga;
  // as outras recalculam por baixo (tabela e popup continuam), uma de cada vez.
  const carregouRef = useRef(false);
  const carregandoRef = useRef(false);
  const deNovoRef = useRef(false);
  const carregarRef = useRef(null);

  useFocusEffect(useCallback(() => { carregarRef.current?.(); }, []));

  // Sessão 28.30: editar produto em OUTRA aba do navegador e voltar precisa
  // recarregar (useFocusEffect não dispara) → visibilitychange. App instalado:
  // o mesmo quando o app volta ao primeiro plano. Só com a tela em foco.
  useEffect(() => {
    const recarregarSeEmFoco = () => {
      try { if (navigation.isFocused && !navigation.isFocused()) return; } catch {}
      carregarRef.current?.();
    };
    let onVis;
    if (typeof document !== 'undefined' && document.addEventListener) {
      onVis = () => { if (!document.hidden) recarregarSeEmFoco(); };
      document.addEventListener('visibilitychange', onVis);
    }
    const pararAoVoltar = aoVoltarAoApp(recarregarSeEmFoco);
    return () => {
      pararAoVoltar();
      if (onVis && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVis);
      }
    };
  }, [navigation]);

  async function carregar() {
    // Pedido no meio de outra carga: roda mais uma vez no fim (pega a edição
    // mais nova sem empilhar cargas em paralelo).
    if (carregandoRef.current) { deNovoRef.current = true; return; }
    carregandoRef.current = true;
    // Sessão 28.30: limpa cache antes de carregar — garante que UPDATE em
    // outra tela seja visto na hora.
    try {
      const { clearQueryCache } = await import('../database/supabaseDb');
      clearQueryCache?.();
    } catch {}
    if (!carregouRef.current) setLoading(true);
    try {
      const db = await getDatabase();
      // Tour v7 (045: 4–5 s para abrir): tudo numa leva só e sem JOIN no SQL
      // (no web cada JOIN eram 2 idas em fila; antes ainda havia uma 2ª leva
      // para os combos). A junção é feita aqui (juntarPorId = INNER JOIN).
      // Consultas de combos tolerantes a erro: um combo com problema não pode
      // esconder a lista de produtos.
      const [
        prods, piRows, ppRows, peRows, plats, cfgRows, fixasRows, varsRows, fatRows, ppdRows, embsCatalogo,
        combosList, comboItens, materiasList, preparosList, adicionaisList,
      ] = await Promise.all([
        db.getAllAsync('SELECT * FROM produtos ORDER BY nome'),
        db.getAllAsync('SELECT produto_id, materia_prima_id, quantidade_utilizada FROM produto_ingredientes'),
        db.getAllAsync('SELECT produto_id, preparo_id, quantidade_utilizada FROM produto_preparos'),
        db.getAllAsync('SELECT produto_id, embalagem_id, quantidade_utilizada FROM produto_embalagens'),
        db.getAllAsync('SELECT * FROM delivery_config WHERE ativo = 1 ORDER BY id'),
        db.getAllAsync('SELECT * FROM configuracao'),
        db.getAllAsync('SELECT valor FROM despesas_fixas'),
        db.getAllAsync('SELECT descricao, percentual FROM despesas_variaveis'),
        db.getAllAsync('SELECT valor FROM faturamento_mensal WHERE valor > 0'),
        // Sessão 28.23: carrega preços DELIVERY que o user cadastrou (produto_preco_delivery)
        db.getAllAsync('SELECT produto_id, plataforma_id, preco_venda FROM produto_preco_delivery').catch(() => []),
        // Catálogo de embalagens: custo das embalagens da receita e a de
        // delivery do produto (produtos.embalagem_delivery_id).
        db.getAllAsync('SELECT id, nome, preco_unitario FROM embalagens').catch(() => []),
        // Tour 7 (H38/H47): combos também entram na Visão geral.
        db.getAllAsync('SELECT * FROM delivery_combos ORDER BY nome').catch(() => []),
        db.getAllAsync('SELECT * FROM delivery_combo_itens').catch(() => []),
        db.getAllAsync('SELECT id, nome, preco_por_kg, unidade_medida FROM materias_primas').catch(() => []),
        db.getAllAsync('SELECT id, nome, custo_por_kg, unidade_medida FROM preparos').catch(() => []),
        db.getAllAsync('SELECT * FROM delivery_adicionais').catch(() => []),
      ]);
      const allIngs = juntarPorId(piRows, 'materia_prima_id', materiasList, { preco_por_kg: 'preco_por_kg', unidade_medida: 'unidade_medida' });
      const allPreps = juntarPorId(ppRows, 'preparo_id', preparosList, { custo_por_kg: 'custo_por_kg', unidade_medida: 'unidade_medida' });
      const allEmbs = juntarPorId(peRows, 'embalagem_id', embsCatalogo, { preco_unitario: 'preco_unitario' });
      const embsById = {};
      (embsCatalogo || []).forEach(e => { embsById[e.id] = e; });
      // Mapa { `produtoId-platformaId`: preco }
      const ppdMap = {};
      (ppdRows || []).forEach(r => { ppdMap[`${r.produto_id}-${r.plataforma_id}`] = safeNum(r.preco_venda); });

      // Sessão 28.25: usa builder unificado do contexto (deliveryAdapter)
      // — antes, cada tela replicava esse cálculo. Agora é canonical em 1 lugar.
      const ctx = buildContextoFinanceiro({
        cfgRows, fixasRows, varsRows, fatRows,
        options: { usarLucroDelivery: true },
      });
      setContexto(ctx);

      // Maps de custo por produto
      const ingsByProd = {}; (allIngs || []).forEach(i => (ingsByProd[i.produto_id] = ingsByProd[i.produto_id] || []).push(i));
      const prepsByProd = {}; (allPreps || []).forEach(p => (prepsByProd[p.produto_id] = prepsByProd[p.produto_id] || []).push(p));
      const embsByProd = {}; (allEmbs || []).forEach(e => (embsByProd[e.produto_id] = embsByProd[e.produto_id] || []).push(e));

      const linhas = (prods || []).map(p => {
        const ings = ingsByProd[p.id] || [];
        const custoIng = ings.reduce((a, i) => a + calcCustoIngrediente(i.preco_por_kg, i.quantidade_utilizada, i.unidade_medida, i.unidade_medida), 0);
        const preps = prepsByProd[p.id] || [];
        const custoPr = preps.reduce((a, pp) => a + calcCustoPreparo(pp.custo_por_kg, pp.quantidade_utilizada, pp.unidade_medida || 'g'), 0);
        const embs = embsByProd[p.id] || [];
        const custoEmb = embs.reduce((a, e) => a + safeNum(e.preco_unitario) * safeNum(e.quantidade_utilizada), 0);
        const cmv = (custoIng + custoPr + custoEmb) / getDivisorRendimento(p);
        // Custo no delivery = ingredientes + embalagem de delivery do produto
        // (design embalagem-delivery-no-produto). Sem embalagem → igual ao cmv.
        const embDelivery = embalagemDeliveryDoProduto(p, embsById);
        const cmvDelivery = custoDelivery({ cmv, embalagemDeliveryPreco: embDelivery.preco, embalagemDeliveryQtd: embDelivery.qtd });
        return {
          id: p.id,
          nome: p.nome,
          cmv,
          cmvDelivery,
          embDeliveryCusto: embDelivery.custo,
          precoVendaBalcao: safeNum(p.preco_venda),
        };
      });

      const custoProdutoPorId = {};
      const embDeliveryPorProduto = {};
      linhas.forEach((l) => { custoProdutoPorId[l.id] = l.cmv; embDeliveryPorProduto[l.id] = l.embDeliveryCusto; });
      const itensPorCombo = {};
      (Array.isArray(comboItens) ? comboItens : []).forEach((i) => { (itensPorCombo[i.combo_id] = itensPorCombo[i.combo_id] || []).push(i); });
      const linhasCombo = (Array.isArray(combosList) ? combosList : []).map((combo) => {
        const itens = itensPorCombo[combo.id] || [];
        const cmv = calcCustoComboDosItens({
          itens, custoProdutoPorId,
          materias: materiasList, preparos: preparosList, embalagens: embsCatalogo, adicionais: adicionaisList,
        });
        const embCombo = embalagemDeliveryDoCombo({
          combo, itens, embalagens: embsCatalogo || [],
          custoEmbDeliveryDoProduto: (id) => embDeliveryPorProduto[id],
        });
        return {
          id: `combo-${combo.id}`,
          nome: combo.nome,
          cmv,
          cmvDelivery: cmv + safeNum(embCombo.custo),
          embDeliveryCusto: safeNum(embCombo.custo),
          precoVendaBalcao: safeNum(combo.preco_venda),
          tipo: 'combo',
        };
      });

      setProdutos([...linhas, ...linhasCombo]);
      setPlataformas(plats || []);
      setPrecosCadastrados(ppdMap);
      carregouRef.current = true;
    } catch (e) {
      console.error('[SimuladorLote.carregar]', e);
    } finally {
      setLoading(false);
      carregandoRef.current = false;
      if (deNovoRef.current) { deNovoRef.current = false; carregar(); }
    }
  }
  carregarRef.current = carregar;

  // Sessão 28.16/28.25: 3 valores por plataforma
  // - "MEU PREÇO" (preço atual cadastrado em produto_preco_delivery)
  // - "MARGEM IGUAL" (preço delivery que entrega o MESMO LUCRO LÍQUIDO % do balcão)
  // - "SUGERIDO" (preço pra atingir o lucroPerc do financeiro)
  //
  // SESSÃO 28.34 BUG FIX — "MESMO LUCRO" agora casa o R$ de lucro (não a margem %).
  // Histórico: 28.25 já tinha tirado o bug de "dobrar custos" (margem bruta como
  // lucroPerc), passando a usar o lucro líquido % real. Mas ainda assim só PRESERVAVA
  // a margem % no delivery — e como o delivery tem custos variáveis diferentes do
  // balcão (entra comissão, sai maquininha), o R$ resultante divergia do balcão.
  // Agora: calculamos o lucro líquido em R$ do balcão e invertemos a fórmula pra achar
  // o preço delivery que rende EXATAMENTE esse mesmo R$ por venda (calcPrecoMesmoLucroReais).
  const linhasCalculadas = useMemo(() => {
    return produtos.map(prod => {
      const balcao = calcularPrecoBalcao({
        cmv: prod.cmv,
        lucroPerc: contexto.lucroPerc,
        fixoPerc: contexto.fixoPerc,
        variavelPerc: contexto.variavelPerc,
        margemSegurancaPerc: contexto.margemSegurancaPerc || 0,
      });
      const sugBalcao = balcao.preco;
      // Margem BRUTA do produto no balcão (preço - CMV) / preço — só pra exibir
      const margemBrutaBalcao = prod.precoVendaBalcao > 0
        ? Math.max(0, (prod.precoVendaBalcao - prod.cmv) / prod.precoVendaBalcao)
        : 0;
      // LUCRO LÍQUIDO em R$ do balcão — é o alvo que o "MESMO LUCRO" persegue.
      // Mesma conta da Home: tira perdas, custos fixos e variáveis (auditoria
      // 12/2026: antes sem as perdas).
      const lucroLiqBalcaoReais = calcLucroLiquidoBalcao({ precoBalcao: prod.precoVendaBalcao, cmvBalcao: prod.cmv, contexto });
      // LUCRO LÍQUIDO % real do balcão — exibição
      const lucroPercBalcaoReal = prod.precoVendaBalcao > 0 ? lucroLiqBalcaoReais / prod.precoVendaBalcao : 0;
      const plataformaCells = plataformas.map(plat => {
        // V1: usando o lucroPerc do FINANCEIRO (configuração)
        // Delivery usa o CUSTO NO DELIVERY (cmv + embalagem de delivery); o lucro
        // alvo (lucroLiqBalcaoReais) continua calculado com o cmv do balcão.
        // Bug 12/2026: contas do mês em R$ do balcão (precoBalcao), não % do preço do delivery.
        // Mínimo: paga todos os custos, lucro zero (abaixo dele, prejuízo).
        const minimo = calcPrecoMinimoDelivery({ cmv: prod.cmvDelivery, plat, contexto, precoBalcao: prod.precoVendaBalcao });
        // V2: preço delivery que rende o MESMO R$ de lucro líquido por venda que o balcão
        const sugMantemMargem = (prod.precoVendaBalcao > 0 && lucroLiqBalcaoReais > 0)
          ? calcPrecoMesmoLucroReais({
              cmv: prod.cmvDelivery,
              lucroAlvoReais: lucroLiqBalcaoReais,
              plat,
              contexto,
              precoBalcao: prod.precoVendaBalcao,
            })
          : null;
        return { plat, minimo, sugMantemMargem };
      });
      return { prod, balcao, sugBalcao, margemBrutaBalcao, lucroPercBalcaoReal, lucroLiqBalcaoReais, plataformaCells };
    });
  }, [produtos, plataformas, contexto]);

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator color={colors.primary} size="large" />
        <Text style={{ marginTop: spacing.sm, color: colors.textSecondary }}>Carregando produtos...</Text>
      </View>
    );
  }

  if (produtos.length === 0) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', padding: spacing.lg }]}>
        <EmptyState icon="package" title="Nenhum produto cadastrado" comPreci="delivery_precos"
          description="Cadastre um produto primeiro para ver quanto cobrar no delivery." />
      </View>
    );
  }

  if (plataformas.length === 0) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', padding: spacing.lg }]}>
        {/* Tour v5: dentro do Delivery o botão troca para a aba Plataformas
            (antes abria a tela antiga de Plataformas, fora do Delivery). */}
        <EmptyState
          icon="smartphone"
          title="Nenhuma plataforma ativa"
          comPreci="plataformas"
          description="Adicione o iFood ou outra plataforma na aba Plataformas para ver os preços aqui."
          ctaLabel="Configurar plataformas"
          ctaIcon="smartphone"
          onPress={() => (aoConfigurarPlataformas ? aoConfigurarPlataformas() : navigation.navigate('DeliveryPlataformas'))}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView ref={rolagem.ref} style={{ flex: 1 }} contentContainerStyle={[styles.content, embutido && styles.contentEmbutido]} {...(embutido ? {} : rolagem.props())}>
        {!embutido && (
          <View style={styles.header}>
            <Text style={styles.title}>Visão geral</Text>
          </View>
        )}

        {/* Tour v5 (280): a Precí ensina a ler a Visão geral (saíram o
            "Como funciona", a legenda cinza e o "?"). Uma Precí só: com
            comissão em branco (Keeta, plataforma nova), ela avisa isso. */}
        {plataformas.some(comissaoPendente) ? (
          <PreciDica
            reacao="validacao"
            texto={`Falta a comissão de ${plataformas.filter(comissaoPendente).map((p) => p.plataforma).join(', ')} na aba Plataformas para eu calcular o preço lá`}
          />
        ) : (
          <PreciDica
            reacao={legendaAberta ? 'ensina' : 'precos'}
            texto={legendaAberta ? [VISAO_GERAL_FALA, ...VISAO_GERAL_DETALHES].join('\n') : VISAO_GERAL_FALA}
            botao={{ texto: legendaAberta ? 'Entendi' : 'Ver detalhes', onPress: () => setLegendaAberta(!legendaAberta) }}
          />
        )}

        {/* Sessão 28.23: layout MOBILE-FIRST — cards verticais por produto */}
        {isMobile ? (
          <View style={{ gap: 8 }}>
            {/* Rodada 4 (B79): uma linha por produto e plataforma, com o preço
                no balcão e o preço lá. Saíram custo, % e a "margem atual"
                (era a sobra depois dos ingredientes, não o lucro). Tocar abre
                a simulação daquele produto, por isso o chevron. */}
            {linhasCalculadas.map((linha, idx) => (
              <React.Fragment key={linha.prod.id}>
              {linha.prod.tipo === 'combo' && linhasCalculadas[idx - 1]?.prod.tipo !== 'combo' && (
                <Text style={styles.grupoTitulo}>Combos</Text>
              )}
              <View style={styles.cardMobile}>
                <Text style={styles.cardMobileNome} numberOfLines={2}>{linha.prod.nome}</Text>
                {linha.plataformaCells.map(({ plat, minimo, sugMantemMargem }) => {
                  const okMantem = sugMantemMargem?.validacao?.ok && Number.isFinite(sugMantemMargem?.preco) && sugMantemMargem.preco > 0;
                  const meuPreco = precosCadastrados[`${linha.prod.id}-${plat.id}`] || 0;
                  const balcaoTxt = linha.prod.precoVendaBalcao > 0 ? formatCurrency(linha.prod.precoVendaBalcao) : 'sem preço';
                  return (
                    <TouchableOpacity
                      key={plat.id}
                      onPress={() => abrirSimulacao(linha.prod.id, plat.id)}
                      activeOpacity={0.7}
                      style={styles.cardMobileLinha}
                      accessibilityRole="button"
                      accessibilityLabel={`${linha.prod.nome} no ${plat.plataforma}: abrir e mudar o preço`}
                    >
                      {/* Rodada 6 (H29): uma frase por produto e plataforma. */}
                      <Text style={[styles.cardMobileBalcao, { flex: 1, minWidth: 0, marginTop: 0 }]}>
                        {`No balcão ${balcaoTxt}`}
                        {okMantem ? (
                          <Text>
                            {` · No ${plat.plataforma} cobre `}
                            <Text style={styles.cardMobilePrecoInline}>{formatCurrency(sugMantemMargem.preco)}</Text>
                            {` para ganhar o mesmo ${formatCurrency(linha.lucroLiqBalcaoReais)}`}
                          </Text>
                        ) : (
                          // Tour 8 (H29): sem preço sugerido a linha não dizia de
                          // qual plataforma era (ex.: Keeta sem comissão).
                          // Tour v7 mobile: em prejuízo no balcão mostra o mínimo,
                          // como a aba Plataformas.
                          (() => {
                            const f = fraseDaPlataformaSemMesmoLucro({ plataforma: plat.plataforma, pendente: comissaoPendente(plat), minimo });
                            return (
                              <Text>
                                {f.texto}
                                {f.preco != null ? <Text style={styles.cardMobilePrecoInline}>{formatCurrency(f.preco)}</Text> : null}
                              </Text>
                            );
                          })()
                        )}
                        {verboDoAparelho(linha.prod.tipo === 'combo'
                          ? '\nToque para ajustar o preço do combo em Combos'
                          : meuPreco > 0 ? `\nHoje você cobra ${formatCurrency(meuPreco)} lá` : `\nToque para colocar o seu preço lá`)}
                      </Text>
                      <Icon name="chevron-right" size={16} color={colors.textSecondary} />
                    </TouchableOpacity>
                  );
                })}
              </View>
              </React.Fragment>
            ))}
          </View>
        ) : (
        /* Desktop: tabela horizontal scrollável */
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View>
            {/* Header row 1 — plataforma agrupada */}
            <View style={[styles.row, styles.headerRow]}>
              <View style={[styles.cellProduto, styles.headerCell, styles.stickyColHeader, { left: 0, borderRightWidth: 1, borderRightColor: colors.border }]}>
                <Text style={styles.headerText}>Produto</Text>
              </View>
              <View style={[styles.cellNumeric, styles.headerCell, styles.stickyColHeader, { left: 170, borderRightWidth: 1, borderRightColor: colors.border }]}>
                <Text style={[styles.headerText, { fontSize: 11 }]}>Custo dos{'\n'}ingredientes</Text>
              </View>
              {/* Custo no delivery = ingredientes + embalagem de delivery do produto */}
              <View style={[styles.cellNumeric, styles.headerCell, styles.stickyColHeader, { left: 262, borderRightWidth: 1, borderRightColor: colors.border }]}>
                <Text style={[styles.headerText, { fontSize: 11 }]}>Custo no{'\n'}delivery</Text>
              </View>
              {/* Sessão 28.47 — CMV em % por produto (relativo ao preço atual do balcão). */}
              <View style={[styles.cellNumeric, styles.headerCell, styles.stickyColHeader, { left: 354, borderRightWidth: 1, borderRightColor: colors.border }]}>
                <Text style={[styles.headerText, { fontSize: 11 }]}>Ingredientes{'\n'}% do preço</Text>
              </View>
              <View style={[styles.cellNumeric, styles.headerCell, styles.stickyColHeader, { left: 446, borderRightWidth: 1, borderRightColor: colors.border }]}>
                <Text style={styles.headerText}>Preço{'\n'}Atual</Text>
              </View>
              {plataformas.map(plat => (
                <View key={plat.id} style={{ width: 270, borderRightWidth: 1, borderRightColor: colors.border, borderBottomWidth: 2, borderBottomColor: colors.primary, paddingTop: 0 }}>
                  {/* Sessão 28.25: header da plataforma com fundo destacado, centralizado SOBRE as 3 sub-colunas */}
                  <View style={{ width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6, backgroundColor: colors.primary + '22', borderBottomWidth: 1, borderBottomColor: colors.primary }}>
                    <Text style={[styles.headerText, { fontSize: 13, color: colors.primary }]} numberOfLines={1}>{plat.plataforma}</Text>
                    {plat.exemplo && (
                      <View style={{ backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#FCD34D', borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 }}>
                        <Text style={{ fontSize: 9, fontFamily: fontFamily.bold, color: '#92400E' }}>exemplo · {plat.taxa_plataforma}% comissão</Text>
                      </View>
                    )}
                  </View>
                  <View style={{ flexDirection: 'row', width: '100%' }}>
                    <View style={{ width: 90, alignItems: 'center', padding: 4, borderRightWidth: 1, borderRightColor: colors.border }}>
                      <Text style={{ fontSize: 10, color: '#92400E', fontFamily: fontFamily.bold }}>MEU PREÇO</Text>
                      <Text style={{ fontSize: 11, color: colors.textSecondary }}>cobrado hoje</Text>
                    </View>
                    <View style={{ width: 90, alignItems: 'center', padding: 4, borderRightWidth: 1, borderRightColor: colors.border }}>
                      <Text style={{ fontSize: 10, color: colors.primary, fontFamily: fontFamily.bold }}>MESMO LUCRO</Text>
                      <Text style={{ fontSize: 11, color: colors.textSecondary }}>ganha igual ao balcão</Text>
                    </View>
                    <View style={{ width: 90, alignItems: 'center', padding: 4 }}>
                      <Text style={{ fontSize: 10, color: colors.textSecondary, fontFamily: fontFamily.bold }}>MÍNIMO</Text>
                      <Text style={{ fontSize: 11, color: colors.textSecondary, textAlign: 'center' }}>abaixo dá prejuízo</Text>
                    </View>
                  </View>
                </View>
              ))}
            </View>

            {/* Data rows */}
            {linhasCalculadas.map(linha => (
              <View key={linha.prod.id} style={styles.row}>
                {/* Tour v6 (074/075): a Precí diz "toque no produto", mas o nome
                    não respondia. Agora abre a mesma janela do preço (1ª plataforma). */}
                <TouchableOpacity
                  style={[styles.cellProduto, styles.stickyCol, { left: 0, borderRightWidth: 1, borderRightColor: colors.border }]}
                  onPress={() => plataformas[0] && abrirSimulacao(linha.prod.id, plataformas[0].id)}
                  disabled={!plataformas[0]}
                  activeOpacity={0.6}
                  accessibilityRole="button"
                  accessibilityLabel={`${linha.prod.nome}: pôr o preço no ${plataformas[0]?.plataforma || 'delivery'}`}
                >
                  {/* Sessão 28.50: linha de "Lucro líq./un balcão" removida da tabela
                      (ruído visual). Info ainda disponível na legenda + tooltip. */}
                  <Text style={[styles.produtoNome, { textDecorationLine: 'underline', textDecorationColor: colors.border }]} numberOfLines={2}>{linha.prod.nome}</Text>
                </TouchableOpacity>
                <View style={[styles.cellNumeric, styles.stickyCol, { left: 170, borderRightWidth: 1, borderRightColor: colors.border }]}>
                  <Text style={styles.cellValueDim}>{formatCurrency(linha.prod.cmv)}</Text>
                </View>
                {/* Tour v7 desktop (043): valor em cima e a nota embaixo (lado a lado
                    a nota saía cortada: "R$ 4,71 sem …"). */}
                <View style={[styles.cellNumeric, styles.cellEmPilha, styles.stickyCol, { left: 262, borderRightWidth: 1, borderRightColor: colors.border }]}>
                  <Text style={[styles.cellValueDim, linha.prod.embDeliveryCusto > 0 && { color: colors.text }]}>{formatCurrency(linha.prod.cmvDelivery)}</Text>
                  {/* Tour v6 (conf-desktop 043): igual ao custo dos ingredientes
                      parecia erro; diz se a embalagem do delivery entrou. */}
                  <Text style={styles.cellNotaPilha} numberOfLines={2}>
                    {linha.prod.embDeliveryCusto > 0 ? `com embalagem ${formatCurrency(linha.prod.embDeliveryCusto)}` : 'sem embalagem extra'}
                  </Text>
                </View>
                {/* Sessão 28.47 — coluna CMV % (CMV / preço de venda do balcão) */}
                <View style={[styles.cellNumeric, styles.stickyCol, { left: 354, borderRightWidth: 1, borderRightColor: colors.border }]}>
                  <Text style={styles.cellValueDim}>
                    {linha.prod.precoVendaBalcao > 0
                      ? formatPercentBR((linha.prod.cmv / linha.prod.precoVendaBalcao) * 100, 1)
                      : '—'}
                  </Text>
                </View>
                {/* Coluna "Preço Atual" — preço de venda DO PRODUTO no balcão (sessão 28.16) */}
                <View style={[styles.cellNumeric, styles.stickyCol, { left: 446, borderRightWidth: 1, borderRightColor: colors.border }]}>
                  <Text style={[styles.cellValuePrimary, { color: colors.text }]}>
                    {linha.prod.precoVendaBalcao > 0 ? formatCurrency(linha.prod.precoVendaBalcao) : '—'}
                  </Text>
                </View>
                {/* 3 sub-células por plataforma — Sessão 28.23 */}
                {linha.plataformaCells.map(({ plat, minimo, sugMantemMargem }) => {
                  const okMantem = sugMantemMargem?.validacao?.ok && Number.isFinite(sugMantemMargem?.preco) && sugMantemMargem.preco > 0;
                  const okFin = !!minimo?.ok;
                  const meuPreco = precosCadastrados[`${linha.prod.id}-${plat.id}`] || 0;
                  return (
                    <View key={plat.id} style={{ flexDirection: 'row', width: 270, borderRightWidth: 1, borderRightColor: colors.border }}>
                      {(() => {
                        // Tour desktop final (067): vermelho = abaixo do MÍNIMO
                        // (prejuízo em cada venda); verde = ganha pelo menos o
                        // mesmo que no balcão; no meio (lucro menor que o do
                        // balcão) fica sem cor. Antes ficava vermelho abaixo da
                        // META, mesmo dando lucro.
                        let bg = 'transparent';
                        let txtColor = colors.text;
                        const situacao = situacaoDoMeuPrecoDelivery({
                          meuPreco,
                          minimo: okFin ? minimo.preco : null,
                          mesmoLucro: okMantem ? sugMantemMargem.preco : null,
                        });
                        if (situacao === 'prejuizo') { bg = '#FEE2E2'; txtColor = '#991B1B'; }
                        else if (situacao === 'ok') { bg = '#DCFCE7'; txtColor = '#166534'; }
                        return (
                          <TouchableOpacity
                            style={{ width: 90, alignItems: 'center', justifyContent: 'center', padding: spacing.xs, borderRightWidth: 1, borderRightColor: colors.border, backgroundColor: bg }}
                            onPress={() => abrirSimulacao(linha.prod.id, plat.id)}
                            activeOpacity={0.6}
                          >
                            {meuPreco > 0 ? (
                              <Text style={[styles.cellValuePrimary, { color: txtColor, fontSize: 12 }]}>
                                {formatCurrency(meuPreco)}
                              </Text>
                            ) : (
                              <Text style={{ fontSize: 11, color: colors.textSecondary, fontStyle: 'italic' }}>cadastrar</Text>
                            )}
                          </TouchableOpacity>
                        );
                      })()}
                      <TouchableOpacity
                        style={{ width: 90, alignItems: 'center', justifyContent: 'center', padding: spacing.xs, borderRightWidth: 1, borderRightColor: colors.border }}
                        onPress={() => abrirSimulacao(linha.prod.id, plat.id)}
                        activeOpacity={0.6}
                      >
                        {okMantem ? (
                          <View style={{ alignItems: 'center', gap: 2 }}>
                            <Text style={[styles.cellValuePrimary, { color: colors.primary, fontSize: 12 }]}>
                              {formatCurrency(sugMantemMargem.preco)}
                            </Text>
                            {/* Sessão 28.34: lucro R$/un vem direto do cálculo (lucroReais),
                                que por construção é o mesmo R$ do balcão. */}
                            <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                              lucro {formatCurrency(Number.isFinite(sugMantemMargem.lucroReais) ? sugMantemMargem.lucroReais : linha.lucroLiqBalcaoReais)}
                            </Text>
                          </View>
                        ) : (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                            <Icon name="info" size={11} color={colors.disabled} />
                            <Text style={{ fontSize: 11, color: colors.disabled }}>—</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{ width: 90, alignItems: 'center', justifyContent: 'center', padding: spacing.xs }}
                        onPress={() => abrirSimulacao(linha.prod.id, plat.id)}
                        activeOpacity={0.6}
                        disabled={!okFin}
                      >
                        {okFin ? (
                          <Text style={[styles.cellValuePrimary, { color: colors.textSecondary, fontSize: 12 }]}>
                            {formatCurrency(minimo.preco)}
                          </Text>
                        ) : (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                            <Icon name="x-circle" size={11} color={colors.error} />
                            <Text style={{ fontSize: 11, color: colors.error }}>—</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        </ScrollView>
        )}

      </ScrollView>
      {!embutido && <BotoesRolagem rolagem={rolagem} />}

      <ComoCalculadoModal
        visible={!!modalCalculo}
        onClose={() => setModalCalculo(null)}
        modo={modalCalculo?.modo || 'balcao'}
        titulo={modalCalculo?.titulo}
        resultado={modalCalculo?.resultado}
      />

      {/* Sessão 28.21 / 28.51: popup de simulação alinhado ao padrão do app
          (overlay com TouchableOpacity, header limpo com ícone + título +
          botão X, conteúdo respira melhor). */}
      <Modal visible={!!popupSimulacao} transparent animationType="fade" onRequestClose={() => setPopupSimulacao(null)}>
        {/* Auditoria Play 12/2026: no app instalado o teclado cobria o campo de preço. */}
        <TecladoNoModal>
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setPopupSimulacao(null)}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}
        >
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => {}}
            style={{ backgroundColor: colors.surface, borderRadius: 16, width: '100%', maxWidth: 720, maxHeight: '92%', overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 20, shadowOffset: { width: 0, height: 6 }, elevation: 12 }}
          >
            {/* Sessão 28.51: header padronizado (mesmo formato do EntityCreateModal) */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Text style={{ flex: 1, fontSize: 15, fontFamily: fontFamily.bold, color: colors.text }} numberOfLines={1}>
                Preço no delivery
              </Text>
              <TouchableOpacity
                onPress={() => setPopupSimulacao(null)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border }}
                accessibilityRole="button"
                accessibilityLabel="Fechar"
              >
                <Icon name="x" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            {popupSimulacao && (
              <SimulacaoProdutoContent
                produtoId={popupSimulacao.produtoId}
                plataformaId={popupSimulacao.plataformaId}
                onClose={() => setPopupSimulacao(null)}
                // Sessão 28.25: atualiza coluna "MEU PREÇO" sem precisar recarregar a tela.
                onSaved={({ produtoId: pid, plataformaId: plid, precoVenda }) => {
                  setPrecosCadastrados(prev => ({ ...prev, [`${pid}-${plid}`]: safeNum(precoVenda) }));
                }}
                isPopup
              />
            )}
          </TouchableOpacity>
        </TouchableOpacity>
        </TecladoNoModal>
      </Modal>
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

const styles = StyleSheet.create({
  // Rodada 4 (B79): cartão do celular, uma linha por plataforma.
  cardMobile: {
    backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 12, paddingVertical: 8,
  },
  grupoTitulo: { fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.textSecondary, marginTop: 8, marginBottom: -2 },
  cardMobileNome: { fontSize: 14, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  cardMobileBalcao: { fontSize: 13, lineHeight: 19, color: colors.textSecondary, fontFamily: fontFamily.regular, marginTop: 2 },
  cardMobileLinha: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    borderTopWidth: 1, borderTopColor: colors.border, marginTop: 6, paddingTop: 6, minHeight: 40,
  },
  cardMobilePlat: { fontSize: 14, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  cardMobileSub: { fontSize: 12, lineHeight: 17, color: colors.textSecondary, fontFamily: fontFamily.regular },
  cardMobilePrecoInline: { fontFamily: fontFamily.bold, fontWeight: '700', color: colors.primary },
  cardMobilePreco: { fontSize: 15, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.primary },
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.screenX, paddingTop: spacing.md, paddingBottom: 100 },
  contentEmbutido: { paddingHorizontal: 0, paddingTop: 0, paddingBottom: 24 },
  header: { marginBottom: spacing.md },
  title: { fontSize: fonts.large, fontFamily: fontFamily.bold, color: colors.text, marginBottom: 4 },
  subtitle: { fontSize: fonts.small, color: colors.textSecondary, lineHeight: 18 },
  row: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  headerRow: { backgroundColor: colors.primary + '12' },
  // Sessão 28.13: cells balanceados — fontes legíveis sem ficar tabloides
  cellProduto: { width: 170, padding: spacing.sm, justifyContent: 'center' },
  cellNumeric: { width: 92, padding: spacing.xs, paddingHorizontal: spacing.sm, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4 },
  // Sessão 28.47 — congela 3 primeiras colunas no scroll horizontal (web).
  // Posições: Produto(0–170), CMV(170–262), Custo delivery(262–354), CMV%(354–446), Preço Atual(446–538).
  // Usa position:sticky — RN-Web traduz pra CSS nativo; mobile não congela
  // mas a tabela cabe na largura sem scroll horizontal pesado.
  stickyCol: Platform.OS === 'web' ? { position: 'sticky', zIndex: 2, backgroundColor: colors.surface } : {},
  stickyColHeader: Platform.OS === 'web' ? { position: 'sticky', zIndex: 3, backgroundColor: colors.background } : {},
  headerCell: { borderBottomWidth: 2, borderBottomColor: colors.primary },
  headerText: { fontSize: 12, fontFamily: fontFamily.bold, color: colors.text, textAlign: 'center' },
  produtoNome: { fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.text },
  cellValueDim: { fontSize: 13, color: colors.textSecondary, fontFamily: fontFamily.regular },
  cellEmPilha: { flexDirection: 'column', gap: 1, paddingHorizontal: 4 },
  cellNotaPilha: { fontSize: 10, lineHeight: 12, color: colors.textSecondary, fontFamily: fontFamily.regular, textAlign: 'center' },
  cellValuePrimary: { fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.text },
});
