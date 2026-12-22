"""Preci, versão finalizada da original A (vista de lado, pescoço fino, rosto claro, crista = acento)."""
import math, random

G = '#004d47'; GL = '#1d716a'; GM = '#39948d'; GD = '#003833'; GDD = '#002a26'
Y = '#e3b842'; YL = '#f1cf72'; YD = '#c99a2a'; C = '#F6F5F1'; INK = '#1B2A27'
CORAL = '#e3704d'

BODY = ('M118 238 C112 170 168 132 238 132 C304 132 352 166 364 214 '
        'C372 246 368 274 354 294 C336 320 296 338 244 340 C186 342 140 326 124 292 C119 280 116 260 118 238 Z')
NECK = 'M128 254 C120 214 110 182 108 156 C107 146 114 140 124 140 L148 142 C154 146 152 160 152 170 C154 196 164 216 184 232 Z'
HEAD = 'M98 122 C96 96 114 78 138 80 C162 82 176 100 172 124 C168 146 148 160 126 158 C108 156 100 142 98 122 Z'
FACE = 'M103 120 C103 100 118 89 135 91 C152 93 162 106 159 122 C156 138 141 147 125 145 C111 143 103 134 103 120 Z'
TAIL = 'M340 206 C360 194 382 198 392 214 C384 218 378 222 374 228 C384 230 390 238 390 248 C378 246 364 246 352 250 Z'
WING = ('M196 230 C236 196 306 196 336 236 C332 248 322 252 312 250 C312 264 300 270 290 266 '
        'C286 280 272 284 262 278 C254 290 236 290 226 280 C210 270 200 252 196 230 Z')
ACENTO = 'M70 62 C68 55 71 50 78 48 L104 40 C107 39 109 42 107 45 L100 56 C97 60 93 62 88 63 L75 66 C72 66 71 65 70 62 Z'


def blob(x, y, r, rnd):
    """Pinta 'feita à mão': um círculo levemente torto."""
    pts = []
    n = 7
    rot = rnd.uniform(0, 6.28)
    for i in range(n):
        a = rot + i * 2 * math.pi / n
        rr = r * rnd.uniform(.86, 1.1)
        pts.append((x + math.cos(a) * rr, y + math.sin(a) * rr * .9))
    # curva suave fechada (Catmull-Rom -> Bézier)
    d = f'M{pts[0][0]:.1f} {pts[0][1]:.1f} '
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f'C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f} '
    return d + 'Z'


def plumage(cx, cy, rx, ry, rows, rnd, rmin, rmax, gap):
    """Pintas em fileiras que acompanham a curva do corpo, como na ave."""
    out = []
    for k, t in enumerate(rows):
        ax, ay = rx * t, ry * t
        circ = math.pi * (3 * (ax + ay) - math.sqrt((3 * ax + ay) * (ax + 3 * ay)))
        n = max(3, int(circ / gap))
        off = (k % 2) * .5
        for i in range(n):
            a = 2 * math.pi * (i + off + rnd.uniform(-.12, .12)) / n
            x = cx + math.cos(a) * ax + rnd.uniform(-2, 2)
            y = cy + math.sin(a) * ay + rnd.uniform(-2, 2)
            r = rnd.uniform(rmin, rmax) * (.8 + .25 * t)
            out.append(blob(x, y, r, rnd))
    return out


def preci_fina(dark=False, size=400, vb='66 34 340 352', uid='a', label='Preci', pose='comadre'):
    rnd = random.Random(42)
    u = lambda s: f'{s}-{uid}'
    rim = f' stroke="{GM}" stroke-width="6" stroke-linejoin="round"' if dark else ''
    defs = f'''<defs>
<radialGradient id="{u('corpo')}" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="#14645d"></stop><stop offset=".55" stop-color="{G}"></stop><stop offset="1" stop-color="{GD}"></stop></radialGradient>
<radialGradient id="{u('cabeca')}" cx="40%" cy="30%" r="75%"><stop offset="0" stop-color="#14645d"></stop><stop offset="1" stop-color="{G}"></stop></radialGradient>
<linearGradient id="{u('rosto')}" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#e2f7f4"></stop><stop offset="1" stop-color="#a9e4de"></stop></linearGradient>
<linearGradient id="{u('crista')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{YL}"></stop><stop offset="1" stop-color="{Y}"></stop></linearGradient>
<linearGradient id="{u('asa')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f5751"></stop><stop offset="1" stop-color="#01302c"></stop></linearGradient>
<clipPath id="{u('clip-corpo')}"><path d="{BODY}"></path></clipPath>
<clipPath id="{u('clip-asa')}"><path d="{WING}"></path></clipPath>
<clipPath id="{u('clip-pescoco')}"><path d="{NECK}"></path></clipPath>
</defs>'''

    # pintas
    body_dots = ''.join(f'<path d="{d}" fill="{C}"></path>' for d in
                        plumage(244, 238, 118, 98, [.92, .74, .56, .38, .2], rnd, 5, 7, 36))
    wing_dots = ''.join(f'<path d="{d}" fill="{C}" opacity=".92"></path>' for d in
                        plumage(266, 232, 64, 40, [.8, .45], rnd, 3.4, 4.6, 24))
    neck_rnd = random.Random(7)
    neck_dots = ''.join(f'<path d="{blob(x + neck_rnd.uniform(-2, 2), y, r, neck_rnd)}" fill="{C}"></path>' for x, y, r in
                        [(132, 176, 2.6), (146, 188, 2.8), (128, 200, 3.2), (150, 210, 3.4), (136, 224, 3.8), (160, 226, 3.6), (142, 244, 4.2), (122, 230, 3.4)])

    shadow = f'<ellipse cx="238" cy="378" rx="112" ry="9" fill="{"#000" if dark else G}" opacity="{.4 if dark else .13}"></ellipse>'
    legs = (f'<g stroke-linecap="round" stroke-linejoin="round" fill="none">'
            f'<path d="M262 334 L264 370 M264 370 L250 377 M264 370 L268 379 M264 370 L280 376" stroke="{YD}" stroke-width="7"></path>'
            f'<path d="M212 334 L208 370 M208 370 L192 376 M208 370 L210 379 M208 370 L224 375" stroke="{Y}" stroke-width="7.5"></path>'
            f'<path d="M211 346 L209 352" stroke="{YL}" stroke-width="2.5"></path></g>')

    # silhueta (contorno só por fora no escuro)
    silhouette_rim = ''
    if dark:
        silhouette_rim = (f'<path d="{TAIL}" fill="{G}"{rim}></path><path d="{BODY}" fill="{G}"{rim}></path>'
                          f'<path d="{NECK}" fill="{G}"{rim}></path><path d="{HEAD}" fill="{G}"{rim}></path>'
                          f'<path d="{ACENTO}" fill="{Y}" stroke="{GM}" stroke-width="6" stroke-linejoin="round" transform="translate(140 86) rotate(-14) scale(1.08) translate(-88 -62)"></path>')

    tail = (f'<path d="{TAIL}" fill="{GD}"></path>'
            f'<path d="M346 214 C362 206 378 208 386 216" stroke="{GL}" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".7"></path>'
            f'<ellipse cx="372" cy="222" rx="3" ry="2.6" fill="{C}"></ellipse><ellipse cx="368" cy="238" rx="2.6" ry="2.3" fill="{C}"></ellipse>')

    body = (f'<path d="{BODY}" fill="url(#{u("corpo")})"></path>'
            f'<g clip-path="url(#{u("clip-corpo")})">'
            f'<path d="M118 290 C160 330 300 350 370 270 L380 360 L110 360 Z" fill="{GDD}" opacity=".45"></path>'
            f'{body_dots}'
            f'<path d="M130 300 C170 336 300 344 352 290" stroke="{GM}" stroke-width="3" fill="none" opacity=".55"></path>'
            f'</g>')
    glaze = (f'<path d="M206 150 C250 140 300 150 334 184" stroke="#fff" stroke-width="10" stroke-linecap="round" fill="none" opacity=".28"></path>'
             f'<path d="M344 200 C348 206 351 212 353 218" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none" opacity=".28"></path>'
             f'<circle cx="190" cy="158" r="4.5" fill="#fff" opacity=".35"></circle>')

    neck = (f'<path d="{NECK}" fill="{G}"></path>'
            f'<g clip-path="url(#{u("clip-pescoco")})"><path d="M108 150 C112 190 126 226 150 252 L100 260 Z" fill="{GDD}" opacity=".35"></path>{neck_dots}</g>')

    wing = (f'<path d="{WING}" fill="url(#{u("asa")})"></path>'
            f'<g clip-path="url(#{u("clip-asa")})">{wing_dots}</g>'
            f'<path d="M202 228 C240 202 300 204 328 234" stroke="{GM}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".9"></path>'
            f'<path d="M312 250 C306 244 300 240 292 238 M290 266 C284 258 276 254 266 252 M262 278 C256 270 246 266 236 264" stroke="{GL}" stroke-width="2" fill="none" stroke-linecap="round" opacity=".55"></path>')

    head = (f'<path d="{HEAD}" fill="url(#{u("cabeca")})"></path>'
            f'<path d="{FACE}" fill="url(#{u("rosto")})"></path>'
            f'<path d="M110 106 C116 96 128 92 140 93" stroke="#ffffff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"></path>'
            f'<ellipse cx="117" cy="134" rx="8" ry="4.5" fill="{CORAL}" opacity=".5"></ellipse>')
    if pose == 'comadre':
        eye = (f'<ellipse cx="137" cy="113" rx="9.5" ry="10" fill="#fff"></ellipse>'
               f'<circle cx="138.5" cy="114.5" r="6.4" fill="{INK}"></circle>'
               f'<circle cx="141" cy="111" r="2.3" fill="#fff"></circle><circle cx="136" cy="118" r="1.1" fill="#fff" opacity=".8"></circle>'
               f'<path d="M126 107 C131 101 142 100 148 105" stroke="{INK}" stroke-width="2.4" fill="none" stroke-linecap="round"></path>'
               f'<path d="M147 104 l4 -3" stroke="{INK}" stroke-width="2" stroke-linecap="round"></path>')
    beak = (f'<path d="M108 110 C99 108 89 113 83 124 C91 123 100 122 108 121 Z" fill="{Y}" stroke="{Y}" stroke-width="2" stroke-linejoin="round"></path>'
            f'<path d="M107 121 C100 122 92 123 85 124 C91 128 100 128 107 126 Z" fill="{YD}"></path>'
            f'<path d="M101 113 C96 113 92 115 89 118" stroke="{YL}" stroke-width="2" fill="none" stroke-linecap="round"></path>'
            f'<circle cx="100" cy="116" r="1.4" fill="{YD}"></circle>')
    wattles = (f'<g transform="translate(103 128) scale(.82) translate(-103 -128)"><path d="M108 128 C101 136 101 149 108 153 C114 148 115 136 108 128 Z" fill="{YD}"></path>'
               f'<path d="M99 127 C91 135 91 149 98 154 C105 149 106 136 99 127 Z" fill="{Y}"></path>'
               f'<path d="M96 136 C95 141 96 145 97 147" stroke="{YL}" stroke-width="2" fill="none" stroke-linecap="round"></path></g>')
    crest = (f'<g transform="translate(140 86) rotate(-14) scale(1.08) translate(-88 -62)">'
             f'<path d="{ACENTO}" fill="url(#{u("crista")})"></path>'
             f'<path d="M78 50 L102 42" stroke="#fff3c9" stroke-width="2.2" stroke-linecap="round" opacity=".9"></path>'
             f'<path d="M74 64 L88 61.5" stroke="{YD}" stroke-width="2" stroke-linecap="round" opacity=".8"></path></g>')

    return (f'<svg viewBox="{vb}" width="{size}" height="{size}" role="img" aria-label="{label}" style="display:block">'
            f'{defs}{shadow}{legs}{silhouette_rim}{tail}{body}{glaze}{neck}{wing}{head}{eye}{wattles}{beak}{crest}</svg>')


if __name__ == '__main__':
    open('fina_test.html', 'w').write(
        '<!doctype html><html><body style="margin:0;display:grid;grid-template-columns:repeat(3,520px)">'
        f'<div style="background:#F6F5F1">{preci_fina(False, 520, uid="l")}</div>'
        f'<div style="background:#004d47">{preci_fina(True, 520, uid="d")}</div>'
        f'<div style="background:#fff">{preci_fina(False, 520, vb="70 50 130 130", uid="z")}</div>'
        '</body></html>')
