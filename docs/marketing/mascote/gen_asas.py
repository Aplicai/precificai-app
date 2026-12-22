from asas_opcoes import OPCOES, preci_asa
G='#004d47'; INK='#1B2A27'; SANS="'DM Sans', system-ui, sans-serif"
cards=''
for k,t,desc in [o for o in OPCOES if o[0] in ('linha','leque','linha_leque')] + [o for o in OPCOES if o[0] not in ('linha','leque','linha_leque')]:
    cards+=f'''<div style="background:#ffffff;border-radius:14px;padding:20px;display:flex;flex-direction:column;gap:12px">
<div style="display:flex;flex-direction:column;gap:4px;min-height:92px">
<h2 style="margin:0;font-size:22px;font-weight:800;color:{G}">{t}</h2>
<p style="margin:0;font-size:14px;line-height:1.45;color:#3d4d4a">{desc}</p></div>
<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:12px">
<div style="background:#F6F5F1;border-radius:10px;height:250px;display:flex;align-items:center;justify-content:center">{preci_asa(k,False,240,label=t+', fundo claro')}</div>
<div style="background:{G};border-radius:10px;height:250px;display:flex;align-items:center;justify-content:center">{preci_asa(k,True,240,label=t+', fundo verde')}</div>
</div></div>'''
H=1540
html=f'''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Preci — jeitos de asa</title>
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
<p style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Preci · esboço 1 retocado · só a asa muda</p>
<h1 style="margin:0;font-size:56px;line-height:1.05;font-weight:800;color:{G}">Jeitos de asa</h1>
<p style="margin:0;font-size:18px;line-height:1.45;color:#3d4d4a">Na primeira fileira, as duas que você escolheu (3 e 5) e a mistura delas. Embaixo, as outras para comparar.</p>
</div>
<div style="display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:24px">{cards}</div>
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
open('root/project/Asas.dc.html','w').write(html)
prev=html.replace('<script src="./support.js"></script>','').split('<script type="text/x-dc"')[0].replace('<x-dc>','').replace('</x-dc>','').replace('<helmet>','').replace('</helmet>','')+'</body></html>'
open('preview_asas.html','w').write(prev)
