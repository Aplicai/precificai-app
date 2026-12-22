from preci3d import preci_3d
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import gen
G='#004d47'; INK='#1B2A27'; SANS="'DM Sans', system-ui, sans-serif"
cap=lambda t: f'<h2 style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">{t}</h2>'
p=lambda t: f'<p style="margin:0;font-size:15px;line-height:1.45;color:#5F706E">{t}</p>'
def av(px,bg,ring,uid):
    return f'<div style="width:{px}px;height:{px}px;border-radius:50%;background:{bg};overflow:hidden;box-shadow:inset 0 0 0 {max(1,px//32)}px {ring};flex:none">{preci_3d(False,px,uid=uid,vb="30 26 104 104",label=f"Avatar 3D {px} px")}</div>'
H=1400
html=f'''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Precí — oficial em 3D</title>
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
<div style="width:1600px;min-height:{H}px;box-sizing:border-box;padding:72px;background:#F6F5F1;font-family:{SANS};color:{INK};display:flex;flex-direction:column;gap:36px">
<div style="display:flex;flex-direction:column;gap:10px;max-width:1000px">
<p style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Precí oficial · versão 3D</p>
<h1 style="margin:0;font-size:56px;line-height:1.05;font-weight:800;color:{G}">A Precí aprovada, em 3D</h1>
<p style="margin:0;font-size:18px;line-height:1.45;color:#3d4d4a">Mesmas formas e cores da Precí aprovada, com volume de brinquedo de vinil: luz de cima à esquerda, sombra suave, pintas em bolinha, asa em relevo e brilho de vinil.</p>
</div>
<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:24px">
<div style="background:#ffffff;border-radius:14px;height:620px;display:flex;align-items:center;justify-content:center">{preci_3d(False,620,uid='h1',label='Precí 3D, fundo claro')}</div>
<div style="background:{G};border-radius:14px;height:620px;display:flex;align-items:center;justify-content:center">{preci_3d(True,620,uid='h2',label='Precí 3D, fundo verde')}</div>
</div>
<div style="display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:24px">
<div style="background:#ffffff;border-radius:14px;padding:24px;display:flex;flex-direction:column;gap:12px">
{cap('O rosto de perto')}
<div style="height:340px;border-radius:10px;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#F6F5F1">{preci_3d(False,340,uid='z1',vb='34 30 100 100',label='Rosto da Precí 3D')}</div>
{p('Cabeça como uma bolinha de vinil, olho brilhante, bico e crista em amarelo com reflexo.')}
</div>
<div style="background:#ffffff;border-radius:14px;padding:24px;display:flex;flex-direction:column;gap:12px">
{cap('Plana e 3D')}
<div style="height:340px;display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:12px">
<div style="background:#F6F5F1;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px">{gen.preci('comadre',False,200,label='Precí plana')}<p style="margin:0;font-size:13px;font-weight:600;color:#5F706E">Plana</p></div>
<div style="background:#F6F5F1;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px">{preci_3d(False,210,uid='c2',label='Precí 3D')}<p style="margin:0;font-size:13px;font-weight:600;color:#5F706E">3D</p></div>
</div>
{p('A plana continua para o app e ícones. A 3D serve para posts, anúncios, capas e site.')}
</div>
<div style="background:#ffffff;border-radius:14px;padding:24px;display:flex;flex-direction:column;gap:16px">
{cap('Pequena, ainda é ela')}
<div style="display:flex;align-items:center;gap:18px;padding:16px 8px">{av(110,'#F6F5F1','#E6E4DE','a1')}{av(72,'#F6F5F1','#E6E4DE','a2')}{av(44,'#F6F5F1','#E6E4DE','a3')}</div>
<div style="display:flex;align-items:center;gap:18px;background:{G};border-radius:10px;padding:16px 12px">{av(110,'#F6F5F1','#39948d','b1')}{av(72,'#F6F5F1','#39948d','b2')}{av(44,'#F6F5F1','#39948d','b3')}</div>
{p('110, 72 e 44 px: foto de perfil e figurinha.')}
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
open('root/project/Preci3D.dc.html','w').write(html)
prev=html.replace('<script src="./support.js"></script>','').split('<script type="text/x-dc"')[0].replace('<x-dc>','').replace('</x-dc>','').replace('<helmet>','').replace('</helmet>','')+'</body></html>'
open('preview_3d.html','w').write(prev)
