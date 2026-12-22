import json, datetime
from asa import keep_body_dot, EXTRA, UP, wing_linha_leque, keep_linha, wing_up_linha
from asas_opcoes import under as UNDER
G='#004d47'; GD='#003833'; Y='#e3b842'; C='#F6F5F1'; FACE='#bfeee9'; INK='#1B2A27'
dots=[[118,112,4.5],[142,101,5],[168,99,4],[194,108,5],[214,126,4],[104,136,4],[128,132,3.5],[100,162,5],[124,176,4.5],[92,190,3.5],[118,204,5],[146,212,4],[176,214,4.5],[204,204,4],[226,170,4.5],[156,118,3],[182,122,3.5]]
wdots=[[152,146,3.5],[174,140,4],[198,148,3.5],[164,162,3],[188,166,3.5],[208,160,3]]
def el(x,y,r,i,k,f):
    return f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{round(r*k,2)}" transform="rotate({(i*37)%60-30} {x} {y})" fill="{f}"></ellipse>'
def preci(pose='comadre', dark=False, size=360, vb='0 0 270 270', label='Precí'):
    o=f' stroke="#39948d" stroke-width="4"' if dark else ''
    d=''.join(el(x,y,r,i,.88,C) for i,(x,y,r) in enumerate(dots))
    wd=''.join(el(x,y,r,i,.85,C) for i,(x,y,r) in enumerate(wdots))
    back=extra=''
    if pose=='fraco':
        d=''.join(el(x,y,r,i,.88,C) for i,(x,y,r) in enumerate(dots) if keep_body_dot(x,y,r,UP)); wd=''
        wing=wing_up_linha(el)
        eyes=f'<circle cx="88" cy="80" r="11" fill="#fff"></circle><circle cx="89" cy="80" r="3.4" fill="{INK}"></circle><path d="M76 62 L98 68" stroke="{INK}" stroke-width="3.5" stroke-linecap="round"></path>'
        beak=f'<path d="M60 84 L38 80 L58 92 Z" fill="{Y}" stroke="{Y}" stroke-width="3" stroke-linejoin="round"></path><path d="M58 96 L40 104 L60 100 Z" fill="{Y}" stroke="{Y}" stroke-width="3" stroke-linejoin="round"></path><path d="M58 92 L44 96 L58 97 Z" fill="#7a2c1d"></path>'
        lc = C if dark else G
        back=f'<ellipse cx="236" cy="96" rx="4.5" ry="4" fill="{C if dark else G}"></ellipse><ellipse cx="250" cy="122" rx="3.5" ry="3" fill="{C if dark else G}"></ellipse><ellipse cx="232" cy="70" rx="3" ry="2.6" fill="{C if dark else G}"></ellipse><path d="M244 80 l8 -6 M254 104 l8 -2" stroke="{lc}" stroke-width="2.5" stroke-linecap="round" opacity=".5"></path>'
        extra='<path d="M108 50 C104 58 104 64 108 66 C112 64 112 58 108 50 Z" fill="#72dbd3"></path>'
    elif pose=='feliz':
        d=''.join(el(x,y,r,i,.88,C) for i,(x,y,r) in enumerate(list(dots)+list(UNDER)+EXTRA) if keep_linha(x,y,r)); wd=''
        wing=wing_linha_leque()
        eyes=f'<path d="M80 82 C84 74 94 74 98 82" stroke="{INK}" stroke-width="4" fill="none" stroke-linecap="round"></path>'
        beak=f'<path d="M60 84 L40 88 L60 96 Z" fill="{Y}" stroke="{Y}" stroke-width="3" stroke-linejoin="round"></path>'
        extra=f'<g transform="rotate(-12 236 120)"><path d="M214 104 h42 a6 6 0 0 1 6 6 v24 a6 6 0 0 1 -6 6 h-42 l-12 -18 Z" fill="{C}" stroke="{GD}" stroke-width="3" stroke-linejoin="round"></path><circle cx="212" cy="122" r="3" fill="{GD}"></circle><text x="239" y="126.5" font-family="DM Sans, sans-serif" font-weight="800" font-size="11" fill="#2E7D32" text-anchor="middle">R$ 1,49</text></g><path d="M40 52 l-6 -8 M30 66 l-10 -2 M52 44 l0 -10" stroke="{Y}" stroke-width="3" stroke-linecap="round"></path>'
    else:
        d=''.join(el(x,y,r,i,.88,C) for i,(x,y,r) in enumerate(list(dots)+list(UNDER)+EXTRA) if keep_linha(x,y,r)); wd=''
        wing=wing_linha_leque()
        eyes=f'<circle cx="88" cy="80" r="9.5" fill="#fff"></circle><circle cx="90" cy="81" r="5.2" fill="{INK}"></circle><circle cx="92" cy="78.5" r="1.8" fill="#fff"></circle>'
        beak=f'<path d="M60 84 L42 90 L60 96 Z" fill="{Y}" stroke="{Y}" stroke-width="3" stroke-linejoin="round"></path>'
    sh = f'<ellipse cx="160" cy="252" rx="70" ry="6" fill="{"#000" if dark else G}" opacity="{.35 if dark else .12}"></ellipse>'
    return (f'<svg viewBox="{vb}" width="{size}" height="{size}" role="img" aria-label="{label}" style="display:block">'
      f'{sh}<path d="M136 226 L134 248 M170 226 L172 248 M128 248 h14 M166 248 h14" stroke="{Y}" stroke-width="5" stroke-linecap="round"></path>{back}'
      f'<path d="M76 160 C74 140 67 120 69 100 L99 97 C101 108 109 108 124 99 C138 92 150 91 164 92 C212 94 248 126 254 166 C258 198 236 226 192 232 C146 238 100 230 86 204 C79 190 76 174 76 160 Z" fill="{G}"{o}></path>'
      f'<path d="M156 102 C184 100 210 112 224 132" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" opacity=".35"></path><circle cx="230" cy="146" r="3" fill="#fff" opacity=".35"></circle>'
      f'{d}{wd}{wing}<circle cx="84" cy="84" r="27" fill="{FACE}"></circle><ellipse cx="74" cy="96" rx="6" ry="3.5" fill="#e3704d" opacity=".35"></ellipse>'
      f'{eyes}{beak}<path d="M62 102 C58 110 60 116 66 116 C70 112 68 106 62 102 Z" fill="{Y}" opacity=".85"></path>'
      f'<path d="M70 62 C68 55 71 50 78 48 L104 40 C107 39 109 42 107 45 L100 56 C97 60 93 62 88 63 L75 66 C72 66 71 65 70 62 Z" fill="{Y}"></path>{extra}</svg>')

def avatar(px, bg, ring):
    return (f'<div style="width:{px}px;height:{px}px;border-radius:50%;background:{bg};overflow:hidden;box-shadow:inset 0 0 0 {max(1,px//32)}px {ring};flex:none">'
            + preci('comadre', size=px, vb='34 30 96 96', label=f'Avatar da Precí, {px} px') + '</div>')

SANS="'DM Sans', system-ui, sans-serif"
def card(title, sub, body, svg, bg, fg, fg2, bubble=''):
    return f'''<div style="background:{bg};border-radius:14px;padding:28px;display:flex;flex-direction:column;gap:12px;align-items:center;min-height:0">
<div style="position:relative;width:300px;height:300px">{svg}{bubble}</div>
<div style="align-self:stretch;display:flex;flex-direction:column;gap:6px">
<p style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:{fg2}">{sub}</p>
<h3 style="margin:0;font-size:22px;font-weight:700;color:{fg}">{title}</h3>
<p style="margin:0;font-size:15px;line-height:1.45;color:{fg2}">{body}</p></div></div>'''

def bubble(dark):
    return ('<div style="position:absolute;top:-8px;right:-28px;background:#ffffff;border:3px solid #c74040;border-radius:16px;padding:8px 14px;transform:rotate(4deg);box-shadow:0 4px 0 #c74040">'
            '<p style="margin:0;font-size:22px;font-weight:800;color:#c74040;letter-spacing:.5px">TÔ FRACO!</p></div>')

modes=[('comadre','Modo comadre','No dia a dia','“Bora ver quanto sobra desse bolo?” Calma, olhar tranquilo, asa desenhada como pintura de louça. Aparece nas boas-vindas, dicas e telas vazias.'),
       ('fraco','TÔ FRACO!','Alerta de prejuízo','“Esse brigadeiro tá te custando dinheiro!” Penas arrepiadas, pintas pulando. Raro de propósito: no app, no máximo uma vez por sessão.'),
       ('feliz','Preço certo','Comemoração','Olhos fechados de alívio e a etiqueta com o preço certo. A recompensa depois que o dono acerta o preço.')]

light=''.join(card(t,s,b,preci(p,False,300),'#ffffff',INK,'#5F706E',bubble(False) if p=='fraco' else '') for p,t,s,b in modes)
darkc=''.join(card(t,s,b,preci(p,True,300),bg,'#ffffff','#cfe3e0',bubble(True) if p=='fraco' else '') for (p,t,s,b),bg in zip(modes,[G,'#000000',G]))

sw=[('#004d47','Corpo','Verde principal'),('#1d716a','Contorno da asa','Verde médio-escuro'),('#F6F5F1','Pintinhas','Creme da louça'),('#e3b842','Crista, bico, pés','Amarelo do acento'),('#bfeee9','Rosto','Verde-água claro'),('#39948d','Contorno no escuro','Verde médio')]
swatches=''.join(f'<div style="display:flex;flex-direction:column;gap:8px"><div style="height:72px;border-radius:10px;background:{h};box-shadow:inset 0 0 0 1px #E6E4DE"></div><p style="margin:0;font-size:14px;font-weight:700;color:{INK}">{a}</p><p style="margin:0;font-size:12px;color:#5F706E">{b} · {h}</p></div>' for h,a,b in sw)

import random
random.seed(7)
pat=''.join(f'<ellipse cx="{random.randint(6,314)}" cy="{random.randint(6,154)}" rx="{r}" ry="{round(r*.86,1)}" transform="rotate({random.randint(-30,30)})" fill="{C}"></ellipse>' for r in [random.choice([3,3.5,4,4.5,5]) for _ in range(46)])
# transform rotate about origin would move them; use per-ellipse center rotate
pat=''
for _ in range(48):
    x,y,r=random.randint(8,312),random.randint(8,152),random.choice([3,3.5,4,4.5,5])
    pat+=f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{round(r*.86,1)}" transform="rotate({random.randint(-30,30)} {x} {y})" fill="{C}"></ellipse>'
pattern=f'<svg viewBox="0 0 320 160" width="100%" height="160" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Padrão de pintinhas" style="display:block;border-radius:10px;background:{G}">{pat}</svg>'
acento=f'<svg viewBox="60 34 56 36" width="112" height="72" aria-hidden="true" style="display:block"><path d="M70 62 C68 55 71 50 78 48 L104 40 C107 39 109 42 107 45 L100 56 C97 60 93 62 88 63 L75 66 C72 66 71 65 70 62 Z" fill="{Y}"></path></svg>'

H=2700
html=f'''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Precí — prancha de validação</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&amp;display=swap" rel="stylesheet">
<style>
body{{margin:0}}
a{{color:#004d47}}a:hover{{color:#003833}}
</style>
</helmet>
<div style="width:1600px;min-height:{H}px;box-sizing:border-box;padding:72px;background:#F6F5F1;font-family:{SANS};color:{INK};display:flex;flex-direction:column;gap:56px">

<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:40px">
<div style="display:flex;flex-direction:column;gap:12px;max-width:900px">
<p style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Precificaí · mascote · esboço 1 para validar</p>
<h1 style="margin:0;font-size:96px;line-height:1;font-weight:800;color:#004d47;letter-spacing:-2px">Precí</h1>
<p style="margin:0;font-size:22px;line-height:1.4;color:#3d4d4a">A galinha-d’angola de cozinha, no traço de porta-ovos de cerâmica pintado à mão. Comadre calma no dia a dia, escandalosa quando vê prejuízo.</p>
</div>
<div style="display:flex;gap:16px;align-items:center">{avatar(96,'#ffffff','#E6E4DE')}{avatar(96,G,'#39948d')}</div>
</div>

<div style="display:flex;flex-direction:column;gap:20px">
<h2 style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Ela, em fundo claro e escuro</h2>
<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:24px">
<div style="background:#ffffff;border-radius:14px;height:500px;display:flex;align-items:center;justify-content:center">{preci('comadre',False,440,label='Precí no modo comadre, fundo claro')}</div>
<div style="background:{G};border-radius:14px;height:500px;display:flex;align-items:center;justify-content:center">{preci('comadre',True,440,label='Precí no modo comadre, fundo verde')}</div>
</div></div>

<div style="display:flex;flex-direction:column;gap:20px">
<h2 style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Os dois modos, e a comemoração</h2>
<div style="display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:24px">{light}</div>
<div style="display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:24px">{darkc}</div>
</div>

<div style="display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:24px">
<div style="background:#ffffff;border-radius:14px;padding:28px;display:flex;flex-direction:column;gap:16px">
<h2 style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">A crista é o acento da logo</h2>
<div style="display:flex;align-items:center;gap:20px">{acento}<p style="margin:0;font-size:28px;font-weight:800;color:{G}">=</p>{preci('comadre',False,120,vb='40 26 90 90',label='Cabeça da Precí com a crista amarela')}</div>
<p style="margin:0;font-size:15px;line-height:1.45;color:#5F706E">A mesma folha amarela inclinada do “í” de precificaí vira a crista. Quem vê a Precí reconhece a marca.</p>
</div>
<div style="background:#ffffff;border-radius:14px;padding:28px;display:flex;flex-direction:column;gap:16px">
<h2 style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Pintinhas viram padrão</h2>
{pattern}
<p style="margin:0;font-size:15px;line-height:1.45;color:#5F706E">Pontos creme irregulares, como pintados à mão. Serve de fundo para posts, capas e e-mails.</p>
</div>
<div style="background:#ffffff;border-radius:14px;padding:28px;display:flex;flex-direction:column;gap:16px">
<h2 style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Pequena, ainda é ela</h2>
<div style="display:flex;align-items:center;gap:20px">{avatar(72,'#F6F5F1','#E6E4DE')}{avatar(48,'#F6F5F1','#E6E4DE')}{avatar(32,'#F6F5F1','#E6E4DE')}{avatar(24,'#F6F5F1','#E6E4DE')}</div>
<div style="display:flex;align-items:center;gap:20px;background:#000;border-radius:10px;padding:12px">{avatar(72,G,'#39948d')}{avatar(48,G,'#39948d')}{avatar(32,G,'#39948d')}{avatar(24,G,'#39948d')}</div>
<p style="margin:0;font-size:15px;line-height:1.45;color:#5F706E">72, 48, 32 e 24 px: foto de perfil, notificação e ícone de aviso no app.</p>
</div>
</div>

<div style="display:flex;flex-direction:column;gap:20px">
<h2 style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Cores, todas do tema do app</h2>
<div style="display:grid;grid-template-columns:repeat(6, minmax(0, 1fr));gap:20px">{swatches}</div>
<p style="margin:0;font-size:15px;line-height:1.45;color:#5F706E">Vermelho fica fora do corpo: no app ele significa prejuízo, então só aparece no balão do “TÔ FRACO!”.</p>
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
open('root/project/Main.dc.html','w').write(html)
canvas={"v":3,"createdOnFiles":{"v":1,"at":datetime.datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')},"title":"Precí — mascote do Precificaí","launch":{"view":"canvas"},"pages":[],"boards":{"Main.dc.html":{"x":0,"y":0,"w":1600,"h":H,"title":"Precí — esboço 1"}},"order":["Main.dc.html"],"notes":{},"designSystems":[]}
# canvas.json is maintained separately (do not overwrite)
# local preview file
prev=html.replace('<script src="./support.js"></script>','').split('<script type="text/x-dc"')[0].replace('<x-dc>','').replace('</x-dc>','').replace('<helmet>','').replace('</helmet>','')+'</body></html>'
open('preview.html','w').write(prev)
print(len(html))
