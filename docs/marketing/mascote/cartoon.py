"""Preci mais cartum: três direções a partir do visual aprovado."""
from asa import dist, inside, smooth
from asas_opcoes import LEQUE_D, LEQUE, dots as DOTS, under as UNDER, extra as EXTRA

G = '#004d47'; GD = '#003833'; GL = '#1d716a'; GM = '#39948d'; Y = '#e3b842'; YD = '#c99a2a'
C = '#F6F5F1'; FACE = '#bfeee9'; INK = '#1B2A27'; LINE = '#0f2b28'; CORAL = '#e3704d'; MOUTH = '#8a3b2a'
BODY = ('M76 160 C74 140 67 120 69 100 L99 97 C101 108 109 108 124 99 C138 92 150 91 164 92 '
        'C212 94 248 126 254 166 C258 198 236 226 192 232 C146 238 100 230 86 204 C79 190 76 174 76 160 Z')
CREST = 'M70 62 C68 55 71 50 78 48 L104 40 C107 39 109 42 107 45 L100 56 C97 60 93 62 88 63 L75 66 C72 66 71 65 70 62 Z'


def el(x, y, r, i, f=C):
    return f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{round(r * .88, 2)}" transform="rotate({(i * 37) % 60 - 30} {x} {y})" fill="{f}"></ellipse>'


def body_dots(scale=1.0):
    keep = lambda x, y, r: dist(x, y, LEQUE) > r + 3.5
    return ''.join(el(x, y, r * scale, i) for i, (x, y, r) in enumerate(list(DOTS) + list(UNDER) + list(EXTRA)) if keep(x, y, r))


def preci_cartoon(style, dark=False, size=320, label='Preci cartum'):
    ol = 4.5 if style != 'fofa' else 4
    stroke = f' stroke="{LINE}" stroke-width="{ol}" stroke-linejoin="round"'
    rim_dark = f' stroke="{GM}" stroke-width="{ol + 3}" stroke-linejoin="round"' if dark else ''
    sh = f'<ellipse cx="162" cy="254" rx="74" ry="7" fill="{"#000" if dark else G}" opacity="{.35 if dark else .14}"></ellipse>'

    if style == 'fofa':
        # corpo mais redondo e baixo, cabeça grande, olhos enormes, pés pequenos
        bt = 'translate(165 238) scale(.86 .8) translate(-165 -238)'
        hx, hy, hr = 92, 104, 40
        feet = f'<path d="M144 232 L143 248 M176 232 L177 248 M137 248 h12 M171 248 h12" stroke="{Y}" stroke-width="6" stroke-linecap="round"></path>'
    else:
        bt = ''
        hx, hy, hr = 86, 84, 30
        feet = (f'<path d="M136 226 L134 248 M170 226 L172 248 M134 248 L124 252 M134 248 L134 254 M134 248 L143 252 '
                f'M172 248 L162 252 M172 248 L172 254 M172 248 L181 252" stroke="{Y}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"></path>')

    g_open = f'<g transform="{bt}">' if bt else '<g>'
    body = (f'{g_open}'
            + (f'<path d="{BODY}" fill="{G}"{rim_dark}></path>' if dark else '')
            + f'<path d="{BODY}" fill="{G}"{stroke}></path>')
    if style == 'anim':
        # sombra chapada (cel-shading) na barriga
        body += (f'<clipPath id="cb-{label}"><path d="{BODY}"></path></clipPath>'
                 f'<path d="M80 196 C120 236 220 244 258 176 L270 260 L60 260 Z" fill="{GD}" opacity=".55" clip-path="url(#cb-{label})"></path>')
    body += (f'<path d="M156 104 C184 102 210 114 224 134" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none" opacity=".4"></path>'
             f'<circle cx="230" cy="148" r="3.5" fill="#fff" opacity=".4"></circle>'
             + body_dots(1.08 if style == 'fofa' else 1.0))
    if style == 'anim':
        # asa vira "mão" apontando para frente
        wing = ('M146 150 C124 138 94 134 70 138 C60 131 49 135 53 142 C45 144 46 153 55 153 '
                'C50 159 57 164 66 160 C92 168 122 170 146 166 Z')
        body += (f'<path d="{LEQUE_D}" fill="none" stroke="{GL}" stroke-width="3.5" stroke-linejoin="round" opacity=".55"></path>')
        arm = (f'<path d="{wing}" fill="{G}"{stroke}></path>'
               f'<path d="M66 145 C80 146 96 147 112 150 M68 153 C82 155 98 157 114 158" stroke="{GL}" stroke-width="2.5" fill="none" stroke-linecap="round"></path>'
               f'<ellipse cx="104" cy="143" rx="2.6" ry="2.2" fill="{C}"></ellipse><ellipse cx="124" cy="152" rx="2.8" ry="2.4" fill="{C}"></ellipse>')
    else:
        body += f'<path d="{LEQUE_D}" fill="none" stroke="{GL}" stroke-width="3.5" stroke-linejoin="round"></path>'
        arm = ''
    body += '</g>'

    # cabeça
    tilt = f'rotate(-8 {hx} {hy + hr})' if style == 'anim' else ''
    head = f'<g transform="{tilt}">'
    if dark:
        head += f'<circle cx="{hx}" cy="{hy}" r="{hr}" fill="{FACE}"{rim_dark}></circle>'
    # crista (acento) primeiro, atrás da cabeça
    cs = hr / 30 * (1.15 if style == 'fofa' else 1.0)
    head += (f'<g transform="translate({hx + 2} {hy - hr + 6}) rotate(-8) scale({cs}) translate(-88 -62)">'
             f'<path d="{CREST}" fill="{Y}"{stroke if not dark else stroke}></path>'
             f'<path d="M79 51 L101 44" stroke="#fff3c9" stroke-width="2.2" stroke-linecap="round" opacity=".85"></path></g>')
    head += f'<circle cx="{hx}" cy="{hy}" r="{hr}" fill="{FACE}"{stroke}></circle>'
    # olho(s)
    if style == 'fofa':
        ex, ey, er = hx + 8, hy - 4, 15
    elif style == 'anim':
        ex, ey, er = hx + 6, hy - 5, 12
    else:
        ex, ey, er = hx + 5, hy - 4, 11.5
    head += (f'<ellipse cx="{ex}" cy="{ey}" rx="{er}" ry="{er * 1.08}" fill="#fff" stroke="{LINE}" stroke-width="2.5"></ellipse>'
             f'<ellipse cx="{ex + er * .2}" cy="{ey + er * .12}" rx="{er * .62}" ry="{er * .7}" fill="{INK}"></ellipse>'
             f'<circle cx="{ex + er * .42}" cy="{ey - er * .28}" r="{er * .24}" fill="#fff"></circle>'
             f'<circle cx="{ex - er * .02}" cy="{ey + er * .4}" r="{er * .11}" fill="#fff"></circle>')
    if style == 'fofa':
        head += f'<path d="M{ex + er * .9} {ey - er * .5} l5 -4 M{ex + er * .55} {ey - er * .95} l3 -5" stroke="{LINE}" stroke-width="2.4" stroke-linecap="round"></path>'
    # sobrancelha
    bw = er * 1.1
    if style == 'anim':
        head += f'<path d="M{ex - bw} {ey - er * 1.45} C{ex - bw * .3} {ey - er * 2.05} {ex + bw * .5} {ey - er * 1.95} {ex + bw} {ey - er * 1.5}" stroke="{LINE}" stroke-width="3.5" fill="none" stroke-linecap="round"></path>'
    elif style == 'contorno':
        head += f'<path d="M{ex - bw * .8} {ey - er * 1.5} C{ex - bw * .2} {ey - er * 1.85} {ex + bw * .5} {ey - er * 1.8} {ex + bw * .9} {ey - er * 1.45}" stroke="{LINE}" stroke-width="3" fill="none" stroke-linecap="round"></path>'
    # bochecha
    head += f'<ellipse cx="{hx - hr * .28}" cy="{hy + hr * .42}" rx="{hr * .25}" ry="{hr * .14}" fill="{CORAL}" opacity=".45"></ellipse>'
    # bico: aberto e sorridente
    bx = hx - hr + 3; by = hy + (4 if style != 'fofa' else 8)
    bs = 1.0 if style != 'fofa' else 1.1
    head += (f'<path d="M{bx + 4} {by - 8 * bs} C{bx - 8 * bs} {by - 8 * bs} {bx - 18 * bs} {by - 3 * bs} {bx - 22 * bs} {by + 2 * bs} '
             f'C{bx - 12 * bs} {by + 3 * bs} {bx - 2} {by + 2 * bs} {bx + 4} {by + 1} Z" fill="{Y}"{stroke}></path>')
    if style in ('anim', 'contorno'):
        head += (f'<path d="M{bx + 3} {by + 3} C{bx - 6} {by + 4} {bx - 13} {by + 6} {bx - 16} {by + 9} C{bx - 8} {by + 13} {bx} {by + 12} {bx + 3} {by + 8} Z" fill="{YD}"{stroke}></path>'
                 f'<path d="M{bx - 13} {by + 4} C{bx - 7} {by + 6} {bx - 2} {by + 6} {bx + 2} {by + 4}" stroke="{MOUTH}" stroke-width="2.5" fill="none" stroke-linecap="round"></path>')
    # barbela
    head += (f'<path d="M{bx + 4} {by + 10} C{bx - 1} {by + 16} {bx} {by + 24} {bx + 5} {by + 26} C{bx + 9} {by + 21} {bx + 9} {by + 14} {bx + 4} {by + 10} Z" fill="{Y}"{stroke}></path>')
    head += '</g>'

    extra = ''
    if style == 'anim':
        extra = (f'<path d="M34 128 l-9 -3 M36 142 l-10 2 M40 116 l-7 -7" stroke="{Y}" stroke-width="3.5" stroke-linecap="round"></path>')
    return (f'<svg viewBox="0 0 270 270" width="{size}" height="{size}" role="img" aria-label="{label}" style="display:block;overflow:visible">'
            f'{sh}{feet}{body}{head}{arm}{extra}</svg>')


ESTILOS = [
 ('contorno', '1 · Com contorno', 'A Preci aprovada com contorno escuro em tudo, como desenho animado. Olho maior com dois brilhos, sobrancelha, bico sorrindo, dedinhos nos pés.'),
 ('fofa', '2 · Fofinha', 'Cabeça bem maior, olhos enormes com cílios, corpo baixinho e redondo, pés curtos. A mais fofa, ótima para adesivo e avatar.'),
 ('anim', '3 · De animação', 'Pose com atitude: cabeça inclinada, sobrancelha levantada, bico aberto, asa virando mãozinha que aponta, sombra chapada na barriga.'),
]

if __name__ == '__main__':
    cells = ''
    for dark in (False, True):
        for k, t, _ in ESTILOS:
            bg = G if dark else '#ffffff'
            cells += f'<div style="background:{bg};padding:6px"><div style="color:{"#fff" if dark else "#000"};font:13px sans-serif">{t}</div>{preci_cartoon(k, dark, 320, label=k + str(dark))}</div>'
    open('cart_test.html', 'w').write(f'<!doctype html><html><body style="margin:0;display:grid;grid-template-columns:repeat(3,332px)">{cells}</body></html>')
