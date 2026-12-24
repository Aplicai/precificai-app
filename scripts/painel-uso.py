"""Gera os arquivos do painel de uso (contagens agregadas, sem dados pessoais).
Uso: python3 scripts/painel-uso.py <pasta-de-saida>
Lê SUPABASE_ACCESS_TOKEN e EXPO_PUBLIC_SUPABASE_URL do .env.local e roda
scripts/painel-uso.sql em modo somente leitura pela Management API."""
import json, os, sys, urllib.request
from datetime import datetime, timezone

raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
env = {}
for linha in open(os.path.join(raiz, '.env.local')):
    linha = linha.strip()
    if '=' in linha and not linha.startswith('#'):
        k, v = linha.split('=', 1)
        env[k] = v.strip().strip('"')
ref = env['EXPO_PUBLIC_SUPABASE_URL'].split('//')[1].split('.')[0]
sql_path = os.path.join(raiz, 'scripts', 'painel-uso.sql')
sql = open(sql_path).read()
req = urllib.request.Request(
    f'https://api.supabase.com/v1/projects/{ref}/database/query',
    data=json.dumps({'query': sql, 'read_only': True}).encode(),
    headers={'Authorization': 'Bearer ' + env['SUPABASE_ACCESS_TOKEN'],
             'Content-Type': 'application/json', 'User-Agent': 'painel-uso'})
r = json.load(urllib.request.urlopen(req))[0]['r']

saida = sys.argv[1]
os.makedirs(saida, exist_ok=True)
meta = [
    {'label': 'painel-uso.sql', 'value': sql, 'type': 'code', 'lang': 'sql'},
    {'label': 'painel-uso.py', 'value': open(os.path.abspath(__file__)).read(), 'type': 'code', 'lang': 'python'},
    {'label': 'Gerado em', 'value': r['gerado']},
    {'label': 'Fora da conta', 'value': 'contas internas e de teste (precificaiapp.contato, aplicai, esali, example, teste) e anônimas'},
]
pct = lambda a, b: round(100 * a / b, 1) if b else None
resumo = [{
    'cadastros_total': r['total'], 'cadastros_7d': r['ult7'], 'cadastros_30d': r['ult30'],
    'calcularam_preco': r['ativados'], 'calcularam_pct': pct(r['ativados'], r['total']),
    'calcularam_24h': r['ativ_24h'], 'minutos_ate_preco_mediana': r['mediana_min'],
    'voltaram_d1': r['d1'], 'voltaram_d1_pct': pct(r['d1'], r['d1_elegiveis']),
    'voltaram_semana1': r['w1'], 'voltaram_semana1_pct': pct(r['w1'], r['w1_elegiveis']),
    'voltaram_semana2': r['d7'], 'voltaram_semana2_pct': pct(r['d7'], r['d7_elegiveis']),
    'pagando': r['pagantes'], 'planos_liberados': r['liberados'],
}]
for nome, linhas in [('resumo', resumo), ('serie', r['serie']), ('semanas', r['semanas']), ('plataformas', r['plataformas'])]:
    json.dump({'rows': linhas, 'meta': meta}, open(os.path.join(saida, nome + '.json'), 'w'), ensure_ascii=False)
print('ok', r['gerado'])
