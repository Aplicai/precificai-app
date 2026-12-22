from realista import preci_realista
import importlib, io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import gen
G='#004d47'; INK='#1B2A27'; SANS="'DM Sans', system-ui, sans-serif"
cap = lambda t: f'<h2 style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">{t}</h2>'
p = lambda t: f'<p style="margin:0;font-size:15px;line-height:1.45;color:#5F706E">{t}</p>'
H=1400
html=f'''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Preci — versão realista</title>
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
<p style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Preci · versão realista · esboço 1</p>
<h1 style="margin:0;font-size:56px;line-height:1.05;font-weight:800;color:{G}">A Preci de verdade</h1>
<p style="margin:0;font-size:18px;line-height:1.45;color:#3d4d4a">A mesma personagem, desenhada com a anatomia da galinha-d’angola real e as cores da marca. Para peças mais sérias: site, materiais impressos, capa de apresentação.</p>
</div>
<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:24px">
<div style="background:#ffffff;border-radius:14px;height:560px;display:flex;align-items:center;justify-content:center">{preci_realista(False,680,uid='h1',label='Preci realista, fundo claro')}</div>
<div style="background:{G};border-radius:14px;height:560px;display:flex;align-items:center;justify-content:center">{preci_realista(True,680,uid='h2',label='Preci realista, fundo verde')}</div>
</div>
<div style="display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:24px">
<div style="background:#ffffff;border-radius:14px;padding:24px;display:flex;flex-direction:column;gap:12px">
{cap('A cabeça de perto')}
<div style="height:360px;border-radius:10px;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#F6F5F1">{preci_realista(False,440,vb='62 58 80 66',uid='z1',label='Cabeça da Preci realista')}</div>
{p('Rosto careca verde-água, olho pequeno com aro, bico curto em dois tons, duas barbelas e o capacete ósseo, que aqui é o acento amarelo da logo.')}
</div>
<div style="background:#ffffff;border-radius:14px;padding:24px;display:flex;flex-direction:column;gap:12px">
{cap('O que ficou fiel à ave')}
<ul style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:10px;font-size:15px;line-height:1.45;color:#3d4d4a">
<li>Cabeça pequena num pescoço fino e comprido</li>
<li>Corpo corcunda, mais alto atrás, com rabo caído</li>
<li>Pintinhas miúdas em fileiras que acompanham o corpo</li>
<li>Barras claras nas penas da asa</li>
<li>Barriga mais escura e pernas compridas com dedos</li>
</ul>
{p('Cores continuam só as do tema. Na ave de verdade as barbelas são vermelhas; aqui ficam amarelas, porque vermelho no app é prejuízo.')}
</div>
<div style="background:#ffffff;border-radius:14px;padding:24px;display:flex;flex-direction:column;gap:12px">
{cap('As duas Precis')}
<div style="height:360px;display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:12px">
<div style="background:#F6F5F1;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px">{gen.preci('comadre',False,190,label='Preci do dia a dia')}<p style="margin:0;font-size:13px;font-weight:600;color:#5F706E">Dia a dia</p></div>
<div style="background:#F6F5F1;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px">{preci_realista(False,200,uid='c2',label='Preci realista')}<p style="margin:0;font-size:13px;font-weight:600;color:#5F706E">Realista</p></div>
</div>
{p('A do dia a dia fala, gesticula e aparece no app. A realista é a “foto oficial”: mesma crista, mesmas cores, mesmas pintas.')}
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
open('root/project/Realista.dc.html','w').write(html)
prev=html.replace('<script src="./support.js"></script>','').split('<script type="text/x-dc"')[0].replace('<x-dc>','').replace('</x-dc>','').replace('<helmet>','').replace('</helmet>','')+'</body></html>'
open('preview_real.html','w').write(prev)
print(len(html))
