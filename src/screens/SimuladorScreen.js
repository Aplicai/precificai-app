import React, { useState, useCallback, useEffect, useRef } from 'react';
import { View, Text, ScrollView, StyleSheet, TextInput, TouchableOpacity, Platform } from 'react-native';
import { TelaComTeclado, TOQUES_COM_TECLADO } from '../components/TecladoNoModal';
import { useFocusEffect } from '@react-navigation/native';
import Icon from '../components/Icon';
import { getDatabase } from '../database/database';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import { formatReaisCompacto } from '../utils/valorCompacto';
import { formatCurrency, formatPercent, formatPercentBR, getDivisorRendimento, calcCustoIngrediente, calcCustoPreparo, calcCMVPercentual, buildPricingConfig, safeNum, formatMargem, aceitarDigitacaoDinheiro, aceitarAjustePercentual, parseMoneyBROrZero } from '../utils/calculations';
import { mixDeCusto, vendasPorProduto } from '../utils/mixDeCusto';
import { calcLucroVendaConfig, calcFaturamentoParaLucro } from '../utils/breakeven';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import usePersistedState from '../hooks/usePersistedState';
import PreciDica from '../components/preci/PreciDica';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import { falaSimulador, falaMeta } from '../utils/preciRelatorios';
import EmptyState from '../components/EmptyState';
import Loader from '../components/Loader';
import MetaVsRealidadeChart from '../components/MetaVsRealidadeChart';
import { resolverMargemMeta, classificarMargem, isMargemBaixa } from '../utils/margemMeta';
import BotoesRolagem, { useRolagemWeb } from '../components/web/BotoesRolagem';
import { hitSlopPara } from '../utils/alvoToque';

const TABS = [
  { key: 'ese', label: 'Simulador de impacto', icon: 'trending-up' },
  { key: 'meta', label: 'Meta de faturamento', icon: 'target' },
];

// Lucro a cada R$ 100 vendidos ("R$ 20" / "−R$ 5"): a régua da Home e do
// Relatório, no lugar de "margem 20,0%" (Tour v5, print 192).
function reaisDeCemTxt(fracao) {
  const n = Math.round((Number(fracao) || 0) * 100);
  return n < 0 ? `−R$ ${Math.abs(n)}` : `R$ ${n}`;
}

// A consulta traz o id do ingrediente como `mp_id` (alias do JOIN): antes a
// tela comparava `materia_prima_id`, que não vinha, e escolher um ingrediente
// só não mudava nada (Tour v5, print 192).
function usaInsumo(ing, id) {
  const idIng = ing?.mp_id ?? ing?.materia_prima_id;
  return idIng != null && id != null && String(idIng) === String(id);
}

function normalizeStr(str) {
  return (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export default function SimuladorScreen({ navigation }) {
  const { isDesktop } = useResponsiveLayout();
  const isWeb = Platform.OS === 'web';
  // Tour v5 (278): setas de rolagem no web (nem todo mundo tem mouse com bolinha).
  const rolagem = useRolagemWeb();
  const [activeTab, setActiveTab] = useState('ese');
  const [loading, setLoading] = useState(true);

  // ── Shared data ──
  const [insumos, setInsumos] = useState([]);
  const [produtos, setProdutos] = useState([]);

  // ── "E se?" state ──
  const [ajuste, setAjuste] = usePersistedState('simulador.ajuste', '10');
  const [insumoSelecionado, setInsumoSelecionado] = usePersistedState('simulador.insumo', null);
  const [resultados, setResultados] = useState(null);
  const [busca, setBusca] = useState('');

  // ── "Meta de Vendas" state ──
  const [metaLucro, setMetaLucro] = useState('');
  const [metaProdutos, setMetaProdutos] = useState([]);
  const [custoFixoMensal, setCustoFixoMensal] = useState(0);
  const [totalVarDecimal, setTotalVarDecimal] = useState(0);
  const [metaCmvPercent, setMetaCmvPercent] = useState(0);
  // Config do preço (custos do mês %, custos por venda %, perdas): a margem do
  // "E se?" e as metas usam a mesma conta da Home.
  const [pcSim, setPcSim] = useState({ despFixasPerc: 0, despVarPerc: 0, margemSeguranca: 0 });
  const [metaResultado, setMetaResultado] = useState(null);
  const [loadError, setLoadError] = useState(null);
  // Faturamento real do mês corrente (vendas registradas × preço de venda).
  // Alimenta o chart "Meta vs Realidade".
  const [faturamentoRealizado, setFaturamentoRealizado] = useState(0);
  const [mesAtual, setMesAtual] = useState(''); // 'YYYY-MM' do mês de referência
  // Meta de margem da conta (lucro_desejado; 15% se vazio) — fonte única em utils/margemMeta.
  const [margemMeta, setMargemMeta] = useState(resolverMargemMeta(null));
  const [metaForaDaMedia, setMetaForaDaMedia] = useState([]);
  // Tour v5 (322/192): produto que passa a dar prejuízo pede confirmação no
  // padrão do app (ConfirmDeleteModal com a Precí), não Alert de 2 botões.
  const [abrirPrejuizo, setAbrirPrejuizo] = useState(null);
  // Precí: um pouco maior no computador, mesmo balão com largura limitada.
  const tamanhoPreci = isDesktop ? 64 : 56;

  // Audit P0 (Fase 2 - Fix #7): race-guard contra setState após unmount
  // (loadData/simular podem terminar depois que usuário trocou de tela).
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  useFocusEffect(useCallback(() => { loadData(); }, []));

  async function loadData() {
    if (!isMountedRef.current) return;
    setLoadError(null);
    try {
      setLoading(true);
      const db = await getDatabase();

      const [mps, prodsR, fixas, variaveis, allIngs, allPreps, allEmbs, todasVendas, cfgRows, fatRows] = await Promise.all([
        db.getAllAsync('SELECT * FROM materias_primas ORDER BY nome'),
        db.getAllAsync('SELECT * FROM produtos WHERE preco_venda > 0'),
        db.getAllAsync('SELECT * FROM despesas_fixas'),
        db.getAllAsync('SELECT * FROM despesas_variaveis'),
        db.getAllAsync('SELECT pi.produto_id, pi.quantidade_utilizada, mp.preco_por_kg, mp.unidade_medida, mp.nome as mp_nome, mp.id as mp_id FROM produto_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id'),
        db.getAllAsync('SELECT pp.produto_id, pp.quantidade_utilizada, pr.custo_por_kg, pr.unidade_medida, pr.nome as pr_nome FROM produto_preparos pp JOIN preparos pr ON pr.id = pp.preparo_id'),
        db.getAllAsync('SELECT pe.produto_id, pe.quantidade_utilizada, em.preco_unitario, em.nome as emb_nome FROM produto_embalagens pe JOIN embalagens em ON em.id = pe.embalagem_id'),
        // Vendas registradas — alimentam o chart "Meta vs Realidade".
        // Filtramos por mês em JS (web DB não suporta funções SQL de data).
        db.getAllAsync('SELECT produto_id, data, quantidade FROM vendas'),
        db.getAllAsync('SELECT * FROM configuracao'),
        db.getAllAsync('SELECT * FROM faturamento_mensal'),
      ]);

      setInsumos(mps);
      setMargemMeta(resolverMargemMeta(cfgRows?.[0]?.lucro_desejado));

      const totalFixas = fixas.reduce((a, d) => a + safeNum(d.valor), 0);
      const pc = buildPricingConfig({ cfgs: cfgRows, fixas, vars: variaveis, fat: Array.isArray(fatRows) ? fatRows : [] });
      const totalVar = pc.despVarPerc; // percentual already decimal (0.06 = 6%)
      setCustoFixoMensal(totalFixas);
      setTotalVarDecimal(totalVar);
      setPcSim(pc);

      // Build lookup maps
      const ingsByProd = {};
      allIngs.forEach(i => { (ingsByProd[i.produto_id] = ingsByProd[i.produto_id] || []).push(i); });
      const prepsByProd = {};
      allPreps.forEach(p => { (prepsByProd[p.produto_id] = prepsByProd[p.produto_id] || []).push(p); });
      const embsByProd = {};
      allEmbs.forEach(e => { (embsByProd[e.produto_id] = embsByProd[e.produto_id] || []).push(e); });

      // Build "E se?" product data
      const prodData = prodsR.map(p => {
        const ings = ingsByProd[p.id] || [];
        const preps = prepsByProd[p.id] || [];
        const embs = embsByProd[p.id] || [];
        const custoIng = ings.reduce((a, ing) => a + calcCustoIngrediente(ing.preco_por_kg || 0, ing.quantidade_utilizada, ing.unidade_medida, ing.unidade_medida || 'g'), 0);
        const custoPr = preps.reduce((a, pp) => a + calcCustoPreparo(pp.custo_por_kg || 0, pp.quantidade_utilizada, pp.unidade_medida || 'g'), 0);
        const custoEmb = embs.reduce((a, pe) => a + (pe.quantidade_utilizada || 0) * (pe.preco_unitario || 0), 0);
        // Audit P0 (Fase 2 - Fix #8): guard contra divisor 0 (rendimento mal cadastrado).
        const divisor = getDivisorRendimento(p);
        const custoUnit = divisor > 0 ? (custoIng + custoPr + custoEmb) / divisor : (custoIng + custoPr + custoEmb);
        // Margem = lucro da venda depois de TUDO (perdas, custos do mês, taxas):
        // a mesma da Home e da lista de produtos (antes: margem bruta contra a meta líquida).
        const margem = calcLucroVendaConfig(p.preco_venda, custoUnit, pc).margem;
        return { id: p.id, nome: p.nome, preco_venda: p.preco_venda, custoAtual: custoUnit, margemAtual: margem, ingredientes: ings, preparos: preps, embalagens: embs, rendimento_unidades: p.rendimento_unidades || 1, unidade_rendimento: p.unidade_rendimento, rendimento_total: p.rendimento_total };
      });
      setProdutos(prodData);

      // CMV médio para a Meta de faturamento e o ponto de equilíbrio: a MESMA
      // conta da Home (Σ custo ÷ Σ preço dos produtos com receita e preço).
      // Antes: média simples dos CMV% e produto sem receita (custo 0) entrando.
      const itensMix = [];
      for (const p of prodsR) {
        const temReceita = (ingsByProd[p.id] || []).length || (prepsByProd[p.id] || []).length || (embsByProd[p.id] || []).length;
        if (!temReceita) continue;
        const custoIng = (ingsByProd[p.id] || []).reduce((a, ing) => a + calcCustoIngrediente(ing.preco_por_kg || 0, ing.quantidade_utilizada, ing.unidade_medida, ing.unidade_medida || 'g'), 0);
        const custoPr = (prepsByProd[p.id] || []).reduce((a, pp) => a + calcCustoPreparo(pp.custo_por_kg || 0, pp.quantidade_utilizada, pp.unidade_medida || 'g'), 0);
        const custoEmb = (embsByProd[p.id] || []).reduce((a, e) => a + (e.preco_unitario || 0) * (e.quantidade_utilizada || 0), 0);
        // Audit P0 (Fase 2 - Fix #8): mesmo guard do prodData.
        const divisor = getDivisorRendimento(p);
        const custoUnit = divisor > 0 ? (custoIng + custoPr + custoEmb) / divisor : (custoIng + custoPr + custoEmb);
        if (p.preco_venda > 0 && Number.isFinite(custoUnit)) {
          itensMix.push({ id: p.id, nome: p.nome, custo: custoUnit, preco: safeNum(p.preco_venda) });
        }
      }
      // Tour v5b (print 065): pesado pelas vendas; sem vendas, produto que custa
      // mais que o preço não arrasta a média (utils/mixDeCusto, igual à Home).
      const mix = mixDeCusto(itensMix, vendasPorProduto(todasVendas));
      const cmvMedioPerc = mix.perc;
      setMetaForaDaMedia(mix.foraDaMedia);
      setMetaCmvPercent(cmvMedioPerc);
      setMetaProdutos(prodsR); // keep only for empty state check

      // ── Faturamento realizado do mês corrente (chart Meta vs Realidade) ──
      // `vendas.data` é texto no formato 'YYYY-MM'. Filtramos em JS para
      // compatibilidade com o backend web.
      const now = new Date();
      const mesRef = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const precoPorProduto = {};
      prodsR.forEach(p => { precoPorProduto[p.id] = safeNum(p.preco_venda); });
      const realizadoMes = (todasVendas || [])
        .filter(v => v.data && String(v.data).startsWith(mesRef))
        .reduce((soma, v) => soma + safeNum(v.quantidade) * (precoPorProduto[v.produto_id] || 0), 0);
      if (isMountedRef.current) {
        setFaturamentoRealizado(realizadoMes);
        setMesAtual(mesRef);
      }
    } catch (e) {
      console.error('[Simulador.loadData]', e);
      if (isMountedRef.current) {
        setLoadError('Não foi possível carregar os dados do simulador. Tente novamente.');
      }
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  }

  // Auto-simular quando ajuste ou insumo muda (se já existe resultado anterior)
  useEffect(() => {
    if (resultados !== null && produtos.length > 0) {
      simular();
    }
  }, [ajuste, insumoSelecionado]);

  // Audit A4: Simulador vive no MaisStack — 'ProdutoForm' só existe no ProdutosStack.
  function abrirProduto(id, sugerirNovoPreco) {
    navigation.navigate('Produtos', { screen: 'ProdutoForm', params: { id, sugerirNovoPreco } });
  }

  // ── "E se?" logic ──
  function simular() {
    const pct = safeNum(ajuste) / 100;
    if (!Number.isFinite(pct)) return;

    const results = produtos.map(p => {
      let novoCustoIng = p.ingredientes.reduce((a, ing) => {
        let preco = safeNum(ing.preco_por_kg);
        if (!insumoSelecionado || usaInsumo(ing, insumoSelecionado)) {
          preco = preco * (1 + pct);
        }
        // Mesma conta do custo atual (calcCustoIngrediente: "Unidade(s)" legado também é unidade).
        return a + calcCustoIngrediente(preco, ing.quantidade_utilizada, ing.unidade_medida, ing.unidade_medida || 'g');
      }, 0);
      const custoPr = p.preparos.reduce((a, pp) => a + calcCustoPreparo(safeNum(pp.custo_por_kg), pp.quantidade_utilizada, pp.unidade_medida || 'g'), 0);
      const custoEmb = p.embalagens.reduce((a, pe) => a + safeNum(pe.quantidade_utilizada) * safeNum(pe.preco_unitario), 0);

      const divisor = getDivisorRendimento(p);
      const novoCusto = divisor > 0 ? safeNum((novoCustoIng + custoPr + custoEmb) / divisor) : 0;
      const preco = safeNum(p.preco_venda);
      const novaVenda = calcLucroVendaConfig(preco, novoCusto, pcSim);
      const novaMargem = safeNum(novaVenda.margem);
      const impacto = novoCusto - safeNum(p.custoAtual);

      return {
        ...p,
        custoNovo: novoCusto,
        margemNova: novaMargem,
        // Cor/alerta contra a meta: meio centavo de tolerância do preço em centavos (igual à Home).
        margemNovaMeta: safeNum(novaVenda.margemParaMeta),
        impacto,
        impactoPercent: safeNum(p.custoAtual) > 0 ? safeNum(impacto / p.custoAtual) : 0,
      };
    }).sort((a, b) => a.margemNova - b.margemNova);

    setResultados(results);
  }

  const insumosFiltrados = busca
    ? insumos.filter(i => normalizeStr(i.nome).includes(normalizeStr(busca)))
    : insumos;

  // ── "Meta de Vendas" logic ──
  // Fórmula simplificada: Faturamento = (Fixos + Lucro) / (1 - CMV% - Var%)
  function calcularMeta(valor) {
    // "3.000" e "1.000,50" são reais: parseMoneyBR lê o ponto como milhar.
    const lucro = parseMoneyBROrZero(valor);
    if (lucro <= 0) {
      setMetaResultado(null);
      return;
    }

    // Perdas (margem_seguranca) pesam sobre o custo dos ingredientes, como no preço e na Home.
    const perdasPerc = safeNum(pcSim.margemSeguranca);
    const faturamentoMensal = calcFaturamentoParaLucro({ fixas: custoFixoMensal, lucroMes: lucro, variaveisPerc: totalVarDecimal, cmvPerc: metaCmvPercent, perdasPerc });
    if (!(faturamentoMensal > 0)) {
      // CMV (com perdas) + custos variáveis ≥ 100% → modelo inviável (lucro impossível)
      setMetaResultado({ inviavel: true });
      return;
    }
    const faturamentoDiario = safeNum(faturamentoMensal / 30);

    setMetaResultado({
      faturamentoMensal,
      faturamentoDiario,
      cmvValor: safeNum(faturamentoMensal * metaCmvPercent * (1 + perdasPerc)),
      // Passada final 26/12: o rótulo mostra o % que o valor usa (com perdas).
      cmvPercComPerdas: safeNum(metaCmvPercent * (1 + perdasPerc)),
      varValor: safeNum(faturamentoMensal * totalVarDecimal),
    });
  }

  // 2ª rodada web 26/12: antes tirava a vírgula ("1.000,50" virava 100050).
  function onChangeMeta(text) {
    const valor = aceitarDigitacaoDinheiro(metaLucro, text);
    setMetaLucro(valor);
    calcularMeta(valor);
  }

  function onQuickValue(valor) {
    const str = String(valor);
    setMetaLucro(str);
    calcularMeta(str);
  }

  // ── Tab content renderers ──
  function renderEseTab() {
    return (
      <>
        {/* Tour v5 (print 191): a explicação é a Precí falando. Uma Precí só
            por tela: depois de simular, ela vai para o topo do resultado. */}
        {!resultados && (() => {
          const f = falaSimulador({ resultados: null });
          return <PreciDica texto={f.texto} reacao={f.reacao} tamanho={tamanhoPreci} style={styles.preciTopo} />;
        })()}

        {/* Controles */}
        <View style={styles.controlsCard}>
          {/* Tour v5 (print 192): "variação do preço de quê?". Fica claro que
              é o preço que você PAGA no ingrediente, comparado ao de hoje. */}
          <Text style={styles.controlLabel}>Quanto o preço do ingrediente sobe ou desce</Text>
          <Text style={styles.controlSub}>em relação ao preço que você paga hoje</Text>
          <View style={styles.ajusteRow}>
            {['-20', '-10', '-5', '+5', '+10', '+20'].map(v => (
              <TouchableOpacity
                key={v}
                style={[styles.ajusteChip, ajuste === v.replace('+', '') && styles.ajusteChipActive]}
                onPress={() => setAjuste(v.replace('+', ''))}
              >
                <Text style={[styles.ajusteChipText, ajuste === v.replace('+', '') && styles.ajusteChipTextActive]}>{v}%</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.customRow}>
            <Text style={styles.customLabel}>Outro valor:</Text>
            <TextInput
              style={styles.customInput}
              value={ajuste}
              onChangeText={(t) => setAjuste((ant) => aceitarAjustePercentual(ant, t))}
              keyboardType="numeric"
              placeholder="10"
            />
            <Text style={styles.customSuffix}>%</Text>
          </View>

          <Text style={[styles.controlLabel, { marginTop: spacing.md }]}>Em qual ingrediente</Text>
          <TouchableOpacity
            style={[styles.insumoSelect, !insumoSelecionado && styles.insumoSelectActive]}
            onPress={() => setInsumoSelecionado(null)}
          >
            <Text style={[styles.insumoSelectText, !insumoSelecionado && styles.insumoSelectTextActive]}>
              Todos os ingredientes
            </Text>
          </TouchableOpacity>

          <TextInput
            style={styles.searchInput}
            placeholder="Buscar ingrediente específico..."
            value={busca}
            onChangeText={setBusca}
          />

          {busca.length > 0 && (
            <View style={styles.insumoList}>
              {insumosFiltrados.slice(0, 5).map(i => (
                <TouchableOpacity
                  key={i.id}
                  style={[styles.insumoSelect, insumoSelecionado === i.id && styles.insumoSelectActive]}
                  onPress={() => { setInsumoSelecionado(i.id); setBusca(''); }}
                >
                  <Text style={[styles.insumoSelectText, insumoSelecionado === i.id && styles.insumoSelectTextActive]}>
                    {i.nome} · {formatCurrency(i.valor_pago)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {insumoSelecionado && (
            <View style={styles.selectedTag}>
              <Text style={styles.selectedTagText}>
                {insumos.find(i => i.id === insumoSelecionado)?.nome}
              </Text>
              <TouchableOpacity hitSlop={hitSlopPara(14)} onPress={() => setInsumoSelecionado(null)}>
                <Icon name="x" size={14} color={colors.primary} />
              </TouchableOpacity>
            </View>
          )}

          <TouchableOpacity style={styles.simularBtn} onPress={simular}>
            <Icon name="play" size={16} color="#fff" />
            <Text style={styles.simularBtnText}>Simular</Text>
          </TouchableOpacity>
        </View>

        {/* Resultados */}
        {resultados && (() => {
          const pctNum = safeNum(ajuste);
          const nomeInsumo = insumoSelecionado ? insumos.find(i => i.id === insumoSelecionado)?.nome : null;
          const listaVisivel = insumoSelecionado ? resultados.filter(r => r.ingredientes.some(ing => usaInsumo(ing, insumoSelecionado))) : resultados;
          const fala = falaSimulador({
            ajuste: pctNum,
            resultados: listaVisivel,
            emRisco: listaVisivel.filter(r => isMargemBaixa(r.margemNovaMeta, margemMeta)).length,
            // Tour v6 (215): "passa a dar prejuízo" só para quem dava lucro antes.
            noPrejuizo: listaVisivel.filter(r => r.margemNova < 0 && !(r.margemAtual < 0)).length,
            jaNoPrejuizo: listaVisivel.filter(r => r.margemNova < 0 && r.margemAtual < 0).length,
          });
          return (
          <View style={styles.resultadosCard}>
            <Text style={styles.resultadosTitle}>
              {`Se ${nomeInsumo || 'todos os ingredientes'} ${pctNum >= 0 ? 'subir' : 'descer'}${nomeInsumo ? '' : 'em'} ${formatPercentBR(Math.abs(pctNum), Number.isInteger(pctNum) ? 0 : 1)}`}
            </Text>
            <Text style={styles.resultadosSub}>comparado ao preço que você paga hoje</Text>
            <PreciDica texto={fala.texto} reacao={fala.reacao} tamanho={tamanhoPreci} style={styles.preciResultado} />

            {/* Resumo */}
            <View style={styles.resumoRow}>
              <View style={styles.resumoItem}>
                <Text style={styles.resumoLabel}>Produtos que mudam</Text>
                <Text style={styles.resumoValue}>{resultados.filter(r => Math.abs(r.impacto) > 0.01).length}</Text>
              </View>
              <View style={styles.resumoItem}>
                <Text style={styles.resumoLabel}>Custo de cada um, em média</Text>
                <Text style={[styles.resumoValue, { color: parseFloat(ajuste) > 0 ? colors.error : colors.success }]}>
                  {(() => { const m = resultados.reduce((a, r) => a + r.impacto, 0) / Math.max(resultados.length, 1); return `${m > 0 ? '+' : m < 0 ? '−' : ''}${formatCurrency(Math.abs(m))}`; })()}
                </Text>
              </View>
              <View style={styles.resumoItem}>
                <Text style={styles.resumoLabel}>Abaixo do lucro que você quer</Text>
                <Text style={[styles.resumoValue, { color: colors.error }]}>
                  {resultados.filter(r => isMargemBaixa(r.margemNovaMeta, margemMeta)).length}
                </Text>
              </View>
            </View>

            {/* Lista de produtos (filtrada pelo insumo selecionado). Cabeçalho
                diz o que é cada número: custo hoje → depois e o lucro a cada
                R$ 100 vendidos hoje → depois (sem "margem"). */}
            {listaVisivel.length > 0 && (
              <View style={styles.listaHeader}>
                <Text style={[styles.listaHeaderText, { flex: 1 }]}>Produto e custo (hoje → depois)</Text>
                <Text style={styles.listaHeaderText}>Lucro a cada R$ 100</Text>
              </View>
            )}
            {listaVisivel.map(r => {
              const faixaMargem = classificarMargem(r.margemNovaMeta, margemMeta);
              const margemColor = faixaMargem === 'acima' ? colors.success : faixaMargem === 'medio' ? colors.warning : colors.error;
              const margemRisco = isMargemBaixa(r.margemNovaMeta, margemMeta);
              const margemNegativa = r.margemNova < 0;
              // Audit P0 (Fase 2 - Fix #6): se dá prejuízo, avisar antes de
              // navegar (Tour v5: no ConfirmDeleteModal com a Precí, igual ao app todo).
              const handlePressProduto = () => {
                if (margemNegativa) { setAbrirPrejuizo({ id: r.id, nome: r.nome, sugerir: margemRisco }); return; }
                abrirProduto(r.id, margemRisco);
              };
              return (
                <TouchableOpacity
                  key={r.id}
                  style={[styles.produtoRow, margemRisco && { backgroundColor: '#fef2f2' }]}
                  onPress={handlePressProduto}
                  accessibilityRole="button"
                  accessibilityLabel={`Ajustar preço de ${r.nome}: lucro a cada 100 reais passa de ${reaisDeCemTxt(r.margemAtual)} para ${reaisDeCemTxt(r.margemNova)}`}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.produtoNome} numberOfLines={1}>{r.nome}</Text>
                    <Text style={styles.produtoDetalhe}>
                      Custo {formatCurrency(r.custoAtual)} → {formatCurrency(r.custoNovo)}
                      {'  '}({r.impacto >= 0 ? '+' : '−'}{formatCurrency(Math.abs(r.impacto))})
                    </Text>
                  </View>
                  <View style={styles.produtoMargens}>
                    <Text style={[styles.margemText, { color: colors.textSecondary }]}>{reaisDeCemTxt(r.margemAtual)}</Text>
                    <Icon name="arrow-right" size={12} color={colors.disabled} />
                    <Text style={[styles.margemText, { color: margemColor, fontFamily: fontFamily.bold }]}>{reaisDeCemTxt(r.margemNova)}</Text>
                  </View>
                  <Icon name="chevron-right" size={16} color={colors.disabled} style={{ marginLeft: 6 }} />
                </TouchableOpacity>
              );
            })}
          </View>
          );
        })()}
      </>
    );
  }

  function renderMetaTab() {
    // Sem vendas no mês o gráfico "Meta vs Realidade" não aparece: o convite
    // para registrar as vendas vai na fala da Precí (uma só por tela).
    const falaDaMeta = metaProdutos.length === 0
      ? { onde: 'nenhum' } // EmptyState com a Precí já fala por ela
      : falaMeta({ resultado: metaResultado, lucro: parseMoneyBROrZero(metaLucro), foraDaMedia: metaForaDaMedia, realizado: faturamentoRealizado });
    return (
      <>
        {/* Tour v5 (prints 194/196): toda dica e aviso da aba é a Precí, uma
            só: no topo antes do resultado (ou se a meta é impossível) e dentro
            do "como chegamos" depois. */}
        {falaDaMeta.onde === 'topo' && (
          <PreciDica texto={falaDaMeta.texto} reacao={falaDaMeta.reacao} tamanho={tamanhoPreci} style={styles.preciTopo} />
        )}

        {/* Ponto de Equilíbrio */}
        {metaProdutos.length > 0 && custoFixoMensal > 0 && (() => {
          // Mesma conta do "Mínimo pra pagar as contas" da Home (com as perdas).
          const pe = calcFaturamentoParaLucro({ fixas: custoFixoMensal, variaveisPerc: totalVarDecimal, cmvPerc: metaCmvPercent, perdasPerc: pcSim.margemSeguranca });
          if (!(pe > 0)) return null;
          return (
            <View style={[styles.metaCard, styles.peCard]}>
              <Text style={styles.peLabel}>Para não ter prejuízo, venda pelo menos</Text>
              <Text style={styles.peValor}>{formatCurrency(pe)}<Text style={styles.peSufixo}>/mês</Text></Text>
              <Text style={styles.peDia}>{formatCurrency(pe / 30)} por dia</Text>
            </View>
          );
        })()}

        {/* Meta input */}
        <View style={styles.metaCard}>
          <Text style={styles.metaCardLabel}>Quanto você quer de lucro limpo por mês?</Text>
          <View style={styles.metaInputRow}>
            <Text style={styles.metaInputPrefix}>R$</Text>
            <TextInput
              style={styles.metaInput}
              value={metaLucro}
              onChangeText={onChangeMeta}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.placeholder}
            />
          </View>

          {/* Quick buttons */}
          <View style={styles.quickRow}>
            {[3000, 5000, 8000, 10000].map(v => (
              <TouchableOpacity
                key={v}
                style={[styles.quickBtn, metaLucro === String(v) && styles.quickBtnActive]}
                onPress={() => onQuickValue(v)}
                accessibilityRole="button"
                accessibilityLabel={`Meta de ${formatCurrency(v)} por mês`}
              >
                {/* Tour v5 (print 194): "R$ 3.000,00" quebrava em duas linhas em 360 dp.
                    Passada final web 1.0.1 (print 077): no navegador o
                    adjustsFontSizeToFit não encolhe e "R$ 3 mil" virava "R$ 3 ...".
                    O campo logo acima já mostra o "R$": o chip diz só "3 mil". */}
                <Text style={[styles.quickBtnText, metaLucro === String(v) && styles.quickBtnTextActive]} numberOfLines={2}>
                  {formatReaisCompacto(v).replace(/^R\$\s/, '')}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Resultado inviável (ingredientes + taxas ≥ 100%): a Precí avisa no
            topo (falaMeta). Tour v5b: quem ficou fora da média (custa mais do
            que o preço) também é ela, dentro do resultado. */}

        {/* Resultado */}
        {metaResultado && !metaResultado.inviavel && (
          <View style={styles.metaResultCard}>
            <Text style={styles.metaResultLabel}>Você precisa faturar</Text>
            <Text style={styles.metaResultBig}>{formatCurrency(metaResultado.faturamentoMensal)}<Text style={styles.metaResultSuffix}>/mês</Text></Text>
            <Text style={styles.metaResultDaily}>{formatCurrency(metaResultado.faturamentoDiario)} por dia</Text>
            <View style={styles.metaResultDivider} />

            {falaDaMeta.onde === 'resultado' && (
              <PreciDica texto={falaDaMeta.texto} reacao={falaDaMeta.reacao} tamanho={tamanhoPreci} style={styles.preciResultado} />
            )}

            {/* Decomposição clara do cálculo */}
            <View style={{ gap: 6, width: '100%' }}>
              <Text style={{ fontSize: 12, fontFamily: fontFamily.bold, color: colors.text, marginBottom: 2 }}>Como chegamos nesse valor:</Text>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ flex: 1, flexShrink: 1, marginRight: 8, fontSize: 11, fontFamily: fontFamily.regular, color: colors.textSecondary }}>Quanto vender no mês</Text>
                <Text style={{ fontSize: 11, fontFamily: fontFamily.bold, color: colors.text }}>{formatCurrency(metaResultado.faturamentoMensal)}</Text>
              </View>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ flex: 1, flexShrink: 1, marginRight: 8, fontSize: 11, fontFamily: fontFamily.regular, color: colors.error }}>− Custo dos ingredientes, com perdas (em média {formatPercent(metaResultado.cmvPercComPerdas ?? metaCmvPercent)})</Text>
                <Text style={{ fontSize: 11, fontFamily: fontFamily.semiBold, color: colors.error }}>-{formatCurrency(metaResultado.cmvValor)}</Text>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ flex: 1, flexShrink: 1, marginRight: 8, fontSize: 11, fontFamily: fontFamily.regular, color: colors.error }}>− Imposto e taxas da venda ({formatPercent(totalVarDecimal)})</Text>
                <Text style={{ fontSize: 11, fontFamily: fontFamily.semiBold, color: colors.error }}>-{formatCurrency(metaResultado.varValor)}</Text>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ flex: 1, flexShrink: 1, marginRight: 8, fontSize: 11, fontFamily: fontFamily.regular, color: colors.error }}>− Contas do mês e seu salário</Text>
                <Text style={{ fontSize: 11, fontFamily: fontFamily.semiBold, color: colors.error }}>-{formatCurrency(custoFixoMensal)}</Text>
              </View>

              <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 4, marginTop: 2, flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: 12, fontFamily: fontFamily.bold, color: colors.success }}>= Lucro limpo</Text>
                <Text style={{ fontSize: 12, fontFamily: fontFamily.bold, color: colors.success }}>{formatCurrency(parseMoneyBROrZero(metaLucro))}/mês</Text>
              </View>
            </View>
          </View>
        )}

        {/* Chart: Meta vs Realidade (mês corrente) ───────────────────────
            Só faz sentido depois que o usuário definiu uma meta válida
            (`metaResultado` calculado e não inviável). Quando não há vendas
            ou não há meta, o componente exibe seu próprio fallback. */}
        {metaResultado && !metaResultado.inviavel && faturamentoRealizado > 0 && (
          <MetaVsRealidadeChart
            metaFaturamento={metaResultado.faturamentoMensal}
            faturamentoRealizado={faturamentoRealizado}
            mesLabel={mesAtual}
          />
        )}

        {/* Empty state */}
        {metaProdutos.length === 0 && !loading && (
          <EmptyState
            icon="package"
            title="Nenhum produto com preço cadastrado"
            description="Cadastre produtos com preço de venda para usar o simulador 'E se?'."
            comPreci="simulador"
          />
        )}

        <View style={{ height: spacing.xl }} />
      </>
    );
  }

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Loader message="Simulando cenários de venda..." />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {loadError && (
        <View style={styles.errorBanner}>
          <Icon name="alert-triangle" size={16} color={colors.error} style={{ marginRight: 8 }} />
          <Text style={styles.errorBannerText}>{loadError}</Text>
          <TouchableOpacity onPress={loadData} style={styles.errorBannerBtn} activeOpacity={0.7}>
            <Text style={styles.errorBannerBtnText}>Tentar de novo</Text>
          </TouchableOpacity>
        </View>
      )}
      {/* Tabs */}
      <View style={[styles.tabsRow, isDesktop && styles.tabsRowDesktop]}>
        {TABS.map(tab => {
          const isActive = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[
                styles.tab,
                isDesktop && styles.tabDesktop,
                isActive && styles.tabActive,
                isActive && isDesktop && styles.tabActiveDesktop,
                isWeb && { cursor: 'pointer' },
              ]}
              onPress={() => setActiveTab(tab.key)}
              activeOpacity={0.7}
            >
              {isDesktop && (
                <Icon
                  name={tab.icon}
                  size={15}
                  color={isActive ? colors.primary : colors.textSecondary}
                  style={{ marginRight: 6 }}
                />
              )}
              <Text style={[
                styles.tabText,
                isDesktop && styles.tabTextDesktop,
                isActive && styles.tabTextActive,
                isActive && isDesktop && styles.tabTextActiveDesktop,
              ]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TelaComTeclado>
      <ScrollView ref={rolagem.ref} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps={TOQUES_COM_TECLADO} {...rolagem.props()}>
        {activeTab === 'ese' ? renderEseTab() : renderMetaTab()}
      </ScrollView>
      </TelaComTeclado>
      <BotoesRolagem rolagem={rolagem} />
      <ConfirmDeleteModal
        visible={!!abrirPrejuizo}
        reacao="prejuizo"
        titulo="Este produto dá prejuízo"
        mensagem={abrirPrejuizo ? `Com essa mudança, o preço de ${abrirPrejuizo.nome} não cobre o custo. Quer abrir o produto para ajustar?` : null}
        confirmLabel="Abrir produto"
        tom="primario"
        semAviso
        onCancel={() => setAbrirPrejuizo(null)}
        onConfirm={() => { const p = abrirPrejuizo; setAbrirPrejuizo(null); if (p) abrirProduto(p.id, p.sugerir); }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, maxWidth: 1000, alignSelf: 'center', width: '100%' },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },

  // ── Tabs ──
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.md,
    gap: 6,
    marginBottom: 0,
    flexWrap: 'wrap',
    paddingTop: spacing.sm,
  },
  tabsRowDesktop: {
    gap: 0,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexWrap: 'nowrap',
    paddingTop: 0,
  },
  tab: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.inputBg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.xs,
  },
  tabDesktop: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderRadius: 0,
    paddingVertical: 10,
    paddingHorizontal: spacing.lg,
    marginRight: spacing.sm,
    marginBottom: 0,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabActiveDesktop: {
    backgroundColor: 'transparent',
    borderBottomColor: colors.primary,
  },
  tabText: {
    fontSize: 11,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  tabTextDesktop: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  tabTextActive: {
    color: '#fff',
  },
  tabTextActiveDesktop: {
    color: colors.primary,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
  },

  // ── "E se?" styles ──
  // Tour v5: a Precí no lugar das caixas de explicação (balão limitado a 720).
  preciTopo: { marginTop: 0, marginBottom: spacing.md },
  preciResultado: { marginTop: 0, marginBottom: spacing.md, alignSelf: 'stretch' },

  controlsCard: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    padding: spacing.md, marginBottom: spacing.md,
    borderWidth: 1, borderColor: colors.border,
  },
  controlLabel: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.text, marginBottom: spacing.sm },
  controlSub: { fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: -6, marginBottom: spacing.sm },

  ajusteRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.sm },
  ajusteChip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border,
  },
  ajusteChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  ajusteChipText: { fontSize: fonts.small, fontFamily: fontFamily.medium, color: colors.textSecondary },
  ajusteChipTextActive: { color: '#fff' },

  customRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  customLabel: { fontSize: fonts.small, color: colors.textSecondary },
  // Tour v5 (print 191): no Android o TextInput tem padding vertical próprio e,
  // com 36 de altura, o número saía cortado em cima.
  customInput: {
    width: 64, height: 40, paddingVertical: 0, paddingHorizontal: 6, textAlignVertical: 'center', includeFontPadding: false,
    borderWidth: 1, borderColor: colors.border,
    borderRadius: borderRadius.sm, textAlign: 'center', fontSize: fonts.regular,
    fontFamily: fontFamily.semiBold, backgroundColor: '#fff',
  },
  customSuffix: { fontSize: fonts.regular, color: colors.textSecondary },

  insumoSelect: {
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: borderRadius.sm,
    backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border,
    marginBottom: 6,
  },
  insumoSelectActive: { backgroundColor: colors.primary + '10', borderColor: colors.primary },
  insumoSelectText: { fontSize: fonts.small, color: colors.textSecondary },
  insumoSelectTextActive: { color: colors.primary, fontFamily: fontFamily.semiBold },

  searchInput: {
    height: 40, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.sm,
    paddingHorizontal: 12, fontSize: fonts.small, backgroundColor: '#fff', marginBottom: 6,
  },
  insumoList: { marginBottom: spacing.sm },

  selectedTag: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.primary + '10', borderRadius: 20,
    paddingHorizontal: 12, paddingVertical: 6, alignSelf: 'flex-start',
    marginBottom: spacing.sm,
  },
  selectedTagText: { fontSize: fonts.small, color: colors.primary, fontFamily: fontFamily.semiBold },

  simularBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.primary, borderRadius: borderRadius.md,
    paddingVertical: 12, marginTop: spacing.sm,
  },
  simularBtnText: { fontSize: fonts.regular, fontFamily: fontFamily.bold, color: '#fff' },

  resultadosCard: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    padding: spacing.md, borderWidth: 1, borderColor: colors.border,
  },
  resultadosTitle: {
    fontSize: fonts.regular, fontFamily: fontFamily.bold, color: colors.text,
  },
  resultadosSub: { fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2, marginBottom: spacing.sm },
  listaHeader: { flexDirection: 'row', alignItems: 'center', paddingBottom: 6, marginBottom: 2, borderBottomWidth: 1, borderBottomColor: colors.border, paddingRight: 22 },
  listaHeaderText: { fontSize: 11, fontFamily: fontFamily.medium, color: colors.textSecondary },

  resumoRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  resumoItem: {
    flex: 1, alignItems: 'center', backgroundColor: colors.background,
    borderRadius: borderRadius.sm, padding: spacing.sm,
  },
  resumoLabel: { fontSize: 11, color: colors.textSecondary, fontFamily: fontFamily.medium, marginBottom: 4 },
  resumoValue: { fontSize: fonts.regular, fontFamily: fontFamily.bold, color: colors.text },

  produtoRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 10, paddingHorizontal: 8, borderRadius: borderRadius.sm,
    borderBottomWidth: 1, borderBottomColor: colors.border + '60',
  },
  produtoNome: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.text },
  produtoDetalhe: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  produtoMargens: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 12 },
  margemText: { fontSize: fonts.small, fontFamily: fontFamily.medium },
  // ── "Meta de Vendas" styles ──
  peCard: { borderLeftWidth: 3, borderLeftColor: colors.warning },
  peLabel: { fontSize: 12, fontFamily: fontFamily.semiBold, color: colors.textSecondary, marginBottom: 4 },
  peValor: { fontSize: 18, fontFamily: fontFamily.bold, color: colors.text },
  peSufixo: { fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary },
  peDia: { fontSize: 13, fontFamily: fontFamily.medium, color: colors.text, marginTop: 2 },

  metaCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metaCardLabel: {
    fontFamily: fontFamily.semiBold,
    fontSize: fonts.regular,
    color: colors.text,
    marginBottom: spacing.sm,
  },

  metaInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.inputBg,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  metaInputPrefix: {
    fontFamily: fontFamily.bold,
    fontSize: fonts.large,
    color: colors.primary,
    marginRight: spacing.sm,
  },
  metaInput: {
    flex: 1,
    fontFamily: fontFamily.bold,
    fontSize: fonts.title,
    color: colors.text,
    paddingVertical: spacing.sm + 4,
    textAlign: 'center',
  },

  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  quickBtn: {
    flex: 1,
    minWidth: 64,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.md,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  quickBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  quickBtnText: {
    fontFamily: fontFamily.medium,
    fontSize: fonts.small,
    color: colors.text,
    textAlign: 'center',
  },
  quickBtnTextActive: {
    color: '#fff',
  },

  metaResultCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
  },
  metaResultLabel: {
    fontFamily: fontFamily.medium,
    fontSize: fonts.regular,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  metaResultBig: {
    fontFamily: fontFamily.bold,
    fontSize: 24,
    color: colors.primary,
  },
  metaResultSuffix: {
    fontFamily: fontFamily.medium,
    fontSize: fonts.regular,
    color: colors.textSecondary,
  },
  metaResultDaily: {
    fontFamily: fontFamily.semiBold,
    fontSize: fonts.regular,
    color: colors.text,
    marginTop: spacing.xs,
  },
  metaResultDivider: {
    width: '60%',
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  metaResultDetail: {
    fontFamily: fontFamily.regular,
    fontSize: fonts.small,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },

  // Table
  tableTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fonts.medium,
    color: colors.text,
    marginBottom: 2,
  },
  tableSubtitle: {
    fontFamily: fontFamily.regular,
    fontSize: fonts.tiny,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: spacing.xs,
  },
  thText: {
    fontFamily: fontFamily.semiBold,
    fontSize: fonts.tiny,
    color: colors.textSecondary,
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.inputBg,
  },
  tableRowInactive: {
    opacity: 0.5,
  },
  tdNome: {
    flex: 1,
    fontFamily: fontFamily.medium,
    fontSize: fonts.small,
    color: colors.text,
  },
  tdText: {
    fontFamily: fontFamily.regular,
    fontSize: fonts.small,
    color: colors.text,
  },
  tdUnidades: {
    fontFamily: fontFamily.bold,
    fontSize: fonts.small,
    color: colors.primary,
  },
  tdInactive: {
    color: colors.disabled,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.md,
    marginTop: spacing.xs,
    borderTopWidth: 2,
    borderTopColor: colors.border,
  },
  totalLabel: {
    fontFamily: fontFamily.bold,
    fontSize: fonts.regular,
    color: colors.text,
  },
  totalValue: {
    fontFamily: fontFamily.bold,
    fontSize: fonts.regular,
    color: colors.primary,
  },

  // Empty state
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyText: {
    fontFamily: fontFamily.semiBold,
    fontSize: fonts.regular,
    color: colors.text,
    marginTop: spacing.md,
  },
  emptySubtext: {
    fontFamily: fontFamily.regular,
    fontSize: fonts.small,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  errorBanner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fee2e2',
    borderLeftWidth: 3, borderLeftColor: colors.error,
    padding: spacing.sm,
    margin: spacing.md, marginBottom: 0,
    borderRadius: borderRadius.sm,
  },
  errorBannerText: {
    flex: 1, fontSize: fonts.small, color: colors.error,
    fontFamily: fontFamily.regular,
  },
  errorBannerBtn: {
    paddingHorizontal: spacing.sm, paddingVertical: 4,
    backgroundColor: colors.error, borderRadius: borderRadius.sm,
    marginLeft: 8,
  },
  errorBannerBtnText: {
    fontSize: fonts.tiny, color: '#fff',
    fontFamily: fontFamily.semiBold, fontWeight: '600',
  },
});
