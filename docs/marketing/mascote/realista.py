"""Preci realista: ilustração vetorial fiel à galinha-d'angola, nas cores da marca."""
import math, random, re

G = '#004d47'; GD = '#003833'; GDD = '#002b27'; GL = '#1d716a'; GM = '#39948d'
Y = '#e3b842'; YD = '#c99a2a'; LEG = '#b98c2b'; C = '#F6F5F1'; FACE = '#bfeee9'; FACED = '#8fd3cc'; INK = '#1B2A27'

BODY = ('M120 176 C118 140 150 112 200 104 C250 96 300 108 330 140 C346 156 356 172 362 188 '
        'C348 196 336 200 322 204 C300 228 260 240 214 238 C170 236 134 216 124 196 C121 189 120 183 120 176 Z')
NECK = 'M124 180 C114 160 104 140 97 124 C94 116 99 110 107 110 L119 113 C125 130 137 146 156 158 Z'
HEAD = 'M84 100 C84 88 94 81 105 82 C116 83 122 92 120 102 C118 111 110 116 101 116 C91 116 84 110 84 100 Z'
FACEP = 'M86 101 C86 93 92 88 99 88 C106 88 110 94 109 101 C108 108 102 112 95 112 C89 111 86 107 86 101 Z'
WING = ('M178 142 C218 124 292 126 332 158 C334 176 316 196 288 204 C252 212 208 202 188 184 C177 172 173 154 178 142 Z')
TAIL = 'M322 160 C342 162 362 176 378 196 C366 204 350 208 334 210 C330 196 326 178 322 160 Z'
BELLY = 'M118 196 C150 232 286 248 330 200 L380 260 L100 260 Z'
ACENTO = 'M70 62 C68 55 71 50 78 48 L104 40 C107 39 109 42 107 45 L100 56 C97 60 93 62 88 63 L75 66 C72 66 71 65 70 62 Z'


def flatten(d, steps=16):
    """Converte um path (M/C/L/Z com números absolutos) em polígono."""
    toks = re.findall(r'[MCLZ]|-?\d+\.?\d*', d)
    pts = []; i = 0; cur = None; cmd = None
    while i < len(toks):
        t = toks[i]
        if t in 'MCLZ':
            cmd = t; i += 1
            if t == 'Z':
                continue
        if cmd == 'M' or cmd == 'L':
            cur = (float(toks[i]), float(toks[i + 1])); pts.append(cur); i += 2
        elif cmd == 'C':
            c1 = (float(toks[i]), float(toks[i + 1])); c2 = (float(toks[i + 2]), float(toks[i + 3])); p = (float(toks[i + 4]), float(toks[i + 5]))
            for s in range(1, steps + 1):
                u = s / steps; a = (1 - u) ** 3; b = 3 * (1 - u) ** 2 * u; c = 3 * (1 - u) * u * u; e = u ** 3
                pts.append((a * cur[0] + b * c1[0] + c * c2[0] + e * p[0], a * cur[1] + b * c1[1] + c * c2[1] + e * p[1]))
            cur = p; i += 6
        else:
            i += 1
    return pts


def inside(x, y, P):
    c = False; n = len(P)
    for k in range(n):
        (x1, y1), (x2, y2) = P[k], P[(k + 1) % n]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


def dist(x, y, P):
    best = 1e9; n = len(P)
    for k in range(n):
        (x1, y1), (x2, y2) = P[k], P[(k + 1) % n]
        dx, dy = x2 - x1, y2 - y1; L = dx * dx + dy * dy or 1
        t = max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / L))
        best = min(best, math.hypot(x - x1 - t * dx, y - y1 - t * dy))
    return best


def speckles(P, spacing, rmin, rmax, seed, avoid=(), edge=2.5, skew=0):
    """Pintinhas miúdas em fileiras levemente curvas, como a plumagem real."""
    rnd = random.Random(seed)
    xs = [p[0] for p in P]; ys = [p[1] for p in P]
    out = []
    y = min(ys) + spacing * .5; row = 0
    while y < max(ys):
        x = min(xs) + (spacing * .5 if row % 2 else 0)
        while x < max(xs):
            px = x + rnd.uniform(-1.5, 1.5); py = y + rnd.uniform(-1.5, 1.5) + skew * (x - 240) / 100
            r = rnd.uniform(rmin, rmax)
            if inside(px, py, P) and dist(px, py, P) > r + edge and not any(inside(px, py, A) and True for A in avoid) \
                    and all(dist(px, py, A) > r + 2 for A in avoid):
                out.append((round(px, 1), round(py, 1), round(r, 2)))
            x += spacing
        y += spacing * .86; row += 1
    return ''.join(f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{round(r * .85, 2)}" fill="{C}"></ellipse>' for x, y, r in out)


def speckles_arc(P, cx, cy, rx, ry, rows, gap, rmin, rmax, seed, avoid=(), edge=2.5):
    rnd = random.Random(seed); out = []
    for k, t in enumerate(rows):
        ax, ay = rx * t, ry * t
        circ = math.pi * (3 * (ax + ay) - math.sqrt((3 * ax + ay) * (ax + 3 * ay)))
        n = max(4, int(circ / gap)); off = (k % 2) * .5
        for i in range(n):
            a = 2 * math.pi * (i + off + rnd.uniform(-.15, .15)) / n
            x = cx + math.cos(a) * ax + rnd.uniform(-1.6, 1.6); y = cy + math.sin(a) * ay + rnd.uniform(-1.6, 1.6)
            r = rnd.uniform(rmin, rmax)
            if inside(x, y, P) and dist(x, y, P) > r + edge and all((not inside(x, y, A)) and dist(x, y, A) > r + 2 for A in avoid):
                out.append((round(x, 1), round(y, 1), round(r, 2)))
    return ''.join(f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{round(r * .85, 2)}" fill="{C}"></ellipse>' for x, y, r in out)


def preci_realista(dark=False, size=520, vb='50 52 350 256', uid='r', label='Preci realista'):
    u = lambda s: f'{s}-{uid}'
    Pb = flatten(BODY); Pw = flatten(WING); Pt = flatten(TAIL); Pn = flatten(NECK)
    rim = f' stroke="{GM}" stroke-width="4" stroke-linejoin="round"' if dark else ''
    sh = f'<ellipse cx="236" cy="292" rx="96" ry="6" fill="{"#000" if dark else G}" opacity="{.35 if dark else .12}"></ellipse>'
    legs = (f'<g fill="none" stroke-linecap="round" stroke-linejoin="round">'
            f'<path d="M238 234 L244 262 L240 288 M240 288 L226 292 M240 288 L244 294 M240 288 L254 292" stroke="{YD}" stroke-width="4.5"></path>'
            f'<path d="M206 234 L210 262 L204 288 M204 288 L190 292 M204 288 L207 294 M204 288 L218 291" stroke="{LEG}" stroke-width="4.5"></path>'
            f'</g>')
    outline = ''
    if dark:
        outline = (f'<path d="{TAIL}" fill="{G}"{rim}></path><path d="{BODY}" fill="{G}"{rim}></path>'
                   f'<path d="{NECK}" fill="{G}"{rim}></path><g transform="translate(104 112) scale(1.22) translate(-104 -112)"><path d="{HEAD}" fill="{G}"{rim}></path></g>')
    defs = (f'<defs><clipPath id="{u("cb")}"><path d="{BODY}"></path></clipPath></defs>')
    tail = f'<path d="{TAIL}" fill="{GD}"></path>' + speckles(Pt, 9, 1.4, 2.1, 5, edge=2)
    body = (f'<path d="{BODY}" fill="{G}"></path>'
            f'<g clip-path="url(#{u("cb")})"><path d="{BELLY}" fill="{GD}" opacity=".6"></path>'
            f'<path d="M150 118 C200 100 280 102 320 132" stroke="{GL}" stroke-width="10" fill="none" stroke-linecap="round" opacity=".55"></path></g>'
            + speckles_arc(Pb, 236, 172, 132, 76, [.97, .88, .79, .70, .61, .52, .43, .34, .25, .16], 10.5, 1.7, 2.5, 11, avoid=(Pw,)))
    # asa: barras brancas como as das penas secundárias da ave
    bars = ''
    for k, y0 in enumerate([150, 161, 172, 183, 194]):
        for x in range(194 + (k % 2) * 8, 334, 16):
            y = y0 + (x - 190) * .1
            if inside(x, y, Pw) and dist(x, y, Pw) > 5:
                bars += f'<rect x="{x - 3.2}" y="{y - 1.1}" width="6.4" height="2.2" rx="1.1" fill="{C}" transform="rotate(14 {x} {y})"></rect>'
    wing = (f'<path d="{WING}" fill="{GD}"></path>'
            f'<path d="M184 146 C222 130 290 132 326 158" stroke="{GL}" stroke-width="2.5" fill="none" stroke-linecap="round"></path>'
            f'{bars}'
            f'<path d="M300 198 C312 190 322 178 330 164 M270 204 C284 198 296 190 306 178" stroke="{G}" stroke-width="2" fill="none" stroke-linecap="round" opacity=".9"></path>')
    neck = (f'<path d="{NECK}" fill="{G}"></path>'
            f'<path d="M100 120 C106 134 114 146 126 156 C132 154 136 152 138 150 C126 142 118 130 114 116 Z" fill="{GDD}" opacity=".45"></path>'
            + speckles(Pn, 7.5, 1.1, 1.7, 3, edge=2.5)
            + f'<path d="M115 113 l4 -3 M118 118 l4 -2" stroke="{GDD}" stroke-width="1.4" stroke-linecap="round" opacity=".8"></path>')
    head = (f'<path d="{HEAD}" fill="{GD}"></path>'
            f'<path d="{FACEP}" fill="{FACE}"></path>'
            f'<path d="M88 106 C92 111 99 113 105 110" stroke="{FACED}" stroke-width="2" fill="none" stroke-linecap="round"></path>'
            f'<circle cx="99" cy="97" r="4.4" fill="{FACED}"></circle><circle cx="99" cy="97" r="3.3" fill="{INK}"></circle>'
            f'<circle cx="100.2" cy="95.9" r="1.1" fill="#fff"></circle>')
    beak = (f'<path d="M87 96 C81 96 76 99 73 104 C73.5 105.5 75 105.8 76.5 105.2 C80 104.4 84 104 88 103.6 Z" fill="{Y}"></path>'
            f'<path d="M88 103.6 C84 104 80 104.4 76.5 105.2 C79 107.5 84 107.6 88 106.4 Z" fill="{YD}"></path>'
            f'<circle cx="83.5" cy="99" r=".9" fill="{YD}"></circle>')
    wattles = (f'<path d="M86 105 C82 108 81 114 84 117 C87 115 88 109 86 105 Z" fill="{YD}"></path>'
               f'<path d="M91 106 C88 110 88 116 91 118 C94 116 94 110 91 106 Z" fill="{Y}"></path>')
    casque = (f'<g transform="translate(108 85) rotate(-36) scale(.48) translate(-88 -62)">'
              f'<path d="{ACENTO}" fill="{Y}"></path><path d="M78 51 L102 43" stroke="#fff3c9" stroke-width="2.4" stroke-linecap="round" opacity=".8"></path></g>')
    return (f'<svg viewBox="{vb}" width="{size}" height="{round(size * float(vb.split()[3]) / float(vb.split()[2]))}" role="img" aria-label="{label}" style="display:block">'
            f'{defs}{sh}{legs}{outline}{tail}{body}{wing}{neck}<g transform="translate(104 112) scale(1.22) translate(-104 -112)">{head}{beak}{wattles}{casque}</g></svg>')


if __name__ == '__main__':
    open('real_test.html', 'w').write(
        '<!doctype html><html><body style="margin:0;display:grid;grid-template-columns:repeat(2,700px)">'
        f'<div style="background:#F6F5F1">{preci_realista(False, 700, uid="a")}</div>'
        f'<div style="background:#004d47">{preci_realista(True, 700, uid="b")}</div>'
        f'<div style="background:#fff">{preci_realista(False, 700, vb="60 66 80 60", uid="c")}</div>'
        '</body></html>')
