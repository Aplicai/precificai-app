import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import gen
from cartoon import preci_cartoon
from fofa3 import preci_fofa3 as preci_fofa2
G='#004d47'; INK='#1B2A27'; SANS="'DM Sans', system-ui, sans-serif"
def av(svg, px, bg, ring):
    return f'<div style="width:{px}px;height:{px}px;border-radius:50%;background:{bg};overflow:hidden;box-shadow:inset 0 0 0 {max(1,px//32)}px {ring};flex:none">{svg}</div>'
def col(title, sub, big_l, big_d, avs_l, avs_d):
    return f'''<div style="background:#ffffff;border-radius:14px;padding:24px;display:flex;flex-direction:column;gap:16px">
<div style="display:flex;flex-direction:column;gap:6px">
<h2 style="margin:0;font-size:32px;font-weight:800;color:{G}">{title}</h2>
<p style="margin:0;font-size:16px;line-height:1.45;color:#3d4d4a">{sub}</p></div>
<div style="background:#F6F5F1;border-radius:10px;height:440px;display:flex;align-items:center;justify-content:center">{big_l}</div>
<div style="background:{G};border-radius:10px;height:440px;display:flex;align-items:center;justify-content:center">{big_d}</div>
<div style="display:flex;align-items:center;gap:18px;padding:8px 4px">{avs_l}</div>
<div style="display:flex;align-items:center;gap:18px;background:{G};border-radius:10px;padding:14px">{avs_d}</div>
</div>'''
VB_A='30 26 104 104'
VB_B='22 30 140 140'
a_l=''.join(av(gen.preci('comadre',False,px,vb=VB_A,label=f'Preci aprovada {px} px'),px,'#F6F5F1','#E6E4DE') for px in (96,64,40))
a_d=''.join(av(gen.preci('comadre',False,px,vb=VB_A,label=f'Preci aprovada {px} px'),px,'#F6F5F1','#39948d') for px in (96,64,40))
def fofa_av(px):
    s=preci_fofa2(False,px,uid=f'av{px}{id(px)}')
    s=s.replace('viewBox="40 -2 270 306"','viewBox="80 16 136 136"').replace(f'height="{round(px*306/270)}"',f'height="{px}"')
    return s
b_l=''.join(av(fofa_av(px).replace('c-av','cl-av'),px,'#F6F5F1','#E6E4DE') for px in (96,64,40))
b_d=''.join(av(fofa_av(px),px,'#F6F5F1','#39948d') for px in (96,64,40))
cols = (col('A · Preci aprovada','A do esboço 1 retocado, com a asa 3 + 5. Traço chapado, sem contorno, mais limpo e mais “marca”.',
            gen.preci('comadre',False,400,label='Preci aprovada, fundo claro'), gen.preci('comadre',True,400,label='Preci aprovada, fundo verde'), a_l, a_d)
      + col('B · Preci fofinha (nova)','Bem cartum: a cabeça inteira é a pele verde-água, como na ave de verdade, e o corpo de penas começa num colarinho que abraça a cabeça. Dois olhões, bico aberto, asa acenando, pés gordinhos.',
            preci_fofa2(False,360,uid='bl',label='Preci fofinha, fundo claro'), preci_fofa2(True,360,uid='bd',label='Preci fofinha, fundo verde'), b_l, b_d))
H=1630
html=f'''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Preci — aprovada ou fofinha</title>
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
<p style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Preci · escolha final</p>
<h1 style="margin:0;font-size:56px;line-height:1.05;font-weight:800;color:{G}">Aprovada ou fofinha?</h1>
<p style="margin:0;font-size:18px;line-height:1.45;color:#3d4d4a">As duas no mesmo tamanho, no claro e no verde, e pequenas como foto de perfil e ícone (96, 64 e 40 px).</p>
</div>
<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:24px">{cols}</div>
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
open('root/project/Escolha.dc.html','w').write(html)
prev=html.replace('<script src="./support.js"></script>','').split('<script type="text/x-dc"')[0].replace('<x-dc>','').replace('</x-dc>','').replace('<helmet>','').replace('</helmet>','')+'</body></html>'
open('preview_escolha.html','w').write(prev)
