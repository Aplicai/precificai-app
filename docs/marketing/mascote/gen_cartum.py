from cartoon import ESTILOS, preci_cartoon
G='#004d47'; INK='#1B2A27'; SANS="'DM Sans', system-ui, sans-serif"
cards=''
for k,t,desc in ESTILOS:
    cards+=f'''<div style="background:#ffffff;border-radius:14px;padding:22px;display:flex;flex-direction:column;gap:14px">
<div style="display:flex;flex-direction:column;gap:6px;min-height:118px">
<h2 style="margin:0;font-size:24px;font-weight:800;color:{G}">{t}</h2>
<p style="margin:0;font-size:15px;line-height:1.45;color:#3d4d4a">{desc}</p></div>
<div style="background:#F6F5F1;border-radius:10px;height:400px;display:flex;align-items:center;justify-content:center">{preci_cartoon(k,False,370,label=k+'-claro')}</div>
<div style="background:{G};border-radius:10px;height:400px;display:flex;align-items:center;justify-content:center">{preci_cartoon(k,True,370,label=k+'-escuro')}</div>
</div>'''
H=1330
html=f'''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Preci — mais cartum</title>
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
<div style="display:flex;flex-direction:column;gap:10px;max-width:1000px">
<p style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Preci · mais cartum · três direções</p>
<h1 style="margin:0;font-size:56px;line-height:1.05;font-weight:800;color:{G}">A Preci de desenho animado</h1>
<p style="margin:0;font-size:18px;line-height:1.45;color:#3d4d4a">Mesma Preci aprovada (rosto verde-água, crista-acento, pintas, asa 3 + 5), com mais expressão e cara de personagem de animação.</p>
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
open('root/project/Cartum.dc.html','w').write(html)
prev=html.replace('<script src="./support.js"></script>','').split('<script type="text/x-dc"')[0].replace('<x-dc>','').replace('</x-dc>','').replace('<helmet>','').replace('</helmet>','')+'</body></html>'
open('preview_cartum.html','w').write(prev)
