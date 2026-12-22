import json
from heads import preci, VARIANTS, G, INK
SANS="'DM Sans', system-ui, sans-serif"
notes = {
 'atual': 'O disco claro parece colado no corpo e a crista lembra um chapéu.',
 'ave': 'Mais perto da galinha-d’angola real. Elegante, mas menos “mascote”.',
 'peca': 'Mais perto do porta-ovos. Corpo e cabeça viram um objeto só.',
 'frente': 'A mais expressiva para reels e avisos. Risco: de frente, com olhos grandes, pode lembrar uma coruja.',
}
cols = ''
for v, t, desc in VARIANTS:
    muted = v == 'atual'
    cols += f'''<div style="display:flex;flex-direction:column;gap:16px;opacity:1">
<div style="display:flex;flex-direction:column;gap:6px;min-height:150px">
<h2 style="margin:0;font-size:26px;font-weight:800;color:{G}">{t}</h2>
<p style="margin:0;font-size:15px;line-height:1.45;color:#3d4d4a">{desc}</p>
<p style="margin:0;font-size:14px;line-height:1.45;color:#5F706E">{notes[v]}</p></div>
<div style="background:#ffffff;border-radius:14px;height:320px;display:flex;align-items:center;justify-content:center;overflow:hidden">{preci(v, False, 300, vb="30 20 160 160", label=f"{t}: cabeça de perto")}</div>
<div style="background:#ffffff;border-radius:14px;height:320px;display:flex;align-items:center;justify-content:center">{preci(v, False, 300, label=f"{t}: corpo inteiro, fundo claro")}</div>
<div style="background:{G};border-radius:14px;height:320px;display:flex;align-items:center;justify-content:center">{preci(v, True, 300, label=f"{t}: corpo inteiro, fundo verde")}</div>
</div>'''
H = 1460
html = f'''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Preci — opções de cabeça</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&amp;display=swap" rel="stylesheet">
<style>
body{{margin:0}}
</style>
</helmet>
<div style="width:1600px;min-height:{H}px;box-sizing:border-box;padding:72px;background:#F6F5F1;font-family:{SANS};color:{INK};display:flex;flex-direction:column;gap:40px">
<div style="display:flex;flex-direction:column;gap:10px;max-width:960px">
<p style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Preci · esboço 2 · só a cabeça muda</p>
<h1 style="margin:0;font-size:56px;line-height:1.05;font-weight:800;color:{G}">Três cabeças para comparar</h1>
<p style="margin:0;font-size:18px;line-height:1.45;color:#3d4d4a">Mesmo corpo, mesmas cores. De cima para baixo: de perto, corpo inteiro no claro e no verde.</p>
</div>
<div style="display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:24px">{cols}</div>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":1600,"height":{H}}}}}'>
class Component extends DCLogic {{
renderVals() {{
return {{}};
}}
}}
</script>
</body>
</html>
'''
open('root/project/Cabecas.dc.html','w').write(html)
prev=html.replace('<script src="./support.js"></script>','').split('<script type="text/x-dc"')[0].replace('<x-dc>','').replace('</x-dc>','').replace('<helmet>','').replace('</helmet>','')+'</body></html>'
open('preview_heads.html','w').write(prev)
print(len(html))
