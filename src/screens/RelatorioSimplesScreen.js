import React, { useState, useCallback, useRef } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Platform, Share, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Icon from '../components/Icon';
import { getDatabase } from '../database/database';
import { colors, spacing, fonts, fontFamily, borderRadius, layout } from '../utils/theme';
import { corDaCategoria } from '../utils/corCategoria';
import { formatCurrency, formatPercentBR, formatNumberBR, converterParaBase, getDivisorRendimento, calcCustoIngrediente, calcCustoPreparo, calcCMVPercentual, safeNum, buildPricingConfig } from '../utils/calculations';
import { mixDeCusto, vendasPorProduto } from '../utils/mixDeCusto';
import {
  calcTendenciaFaturamento, indiceDoMes, precoSugeridoProduto,
  selecionarAtencao, vendeNoPrejuizo, deveSugerirAumento, textoAtencao, frasePoucaMargem, aplicarCustoAtualPreparos, reaisDeCem,
} from '../utils/relatorios';
import { resolverMargemMeta, isMargemBaixa } from '../utils/margemMeta';
import { sincronizarCustosPreparos } from '../services/cascadeRecalc';
import { calcPontoEquilibrio, calcLucroVendaConfig, calcMinimoPorDia, calcSobraMes } from '../utils/breakeven';
import { piorProdutoNoDelivery } from '../utils/deliveryPricing';
import { custoDelivery, embalagemDeliveryDoProduto, extrairImpostoPercentual } from '../utils/deliveryAdapter';
import EmptyState from '../components/EmptyState';
import { rotuloTaxasDaVenda } from '../utils/onboardingV2';
import PreciDica from '../components/preci/PreciDica';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import { veredictoDoMes } from '../utils/preciRelatorios';
import Loader from '../components/Loader';
import usePersistedState from '../hooks/usePersistedState';
import { custosDosCombos, combosComoLinhasRelatorio } from '../utils/combosCusto';
import { openPrintableHTML } from '../utils/openPrintableHTML';
import BotoesRolagem, { useRolagemWeb } from '../components/web/BotoesRolagem';
import { hitSlopPara } from '../utils/alvoToque';


// Meta (fração) → "15%" / "17,5%" pro texto compartilhado.
function metaTxt(meta) {
  const pct = Math.round(resolverMargemMeta(meta) * 1000) / 10;
  return formatPercentBR(pct, Number.isInteger(pct) ? 0 : 1);
}


function escapeHtml(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function textoTendencia(t) {
  const periodo = `De ${t.mesDe} para ${t.mesPara}`;
  if (t.direcao === 'estavel') {
    return `${periodo}, seu faturamento ficou estável em ${formatCurrency(t.valorPara)}.`;
  }
  return `${periodo}, seu faturamento ${t.direcao} ${t.variacaoTexto}% (de ${formatCurrency(t.valorDe)} para ${formatCurrency(t.valorPara)}).`;
}

// UX 16/12/2026: bloco de detalhe recolhível (fechado por padrão). Para quem
// acabou de chegar, o resumo no topo basta; gráfico e tabela ficam a um toque.
function SecaoRecolhivel({ titulo, icone, children }) {
  const [aberta, setAberta] = useState(false);
  return (
    <View style={styles.card}>
      <TouchableOpacity
        style={styles.secaoHeader}
        onPress={() => setAberta(a => !a)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityState={{ expanded: aberta }}
        accessibilityLabel={aberta ? `Recolher ${titulo}` : `Ver ${titulo}`}
      >
        <Icon name={icone} size={18} color={colors.textSecondary} style={styles.cardIcon} />
        <Text style={styles.secaoTitle}>{titulo}</Text>
        <Icon name={aberta ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
      </TouchableOpacity>
      {aberta && <View style={{ marginTop: spacing.sm }}>{children}</View>}
    </View>
  );
}

// Sessão 28.40: prop `embedded` — quando true, renderizado dentro do
// RelatoriosHubScreen (sem header próprio).
export default function RelatorioSimplesScreen({ navigation, embedded = false }) {
  // Tour v5 (278): setas de rolagem no web (nem todo mundo tem mouse com bolinha).
  const rolagem = useRolagemWeb();
  // Rodada 5 (H23/H24): abre o MESMO editor de tela cheia da Home (rota
  // ProdutoForm, registrada na pilha do Início e na das ferramentas), empilhado
  // sobre o relatório: voltar/cancelar/salvar retorna ao relatório. Antes ia para
  // a aba Produtos e abria o modal "Editar produto" de lá.
  // 2ª rodada web 26/12: com returnTo o voltar do computador (WebHeader) volta
  // ao Relatório, como já faz o caminho do ingrediente; antes caía em Produtos.
  const abrirProduto = (id) => navigation.navigate('ProdutoForm', { id, returnTo: 'Relatorios' });
  // Computador (>= 1024): resumo e "para onde vai o dinheiro" lado a lado.
  const { isDesktop } = useResponsiveLayout();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [perfilNome, setPerfilNome] = useState('');
  const [loadError, setLoadError] = useState(null);
  // Lista bruta de categorias do BD (para renderizar chips)
  const [categorias, setCategorias] = useState([]);
  // Filtro persistido entre sessões. 'todas' = sem filtro (default).
  // Quando filtrado por categoria, guarda o id da categoria como número.
  // Tour v6 (171): `filtroLido` — o filtro salvo chega do AsyncStorage depois
  // da 1ª renderização. Antes a tela já carregava com 'todas' e, quando o
  // filtro salvo ("Bolos") chegava, a recarga era pulada (carga em andamento):
  // chip "Bolos" com os números da loja toda.
  const [filtroCategoria, setFiltroCategoria, filtroLido] = usePersistedState('relatorioSimples.filtroCategoria', 'todas');
  // Filtro em vigor na carga atual (a função lê este, não o da closure).
  const filtroRef = useRef(filtroCategoria);
  filtroRef.current = filtroCategoria;
  const recarregarRef = useRef(false);

  // Sessão 28.42: dedup — evita re-fetch quando focus event dispara várias vezes
  // em sequência ou quando user troca de aba interna sem precisar de reload novo.
  const lastLoadRef = useRef(0);
  const loadingRef = useRef(false);
  const lastFilterRef = useRef(null);
  const MIN_RELOAD_MS = 3000;

  useFocusEffect(useCallback(() => {
    const now = Date.now();
    // Se o filtro mudou, sempre recarrega (semântica do filtro)
    if (!filtroLido) return;
    const filterChanged = lastFilterRef.current !== filtroCategoria;
    if (loadingRef.current) {
      // Filtro mudou no meio da carga: carrega de novo ao terminar.
      if (filterChanged) recarregarRef.current = true;
      return;
    }
    if (!filterChanged && (now - lastLoadRef.current) < MIN_RELOAD_MS) return;
    lastFilterRef.current = filtroCategoria;
    lastLoadRef.current = now;
    loadData();
  }, [filtroCategoria, filtroLido]));

  async function loadData() {
    const filtroCategoria = filtroRef.current;
    lastFilterRef.current = filtroCategoria;
    setLoadError(null);
    try {
      loadingRef.current = true;
      setLoading(true);
      const db = await getDatabase();

      // Load ALL data in a single parallel batch
      // Sessão 28.47 — bug #13: nome_negocio vive na tabela `perfil`, não em
      // `configuracao`. Antes lia de configuracao (campo inexistente) → caía
      // sempre no fallback "Meu Negócio" no PDF, mesmo com perfil cadastrado.
      // Tour v6 (B4, ~10 s): antes eram 4 levas em fila (perfil → base →
      // combos → delivery), cada SQL uma ida ao servidor. Agora tudo sai numa
      // leva só; as leituras com o MESMO texto da sincronização das receitas
      // base (embalagens, ingredientes, receitas) dividem a ida em voo.
      const perfilP = Promise.resolve(db.getAllAsync('SELECT * FROM perfil')).then((perfil) => {
        if (perfil && perfil[0] && perfil[0].nome_negocio) setPerfilNome(perfil[0].nome_negocio);
        else setPerfilNome('Meu negócio');
      }).catch((e) => {
        console.warn('[RelatorioSimples.perfilNome]', e);
        setPerfilNome('Meu negócio');
      });
      const combosP = filtroCategoria === 'todas'
        ? Promise.all([
          db.getAllAsync('SELECT * FROM delivery_combos'),
          db.getAllAsync('SELECT * FROM delivery_combo_itens'),
          Promise.resolve(db.getAllAsync('SELECT * FROM embalagens')).catch(() => []),
          Promise.resolve(db.getAllAsync('SELECT * FROM materias_primas')).catch(() => []),
          Promise.resolve(db.getAllAsync('SELECT * FROM preparos')).catch(() => []),
          Promise.resolve(db.getAllAsync('SELECT * FROM delivery_produtos')).catch(() => []),
          Promise.resolve(db.getAllAsync('SELECT * FROM delivery_produto_itens')).catch(() => []),
          Promise.resolve(db.getAllAsync('SELECT id, custo FROM delivery_adicionais')).catch(() => []),
        ]).catch(() => null)
        : Promise.resolve(null);
      const deliveryP = Promise.all([
        db.getAllAsync('SELECT produto_id, plataforma_id, preco_venda FROM produto_preco_delivery'),
        db.getAllAsync('SELECT * FROM delivery_config WHERE ativo = 1'),
        db.getAllAsync('SELECT * FROM embalagens'),
      ]).catch(() => null);

      // Custo das receitas base refeito dos preços atuais (o gravado pode estar
      // velho), igual à tela do produto. Falha → null → usa o custo gravado.
      const [fixas, variaveis, fat, configRows, prods, allIngs, allEmbs, allPrepsGravados, cats, custosPreparos, vendasRows] = await Promise.all([
        db.getAllAsync('SELECT * FROM despesas_fixas'),
        db.getAllAsync('SELECT * FROM despesas_variaveis'),
        db.getAllAsync('SELECT * FROM faturamento_mensal'),
        db.getAllAsync('SELECT * FROM configuracao'),
        db.getAllAsync('SELECT * FROM produtos'),
        db.getAllAsync('SELECT pi.produto_id, pi.quantidade_utilizada, mp.preco_por_kg, mp.unidade_medida FROM produto_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id'),
        db.getAllAsync('SELECT pe.produto_id, pe.quantidade_utilizada, em.preco_unitario FROM produto_embalagens pe JOIN embalagens em ON em.id = pe.embalagem_id'),
        db.getAllAsync('SELECT pp.produto_id, pp.preparo_id, pp.quantidade_utilizada, pr.custo_por_kg, pr.unidade_medida FROM produto_preparos pp JOIN preparos pr ON pr.id = pp.preparo_id'),
        db.getAllAsync('SELECT * FROM categorias_produtos ORDER BY nome'),
        sincronizarCustosPreparos(db).catch(() => null),
        // Tour v5b: pesa a média de custo pelas vendas (utils/mixDeCusto).
        Promise.resolve(db.getAllAsync('SELECT produto_id, quantidade FROM vendas')).catch(() => []),
        perfilP,
      ]);
      const allPreps = aplicarCustoAtualPreparos(allPrepsGravados, custosPreparos);
      setCategorias(cats || []);
      const lucroDesejado = configRows?.[0]?.lucro_desejado || 0;
      // Meta de margem da conta (lucro_desejado; 15% se vazio) — fonte única.
      const margemMeta = resolverMargemMeta(configRows?.[0]?.lucro_desejado);

      const totalFixas = fixas.reduce((a, d) => a + safeNum(d.valor), 0);
      const mesesComFat = fat.filter(f => safeNum(f.valor) > 0);
      const fatMedio = mesesComFat.length > 0
        ? mesesComFat.reduce((a, f) => a + safeNum(f.valor), 0) / mesesComFat.length
        : 0;
      // Mesma config do "Preço sugerido" da tela do produto (markup do Financeiro),
      // e dela saem os % do lucro: custos do mês, custos por venda e perdas.
      const pricingConfig = buildPricingConfig({ cfgs: configRows, fixas, vars: variaveis, fat });
      const dfPerc = pricingConfig.despFixasPerc;
      const totalVar = pricingConfig.despVarPerc;
      const perdasPerc = pricingConfig.margemSeguranca;

      // Build lookup maps
      const ingsByProd = {};
      allIngs.forEach(i => { (ingsByProd[i.produto_id] = ingsByProd[i.produto_id] || []).push(i); });
      const embsByProd = {};
      allEmbs.forEach(e => { (embsByProd[e.produto_id] = embsByProd[e.produto_id] || []).push(e); });
      const prepsByProd = {};
      allPreps.forEach(p => { (prepsByProd[p.produto_id] = prepsByProd[p.produto_id] || []).push(p); });

      // Aplica filtro de categoria persistido. 'todas' mantém o conjunto completo;
      // qualquer outro valor restringe o agregado (insights, ponto de equilíbrio, etc.)
      // aos produtos da categoria escolhida — produtos sem categoria são excluídos
      // quando há filtro ativo, evitando ruído nos números traduzidos.
      // Produto sem receita (do cardápio, ainda sem ingrediente) fica fora: custo 0 inventaria lucro.
      const temReceita = (p) => !!((ingsByProd[p.id] || []).length || (prepsByProd[p.id] || []).length || (embsByProd[p.id] || []).length);
      const prodsFiltrados = (filtroCategoria === 'todas'
        ? prods
        : prods.filter(p => p.categoria_id === filtroCategoria)).filter(temReceita);

      const produtos = prodsFiltrados.map(p => {
        const custoIng = (ingsByProd[p.id] || []).reduce((a, i) => {
          return a + calcCustoIngrediente(i.preco_por_kg || 0, i.quantidade_utilizada, i.unidade_medida, i.unidade_medida);
        }, 0);
        const custoPr = (prepsByProd[p.id] || []).reduce((a, pp) => {
          return a + calcCustoPreparo(pp.custo_por_kg || 0, pp.quantidade_utilizada, pp.unidade_medida || 'g');
        }, 0);
        const custoEmb = (embsByProd[p.id] || []).reduce((a, e) => a + (e.preco_unitario || 0) * e.quantidade_utilizada, 0);

        const custoTotal = safeNum(custoIng) + safeNum(custoPr) + safeNum(custoEmb);
        const divisor = getDivisorRendimento(p);
        const custoUn = divisor > 0 ? safeNum(custoTotal / divisor) : 0;
        const precoVenda = safeNum(p.preco_venda);
        const despFixasVal = safeNum(precoVenda * dfPerc);
        const despVarVal = safeNum(precoVenda * totalVar);
        const perdasVal = safeNum(custoUn * perdasPerc);
        // Lucro com TUDO tirado, perdas inclusive (a conta da Home e do preço).
        const venda = calcLucroVendaConfig(precoVenda, custoUn, pricingConfig);
        const lucro = precoVenda > 0 ? venda.lucro : -(custoUn + perdasVal);
        const margem = venda.margem;

        const precoSugerido = precoSugeridoProduto(custoUn, p, pricingConfig);

        return { ...p, custoUn, precoVenda, lucro, margem, margemParaMeta: venda.margemParaMeta, margemReais: lucro, despFixasVal, despVarVal, perdasVal, precoSugerido };
      });

      // Rodada 6 (pedido do F3): combos entram SÓ na lista "Preço de cada
      // produto" (não nas médias do topo, para não contar o produto duas vezes).
      // Mesma conta de custo do Ranking; lucro pela calcLucroVendaConfig.
      let linhasCombos = [];
      if (filtroCategoria === 'todas') {
        try {
          const lidos = await combosP;
          if (!lidos) throw new Error('combos indisponíveis');
          const [combos, comboItens, embs, mps, prepsGravados, dps, dpItens, adds] = lidos;
          // Lido junto com a sincronização: aplica o custo atual de cada
          // receita base (o mesmo valor que ela acabou de gravar).
          const preps = (Array.isArray(prepsGravados) ? prepsGravados : []).map((pr) => {
            const c = custosPreparos && typeof custosPreparos.get === 'function' ? custosPreparos.get(pr.id) : null;
            return c ? { ...pr, custo_por_kg: c.custo_por_kg } : pr;
          });
          const custos = custosDosCombos({
            produtos: produtos.map((p) => ({ ...p, custoUnitario: p.custoUn })),
            combos, comboItens, embalagens: embs, materias: mps, preparos: preps,
            deliveryProdutos: dps, deliveryProdutoItens: dpItens, adicionais: adds,
          });
          linhasCombos = combosComoLinhasRelatorio(custos, pricingConfig);
        } catch (e) { /* sem combos: relatório segue só com produtos */ }
      }

      // Load delivery data — preços salvos por produto × plataforma e as
      // plataformas ativas (comissão = delivery_config.taxa_plataforma + ...).
      // Antes lia delivery_produtos (produtos SÓ de delivery, sem produto_id,
      // preco_delivery nem comissao_percent) e o insight nunca aparecia.
      let precosDelivery = [];
      let plataformasDelivery = [];
      let embalagensCatalogo = [];
      try {
        const lidosDelivery = await deliveryP;
        if (lidosDelivery) [precosDelivery, plataformasDelivery, embalagensCatalogo] = lidosDelivery;
      } catch (e) { /* sem delivery: insight fica de fora */ }

      // Build insights
      const produtosComPreco = produtos.filter(p => p.precoVenda > 0);
      // Tour v5b (prints 047, 065): média de custo pesada pelas vendas; sem
      // vendas, produto que custa mais que o preço não arrasta a média
      // (a MESMA conta da Home e da Meta do Simulador).
      const mix = mixDeCusto(
        produtosComPreco.map((p) => ({ id: p.id, nome: p.nome, custo: p.custoUn, preco: p.precoVenda })),
        vendasPorProduto(vendasRows),
      );

      // --- Resumo Geral (para cada R$10) ---
      // CMV: média ponderada pelo preço de venda de cada produto
      // Fixas e Variáveis: dados financeiros reais configurados pelo usuário
      let resumo = null;
      if (fatMedio > 0 && produtosComPreco.length > 0) {
        // Ingredientes com as perdas (o que estraga também sai do caixa): o
        // lucro daqui fecha com o "Sobra" da Home e da lista de produtos.
        const percIng = mix.perc * (1 + perdasPerc);
        const percFixas = dfPerc;
        const percVar = totalVar;
        const percLucro = 1 - percIng - percFixas - percVar;

        // #5: de cada R$ 100 (mesma régua do topo e da Home), somando R$ 100.
        // Tour 14: reais inteiros pelo maior resto (reaisDeCem), a MESMA conta
        // da Home: antes o lucro "fechava a conta" sozinho e dava R$ 17 aqui
        // contra R$ 16 na Home.
        const cem = reaisDeCem({ ingredientes: percIng, fixas: percFixas, variaveis: percVar });
        const ingInt = cem.ingredientes;
        const fixInt = cem.fixas;
        const varInt = cem.variaveis;
        const lucroInt = cem.lucro;
        resumo = {
          ingredientes: String(ingInt),
          fixas: String(fixInt),
          variaveis: String(varInt),
          // Tour v6 (B4): o mesmo rótulo da fatia no resumo do Financeiro
          // ("Taxas da maquininha e Pix" sem imposto em %).
          rotuloVariaveis: rotuloTaxasDaVenda(variaveis),
          lucro: String(Math.abs(lucroInt)),
          lucroPositivo: lucroInt > 0,
          percIng, percFixas, percVar, percLucro,
          fatMedio,
          totalFixas,
          // Tour 10 (D13/L09): o lucro do mês é a MESMA conta da Home
          // (calcSobraMes: vendas − contas − taxas − ingredientes com perdas).
          lucroMes: calcSobraMes({
            faturamento: fatMedio, fixas: totalFixas, variaveisPerc: totalVar,
            cmvPerc: mix.perc,
            perdasPerc, temProdutos: true,
          }).sobra,
        };
      }

      // --- Melhores produtos (top 3 por margem em R$) ---
      const melhores = [...produtosComPreco]
        .filter(p => p.margemReais > 0)
        .sort((a, b) => b.margemReais - a.margemReais)
        .slice(0, 3);

      // --- Atenção: margem abaixo da meta (utils/margemMeta) ---
      // Inclui prejuízo (margem negativa); pior primeiro.
      const atencao = selecionarAtencao(produtosComPreco, margemMeta);

      // --- Ponto de equilíbrio ---
      // Audit 09/09 [B11]: antes dividia as fixas pela margem LÍQUIDA média
      // (que já desconta os fixos %) → número 1,5–2,5× maior que Home/Simulador/
      // FAQ. Agora usa a MESMA conta da Home: fixas / (1 − variáveis% − CMV%),
      // com CMV médio = Σ custo / Σ preço dos produtos com preço (calcCMVPercentual).
      let pontoEquilibrio = null;
      if (totalFixas > 0 && produtosComPreco.length > 0) {
        const cmvPercPE = mix.perc;
        const peMensal = calcPontoEquilibrio({ fixas: totalFixas, variaveisPerc: totalVar, cmvPerc: cmvPercPE, perdasPerc });
        if (peMensal > 0) {
          const peDiario = peMensal / 30;
          // Rodada 5 (D07/H17): sem escolher um produto qualquer; unidades
          // pelo preço médio de todos os produtos com preço.
          const precoMedio = produtosComPreco.reduce((a, p) => a + p.precoVenda, 0) / produtosComPreco.length;
          pontoEquilibrio = {
            valorDiario: peDiario,
            valorMensal: peMensal,
            qtdMedia: precoMedio > 0 ? Math.ceil(peDiario / precoMedio) : 0,
          };
        }
      }

      // --- Delivery vs Balcão ---
      // Lucro no preço SALVO de cada plataforma ativa, com a conta de "Preços do
      // Delivery" (calcLucroDeliveryLiquido): custo no delivery × (1 + perdas),
      // custos do mês, imposto, comissão/taxas da plataforma, cupom e frete.
      let deliveryInsight = null;
      if (Array.isArray(precosDelivery) && precosDelivery.length > 0 && Array.isArray(plataformasDelivery) && plataformasDelivery.length > 0) {
        const pior = piorProdutoNoDelivery({
          produtos: produtosComPreco.map((p) => {
            const emb = embalagemDeliveryDoProduto(p, embalagensCatalogo || []);
            return {
              id: p.id,
              nome: p.nome,
              lucro: p.lucro,
              // Contas do mês no delivery = o R$ da unidade no balcão (bug 12/2026).
              precoBalcao: p.precoVenda,
              custoDelivery: custoDelivery({ cmv: p.custoUn, embalagemDeliveryPreco: emb.preco, embalagemDeliveryQtd: emb.qtd }),
            };
          }),
          precosDelivery,
          plataformas: plataformasDelivery,
          contexto: {
            fixoPerc: dfPerc,
            impostoPerc: extrairImpostoPercentual(variaveis),
            margemSegurancaPerc: perdasPerc,
          },
        });
        if (pior) {
          deliveryInsight = {
            produto: pior.produto,
            plataforma: pior.plataforma,
            percentMenos: pior.diffPercent.toFixed(0),
          };
        }
      }

      // --- Tendência: dois meses reais mais recentes, sem projeção ---
      // faturamento_mensal só tem `mes` ('Jan'..'Dez') e `valor` (não há `ano`).
      const tendencia = calcTendenciaFaturamento(fat);

      // --- Histórico de faturamento (ordem do calendário) ---
      const historicoFaturamento = [...fat]
        .filter(f => indiceDoMes(f.mes) >= 0)
        .sort((a, b) => indiceDoMes(a.mes) - indiceDoMes(b.mes))
        .map(f => ({ label: String(f.mes), valor: safeNum(f.valor) }));

      // --- Top 5 produtos por lucro absoluto (margemReais) ---
      const topProdutos = [...produtosComPreco]
        .filter(p => p.margemReais > 0)
        .sort((a, b) => b.margemReais - a.margemReais)
        .slice(0, 5)
        .map(p => ({
          nome: p.nome,
          lucro: p.margemReais,
          margem: p.margem,
        }));

      // --- Sessão 28.8 — Precificação detalhada por produto ---
      // Para cada produto: nome, CMV (custo unitário), preço venda, lucro,
      // margem %, markup. Ordenado por nome para fácil consulta.
      const precificacao = [...produtosComPreco, ...linhasCombos]
        .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || '')))
        .map(p => ({
          id: p.id,
          isCombo: !!p.isCombo,
          nome: p.nome,
          categoria_id: p.categoria_id,
          cmv: p.custoUn,                       // custo dos ingredientes/preparos/embalagens
          custoTotal: p.custoUn + p.perdasVal + p.despFixasVal + p.despVarVal, // custo + perdas + rateio
          precoVenda: p.precoVenda,
          lucro: p.margemReais,
          margem: p.margem,
          margemParaMeta: p.margemParaMeta,
          markup: p.custoUn > 0 ? p.precoVenda / p.custoUn : 0,
        }));

      // --- Margem média por categoria (top 5) ---
      const catsMap = {};
      (cats || []).forEach(c => { catsMap[c.id] = c.nome; });
      const margemPorCat = {};
      // Tour desktop v6 (085): produto sem categoria ficava fora (o Brigadeiro
      // no prejuízo não aparecia em barra nenhuma). Agora entra em "Sem categoria".
      produtosComPreco.forEach(p => {
        const key = p.categoria_id && catsMap[p.categoria_id] ? p.categoria_id : '__sem__';
        if (!margemPorCat[key]) margemPorCat[key] = { nome: key === '__sem__' ? 'Sem categoria' : catsMap[key], soma: 0, count: 0 };
        margemPorCat[key].soma += p.margem;
        margemPorCat[key].count += 1;
      });
      // Tour v7 desktop (060): combos (com preço e itens) entram como a linha
      // "Combos" — a mesma conta de lucro de cada combo da lista de preços.
      // Só sem filtro: combo não tem categoria de produto.
      if (linhasCombos.length > 0) {
        margemPorCat.__combos__ = {
          nome: 'Combos',
          soma: linhasCombos.reduce((a, c) => a + (Number(c.margem) || 0), 0),
          count: linhasCombos.length,
        };
      }
      const margemPorCategoria = Object.values(margemPorCat)
        .map(c => ({ nome: c.nome, margem: c.count > 0 ? c.soma / c.count : 0 }))
        .sort((a, b) => b.margem - a.margem)
        // Top 5, mas categoria no prejuízo nunca fica de fora.
        .filter((c, i) => i < 5 || c.margem < 0);

      setData({
        resumo,
        precificacao,
        melhores,
        atencao,
        margemMeta,
        pontoEquilibrio,
        deliveryInsight,
        tendencia,
        // Sessão 28.8 — historicoFaturamento removido do JSX (já está no Painel/Financeiro)
        // mantido no objeto para retrocompatibilidade se alguém quiser readicionar
        historicoFaturamento,
        topProdutos,
        margemPorCategoria,
        totalProdutos: produtos.length,
        produtosComPreco: produtosComPreco.length,
      });
    } catch (e) {
      console.error('[RelatorioSimples.loadData]', e);
      // Auditoria Play 12/2026: mensagem técnica crua (e.message) não vai para a tela.
      setLoadError('Não foi possível gerar o relatório. Confira a internet e tente de novo.');
    } finally {
      loadingRef.current = false;
      if (recarregarRef.current || filtroRef.current !== filtroCategoria) {
        recarregarRef.current = false;
        lastLoadRef.current = Date.now();
        loadData();
      } else {
        setLoading(false);
      }
    }
  }

  // Tour v6 (B4, conf-mobile 065): trocar o chip de categoria não volta a
  // tela inteira para o carregamento; o relatório anterior fica e um aviso
  // discreto mostra que os números estão sendo refeitos. Só a 1ª carga
  // (sem nada para mostrar) usa a tela de carregamento.
  const atualizando = loading && !!data;
  if (loading && !data) {
    return (
      <View style={styles.loadingContainer}>
        <Loader message="Traduzindo seus números em palavras..." />
      </View>
    );
  }

  // Monta um texto resumido (período, faturamento, top 3, alertas) para o Share nativo.
  function construirTextoResumido() {
    if (!data) return '';
    const linhas = [];
    linhas.push(`Relatório Precificaí · ${perfilNome || 'Meu negócio'}`);
    linhas.push(new Date().toLocaleDateString('pt-BR'));
    linhas.push('');

    if (data.resumo) {
      linhas.push('Resumo (de cada R$ 100 que você vende):');
      linhas.push(`• R$ ${data.resumo.ingredientes} ingredientes e embalagens`);
      linhas.push(`• R$ ${data.resumo.fixas} contas do mês e seu salário`);
      linhas.push(`• R$ ${data.resumo.variaveis} ${((r) => r.charAt(0).toLowerCase() + r.slice(1))(data.resumo.rotuloVariaveis || 'Imposto e taxas da venda')}`);
      linhas.push(`• R$ ${data.resumo.lucro} ${data.resumo.lucroPositivo ? 'de lucro' : '(prejuízo)'}`);
      if (data.resumo.fatMedio > 0) {
        linhas.push(`Faturamento médio: ${formatCurrency(data.resumo.fatMedio)}/mês`);
      }
      linhas.push('');
    }

    if (data.melhores && data.melhores.length > 0) {
      linhas.push(`Top ${data.melhores.length} produtos (lucro por unidade):`);
      data.melhores.forEach((p, i) => {
        linhas.push(`${i + 1}. ${p.nome}: ${formatCurrency(p.margemReais)}`);
      });
      linhas.push('');
    }

    if (data.atencao && data.atencao.length > 0) {
      const noPrejuizo = data.atencao.filter(vendeNoPrejuizo).length;
      linhas.push(noPrejuizo > 0
        ? `Alertas: ${data.atencao.length} produto(s) com margem abaixo da meta (${metaTxt(data.margemMeta)}), ${noPrejuizo} vendido(s) no prejuízo.`
        : `Alertas: ${data.atencao.length} produto(s) com margem abaixo da meta (${metaTxt(data.margemMeta)}).`);
      data.atencao.slice(0, 3).forEach(p => {
        linhas.push(vendeNoPrejuizo(p)
          ? `• ${p.nome}: você perde ${formatCurrency(Math.abs(p.lucro))} a cada venda`
          : `• ${p.nome} (${formatCurrency(p.precoVenda)})`);
      });
      linhas.push('');
    }

    linhas.push('Gerado por Precificaí · www.precificaiapp.com');
    return linhas.join('\n');
  }

  async function handleShare() {
    try {
      const message = construirTextoResumido();
      await Share.share({ message, title: 'Relatório Precificaí' });
    } catch (e) {
      console.error('[RelatorioSimples.share]', e);
    }
  }

  function baixarRelatorio() {
    if (!data) return;

    const sections = [];

    if (data.resumo) {
      sections.push({
        title: 'Resumo geral',
        text: `De cada R$ 100 que você vende (média de todos os produtos), R$ ${data.resumo.ingredientes} vão para ingredientes e embalagens, R$ ${data.resumo.fixas} para as contas do mês, R$ ${data.resumo.variaveis} para as taxas de cada venda e ${data.resumo.lucroPositivo ? 'sobram' : 'faltam'} R$ ${data.resumo.lucro} ${data.resumo.lucroPositivo ? 'de lucro' : '(prejuízo)'}.`,
      });
    }

    if (data.melhores && data.melhores.length > 0) {
      sections.push({
        title: 'Seus melhores produtos',
        text: data.melhores.map((p, i) =>
          i === 0
            ? `${p.nome} é seu campeão: você ganha ${formatCurrency(p.margemReais)} a cada unidade vendida.`
            : `${p.nome}: lucro de ${formatCurrency(p.margemReais)} por unidade.`
        ).join(' '),
      });
    }

    if (data.atencao && data.atencao.length > 0) {
      sections.push({
        title: 'Atenção',
        text: data.atencao.slice(0, 5).map(textoAtencao).join(' '),
      });
    }

    if (data.pontoEquilibrio) {
      let peText = `Você precisa vender pelo menos ${formatCurrency(data.pontoEquilibrio.valorDiario)} por dia para não ter prejuízo.`;
      if (data.pontoEquilibrio.qtdMedia > 0) {
        peText += ` São cerca de ${data.pontoEquilibrio.qtdMedia} unidades por dia, somando todos os produtos.`;
      }
      sections.push({ title: 'Ponto de equilíbrio', text: peText });
    }

    if (data.deliveryInsight) {
      sections.push({
        title: 'Delivery x balcão',
        text: `No ${data.deliveryInsight.plataforma || 'delivery'}, seu ${data.deliveryInsight.produto} rende ${data.deliveryInsight.percentMenos}% menos que no balcão por causa das taxas.`,
      });
    }

    if (data.tendencia) {
      sections.push({
        title: 'Tendência',
        text: textoTendencia(data.tendencia),
      });
    }

    // Sessão 28.17: HTML enriquecido pra ficar mais próximo visualmente do que aparece na tela
    // (KPIs em destaque, cards coloridos, melhores/atenção em listas, etc).
    const formatBR = (v) => typeof v === 'number' ? formatNumberBR(v, 2) : v;
    const topLista = (data.topProdutos || []).slice(0, 5);
    const melhoresHtml = topLista.map((p, i) => `
      <li style="margin: 6px 0; padding: 8px 12px; background: #ecfdf5; border-left: 3px solid #16a34a; border-radius: 4px;">
        <strong>${i+1}. ${escapeHtml(p.nome || '')}</strong>
        <span style="color: #16a34a; float: right;">+${formatCurrency(p.lucro || 0)}/un</span>
      </li>
    `).join('');
    const atencaoHtml = (data.atencao || []).slice(0, 5).map(p => `
      <li style="margin: 6px 0; padding: 8px 12px; background: #fef2f2; border-left: 3px solid #dc2626; border-radius: 4px;">
        <strong>${escapeHtml(p.nome || '')}</strong>
        <span style="color: #6b7280; float: right;">${vendeNoPrejuizo(p)
          ? `<span style="color: #dc2626; font-weight: 700;">perde ${formatCurrency(Math.abs(p.lucro))} por venda</span>`
          : `${formatCurrency(p.precoVenda || 0)} (custo ${formatCurrency(p.custoUn || 0)})`}</span>
      </li>
    `).join('');

    // Sessão 28.39: GRÁFICO DE BARRAS CSS — top 8 produtos por margem.
    // Sem libs externas (CSS puro funciona em window.print). Cada barra é um
    // div com width proporcional ao maior valor.
    const todosProdutosOrdenados = [...(data.precificacao || [])]
      .filter(p => Number(p.lucro) > 0)
      .sort((a, b) => Number(b.lucro) - Number(a.lucro))
      .slice(0, 10);
    const maxMargem = todosProdutosOrdenados.length > 0
      ? Math.max(...todosProdutosOrdenados.map(p => Number(p.lucro) || 0))
      : 1;
    const graficoMargemHtml = todosProdutosOrdenados.length > 0 ? `
      <div class="card">
        <h3>Lucro por unidade (top ${todosProdutosOrdenados.length})</h3>
        <p style="color: #6b7280; margin: 0 0 12px 0; font-size: 13px;">
          Lucro de cada unidade vendida, depois de pagar tudo.
        </p>
        ${todosProdutosOrdenados.map(p => {
          const valor = Number(p.lucro) || 0;
          const percent = maxMargem > 0 ? (valor / maxMargem) * 100 : 0;
          return `
            <div style="margin: 8px 0;">
              <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 4px;">
                <span style="color: #1f2937; font-weight: 500;">${escapeHtml(p.nome || '')}</span>
                <span style="color: #16a34a; font-weight: 700;">${formatCurrency(valor)}</span>
              </div>
              <div style="background: #f3f4f6; border-radius: 4px; height: 14px; overflow: hidden;">
                <div style="width: ${percent.toFixed(1)}%; height: 100%; background: linear-gradient(90deg, #004d47, #00897b); -webkit-print-color-adjust: exact; print-color-adjust: exact;"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    ` : '';

    // Filtro de categoria — destaque visual no topo do PDF se aplicável.
    const _categoriaAtivaNomeNoPdf = filtroCategoria === 'todas'
      ? null
      : (categorias.find(c => c.id === filtroCategoria)?.nome || null);
    const filtroCatHtml = _categoriaAtivaNomeNoPdf
      ? `<div style="background: #fef3c7; border-left: 3px solid #f59e0b; padding: 10px 14px; border-radius: 4px; margin-bottom: 14px; -webkit-print-color-adjust: exact; print-color-adjust: exact;">
          <strong style="color: #92400e;">Filtrado por categoria:</strong>
          <span style="color: #78350f;"> ${escapeHtml(_categoriaAtivaNomeNoPdf)}</span>
        </div>`
      : '';
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Relatório Precificaí · ${escapeHtml(perfilNome)}</title>
    <style>
      * { box-sizing: border-box; }
      body { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; max-width: 820px; margin: 0 auto; padding: 24px; color: #1f2937; background: #f9fafb; }
      .header { background: linear-gradient(135deg, #004d47 0%, #00695c 100%); color: white; padding: 28px 32px; border-radius: 12px; margin-bottom: 20px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .header h1 { margin: 0 0 6px 0; font-size: 32px; font-weight: 800; letter-spacing: -0.5px; }
      .header .sub { margin: 0; opacity: 0.92; font-size: 15px; }
      .header .date { margin: 8px 0 0 0; opacity: 0.78; font-size: 13px; }
      .kpi-row { display: flex; gap: 12px; margin-bottom: 20px; flex-wrap: wrap; }
      .kpi { flex: 1 1 160px; background: white; padding: 16px; border-radius: 10px; border: 1px solid #e5e7eb; }
      .kpi-label { font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px; }
      .kpi-value { font-size: 22px; font-weight: 800; color: #004d47; }
      .card { background: white; border: 1px solid #e5e7eb; border-radius: 10px; padding: 20px; margin-bottom: 14px; page-break-inside: avoid; }
      .card h3 { margin: 0 0 10px 0; color: #004d47; font-size: 17px; font-weight: 700; }
      .card p { margin: 0; line-height: 1.65; color: #374151; font-size: 14px; }
      ul.list { list-style: none; padding: 0; margin: 8px 0 0 0; }
      .footer { text-align: center; color: #9ca3af; margin-top: 30px; padding-top: 18px; border-top: 1px solid #e5e7eb; font-size: 12px; }
      @media print {
        body { background: white; padding: 0; }
        .header { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .kpi, .card { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      }
    </style></head><body>
    <div class="header">
      <h1>Precificaí</h1>
      <p class="sub">${escapeHtml(perfilNome)} · Relatório de gestão</p>
      <p class="date">Gerado em ${new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}</p>
    </div>
    ${filtroCatHtml}
    ${data.resumo ? `<div class="kpi-row">
      <div class="kpi"><div class="kpi-label">Faturamento médio por mês</div><div class="kpi-value">${formatCurrency(data.resumo.fatMedio || 0)}</div></div>
      <div class="kpi"><div class="kpi-label">${data.resumo.lucroPositivo ? 'Lucro' : 'Prejuízo'} a cada R$ 100 vendidos</div><div class="kpi-value" style="color: ${data.resumo.lucroPositivo ? '#16a34a' : '#dc2626'};">R$ ${formatBR(data.resumo.lucro)}</div></div>
      <div class="kpi"><div class="kpi-label">Custos do mês</div><div class="kpi-value">${formatCurrency(data.resumo.totalFixas || 0)}</div></div>
    </div>` : ''}
    ${sections.map(s => `<div class="card"><h3>${escapeHtml(s.title)}</h3><p>${escapeHtml(s.text)}</p></div>`).join('')}
    ${melhoresHtml ? `<div class="card"><h3>Top ${topLista.length}: seus campeões</h3><ul class="list">${melhoresHtml}</ul></div>` : ''}
    ${atencaoHtml ? `<div class="card"><h3>Atenção: prejuízo e margem apertada</h3><ul class="list">${atencaoHtml}</ul></div>` : ''}
    ${graficoMargemHtml}
    <p class="footer">Gerado por Precificaí · www.precificaiapp.com</p>
    </body></html>`;

    // App instalado: o mesmo HTML vira PDF (expo-print) e vai para o compartilhar.
    if (Platform.OS !== 'web') {
      const { compartilharPDF } = require('../services/arquivoNativo');
      compartilharPDF(html, 'relatorio-precificai').catch((e) => {
        console.error('[RelatorioSimples.pdf]', e);
        try { require('../utils/toastBus').showToast('Não foi possível gerar o relatório.', 'alert-circle', 3500); } catch (_) {}
      });
      return;
    }

    // M-3: defense-in-depth XSS — Blob URL (origin opaca) substitui o antigo
    // window.open('', '_blank') + document.write (que herdava origin do app
    // e poderia expor token Supabase em localStorage se algum escape falhasse).
    const isIOSSafari = (() => {
      if (typeof navigator === 'undefined') return false;
      const ua = navigator.userAgent || '';
      const isIOS = /iPad|iPhone|iPod/.test(ua) ||
        (ua.includes('Mac') && typeof document !== 'undefined' && 'ontouchend' in document);
      const isSafari = /^((?!chrome|android|crios|fxios|edgios).)*safari/i.test(ua);
      return isIOS && isSafari;
    })();

    function showToastSafe(msg, icon) {
      try {
        const { showToast } = require('../utils/toastBus');
        showToast(msg, icon || 'download', 3500);
      } catch (_) {}
    }

    const ok = openPrintableHTML(html, `relatorio-${Date.now()}`);
    if (ok) {
      showToastSafe(
        isIOSSafari
          ? 'Relatório gerado · use Compartilhar para Imprimir/Salvar'
          : 'Abrindo a impressão · escolha “Salvar como PDF”',
        'printer'
      );
    } else {
      showToastSafe('Não foi possível gerar o relatório.', 'alert-circle');
    }
  }

  // Nome da categoria atualmente filtrada — usado no badge "Filtrando: X".
  const categoriaAtivaNome = filtroCategoria === 'todas'
    ? null
    : (categorias.find(c => c.id === filtroCategoria)?.nome || null);

  if (!data || data.totalProdutos === 0) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.background }}>
        <EmptyState
          icon="file-text"
          title={categoriaAtivaNome
            ? `Nenhum produto na categoria “${categoriaAtivaNome}”`
            : 'Nenhum produto cadastrado'}
          description={categoriaAtivaNome
            ? 'Limpe o filtro para ver o relatório completo, ou cadastre produtos nessa categoria.'
            : 'Cadastre seus produtos para ver o relatório simplificado.'}
          comPreci={categoriaAtivaNome ? null : 'relatorio'}
          // Tour v6 (339): o vazio de verdade ganha o botão, como os outros vazios.
          ctaLabel={categoriaAtivaNome ? undefined : 'Cadastrar produto'}
          onPress={categoriaAtivaNome ? undefined : () => navigation.navigate('Produtos', { screen: 'ProdutosList', params: { openNovoProduto: true } })}
        />
        {categoriaAtivaNome && (
          <TouchableOpacity hitSlop={hitSlopPara(48, 34)}
            style={styles.clearFilterBtnStandalone}
            activeOpacity={0.7}
            onPress={() => setFiltroCategoria('todas')}
            accessibilityRole="button"
            accessibilityLabel="Limpar filtro de categoria"
          >
            <Icon name="x" size={14} color={colors.primary} />
            <Text style={styles.clearFilterBtnText}>Limpar filtro</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  // Tour v5 (print 239): a Precí dá o veredito do mês (prejuízo de verdade é
  // só 'fraco'; apertado é 'preocupa'; no azul, 'lucro').
  const veredicto = veredictoDoMes({ resumo: data.resumo, atencao: data.atencao, margemMeta: data.margemMeta, categoria: categoriaAtivaNome });

  return (
    <View style={{ flex: 1 }}>
    <ScrollView ref={rolagem.ref} style={styles.container} contentContainerStyle={styles.content} {...rolagem.props()}>
      {loadError && (
        <View style={styles.errorBanner}>
          <Icon name="alert-triangle" size={16} color={colors.error} style={{ marginRight: 8 }} />
          <Text style={styles.errorBannerText}>{loadError}</Text>
          <TouchableOpacity onPress={loadData} style={styles.errorBannerBtn} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Tentar carregar relatório novamente">
            <Text style={styles.errorBannerBtnText}>Tentar de novo</Text>
          </TouchableOpacity>
        </View>
      )}
      {/* Header — escondido em embedded (RelatoriosHub já tem header global) */}
      {!embedded && (
        <View style={styles.header}>
          <Icon name="book-open" size={24} color={colors.primary} />
          <Text style={styles.headerTitle}>Relatório</Text>
        </View>
      )}

      {/* Filtro por categoria — chips horizontais. 'Todas' é o estado neutro
          (sem filtro). Selecionar a categoria já ativa volta para 'Todas'. */}
      {categorias.length > 0 && (
        <View
          accessibilityRole="toolbar"
          accessibilityLabel="Filtrar relatório por categoria"
          style={styles.filtroBlock}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filtrosList}
            nestedScrollEnabled
          >
            {[{ id: 'todas', nome: 'Todas' }, ...categorias].map((item, index) => {
              const isActive = filtroCategoria === item.id;
              const chipColor = item.id === 'todas' ? colors.primary : corDaCategoria(item.nome);
              return (
                <TouchableOpacity
                  key={String(item.id)}
                  style={[styles.filtroChip, isActive && { backgroundColor: chipColor, borderColor: chipColor }]}
                  onPress={() => setFiltroCategoria(item.id === filtroCategoria ? 'todas' : item.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  accessibilityLabel={item.id === 'todas'
                    ? 'Mostrar todas as categorias'
                    : `Filtrar por categoria ${item.nome}`}
                >
                  {item.id === 'todas' ? (
                    <Icon name="list" size={11} color={isActive ? '#fff' : colors.textSecondary} style={{ marginRight: 3 }} />
                  ) : (
                    <View style={[styles.chipDot, { backgroundColor: isActive ? '#fff' : chipColor }]} />
                  )}
                  <Text style={[styles.filtroTexto, isActive && styles.filtroTextoAtivo]} numberOfLines={1}>
                    {item.nome}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Indicador de filtro ativo + botão limpar */}
      {categoriaAtivaNome && (
        <View style={styles.filtroAtivoBadge} accessibilityLiveRegion="polite">
          <Icon name="filter" size={13} color={colors.primary} />
          <Text style={styles.filtroAtivoText} numberOfLines={1}>
            Filtrando: <Text style={styles.filtroAtivoNome}>{categoriaAtivaNome}</Text>
          </Text>
          <TouchableOpacity hitSlop={hitSlopPara(48, 24)}
            onPress={() => setFiltroCategoria('todas')}
            style={styles.filtroLimparBtn}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Limpar filtro de categoria"
          >
            <Icon name="x" size={12} color={colors.primary} />
            <Text style={styles.filtroLimparText}>Limpar filtro</Text>
          </TouchableOpacity>
        </View>
      )}

      {atualizando && (
        <View style={styles.atualizandoLinha} accessibilityLiveRegion="polite" accessibilityLabel="Atualizando o relatório">
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.atualizandoTexto}>Atualizando os números…</Text>
        </View>
      )}

      {/* Falta dado para o resumo */}
      {!data.resumo && (
        <EmptyState
          icon="file-text"
          title={data.produtosComPreco === 0 ? 'Seus produtos ainda estão sem preço' : 'Falta o faturamento do mês'}
          description={data.produtosComPreco === 0
            ? 'Coloque o preço de venda em pelo menos um produto para ver o relatório.'
            : 'Preencha quanto você vende por mês no Financeiro para ver o relatório.'}
          comPreci={data.produtosComPreco === 0 ? 'relatorio_sem_preco' : 'relatorio_sem_vendas'}
          ctaLabel={data.produtosComPreco === 0 ? 'Ver meus produtos' : 'Abrir o Financeiro'}
          ctaIcon={data.produtosComPreco === 0 ? 'tag' : 'dollar-sign'}
          onPress={() => (data.produtosComPreco === 0
            ? navigation.navigate('Produtos', { screen: 'ProdutosList' })
            : navigation.navigate('FinanceiroMain'))}
        />
      )}

      {/* Tour v5 (print 239, "super confuso"): uma história de cima para
          baixo. 1) a Precí dá o veredito do mês; 2) um número grande (o
          lucro do mês) e dois de apoio; 3) para onde vai o dinheiro; 4) o que
          fazer agora (preços para revisar + delivery); 5) o resto recolhido.
          As contas são as mesmas de antes. Uma Precí só: sem resumo, quem
          fala é o EmptyState acima. */}
      {veredicto && (
        <PreciDica texto={veredicto.texto} reacao={veredicto.reacao} tamanho={isDesktop ? 64 : 56} style={styles.preci} />
      )}

      {(data.resumo || data.pontoEquilibrio) && (
        <View style={[styles.topoRow, isDesktop && styles.topoRowDesktop]}>
          <View style={[styles.hero, isDesktop && styles.colDesktop]}>
            {data.resumo && data.resumo.fatMedio > 0 && (
              <>
                <Text style={styles.heroLabel}>{data.resumo.lucroMes >= 0 ? 'Seu lucro no mês' : 'Seu prejuízo no mês'}</Text>
                <Text style={[styles.heroBig, { color: data.resumo.lucroMes >= 0 ? colors.success : colors.error }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                  {formatCurrency(Math.round(Math.abs(data.resumo.lucroMes))).replace(/,00$/, '')}
                </Text>
                {/* Tour v7 desktop (058): com filtro, as vendas continuam sendo as do
                    negócio inteiro (não há vendas por categoria) — a conta é "e se
                    todas fossem dessa categoria". Antes parecia que só Bolos vendiam. */}
                <Text style={styles.heroHint}>
                  {categoriaAtivaNome
                    ? `se as ${formatCurrency(Math.round(data.resumo.fatMedio)).replace(/,00$/, '')} de vendas do mês (o negócio todo) fossem só de ${categoriaAtivaNome}`
                    : `com ${formatCurrency(Math.round(data.resumo.fatMedio)).replace(/,00$/, '')} de vendas por mês`}
                </Text>
              </>
            )}
            <View style={[styles.miniRow, data.resumo && data.resumo.fatMedio > 0 && { marginTop: spacing.sm }]}>
              {data.resumo && (
                <View style={[styles.miniBox, { backgroundColor: (data.resumo.lucroPositivo ? colors.success : colors.error) + '14' }]}>
                  <Text style={styles.miniLabel}>{data.resumo.lucroPositivo ? 'Lucro a cada R$ 100 vendidos' : 'Prejuízo a cada R$ 100 vendidos'}</Text>
                  <Text style={[styles.miniValue, { color: data.resumo.lucroPositivo ? colors.success : colors.error }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>R$ {data.resumo.lucro}</Text>
                </View>
              )}
              {data.pontoEquilibrio && (
                <View style={[styles.miniBox, { backgroundColor: colors.yellow + '1F' }]}>
                  <Text style={styles.miniLabel}>Para não ter prejuízo, venda por dia</Text>
                  <Text style={styles.miniValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                    {`R$ ${formatNumberBR(calcMinimoPorDia(data.pontoEquilibrio.valorMensal), 0)}`}
                  </Text>
                </View>
              )}
            </View>
            {/* Tendência: dois meses reais do Financeiro; 0% é neutro, sem projeção */}
            {data.tendencia && (() => {
              const t = data.tendencia;
              const tom = t.direcao === 'subiu'
                ? { cor: colors.success, destaque: styles.highlightSuccess, icone: 'trending-up' }
                : t.direcao === 'desceu'
                  ? { cor: colors.error, destaque: styles.highlightError, icone: 'trending-down' }
                  : { cor: colors.primary, destaque: styles.strong, icone: 'minus' };
              return (
                <View style={[styles.lineRow, styles.tendenciaRow]}>
                  <Icon name={tom.icone} size={16} color={tom.cor} style={styles.cardIcon} />
                  <Text style={[styles.mutedText, { flex: 1 }]}>
                    De {t.mesDe} para {t.mesPara}, você vendeu{' '}
                    {t.direcao === 'estavel' ? (
                      <Text style={tom.destaque}>o mesmo</Text>
                    ) : (
                      <Text style={tom.destaque}>{t.variacaoTexto}% {t.direcao === 'subiu' ? 'a mais' : 'a menos'}</Text>
                    )}
                  </Text>
                </View>
              );
            })()}
          </View>

          {data.resumo && (
            <View style={[styles.card, isDesktop && styles.colDesktop]}>
              <Text style={styles.cardTitle}>Para onde vai o dinheiro</Text>
              <Text style={styles.mutedText}>De cada R$ 100 que você vende</Text>
              <View style={styles.breakdownList}>
                {[
                  { rotulo: 'Ingredientes e embalagens', valor: data.resumo.ingredientes, cor: colors.coral },
                  { rotulo: 'Contas do mês e seu salário', valor: data.resumo.fixas, cor: colors.accent },
                  { rotulo: data.resumo.rotuloVariaveis || 'Imposto e taxas da venda', valor: data.resumo.variaveis, cor: colors.purple },
                  { rotulo: data.resumo.lucroPositivo ? 'Fica de lucro' : 'Falta (prejuízo)', valor: data.resumo.lucro, cor: data.resumo.lucroPositivo ? colors.success : colors.error },
                ].map((l) => (
                  <View key={l.rotulo}>
                    <View style={styles.breakdownItem}>
                      <Text style={styles.breakdownText}>{l.rotulo}</Text>
                      <Text style={[styles.strong, styles.breakdownValor, l.cor === colors.success || l.cor === colors.error ? { color: l.cor } : null]}>R$ {l.valor}</Text>
                    </View>
                    <View style={styles.breakdownTrack}>
                      <View style={{ width: `${Math.min(100, Math.max(0, Number(l.valor) || 0))}%`, height: '100%', backgroundColor: l.cor, borderRadius: 2 }} />
                    </View>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>
      )}

      {/* O que fazer agora: preços para revisar (antes "Revise estes preços")
          e o aviso do delivery, cada um com o próximo passo. */}
      {(data.atencao.length > 0 || data.deliveryInsight) && (
        <View style={[styles.card, data.atencao.some(vendeNoPrejuizo) ? styles.cardError : styles.cardWarning]}>
          <View style={styles.cardHeader}>
            <Icon name="check-square" size={18} color={data.atencao.some(vendeNoPrejuizo) ? colors.error : colors.warning} style={styles.cardIcon} />
            <Text style={styles.cardTitle}>O que fazer agora</Text>
          </View>
          {data.atencao.slice(0, 5).map((p, idx) => {
            const perde = vendeNoPrejuizo(p);
            const sugere = deveSugerirAumento(p);
            return (
              <TouchableOpacity
                key={p.id}
                style={[styles.acaoRow, idx === 0 && { borderTopWidth: 0 }]}
                activeOpacity={0.7}
                onPress={() => abrirProduto(p.id)}
                accessibilityRole="button"
                accessibilityLabel={`Ajustar o preço de ${p.nome}`}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.acaoNome} numberOfLines={1}>{p.nome}</Text>
                  <Text style={styles.acaoTexto}>
                    {perde ? (
                      <>Perde <Text style={styles.highlightError}>{formatCurrency(Math.abs(p.lucro))}</Text> a cada venda</>
                    ) : (
                      <>Sobra só <Text style={styles.highlightWarning}>{formatCurrency(Math.max(0, p.lucro))}</Text> a cada venda</>
                    )}
                    {sugere ? (
                      <>, cobre <Text style={styles.strong}>{formatCurrency(p.precoSugerido)}</Text> (hoje {formatCurrency(p.precoVenda)})</>
                    ) : ', revise os custos e o preço'}
                  </Text>
                </View>
                <Text style={styles.acaoLink}>Ajustar</Text>
                <Icon name="chevron-right" size={16} color={colors.primary} />
              </TouchableOpacity>
            );
          })}
          {data.deliveryInsight && (
            <View style={[styles.acaoRow, data.atencao.length === 0 && { borderTopWidth: 0 }]}>
              <Icon name="truck" size={16} color={colors.warning} style={styles.cardIcon} />
              <Text style={[styles.acaoTexto, { flex: 1 }]}>
                No {data.deliveryInsight.plataforma || 'delivery'}, <Text style={styles.strong}>{data.deliveryInsight.produto}</Text> rende{' '}
                <Text style={styles.highlightWarning}>{data.deliveryInsight.percentMenos}%</Text> menos que no balcão por causa das taxas
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Melhores Produtos (recolhido: detalhe a um toque) */}
      {data.melhores.length > 0 && (
        <SecaoRecolhivel titulo="Seus melhores produtos" icone="award">
          {/* Rodada 5: uma linha por produto (nome + lucro), sem frase longa. */}
          {data.melhores.map((p) => (
            <View key={p.id} style={styles.melhorRow}>
              <Text style={styles.melhorNome} numberOfLines={1}>{p.nome}</Text>
              <Text style={styles.melhorValor}>{formatCurrency(p.margemReais)} de lucro cada</Text>
            </View>
          ))}
        </SecaoRecolhivel>
      )}

      {/* ── Detalhes (recolhidos) ─────────────────────────────────────── */}

      {/* Sessão 28.8 — Precificação detalhada por produto */}
      {data.precificacao && data.precificacao.length > 0 && (
        <SecaoRecolhivel titulo={`Preço de cada produto (${data.precificacao.length})`} icone="tag">
          {/* Rodada 6 (H21): lista simples, uma linha de ~48 por produto:
              nome | preço | lucro por unidade. Toque abre o produto. */}
          <View style={styles.precHeader}>
            <Text style={[styles.precHeaderText, { flex: 1 }]}>Produto</Text>
            <Text style={[styles.precHeaderText, styles.precColPreco]}>Preço</Text>
            <Text style={[styles.precHeaderText, styles.precColLucro]}>Lucro/un.</Text>
            <View style={{ width: 16 }} />
          </View>
          {data.precificacao.map((p, idx) => {
            const margemPos = !isMargemBaixa(p.margemParaMeta ?? p.margem, data.margemMeta);
            const margemAlerta = !margemPos && p.margem >= 0;
            const corMargem = margemPos ? colors.success : margemAlerta ? colors.warning : colors.error;
            return (
              <TouchableOpacity
                key={p.id}
                style={[styles.precRow, idx === 0 && { borderTopWidth: 0 }]}
                activeOpacity={0.7}
                onPress={() => (p.isCombo ? navigation.navigate('CombosScreen') : abrirProduto(p.id))}
                accessibilityRole="button"
                accessibilityLabel={`Editar ${p.nome}: vende por ${formatCurrency(p.precoVenda)}, ${p.lucro >= 0 ? 'lucro' : 'perde'} ${formatCurrency(Math.abs(p.lucro))} por unidade`}
              >
                <Text
                  style={[styles.precCell, { flex: 1, paddingRight: spacing.sm }]}
                  // Tour v6 (165): nome cortado ("Bolo de pote de 250 ..."); até 2 linhas.
                  numberOfLines={2}
                  {...(Platform.OS === 'web' ? { title: p.nome } : {})}
                >
                  {p.nome}
                </Text>
                <Text style={[styles.precCell, styles.precColPreco]} numberOfLines={1}>{formatCurrency(p.precoVenda)}</Text>
                <Text style={[styles.precCell, styles.precColLucro, styles.precLucro, { color: p.lucro >= 0 ? corMargem : colors.error }]} numberOfLines={1}>
                  {p.lucro >= 0 ? formatCurrency(p.lucro) : `−${formatCurrency(Math.abs(p.lucro))}`}
                </Text>
                <Icon name="chevron-right" size={16} color={colors.textSecondary} />
              </TouchableOpacity>
            );
          })}
        </SecaoRecolhivel>
      )}

      {/* Rodada 4: "Os que mais dão lucro" saiu; repetia "Seus melhores produtos". */}

      {/* Margem média por categoria */}
      {data.margemPorCategoria && data.margemPorCategoria.length > 0 && (() => {
        const maxM = Math.max(...data.margemPorCategoria.map(c => Math.abs(c.margem))) || 1;
        return (
          <SecaoRecolhivel titulo="Lucro por categoria" icone="layers">
            <Text style={[styles.mutedText, { marginBottom: 4 }]}>Lucro a cada R$ 100 vendidos</Text>
            {data.margemPorCategoria.map((c, i) => {
              const pct = (Math.abs(c.margem) / maxM) * 100;
              const positiva = c.margem >= 0;
              return (
                <View key={i} style={styles.hbarRow}>
                  <Text style={styles.hbarName} numberOfLines={1}>{c.nome}</Text>
                  <View style={styles.hbarTrack}>
                    <View style={[styles.hbarFill, { width: `${pct}%`, backgroundColor: positiva ? colors.primary : colors.error }]} />
                  </View>
                  <Text style={[styles.hbarValue, !positiva && { color: colors.error }]} numberOfLines={1}>{`${positiva ? '' : '−'}R$ ${Math.round(Math.abs(c.margem) * 100)}`}</Text>
                </View>
              );
            })}
          </SecaoRecolhivel>
        );
      })()}

      {/* Baixar / compartilhar: ações secundárias, no fim da página */}
      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={styles.downloadBtn}
          activeOpacity={0.7}
          onPress={baixarRelatorio}
          accessibilityRole="button"
          accessibilityLabel="Baixar relatório completo em PDF"
        >
          <Icon name="download" size={16} color={colors.primary} />
          <Text style={styles.downloadBtnText}>Baixar PDF</Text>
        </TouchableOpacity>
        {Platform.OS !== 'web' && (
          <TouchableOpacity
            style={styles.downloadBtn}
            activeOpacity={0.7}
            onPress={handleShare}
            accessibilityRole="button"
            accessibilityLabel="Compartilhar resumo do relatório"
          >
            <Icon name="share-2" size={16} color={colors.primary} />
            <Text style={styles.downloadBtnText}>Compartilhar</Text>
          </TouchableOpacity>
        )}
      </View>
      <View style={{ height: 40 }} />
    </ScrollView>
    <BotoesRolagem rolagem={rolagem} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    maxWidth: 960,
    alignSelf: 'center',
    width: '100%',
    paddingHorizontal: layout.screenX,
    paddingVertical: spacing.md,
  },

  // Bar chart vertical (histórico)
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingHorizontal: 4,
    height: 160,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    marginHorizontal: 2,
  },
  barTrack: {
    width: '100%',
    height: 130,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barFill: {
    width: '70%',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    minHeight: 4,
  },
  barLabel: {
    fontSize: 13,
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
    marginTop: 4,
  },

  // Bar chart horizontal (top produtos / categorias)
  // Sessão 28.8 — Tabela/cards de Precificação por Produto
  precHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  precHeaderText: {
    fontSize: 12,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
  },
  precRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  precCell: {
    fontSize: 14,
    fontFamily: fontFamily.regular,
    color: colors.text,
  },
  precColPreco: { width: 76, textAlign: 'right' },
  precColLucro: { width: 76, textAlign: 'right' },
  precLucro: { fontFamily: fontFamily.semiBold, fontWeight: '600' },
  hbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 4,
    gap: 6,
  },
  hbarName: {
    width: 90,
    fontSize: 13,
    color: colors.text,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
  },
  hbarTrack: {
    flex: 1,
    height: 6,
    backgroundColor: colors.inputBg,
    borderRadius: 6,
    overflow: 'hidden',
  },
  hbarFill: {
    height: '100%',
    borderRadius: 6,
  },
  hbarValue: {
    width: 70,
    textAlign: 'right',
    fontSize: 13,
    color: colors.textSecondary,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
  },

  // Download button
  // UX 16/12/2026: ações secundárias (contorno) no fim da página.
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: borderRadius.md,
    height: 36,
    paddingHorizontal: 14,
  },
  downloadBtnText: {
    fontSize: 14,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.primary,
  },

  // Loading / Empty
  loadingContainer: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  loadingText: {
    marginTop: spacing.md,
    fontSize: fonts.regular,
    fontFamily: fontFamily.medium,
    color: colors.textSecondary,
  },
  emptyTitle: {
    marginTop: spacing.md,
    fontSize: fonts.regular,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.text,
  },
  emptyDesc: {
    marginTop: spacing.xs,
    fontSize: 13,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    textAlign: 'center',
  },

  // Header
  header: {
    alignItems: 'center',
    marginBottom: spacing.lg,
    paddingVertical: spacing.md,
  },
  headerTitle: {
    fontSize: fonts.title,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.text,
    marginTop: spacing.sm,
  },
  headerSub: {
    fontSize: 13,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },

  // Cards
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  // UX 16/12/2026: resumo único no topo (frase + número).
  hero: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  preci: { marginTop: 0, marginBottom: spacing.sm },
  topoRow: {},
  topoRowDesktop: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  colDesktop: { flex: 1, minWidth: 0 },
  heroBig: {
    fontSize: 32,
    lineHeight: 38,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    marginTop: 2,
  },
  tendenciaRow: { marginTop: spacing.sm, alignItems: 'center' },
  acaoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  acaoNome: { fontSize: 14, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  acaoTexto: { fontSize: 13, fontFamily: fontFamily.regular, color: colors.textSecondary, lineHeight: 19, marginTop: 1 },
  acaoLink: { fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.primary },
  miniRow: { flexDirection: 'row', gap: 8 },
  miniBox: {
    flex: 1,
    minWidth: 0,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    justifyContent: 'space-between',
  },
  miniLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
  },
  miniValue: {
    fontSize: 17,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
    marginTop: 4,
  },
  miniUnit: {
    fontSize: 12,
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    color: colors.textSecondary,
  },
  breakdownTitle: {
    fontSize: 15,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
    marginTop: 14,
    marginBottom: 2,
  },
  heroLabel: {
    fontSize: 13,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
  },
  heroValue: {
    fontSize: 20,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    marginTop: 2,
  },
  heroHint: {
    fontSize: 13,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    lineHeight: 19,
    marginTop: 6,
  },
  strong: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
  },
  mutedText: {
    fontSize: 13,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  cardIcon: { marginRight: spacing.sm },
  lineRow: { flexDirection: 'row', alignItems: 'flex-start' },
  secaoHeader: { flexDirection: 'row', alignItems: 'center' },
  secaoTitle: {
    flex: 1,
    fontSize: 15,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
  },
  cardSuccess: {
    borderLeftWidth: 3,
    borderLeftColor: colors.success,
  },
  cardWarning: {
    borderLeftWidth: 3,
    borderLeftColor: colors.warning,
  },
  cardError: {
    borderLeftWidth: 3,
    borderLeftColor: colors.error,
  },

  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  cardTitle: {
    fontSize: 15,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
    flex: 1,
  },

  cardText: {
    fontSize: 14,
    fontFamily: fontFamily.regular,
    color: colors.text,
    lineHeight: 20,
  },

  // Breakdown list (resumo geral)
  breakdownList: {
    marginTop: spacing.sm,
    gap: 8,
  },
  breakdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  breakdownValor: { fontSize: 14 },
  breakdownTrack: { height: 4, borderRadius: 2, backgroundColor: colors.inputBg, marginTop: 4, overflow: 'hidden' },
  melhorRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  melhorNome: { flex: 1, fontSize: 14, fontFamily: fontFamily.regular, color: colors.text },
  melhorValor: { fontSize: 14, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.primary },
  breakdownDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: spacing.sm,
    marginTop: 7,
  },
  breakdownText: {
    fontSize: 14,
    fontFamily: fontFamily.regular,
    color: colors.text,
    lineHeight: 20,
    flex: 1,
  },

  // Insight row
  insightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },

  // Highlights
  highlightSuccess: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.success,
  },
  highlightWarning: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.warning,
  },
  highlightError: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.error,
  },

  // Pie chart
  chartContainer: {
    marginTop: spacing.md,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  pieChart: {
    width: 160,
    height: 160,
    borderRadius: 80,
  },
  chartCaption: {
    fontSize: 13,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    fontStyle: 'italic',
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  errorBanner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fee2e2',
    borderLeftWidth: 3, borderLeftColor: colors.error,
    padding: spacing.sm, borderRadius: borderRadius.sm,
    marginBottom: spacing.md,
  },
  errorBannerText: {
    flex: 1, fontSize: 13, color: colors.error,
    fontFamily: fontFamily.regular,
  },
  errorBannerBtn: {
    paddingHorizontal: spacing.sm, paddingVertical: 4,
    backgroundColor: colors.error, borderRadius: borderRadius.sm,
    marginLeft: 8,
  },
  errorBannerBtnText: {
    fontSize: 13, color: '#fff',
    fontFamily: fontFamily.semiBold, fontWeight: '600',
  },

  // Filtro por categoria — chips reutilizam o visual de ProdutosListScreen
  filtroBlock: {
    marginBottom: spacing.sm,
  },
  filtrosList: {
    paddingHorizontal: 0,
    gap: 2,
  },
  filtroChip: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.inputBg,
    paddingHorizontal: spacing.sm + 2, paddingVertical: 5,
    borderRadius: 16, borderWidth: 1, borderColor: colors.border, marginRight: 2,
  },
  chipDot: {
    width: 6, height: 6, borderRadius: 3, marginRight: 4,
  },
  filtroTexto: {
    fontSize: 13, fontWeight: '600', color: colors.text, maxWidth: 90,
    fontFamily: fontFamily.semiBold,
  },
  filtroTextoAtivo: { color: '#fff' },

  // Badge "Filtrando: X" + botão limpar
  atualizandoLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: spacing.sm,
  },
  atualizandoTexto: {
    fontSize: 13,
    fontFamily: fontFamily.medium,
    color: colors.textSecondary,
  },
  filtroAtivoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary + '12',
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    marginBottom: spacing.md,
    gap: 6,
  },
  filtroAtivoText: {
    flex: 1,
    fontSize: 13,
    fontFamily: fontFamily.regular,
    color: colors.text,
  },
  filtroAtivoNome: {
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.primary,
  },
  filtroLimparBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary + '40',
  },
  filtroLimparText: {
    fontSize: 13,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.primary,
  },

  // Botão limpar filtro standalone (estado vazio)
  clearFilterBtnStandalone: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: 4,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.primary + '12',
    borderWidth: 1,
    borderColor: colors.primary + '40',
  },
  clearFilterBtnText: {
    fontSize: 13,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.primary,
  },
});
