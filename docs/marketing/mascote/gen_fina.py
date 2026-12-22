from fina import preci_fina
from heads import preci as esboco
G='#004d47'; INK='#1B2A27'; SANS="'DM Sans', system-ui, sans-serif"
def av(px,bg,ring,uid):
    return (f'<div style="width:{px}px;height:{px}px;border-radius:50%;background:{bg};overflow:hidden;box-shadow:inset 0 0 0 {max(1,px//32)}px {ring};flex:none">'
            + preci_fina(False, px, vb='72 44 120 120', uid=uid, label=f'Avatar da Preci, {px} px') + '</div>')
H=1650
html=f'''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Preci — versão finalizada</title>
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
<p style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Preci · esboço 4 · original A com acabamento</p>
<h1 style="margin:0;font-size:56px;line-height:1.05;font-weight:800;color:{G}">A original, bem desenhadinha</h1>
<p style="margin:0;font-size:18px;line-height:1.45;color:#3d4d4a">Mesma Preci que você escolheu, agora com volume de louça, pintas pintadas à mão em fileiras, asa em penas, rabinho, pés com dedos e rosto com brilho.</p>
</div>
<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:24px">
<div style="background:#ffffff;border-radius:14px;height:700px;display:flex;align-items:center;justify-content:center">{preci_fina(False,640,uid='h1',label='Preci finalizada, fundo claro')}</div>
<div style="background:{G};border-radius:14px;height:700px;display:flex;align-items:center;justify-content:center">{preci_fina(True,640,uid='h2',label='Preci finalizada, fundo verde')}</div>
</div>
<div style="display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:24px">
<div style="background:#ffffff;border-radius:14px;padding:24px;display:flex;flex-direction:column;gap:12px">
<h2 style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">O rosto de perto</h2>
<div style="height:420px;border-radius:10px;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#F6F5F1">{preci_fina(False,420,vb='72 52 124 124',uid='z1',label='Rosto da Preci de perto')}</div>
<p style="margin:0;font-size:15px;line-height:1.45;color:#5F706E">Pele clara com brilho, cílio de comadre, bochecha corada, bico em dois tons e duas barbelas. A crista é o acento da logo.</p>
</div>
<div style="background:#ffffff;border-radius:14px;padding:24px;display:flex;flex-direction:column;gap:12px">
<h2 style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Antes e depois</h2>
<div style="height:420px;display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:12px">
<div style="background:#F6F5F1;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px">{esboco('ave',False,210,label='Esboço da original A')}<p style="margin:0;font-size:13px;font-weight:600;color:#5F706E">Esboço</p></div>
<div style="background:#F6F5F1;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px">{preci_fina(False,210,uid='c2',label='Preci finalizada')}<p style="margin:0;font-size:13px;font-weight:600;color:#5F706E">Finalizada</p></div>
</div>
<p style="margin:0;font-size:15px;line-height:1.45;color:#5F706E">Mesma silhueta e mesmas cores. Mudou o acabamento: volume, brilho de esmalte e detalhe.</p>
</div>
<div style="background:#ffffff;border-radius:14px;padding:24px;display:flex;flex-direction:column;gap:16px">
<h2 style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Pequena, ainda é ela</h2>
<div style="display:flex;align-items:center;gap:20px;padding:24px 12px">{av(120,'#F6F5F1','#E6E4DE','a1')}{av(72,'#F6F5F1','#E6E4DE','a2')}{av(48,'#F6F5F1','#E6E4DE','a3')}{av(32,'#F6F5F1','#E6E4DE','a4')}</div>
<div style="display:flex;align-items:center;gap:20px;background:{G};border-radius:10px;padding:24px 12px">{av(120,'#F6F5F1','#39948d','b1')}{av(72,'#F6F5F1','#39948d','b2')}{av(48,'#F6F5F1','#39948d','b3')}{av(32,'#F6F5F1','#39948d','b4')}</div>
<p style="margin:0;font-size:15px;line-height:1.45;color:#5F706E">120, 72, 48 e 32 px: perfil do Instagram, notificação e avisos do app.</p>
</div>
</div>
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
open('root/project/Finalizada.dc.html','w').write(html)
prev=html.replace('<script src="./support.js"></script>','').split('<script type="text/x-dc"')[0].replace('<x-dc>','').replace('</x-dc>','').replace('<helmet>','').replace('</helmet>','')+'</body></html>'
open('preview_fina.html','w').write(prev)
print(len(html))
