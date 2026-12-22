import random, re
from heads import G, GD, Y, C, FACE, INK, RIM, dots as BASE_DOTS, wdots as BASE_WDOTS, BODY, el
from heads import head as head_orig
from heads_a import head_a

BODIES = {
 'base':    dict(d=BODY, legs=(226, 248), ell=(165, 163, 80, 64)),
 'round':   dict(d='M78 162 C76 110 118 88 162 90 C212 92 250 126 250 168 C250 210 214 238 164 238 C112 238 80 210 78 162 Z', legs=(232, 250), ell=(164, 164, 80, 68)),
 'slim':    dict(d='M86 152 C88 118 124 104 164 106 C208 108 242 132 248 160 C252 186 230 208 192 212 C150 216 106 206 94 188 C88 178 86 164 86 152 Z', legs=(206, 250), ell=(167, 158, 74, 48)),
 'ceramic': dict(d='M76 160 C76 112 118 92 164 94 C212 96 248 128 252 168 C254 196 248 216 238 230 L98 230 C86 214 76 190 76 160 Z', legs=None, ell=(165, 165, 80, 60)),
}
WINGS = {
 'base':  'M134 134 C160 116 204 116 224 142 C214 176 176 186 146 170 Z',
 'slim':  'M138 130 C164 116 206 118 228 140 C216 166 180 174 150 164 Z',
 'scal':  'M132 134 C160 114 206 114 228 140 C224 150 216 152 212 150 C210 160 200 164 194 160 C190 170 180 172 174 168 C168 176 156 176 150 170 C142 166 136 152 132 134 Z',
}

def gen_dots(ell, n, rmin, rmax, seed, avoid=()):
    cx, cy, rx, ry = ell
    rnd = random.Random(seed); out = []
    tries = 0
    while len(out) < n and tries < 5000:
        tries += 1
        a = rnd.uniform(0, 6.283); r = rnd.uniform(0, 1) ** .5 * .86
        import math
        x = cx + math.cos(a) * rx * r; y = cy + math.sin(a) * ry * r
        rad = round(rnd.uniform(rmin, rmax), 1)
        if any((x - ox) ** 2 + (y - oy) ** 2 < (rad + orr + 9) ** 2 for ox, oy, orr in out):
            continue
        if any(ax0 < x < ax1 and ay0 < y < ay1 for ax0, ay0, ax1, ay1 in avoid):
            continue
        out.append((round(x, 1), round(y, 1), rad))
    return out

def preci_v(v, dark=False, size=300, vb='0 0 270 270', label='Preci'):
    """v: dict(body, wing, head(params for head_a), dots='base'|('gen',n,rmin,rmax,seed), tail, apron, glaze)"""
    o = f' stroke="{RIM}" stroke-width="4"' if dark else ''
    B = BODIES[v.get('body', 'base')]
    bd = B['d']
    back, front = head_a(v['head'], o)
    body = f'<path d="{bd}" fill="{G}"{o}></path>'
    tail = ''
    if v.get('tail'):
        tp = 'M226 134 C232 114 244 104 254 108 C258 114 254 120 250 124 C258 122 264 128 262 136 C258 144 248 148 238 152 Z'
        tail = f'<path d="{tp}" fill="{G}"{o}></path>'
        tailfill = f'<path d="{tp}" fill="{G}"></path>'
    if dark:
        back_fill, _ = head_a(v['head'], '')
        back = back + tail + body + back_fill + (tailfill if v.get('tail') else '')
        body = f'<path d="{bd}" fill="{G}"></path>'
        tail = ''
    ds = v.get('dots', 'base')
    if ds == 'base':
        dl, wdl = BASE_DOTS, BASE_WDOTS
    else:
        _, n, rmin, rmax, seed = ds
        dl = gen_dots(B['ell'], n, rmin, rmax, seed); wdl = []
    dd = ''.join(el(x, y, r, i, .88, C) for i, (x, y, r) in enumerate(dl))
    wing = WINGS[v.get('wing', 'base')]
    if ds != 'base':
        _, n, rmin, rmax, seed = ds
        wdl = gen_dots((180, 148, 34, 14), max(3, n // 4), rmin * .8, rmax * .8, seed + 1)
    wd = ''.join(el(x, y, r, i, .85, C) for i, (x, y, r) in enumerate(wdl))
    legs = ''
    if B['legs']:
        y0, y1 = B['legs']
        legs = f'<path d="M136 {y0} L134 {y1} M170 {y0} L172 {y1} M128 {y1} h14 M166 {y1} h14" stroke="{Y}" stroke-width="5" stroke-linecap="round"></path>'
    base_rim = ''
    if v.get('body') == 'ceramic':
        base_rim = f'<ellipse cx="166" cy="231" rx="80" ry="9" fill="{GD}"{o}></ellipse><ellipse cx="166" cy="229" rx="70" ry="4" fill="#1d716a" opacity=".6"></ellipse>'
    glaze_op = '.55' if v.get('glaze') else '.35'
    glaze = (f'<path d="M156 102 C184 100 210 112 224 132" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" opacity="{glaze_op}"></path>'
             f'<circle cx="230" cy="146" r="3" fill="#fff" opacity="{glaze_op}"></circle>')
    if v.get('body') == 'slim':
        glaze = glaze.replace('M156 102 C184 100 210 112 224 132', 'M158 114 C186 112 212 124 226 142').replace('cy="146"', 'cy="156"')
    apron = ''
    if v.get('apron'):
        apron = (f'<path d="M140 180 C170 188 204 188 236 178" stroke="{Y}" stroke-width="3.5" fill="none" stroke-linecap="round"></path>'
                 f'<path d="M86 176 C98 168 126 168 142 178 L140 216 C124 226 104 224 94 212 C88 200 85 188 86 176 Z" fill="{C}"></path>'
                 f'<path d="M86 176 C98 168 126 168 142 178" stroke="{Y}" stroke-width="3.5" fill="none" stroke-linecap="round"></path>'
                 f'<path d="M108 192 h18 v6 a6 6 0 0 1 -6 6 h-6 a6 6 0 0 1 -6 -6 Z" fill="none" stroke="{GD}" stroke-width="2.2" stroke-linejoin="round" opacity=".7"></path>')
    sh_y = 240 if v.get('body') == 'ceramic' else 252
    sh = f'<ellipse cx="166" cy="{sh_y}" rx="74" ry="6" fill="{"#000" if dark else G}" opacity="{.35 if dark else .12}"></ellipse>'
    return (f'<svg viewBox="{vb}" width="{size}" height="{size}" role="img" aria-label="{label}" style="display:block">{sh}{legs}'
            f'{back}{tail}{body}{base_rim}{glaze}{dd}{apron}<path d="{wing}" fill="{GD}"></path>{wd}{front}</svg>')

HA = dict(hx=80, hy=70, rh=21, eye=6.5, cs=.6, cr=-10)
VARIANTS = [
 ('orig', 'Original A', 'A cabeça A como você escolheu, no corpo do esboço 1. Fica aqui para comparar.', None),
 ('v1', '1 · Rechonchuda', 'Corpo mais redondo, pernas curtas e cabeça maior. A mais fofa e a que lê melhor pequena.',
  dict(body='round', head=dict(hx=82, hy=74, rh=26, eye=8.5, cs=.72, cr=-10, beak=1.15, wattle=1.1, blush=True))),
 ('v2', '2 · Elegante', 'Corpo baixo e comprido, pescoço longo e pernas altas, como a ave de verdade andando no quintal.',
  dict(body='slim', wing='slim', dots=('gen', 18, 3, 5, 11), head=dict(hx=78, hy=62, rh=20, eye=6.5, cs=.58, cr=-12))),
 ('v3', '3 · Porta-ovos', 'Sem pernas, sentada numa base, com brilho forte de esmalte e pintas subindo pelo pescoço. É a peça de cerâmica.',
  dict(body='ceramic', glaze=True, head=dict(hx=80, hy=70, rh=22, eye=6.5, fp=.8, cs=.6, cr=-10, neckdots=True))),
 ('v4', '4 · Pintas grandes', 'Poucas pintas, bem grandes. Mais gráfica e simples, funciona melhor em estampa, ícone e adesivo.',
  dict(dots=('gen', 9, 7, 9.5, 3), head=dict(HA, rh=22, eye=7))),
 ('v5', '5 · Rabo arrebitado', 'Rabo levantado, asa com penas recortadas e crista em pé. Mais atitude, ótima para o “TÔ FRACO!”.',
  dict(tail=True, wing='scal', head=dict(hx=80, hy=72, rh=22, eye=7, cs=.6, cr=-58, cdx=-2, cdy=-4))),
 ('v6', '6 · Comadre de avental', 'Avental creme com alça amarela e bolsinho. Deixa claro na hora que ela é da cozinha.',
  dict(apron=True, head=dict(hx=80, hy=70, rh=24, eye=7.5, cs=.64, cr=-10, lid=True, blush=True))),
]

def render(key, var, dark, size, vb='0 0 270 270', label='Preci'):
    if var is None:
        from heads import preci as preci_h
        return preci_h('ave', dark, size, vb=vb, label=label)
    return preci_v(var, dark, size, vb=vb, label=label)

if __name__ == '__main__':
    cells = ''
    for dark in (False, True):
        for k, t, _, var in VARIANTS:
            bg = '#004d47' if dark else '#ffffff'
            cells += f'<div style="background:{bg};padding:6px"><div style="color:{"#fff" if dark else "#000"};font:13px sans-serif">{t}</div>{render(k, var, dark, 220)}</div>'
    open('full_test.html', 'w').write(f'<!doctype html><html><body style="margin:0;display:grid;grid-template-columns:repeat(7,232px)">{cells}</body></html>')
