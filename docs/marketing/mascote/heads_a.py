from heads import G, GD, Y, C, FACE, INK, RIM, dots, wdots, BODY, CREST, el

def head_a(p, o):
    hx, hy, rh = p['hx'], p['hy'], p['rh']
    fp = p.get('fp', 1.0); er = p.get('eye', 6)
    # neck from body to head, tapered
    neck = (f'M84 152 C82 132 {hx-rh*.7} {hy+rh*1.3} {hx-rh*.78} {hy+rh*.3} '
            f'L{hx+rh*.78} {hy+rh*.3} C{hx+rh*.6} {hy+rh*1.5} 104 128 116 144 Z')
    headp = f'<ellipse cx="{hx}" cy="{hy}" rx="{rh*1.06}" ry="{rh*.96}" fill="{G}"{{o}}></ellipse>'
    back = f'<path d="{neck}" fill="{G}"{o}></path>' + headp.replace('{o}', o)
    front = f'<path d="{neck}" fill="{G}"></path>' + headp.replace('{o}', '')
    if p.get('neckdots'):
        for i, (dx, dy, r) in enumerate([(-.2, 1.5, 2.6), (.35, 2.0, 2.4), (-.05, 2.6, 2.8), (.5, 2.9, 2.2)]):
            front += el(round(hx + dx * rh, 1), round(hy + dy * rh, 1), r, i, .85, C)
    # pale bald face patch around the eye
    front += f'<ellipse cx="{hx-rh*.12}" cy="{hy+rh*.06}" rx="{rh*.82*fp}" ry="{rh*.74*fp}" fill="{FACE}"></ellipse>'
    if p.get('blush'):
        front += f'<ellipse cx="{hx-rh*.45}" cy="{hy+rh*.42}" rx="{rh*.22}" ry="{rh*.12}" fill="#e3704d" opacity=".55"></ellipse>'
    ex, ey = hx + rh * .08, hy - rh * .06
    front += f'<circle cx="{ex}" cy="{ey}" r="{er}" fill="#fff"></circle><circle cx="{ex+er*.18}" cy="{ey+er*.1}" r="{er*.6}" fill="{INK}"></circle><circle cx="{ex+er*.42}" cy="{ey-er*.28}" r="{er*.2}" fill="#fff"></circle>'
    if p.get('lid'):
        # relaxed upper lid: calm, knowing look
        front += f'<path d="M{ex-er-1} {ey-1} C{ex-er*.4} {ey-er*1.25} {ex+er*.6} {ey-er*1.25} {ex+er+1} {ey-1} L{ex+er+1} {ey-er-3} L{ex-er-1} {ey-er-3} Z" fill="{FACE}"></path>'
        front += f'<path d="M{ex-er-1} {ey-1} C{ex-er*.4} {ey-er*.62} {ex+er*.6} {ey-er*.62} {ex+er+1} {ey-1}" stroke="{INK}" stroke-width="2" fill="none" stroke-linecap="round"></path>'
    if p.get('lash'):
        front += f'<path d="M{ex+er*.8} {ey-er*.7} l4 -4 M{ex+er*.2} {ey-er*1.02} l2 -5" stroke="{INK}" stroke-width="1.8" stroke-linecap="round"></path>'
    # small hooked beak
    bs = p.get('beak', 1.0); bx = hx - rh * .92
    front += (f'<path d="M{bx+4} {hy-3} L{bx-12*bs} {hy+4} L{bx+4} {hy+9} Z" '
              f'fill="{Y}" stroke="{Y}" stroke-width="3.5" stroke-linejoin="round"></path>')
    # wattles
    ws = p.get('wattle', 1.0)
    front += (f'<path d="M{bx-1} {hy+9} C{bx-6*ws} {hy+15*ws} {bx-5*ws} {hy+22*ws} {bx} {hy+23*ws} C{bx+3} {hy+18*ws} {bx+2} {hy+13} {bx-1} {hy+9} Z" fill="{Y}"></path>'
              f'<path d="M{bx+6} {hy+10} C{bx+3} {hy+16*ws} {bx+5} {hy+22*ws} {bx+9} {hy+22*ws} C{bx+11} {hy+17*ws} {bx+9} {hy+13} {bx+6} {hy+10} Z" fill="#eac35a"></path>')
    cs, cr = p.get('cs', .6), p.get('cr', -10)
    cx, cy = hx + p.get('cdx', 2), hy - rh * .95 + p.get('cdy', 0)
    front += f'<path d="{CREST}" fill="{Y}" transform="translate({cx} {cy}) rotate({cr}) scale({cs}) translate(-88 -60)"></path>'
    return back, front

def preci_a(p, dark=False, size=300, vb='0 0 270 270', label='Preci'):
    o = f' stroke="{RIM}" stroke-width="4"' if dark else ''
    d = ''.join(el(x, y, r, i, .88, C) for i, (x, y, r) in enumerate(dots))
    wd = ''.join(el(x, y, r, i, .85, C) for i, (x, y, r) in enumerate(wdots))
    back, front = head_a(p, o)
    body = f'<path d="{BODY}" fill="{G}"{o}></path>'
    if dark:
        back_fill, _ = head_a(p, '')
        back = back + body + back_fill
        body = f'<path d="{BODY}" fill="{G}"></path>'
    sh = f'<ellipse cx="160" cy="252" rx="70" ry="6" fill="{"#000" if dark else G}" opacity="{.35 if dark else .12}"></ellipse>'
    return (f'<svg viewBox="{vb}" width="{size}" height="{size}" role="img" aria-label="{label}" style="display:block">{sh}'
            f'<path d="M136 226 L134 248 M170 226 L172 248 M128 248 h14 M166 248 h14" stroke="{Y}" stroke-width="5" stroke-linecap="round"></path>'
            f'{back}{body}'
            f'<path d="M156 102 C184 100 210 112 224 132" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" opacity=".35"></path><circle cx="230" cy="146" r="3" fill="#fff" opacity=".35"></circle>'
            f'{d}<path d="M134 134 C160 116 204 116 224 142 C214 176 176 186 146 170 Z" fill="{GD}"></path>{wd}{front}</svg>')

VARS = [
 ('A1', 'A1 · A de antes, ajeitada', 'Mesma ideia, com cabeça e pescoço mais bem encaixados.',
  dict(hx=80, hy=70, rh=21, eye=6.5, cs=.6, cr=-10)),
 ('A2', 'A2 · Cabeça maior', 'Mais “mascote”: cabeça e olho maiores, lê melhor em tamanho pequeno.',
  dict(hx=80, hy=70, rh=27, eye=8.5, cs=.72, cr=-10, beak=1.15, wattle=1.1)),
 ('A3', 'A3 · Pescoço pintado', 'As pintinhas sobem pelo pescoço, como na louça. Rosto claro menor.',
  dict(hx=80, hy=70, rh=22, eye=6.5, fp=.8, cs=.6, cr=-10, neckdots=True)),
 ('A4', 'A4 · Crista em pé', 'A crista fica mais vertical, como o capacete da ave de verdade.',
  dict(hx=80, hy=72, rh=22, eye=7, cs=.6, cr=-58, cdx=-2, cdy=-4)),
 ('A5', 'A5 · Olhar de comadre', 'Pálpebra relaxada e bochecha corada: calma e experiente.',
  dict(hx=80, hy=70, rh=24, eye=7.5, cs=.64, cr=-10, lid=True, blush=True)),
 ('A6', 'A6 · Pescoço curto', 'Cabeça mais perto do corpo: fica mais rechonchuda e fofa.',
  dict(hx=84, hy=86, rh=25, eye=8, cs=.68, cr=-12, blush=True)),
]

if __name__ == '__main__':
    cells = ''
    for dark in (False, True):
        for k, t, _, p in VARS:
            bg = '#004d47' if dark else '#ffffff'
            cells += f'<div style="background:{bg};padding:6px"><div style="color:{"#fff" if dark else "#000"};font:13px sans-serif">{t}</div>{preci_a(p, dark, 200, vb="30 20 170 170")}</div>'
    open('a_test.html', 'w').write(f'<!doctype html><html><body style="margin:0;display:grid;grid-template-columns:repeat(6,212px)">{cells}</body></html>')
