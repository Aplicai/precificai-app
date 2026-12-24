/**
 * Teste de carga do Precificaí (k6) — leituras que o app faz ao abrir
 * Início, Produtos, Insumos e Relatórios, com os mesmos filtros do supabaseDb.js
 * (SQL → PostgREST: user_id = conta, ORDER BY id nos itens de receita, nome nas categorias).
 *
 * LEIA scripts/carga/README.md ANTES. Não rode contra produção sem o OK do dono.
 *
 * Variáveis (todas obrigatórias, nenhuma credencial fica no arquivo):
 *   K6_SUPABASE_URL      ex.: https://<ref-do-branch>.supabase.co
 *   K6_ANON_KEY          chave pública (anon/publishable) DESSE projeto
 *   K6_EMAIL / K6_PASSWORD  conta de TESTE dedicada (nunca a de um cliente)
 *   K6_CONFIRMO_ALVO     repita o host do K6_SUPABASE_URL (trava contra alvo errado)
 *   K6_CENARIO           smoke | c100 | c1000   (padrão: smoke)
 *
 * Login: UMA vez, no setup(). Todos os VUs reusam o token (o Auth tem limite de
 * logins por hora; logar por iteração derrubaria o teste e bloquearia a conta).
 */
import http from 'k6/http';
import { check, group, sleep, fail } from 'k6';
import { Trend } from 'k6/metrics';

const URL = (__ENV.K6_SUPABASE_URL || '').replace(/\/+$/, '');
const ANON = __ENV.K6_ANON_KEY || '';
const CENARIO = __ENV.K6_CENARIO || 'smoke';

const CENARIOS = {
  // 1 pessoa, 1 minuto: confere que o script e a conta funcionam.
  smoke: { executor: 'constant-vus', vus: 1, duration: '1m' },
  // 100 pessoas ao mesmo tempo (~10 min no total).
  c100: {
    executor: 'ramping-vus', startVUs: 0, gracefulRampDown: '30s',
    stages: [
      { duration: '2m', target: 100 },
      { duration: '6m', target: 100 },
      { duration: '2m', target: 0 },
    ],
  },
  // 1000 pessoas: só depois do c100 passar, e só em branch/staging (ver README).
  c1000: {
    executor: 'ramping-vus', startVUs: 0, gracefulRampDown: '30s',
    stages: [
      { duration: '3m', target: 250 },
      { duration: '3m', target: 1000 },
      { duration: '5m', target: 1000 },
      { duration: '2m', target: 0 },
    ],
  },
};

if (!CENARIOS[CENARIO]) throw new Error(`K6_CENARIO inválido: ${CENARIO} (use smoke | c100 | c1000)`);

export const options = {
  scenarios: { [CENARIO]: CENARIOS[CENARIO] },
  thresholds: {
    // Meta do vídeo: resposta abaixo de 1 s para 95% das requisições.
    http_req_duration: ['p(95)<1000'],
    // Menos de 1% de erro. Acima de 5% o teste PARA sozinho (protege o banco).
    http_req_failed: [
      'rate<0.01',
      { threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '30s' },
    ],
    'tela_inicio': ['p(95)<2000'],
    'tela_produtos': ['p(95)<2000'],
    'tela_insumos': ['p(95)<2000'],
    'tela_relatorios': ['p(95)<3000'],
  },
  setupTimeout: '30s',
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

// Tempo da tela inteira (todas as leituras em paralelo, como o Promise.all do app).
const telaInicio = new Trend('tela_inicio', true);
const telaProdutos = new Trend('tela_produtos', true);
const telaInsumos = new Trend('tela_insumos', true);
const telaRelatorios = new Trend('tela_relatorios', true);

export function setup() {
  if (!URL || !ANON || !__ENV.K6_EMAIL || !__ENV.K6_PASSWORD) {
    fail('Faltam variáveis: K6_SUPABASE_URL, K6_ANON_KEY, K6_EMAIL, K6_PASSWORD');
  }
  const host = URL.replace(/^https?:\/\//, '');
  if (__ENV.K6_CONFIRMO_ALVO !== host) {
    fail(`Trava de segurança: defina K6_CONFIRMO_ALVO=${host} para confirmar o alvo.`);
  }
  const res = http.post(
    `${URL}/auth/v1/token?grant_type=password`,
    JSON.stringify({ email: __ENV.K6_EMAIL, password: __ENV.K6_PASSWORD }),
    { headers: { apikey: ANON, 'Content-Type': 'application/json' }, tags: { name: 'auth_login' } },
  );
  if (res.status !== 200) fail(`Login falhou (HTTP ${res.status}). Confira a conta de teste.`);
  const body = res.json();
  // O token vale ~1 h: c1000 dura ~13 min, então não precisa renovar.
  return { token: body.access_token, uid: body.user && body.user.id };
}

function headers(token) {
  return { apikey: ANON, Authorization: `Bearer ${token}`, Accept: 'application/json' };
}

/** GET no PostgREST com o filtro de conta que o supabaseDb sempre aplica. */
function get(token, uid, tabela, extra = '', select = '*') {
  const q = `select=${encodeURIComponent(select)}&user_id=eq.${uid}${extra ? '&' + extra : ''}`;
  return ['GET', `${URL}/rest/v1/${tabela}?${q}`, null, { headers: headers(token), tags: { name: tabela + (extra ? '?' + extra.split('=')[0] : '') } }];
}

function tela(nome, trend, token, reqs) {
  group(nome, () => {
    const t0 = Date.now();
    const resps = http.batch(reqs);
    trend.add(Date.now() - t0);
    for (const r of resps) check(r, { [`${nome}: HTTP 200`]: (x) => x.status === 200 });
  });
}

const POR_ID = 'order=id.asc';

export default function (data) {
  const { token, uid } = data;

  // Abertura do app: plano/teste (rpc meu_acesso) — o app chama a cada abertura.
  const acesso = http.post(`${URL}/rest/v1/rpc/meu_acesso`, '{}', {
    headers: { ...headers(token), 'Content-Type': 'application/json' }, tags: { name: 'rpc_meu_acesso' },
  });
  check(acesso, { 'meu_acesso: HTTP 200': (x) => x.status === 200 });

  // Início (HomeScreen.carregar): 9 leituras + 3 JOINs (1ª perna; a 2ª é por id).
  tela('Início', telaInicio, token, [
    get(token, uid, 'perfil', 'limit=1', 'nome_negocio,telefone'),
    get(token, uid, 'produtos'),
    get(token, uid, 'despesas_fixas'),
    get(token, uid, 'despesas_variaveis'),
    get(token, uid, 'faturamento_mensal'),
    get(token, uid, 'produto_ingredientes', POR_ID, 'produto_id,quantidade_utilizada,materia_prima_id'),
    get(token, uid, 'produto_embalagens', POR_ID, 'produto_id,quantidade_utilizada,embalagem_id'),
    get(token, uid, 'produto_preparos', POR_ID, 'produto_id,quantidade_utilizada,preparo_id'),
    get(token, uid, 'materias_primas', '', 'id,preco_por_kg,unidade_medida'),
    get(token, uid, 'embalagens', '', 'id,preco_unitario'),
    get(token, uid, 'preparos', '', 'id,custo_por_kg,unidade_medida'),
    get(token, uid, 'configuracao'),
    get(token, uid, 'vendas', '', 'produto_id,quantidade'),
  ]);
  sleep(2 + Math.random() * 3); // pessoa olhando a tela

  // Produtos (ProdutosListScreen.loadData).
  tela('Produtos', telaProdutos, token, [
    get(token, uid, 'despesas_fixas'),
    get(token, uid, 'despesas_variaveis'),
    get(token, uid, 'faturamento_mensal'),
    get(token, uid, 'categorias_produtos', 'order=nome.asc'),
    get(token, uid, 'produtos', 'order=nome.asc'),
    get(token, uid, 'produto_ingredientes', POR_ID),
    get(token, uid, 'materias_primas'),
    get(token, uid, 'produto_preparos', POR_ID),
    get(token, uid, 'preparos'),
    get(token, uid, 'produto_embalagens', POR_ID),
    get(token, uid, 'embalagens'),
    get(token, uid, 'configuracao'),
  ]);
  sleep(2 + Math.random() * 3);

  // Insumos (MateriasPrimasScreen.loadData).
  tela('Insumos', telaInsumos, token, [
    get(token, uid, 'categorias_insumos', 'order=nome.asc'),
    get(token, uid, 'materias_primas', 'order=nome.asc'),
  ]);
  sleep(2 + Math.random() * 3);

  // Relatórios (RelatorioSimplesScreen.carregar) — a tela mais pesada.
  tela('Relatórios', telaRelatorios, token, [
    get(token, uid, 'perfil'),
    get(token, uid, 'delivery_combos'),
    get(token, uid, 'delivery_combo_itens', POR_ID),
    get(token, uid, 'embalagens'),
    get(token, uid, 'materias_primas'),
    get(token, uid, 'preparos'),
    get(token, uid, 'delivery_produtos'),
    get(token, uid, 'delivery_produto_itens', POR_ID),
    get(token, uid, 'delivery_adicionais', '', 'id,custo'),
    get(token, uid, 'produto_preco_delivery', '', 'produto_id,plataforma_id,preco_venda'),
    get(token, uid, 'delivery_config', 'ativo=eq.1'),
    get(token, uid, 'despesas_fixas'),
    get(token, uid, 'despesas_variaveis'),
    get(token, uid, 'faturamento_mensal'),
    get(token, uid, 'configuracao'),
    get(token, uid, 'produtos'),
    get(token, uid, 'produto_ingredientes', POR_ID, 'produto_id,quantidade_utilizada,materia_prima_id'),
    get(token, uid, 'produto_embalagens', POR_ID, 'produto_id,quantidade_utilizada,embalagem_id'),
    get(token, uid, 'produto_preparos', POR_ID, 'produto_id,preparo_id,quantidade_utilizada'),
    get(token, uid, 'categorias_produtos', 'order=nome.asc'),
    get(token, uid, 'vendas', '', 'produto_id,quantidade'),
  ]);
  sleep(5 + Math.random() * 5);
}
