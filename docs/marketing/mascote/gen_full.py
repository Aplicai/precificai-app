import json
from full_a import VARIANTS, render
from heads import G, INK
SANS="'DM Sans', system-ui, sans-serif"
cards=''
for k,t,desc,var in VARIANTS:
    orig = var is None
    cards += f'''<div style="background:#ffffff;border-radius:14px;padding:20px;display:flex;flex-direction:column;gap:12px;box-shadow:{'inset 0 0 0 3px #e3b842' if orig else 'none'}">
<div style="display:flex;flex-direction:column;gap:4px;min-height:112px">
<h2 style="margin:0;font-size:22px;font-weight:800;color:{G}">{t}</h2>
<p style="margin:0;font-size:14px;line-height:1.45;color:#3d4d4a">{desc}</p></div>
<div style="background:#F6F5F1;border-radius:10px;height:300px;display:flex;align-items:center;justify-content:center">{render(k,var,False,290,label=t+', fundo claro')}</div>
<div style="background:{G};border-radius:10px;height:300px;display:flex;align-items:center;justify-content:center">{render(k,var,True,290,label=t+', fundo verde')}</div>
</div>'''
lineup=''.join(f'<div style="display:flex;flex-direction:column;align-items:center;gap:4px">{render(k,var,False,120,label=t)}<p style="margin:0;font-size:12px;font-weight:600;color:#5F706E">{t.split(" · ")[0]}</p></div>' for k,t,_,var in VARIANTS)
cards += f'''<div style="background:#ffffff;border-radius:14px;padding:20px;display:flex;flex-direction:column;gap:12px">
<h2 style="margin:0;font-size:22px;font-weight:800;color:{G}">Lado a lado</h2>
<p style="margin:0;font-size:14px;line-height:1.45;color:#3d4d4a">As sete no mesmo tamanho pequeno, como num post ou num aviso do app.</p>
<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:8px;justify-items:center">{lineup}</div></div>'''
H=1910
html=f'''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Preci — variações da opção A</title>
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
<div style="display:flex;flex-direction:column;gap:10px;max-width:980px">
<p style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Preci · esboço 3 · a partir da cabeça A</p>
<h1 style="margin:0;font-size:56px;line-height:1.05;font-weight:800;color:{G}">Seis variações, e a original</h1>
<p style="margin:0;font-size:18px;line-height:1.45;color:#3d4d4a">A original (borda amarela) fica para comparar. Cada variação mexe na personagem inteira: corpo, pernas, asa, pintas, rabo ou acessório.</p>
</div>
<div style="display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:24px">{cards}</div>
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
open('root/project/VariacoesA.dc.html','w').write(html)
prev=html.replace('<script src="./support.js"></script>','').split('<script type="text/x-dc"')[0].replace('<x-dc>','').replace('</x-dc>','').replace('<helmet>','').replace('</helmet>','')+'</body></html>'
open('preview_full.html','w').write(prev)
print(len(html))
