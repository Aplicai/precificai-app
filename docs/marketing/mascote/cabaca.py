"""Precí cabaça B (crista acento, olhos grandes): reações e vistas. 22/12."""
import random
G='#004d47'; LINE='#1d716a'; Y='#e3b842'; YD='#c99a2a'; C='#F6F5F1'; INK='#1B2A27'; RED='#e3704d'; FR='#c74040'

FRONT=('M120 44 C138 44 145 62 145 88 C145 112 150 128 174 146 '
       'C199 165 208 186 208 216 C208 266 170 294 120 294 '
       'C70 294 32 266 32 216 C32 186 41 165 66 146 '
       'C90 128 95 112 95 88 C95 62 102 44 120 44 Z')
SIDE=('M112 42 C128 42 136 58 136 82 C136 110 146 126 172 144 '
      'C198 162 214 186 214 216 C214 264 176 294 126 294 '
      'C76 294 38 266 38 218 C38 186 52 166 72 150 '
      'C90 136 90 110 90 84 C90 58 96 42 112 42 Z')

def inside(x, y, cx=120, m=9, bulb=(120, 218, 86, 74)):
    bx, by, rx, ry = bulb
    if (x-bx)**2/(rx-m)**2 + (y-by)**2/(ry-m)**2 <= 1: return True
    if 130 < y < 160: return abs(x-cx) < 22 + (y-130)*1.4 - m
    if 108 < y <= 130: return abs(x-cx) < 24 - m
    return False

import re as _re
def _flatten(d, n=24):
    """Contorno de um path só com M/C/Z virado em polígono (para testar dentro/fora)."""
    nums = list(map(float, _re.findall(r'-?\d+(?:\.\d+)?', d)))
    x0, y0 = nums[0], nums[1]; pts = [(x0, y0)]; i = 2
    while i + 5 < len(nums) + 0 and i + 6 <= len(nums):
        x1, y1, x2, y2, x3, y3 = nums[i:i+6]; i += 6
        for k in range(1, n + 1):
            t = k / n; u = 1 - t
            pts.append((u**3*x0 + 3*u*u*t*x1 + 3*u*t*t*x2 + t**3*x3,
                        u**3*y0 + 3*u*u*t*y1 + 3*u*t*t*y2 + t**3*y3))
        x0, y0 = x3, y3
    return pts

def _inside_poly(x, y, poly):
    c = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c

def _dist(x, y, poly):
    best = 1e9
    for (x1, y1), (x2, y2) in zip(poly, poly[1:]):
        dx, dy = x2 - x1, y2 - y1; L = dx*dx + dy*dy or 1
        t = max(0, min(1, ((x-x1)*dx + (y-y1)*dy) / L))
        best = min(best, ((x - x1 - t*dx)**2 + (y - y1 - t*dy)**2) ** .5)
    return best

def dots(cx=120, bulb=(120, 218, 86, 74), seed=11, skip=(), path=None, hi=None):
    """Pintas soltas pelo corpo todo (amostragem com distância mínima, sem grade)."""
    rnd = random.Random(seed); pts = []; out = []
    bx, by, rx, ry = bulb
    body = _flatten(path or FRONT)
    shine = _flatten(hi or HI_CURVE)
    for _ in range(6000):
        x = rnd.uniform(bx-rx, bx+rx); y = rnd.uniform(104, by+ry)
        if not inside(x, y, cx, m=6, bulb=bulb): continue
        if y < 128 and abs(x-cx) < 14: continue
        if any((x-a)**2 + (y-b)**2 < r*r for a, b, r in skip): continue
        # nunca vazar: dentro do contorno real e longe da borda (raio + contorno do escuro)
        if not _inside_poly(x, y, body) or _dist(x, y, body) < EDGE: continue
        # nada encostado no brilho verde-claro
        if _dist(x, y, shine) < 11: continue
        if any((x-a)**2 + (y-b)**2 < 19.5**2 for a, b in pts): continue
        pts.append((x, y))
    # pescoço limpo: só pintas a partir de onde o corpo começa a abrir
    pts = [(x, y) for x, y in pts if y >= NECK_Y]
    # sem a pintinha mais baixa, que fica sozinha perto dos pés
    if pts: pts.remove(max(pts, key=lambda p: p[1]))
    for x, y in pts:
        r = rnd.choice([3.5, 4, 4.5, 5])
        out.append(f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{r}" ry="{r*.88:.2f}" '
                   f'transform="rotate({rnd.randint(-30,30)} {x:.1f} {y:.1f})" fill="{C}"/>')
    return ''.join(out)

HI_CURVE = 'M160 156 C186 172 198 194 198 214'
HI_SIDE = 'M168 156 C192 172 204 194 204 214'
# cores da cabeça (troca: crista e bico na cor do papo, papo amarelo)
CREST_C = Y; BEAK_C = Y; WATTLE_C = RED
CREST = 'acento'
NECK_Y = 142
EDGE = 17  # folga entre a pinta e a borda: nada colado no contorno
def crest(x=120, y=40, rot=-62, s=1.25):
    if CREST == 'bolinhas':
        import math
        a = math.radians(rot + 62)
        pts = [(-11, -2), (11, -2), (0, -19)]
        return ''.join(f'<circle cx="{x + px*math.cos(a) - py*math.sin(a):.1f}" '
                       f'cy="{y + px*math.sin(a) + py*math.cos(a):.1f}" r="11.5" fill="{CREST_C}"/>' for px, py in pts)
    return (f'<path transform="translate({x} {y}) rotate({rot}) scale({s}) translate(-88 -56)" '
            f'd="M70 62 C68 55 71 50 78 48 L104 40 C107 39 109 42 107 45 L100 56 '
            f'C97 60 93 62 88 63 L75 66 C72 66 71 65 70 62 Z" fill="{CREST_C}"/>')

def eye(x, y, kind='olha', r=15, px=0, py=2):
    white = f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff" stroke="{INK}" stroke-width="1.5"/>'
    if kind == 'feliz':
        return white + (f'<path d="M{x-8} {y+3} Q{x} {y-8} {x+8} {y+3}" stroke="{INK}" '
                        f'stroke-width="4" fill="none" stroke-linecap="round"/>')
    if kind == 'susto':
        return white + f'<circle cx="{x}" cy="{y}" r="3.6" fill="{INK}"/>'
    if kind == 'pensa':
        return (white + f'<circle cx="{x+px}" cy="{y+py}" r="7" fill="{INK}"/>'
                f'<circle cx="{x+px+2}" cy="{y+py-3}" r="2.2" fill="#fff"/>'
                f'<path d="M{x-r} {y-2} Q{x} {y-r-2} {x+r} {y-2} Z" fill="{G}"/>')
    return (white + f'<circle cx="{x+px}" cy="{y+py}" r="7" fill="{INK}"/>'
            f'<circle cx="{x+px+2}" cy="{y+py-3}" r="2.2" fill="#fff"/>')

def beak(kind='fechado', x=120, y=82):
    if kind == 'aberto':
        return (f'<path d="M{x-11} {y-1} C{x-11} {y-7} {x+11} {y-7} {x+11} {y-1} L{x} {y+6} Z" fill="{BEAK_C}"/>'
                f'<ellipse cx="{x}" cy="{y+10}" rx="7" ry="6" fill="#7a2c1d"/>'
                f'<path d="M{x-8} {y+12} Q{x} {y+24} {x+8} {y+12} Z" fill="{BEAK_C}"/>')
    if kind == 'falando':
        return (f'<path d="M{x-10} {y} C{x-10} {y-6} {x+10} {y-6} {x+10} {y} L{x} {y+9} Z" fill="{BEAK_C}"/>'
                f'<path d="M{x-6} {y+9} Q{x} {y+17} {x+6} {y+9} Z" fill="#7a2c1d"/>'
                f'<path d="M{x-6} {y+11} Q{x} {y+18} {x+6} {y+11}" stroke="{Y}" stroke-width="3" fill="none"/>')
    return (f'<path d="M{x-10} {y} C{x-10} {y-6} {x+10} {y-6} {x+10} {y} '
            f'C{x+10} {y+6} {x+4} {y+14} {x} {y+16} C{x-4} {y+14} {x-10} {y+6} {x-10} {y} Z" fill="{BEAK_C}"/>')

def wattle(x=120, y=100):
    return (f'<path d="M{x} {y} C{x-8} {y+4} {x-10} {y+16} {x-6} {y+20} C{x-3} {y+16} {x-2} {y+12} {x} {y+10} '
            f'C{x+2} {y+12} {x+3} {y+16} {x+6} {y+20} C{x+10} {y+16} {x+8} {y+4} {x} {y} Z" fill="{WATTLE_C}"/>')

def wing(side='d', pose='baixa'):
    """Asinha no traço da oficial: verde com contorno claro e 3 penas redondas."""
    d = ('M0 0 C14 -6 34 -2 40 14 C42 22 36 26 30 22 C30 30 22 32 18 26 '
         'C16 32 8 32 6 26 C-2 24 -4 8 0 0 Z')
    pos = {'baixa': (176, 196, 20), 'acena': (186, 170, -58), 'cima': (182, 166, -80),
           'tag': (184, 186, -24)}[pose]
    x, y, rot = pos
    if side == 'e':
        return (f'<g transform="translate(240 0) scale(-1 1)"><path transform="translate({x} {y}) rotate({rot})" '
                f'd="{d}" fill="{G}" stroke="{LINE}" stroke-width="3" stroke-linejoin="round"/></g>')
    return (f'<path transform="translate({x} {y}) rotate({rot})" d="{d}" fill="{G}" '
            f'stroke="{LINE}" stroke-width="3" stroke-linejoin="round"/>')

def feet(xs=(92, 148), dy=0):
    return ''.join(
        f'<path d="M{x-15} {296+d} C{x-15} {284+d} {x+15} {284+d} {x+15} {296+d} '
        f'C{x+15} {304+d} {x-15} {304+d} {x-15} {296+d} Z" fill="{Y}"/>'
        f'<path d="M{x-5} {292+d} v10 M{x+5} {292+d} v10" stroke="{YD}" stroke-width="2" stroke-linecap="round"/>'
        for x, d in zip(xs, (0, dy)))

def shadow(dark, cx=120, rx=78):
    return f'<ellipse cx="{cx}" cy="304" rx="{rx}" ry="6" fill="{"#000" if dark else G}" opacity="{.35 if dark else .12}"/>'

WSKIP = [(196, 212, 38), (44, 212, 38)]
HI = ('<path d="M160 156 C186 172 198 194 198 214" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none" opacity=".25"/>'
      '<path d="M136 60 C139 70 140 80 140 92" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".22"/>')

def svg(inner, size, vb='-40 -30 320 346', label='Precí'):
    a, b, w, h = map(float, vb.split())
    return (f'<svg viewBox="{vb}" width="{size*w/h:.0f}" height="{size}" role="img" aria-label="{label}" '
            f'style="display:block;overflow:visible">{inner}</svg>')

def frente(pose='comadre', dark=False, size=320):
    o = f' stroke="#39948d" stroke-width="4"' if dark else ''
    body = f'<path d="{FRONT}" fill="{G}"{o}/>'
    ex = ey = ''; e = 'olha'; b = 'fechado'; wings = ''; pre = ''; dy = 0
    if pose == 'fraco':
        e = 'susto'; b = 'aberto'; wings = wing('d', 'cima') + wing('e', 'cima'); dy = -8
        ex = (
              f'<path d="M96 16 l-8 -10 M120 4 v-12 M146 16 l8 -10" stroke="{FR}" stroke-width="3.5" stroke-linecap="round"/>'
              f'<g transform="translate(138 -28) rotate(3)"><rect x="0" y="0" width="136" height="32" rx="12" fill="#fff" '
              f'stroke="{FR}" stroke-width="3"/><text x="68" y="21.5" font-family="DM Sans, sans-serif" font-weight="800" '
              f'font-size="15" fill="{FR}" text-anchor="middle">OPA, PREJUÍZO!</text></g>')
    elif pose == 'feliz':
        e = 'feliz'; wings = wing('e', 'baixa') + wing('d', 'tag')
        ex = (f'<ellipse cx="98" cy="84" rx="7" ry="4" fill="{RED}" opacity=".4"/>'
              f'<ellipse cx="142" cy="84" rx="7" ry="4" fill="{RED}" opacity=".4"/>'
              f'<g transform="translate(200 132) rotate(-10)"><path d="M10 0 h52 a7 7 0 0 1 7 7 v26 a7 7 0 0 1 -7 7 h-52 '
              f'l-14 -20 Z" fill="{C}" stroke="#003833" stroke-width="3" stroke-linejoin="round"/>'
              f'<circle cx="8" cy="20" r="3" fill="#003833"/><text x="38" y="26" font-family="DM Sans, sans-serif" '
              f'font-weight="800" font-size="13" fill="#2E7D32" text-anchor="middle">R$ 1,49</text></g>'
              f'<path d="M72 30 l-8 -8 M62 52 l-12 -2 M168 26 l8 -8" stroke="{Y}" stroke-width="3" stroke-linecap="round"/>')
    elif pose == 'acena':
        wings = wing('e', 'baixa') + wing('d', 'acena'); b = 'falando'
        ex = (f'<path d="M236 118 q8 8 4 18 M248 110 q12 12 6 28" stroke="{LINE if not dark else "#39948d"}" '
              f'stroke-width="3" fill="none" stroke-linecap="round"/>')
    elif pose == 'falando':
        b = 'falando'; wings = wing('e', 'baixa') + wing('d', 'baixa')
    elif pose == 'pensa':
        e = 'pensa'; wings = wing('e', 'baixa') + wing('d', 'baixa')
        ex = (f'<g fill="{C if dark else G}"><circle cx="176" cy="34" r="5"/><circle cx="194" cy="14" r="7"/></g>'
              f'<g transform="translate(196 -36)"><rect width="64" height="40" rx="20" fill="#fff" '
              f'stroke="{G if not dark else "#39948d"}" stroke-width="3"/><text x="32" y="28" font-family="DM Sans, sans-serif" '
              f'font-weight="800" font-size="20" fill="{G}" text-anchor="middle">R$?</text></g>')
    else:
        wings = wing('e', 'baixa') + wing('d', 'baixa')
    px = 3 if e == 'olha' else (6 if e == 'pensa' else 0)
    eyes = (eye(106, 62, e, px=px if e != 'olha' else 3, py=-4 if e == 'pensa' else 2)
            + eye(134, 62, e, px=-3 if e == 'olha' else px, py=-4 if e == 'pensa' else 2))
    inner = (shadow(dark) + feet(dy=dy) + body + HI + dots(skip=WSKIP) + wings + crest() + eyes
             + beak(b) + wattle(y=100 if b == 'fechado' else 116) + ex)
    return svg(inner, size, label=f'Precí cabaça, {pose}')

def lateral(dark=False, size=320, pose='comadre'):
    o = f' stroke="#39948d" stroke-width="4"' if dark else ''
    tail = (f'<path d="M196 168 C206 150 222 142 232 146 C228 160 220 176 208 184 Z" fill="{G}"{o}/>')
    body = f'<path d="{SIDE}" fill="{G}"{o}/>'
    b = (f'<path d="M92 70 C84 70 72 74 68 78 C72 82 84 86 92 86 Z" fill="{BEAK_C}"/>' if pose != 'falando' else
         f'<path d="M92 68 C84 68 72 72 68 75 C74 78 84 79 92 79 Z" fill="{BEAK_C}"/>'
         f'<path d="M92 82 C84 84 76 88 72 90 C80 92 86 92 92 90 Z" fill="{BEAK_C}"/>'
         f'<path d="M92 79 L74 84 L92 82 Z" fill="#7a2c1d"/>')
    wat = (f'<path d="M94 88 C86 92 86 104 90 108 C94 104 98 98 98 92 Z" fill="{WATTLE_C}"/>')
    w = (f'<path transform="translate(140 184) rotate(14)" d="M0 0 C18 -8 46 -4 56 16 C58 26 50 30 42 24 '
         f'C42 34 30 36 26 28 C22 36 10 36 8 28 C-2 24 -6 8 0 0 Z" fill="{G}" stroke="{LINE}" '
         f'stroke-width="3" stroke-linejoin="round"/>')
    e = (f'<circle cx="114" cy="62" r="15" fill="#fff" stroke="{INK}" stroke-width="1.5"/>'
         f'<circle cx="108" cy="64" r="7" fill="{INK}"/><circle cx="110" cy="61" r="2.2" fill="#fff"/>'
         f'<path d="M99 54 C96 58 96 66 99 70" stroke="{INK}" stroke-width="1.5" fill="none" opacity=".0"/>')
    eback = (f'<circle cx="96" cy="58" r="11" fill="#fff" stroke="{INK}" stroke-width="1.5"/>'
             f'<circle cx="91" cy="60" r="5" fill="{INK}"/>')
    ft = (f'<path d="M86 296 C86 286 112 286 116 292 C118 300 92 304 86 296 Z" fill="{Y}"/>'
          f'<path d="M128 296 C128 286 154 286 158 292 C160 300 134 304 128 296 Z" fill="{Y}"/>')
    inner = (shadow(dark, 126, 84) + ft + tail + body
             + '<path d="M168 156 C192 172 204 194 204 214" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none" opacity=".25"/>'
             + dots(cx=113, bulb=(126, 218, 88, 74), seed=5, skip=[(166,204,46)], path=SIDE, hi=HI_SIDE) + w + crest(116, 38, -38, 1.25)
             + eback + e + b + wat)
    return svg(inner, size, label='Precí cabaça, de lado')

def tresq(dark=False, size=320):
    o = f' stroke="#39948d" stroke-width="4"' if dark else ''
    body = f'<path d="{FRONT}" fill="{G}"{o}/>'
    eyes = (f'<circle cx="99" cy="62" r="12" fill="#fff" stroke="{INK}" stroke-width="1.5"/>'
            f'<circle cx="95" cy="64" r="5.8" fill="{INK}"/><circle cx="97" cy="61" r="2" fill="#fff"/>'
            + eye(125, 62, px=-5))
    b = (f'<path d="M100 82 C100 76 116 74 118 80 C118 86 110 94 102 98 C98 94 98 86 100 82 Z" fill="{BEAK_C}" '
         f'transform="rotate(14 108 86)"/>')
    inner = (shadow(dark) + feet() + body + HI + dots(seed=21, skip=WSKIP) + wing('d', 'baixa')
             + crest(116, 40, -50, 1.25) + eyes + b + wattle(104, 104))
    return svg(inner, size, label='Precí cabaça, três-quartos')

if __name__ == '__main__':
    import sys as _s
    if len(_s.argv) > 1: CREST = _s.argv[1]
    def cell(svg_, bg, label, fg):
        return (f'<div style="background:{bg};border-radius:14px;padding:20px;display:flex;flex-direction:column;'
                f'align-items:center;gap:8px"><div style="height:330px;display:flex;align-items:center">{svg_}</div>'
                f'<p style="margin:0;font:600 15px DM Sans,sans-serif;color:{fg}">{label}</p></div>')
    poses=[('comadre','Comadre'),('acena','Oi! (acenando)'),('falando','Falando'),('pensa','Pensando'),('fraco','Opa, prejuízo!'),('feliz','Preço certo')]
    out=''
    for bg,dark,fg in (('#fff',False,INK),('#000',True,'#fff')):
        out+='<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px">'+''.join(cell(frente(p,dark,330),bg,l,fg) for p,l in poses)+'</div>'
    views=''
    for bg,dark,fg in (('#fff',False,INK),('#000',True,'#fff')):
        views+=(cell(frente('comadre',dark,300),bg,'De frente',fg)+cell(tresq(dark,300),bg,'Três-quartos',fg)
                +cell(lateral(dark,300),bg,'De lado',fg)+cell(lateral(dark,300,'falando'),bg,'De lado, falando',fg))
    import sys
    sys.stdout.write(f'<div id="g" style="display:flex;flex-direction:column;gap:28px">'
        f'<h2 style="margin:0;font:600 13px DM Sans,sans-serif;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Reações</h2>{out}'
        f'<h2 style="margin:0;font:600 13px DM Sans,sans-serif;letter-spacing:.6px;text-transform:uppercase;color:#5F706E">Vistas</h2>'
        f'<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:20px">{views}</div></div>')
