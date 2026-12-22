G='#004d47'; INK='#1B2A27'; SANS="'DM Sans', system-ui, sans-serif"
P=[('Perfil','bd70c302aa390b11e0353981f4077f27'),('Três quartos','12e920a7890d55aa4fab77cd0be4cd38'),('De frente','999b5c45ae2d237963cc49e9f8426923'),
   ('Três quartos de costas','92cd7fde65631aadcddfd9722affed8a'),('De costas','86c4bb8f62c07b8905db2993be8d7603'),('Do outro lado','dbb2c0e8362838da90ee2299b5cb2daa'),
   ('De cima','a55f7cc36607b18b44acea9c4cf3df54'),('Pulando','edfba60f639399eb099c325f1929258a'),('Curiosa','b42eb8d9c2a4fdb189ad8f5caeb9118d')]
cards=''.join(f'''<div style="background:#ffffff;border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:10px">
<div style="background:{'#F6F5F1' if i%2==0 else G};border-radius:10px;height:380px;display:flex;align-items:center;justify-content:center;overflow:hidden">
<img src="/_blob/{b}" alt="Precí 3D: {t.lower()}" style="width:380px;height:380px;object-fit:contain"></div>
<p style="margin:0;font-size:16px;font-weight:700;color:{G}">{t}</p></div>''' for i,(t,b) in enumerate(P))
H=1700
html=f'''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Precí 3D — várias posições</title>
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
<div style="display:flex;flex-direction:column;gap:10px;max-width:1040px">
<p style="margin:0;font-size:13px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Precí oficial · modelo 3D de verdade</p>
<h1 style="margin:0;font-size:56px;line-height:1.05;font-weight:800;color:{G}">A Precí em várias posições</h1>
<p style="margin:0;font-size:18px;line-height:1.45;color:#3d4d4a">Modelo 3D montado a partir da Precí aprovada (versão 2: gordinha, com pescoço suave e olhos encaixados): corpo verde com pintas, cabeça verde-água, crista no formato do acento, asa 3 + 5 em relevo e pés amarelos. Fundo transparente, pronta para post, anúncio e vídeo.</p>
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
open('root/project/Poses3D.dc.html','w').write(html)
