"""Preci fofinha v3: cabeça pelada verde-água (como a ave real) + corpo de penas com colarinho."""
G = '#004d47'; GD = '#003833'; GL = '#1d716a'; GM = '#39948d'; Y = '#e3b842'; YD = '#c99a2a'; YL = '#f1cf72'
C = '#F6F5F1'; FACE = '#bfeee9'; FACEL = '#e4f8f5'; INK = '#1B2A27'; LINE = '#0f2b28'; BLUSH = '#f3a38b'
MOUTH = '#7a2e22'; TONGUE = '#e3704d'
CREST = 'M70 62 C68 55 71 50 78 48 L104 40 C107 39 109 42 107 45 L100 56 C97 60 93 62 88 63 L75 66 C72 66 71 65 70 62 Z'

HEAD = 'M98 92 C98 62 120 42 148 42 C176 42 196 62 196 90 C196 116 176 134 148 134 C120 134 98 118 98 92 Z'
# corpo com a borda de cima em colarinho de penas (ondinhas) abraçando a base da cabeça
BODY = ('M84 150 C86 132 100 124 110 132 C114 118 132 116 138 128 C144 116 162 116 166 128 '
        'C172 116 190 118 194 132 C202 124 216 128 216 146 '
        'C252 160 270 196 258 226 C246 256 206 268 162 266 C112 264 78 242 72 206 C68 182 74 162 84 150 Z')
WING = ('M200 178 C202 152 216 128 234 116 C244 110 256 114 256 124 C264 124 268 136 260 142 '
        'C264 150 258 160 250 158 C242 172 226 184 208 192 Z')
DOTS = [(206, 160, 6), (236, 180, 7), (228, 214, 7.5), (198, 236, 7), (160, 248, 7.5), (120, 236, 7), (96, 210, 6.5),
        (94, 172, 6), (128, 204, 6.5), (166, 216, 7), (196, 204, 6), (160, 182, 6.5), (126, 168, 6), (114, 146, 4.5),
        (150, 144, 5), (184, 148, 5)]


def blob(x, y, r, i):
    return f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{round(r * .88, 2)}" transform="rotate({(i * 41) % 50 - 25} {x} {y})" fill="{C}"></ellipse>'


def preci_fofa3(dark=False, size=360, label='Preci fofinha', uid='f'):
    o5 = f'stroke="{LINE}" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round"'
    o3 = f'stroke="{LINE}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"'
    rim = ''
    if dark:
        rim = (f'<g stroke="{GM}" stroke-width="12" stroke-linejoin="round">'
               f'<path d="{HEAD}" fill="{FACE}"></path><path d="{BODY}" fill="{G}"></path><path d="{WING}" fill="{G}"></path></g>')
    sh = f'<ellipse cx="166" cy="288" rx="84" ry="8" fill="{"#000" if dark else G}" opacity="{.35 if dark else .14}"></ellipse>'
    feet = ''
    for lx in (138, 186):
        feet += (f'<path d="M{lx} 258 L{lx - 1} 278" stroke="{LINE}" stroke-width="11" stroke-linecap="round"></path>'
                 f'<path d="M{lx} 258 L{lx - 1} 278" stroke="{Y}" stroke-width="6" stroke-linecap="round"></path>'
                 f'<g fill="{Y}" {o3}><ellipse cx="{lx - 13}" cy="283" rx="9" ry="5.5"></ellipse>'
                 f'<ellipse cx="{lx + 12}" cy="283" rx="9" ry="5.5"></ellipse><ellipse cx="{lx - 1}" cy="285" rx="9" ry="6"></ellipse></g>')
    crest = (f'<g transform="translate(156 40) rotate(-24) scale(1.05) translate(-88 -62)">'
             f'<path d="{CREST}" fill="{Y}" {o5}></path><path d="M80 51 L101 44" stroke="{YL}" stroke-width="3" stroke-linecap="round"></path></g>')
    head = (f'<path d="{HEAD}" fill="{FACE}" {o5}></path>'
            f'<path d="M112 72 C120 58 134 51 150 51" stroke="{FACEL}" stroke-width="6" fill="none" stroke-linecap="round"></path>')
    eyes = (f'<ellipse cx="128" cy="84" rx="11" ry="15" fill="#fff" {o3}></ellipse>'
            f'<ellipse cx="124.5" cy="87" rx="7" ry="9.5" fill="{INK}"></ellipse>'
            f'<circle cx="122" cy="82" r="3" fill="#fff"></circle><circle cx="126.5" cy="91.5" r="1.4" fill="#fff"></circle>'
            f'<ellipse cx="164" cy="84" rx="15" ry="19" fill="#fff" {o3}></ellipse>'
            f'<ellipse cx="159" cy="88" rx="9.5" ry="12.5" fill="{INK}"></ellipse>'
            f'<circle cx="155.5" cy="81.5" r="4" fill="#fff"></circle><circle cx="162" cy="94.5" r="1.8" fill="#fff"></circle>'
            f'<path d="M116 62 C121 57 129 56 135 59" stroke="{LINE}" stroke-width="3.8" fill="none" stroke-linecap="round"></path>'
            f'<path d="M152 58 C159 52 170 51 178 56" stroke="{LINE}" stroke-width="3.8" fill="none" stroke-linecap="round"></path>')
    blush = (f'<ellipse cx="182" cy="108" rx="9" ry="5.5" fill="{BLUSH}"></ellipse>'
             f'<ellipse cx="118" cy="108" rx="6" ry="4.2" fill="{BLUSH}"></ellipse>')
    beak = (f'<path d="M130 102 C122 100 108 102 96 110 C106 118 120 122 132 120 C140 118 142 106 130 102 Z" fill="{MOUTH}" {o3}></path>'
            f'<path d="M108 114 C114 111 122 112 126 117 C120 120 112 120 108 114 Z" fill="{TONGUE}"></path>'
            f'<path d="M132 98 C120 94 104 96 90 106 C100 109 116 108 134 106 C138 104 137 99 132 98 Z" fill="{Y}" {o3}></path>'
            f'<path d="M112 99 C106 100 100 102 96 104" stroke="{YL}" stroke-width="2.4" fill="none" stroke-linecap="round"></path>'
            f'<path d="M102 114 C110 122 122 125 132 120 C128 128 114 130 104 122 Z" fill="{YD}" {o3}></path>')
    wattles = (f'<path d="M118 126 C112 132 112 142 118 145 C124 142 125 132 118 126 Z" fill="{Y}" {o3}></path>'
               f'<path d="M130 127 C125 134 126 143 132 145 C137 141 137 133 130 127 Z" fill="{YD}" {o3}></path>')
    body = (f'<clipPath id="c-{uid}"><path d="{BODY}"></path></clipPath>'
            f'<path d="{BODY}" fill="{G}" {o5}></path>'
            f'<g clip-path="url(#c-{uid})">'
            f'<path d="M66 218 C110 266 220 274 264 200 L280 300 L50 300 Z" fill="{GD}" opacity=".5"></path>'
            + ''.join(blob(x, y, r, i) for i, (x, y, r) in enumerate(DOTS))
            + f'</g><path d="{BODY}" fill="none" {o5}></path>')
    wing = (f'<path d="{WING}" fill="{G}" {o5}></path>'
            f'<path d="M234 130 C238 134 242 138 246 140 M242 148 C246 150 250 152 254 152" stroke="{GL}" stroke-width="3" fill="none" stroke-linecap="round"></path>'
            + blob(222, 164, 4.5, 3) + blob(234, 150, 4, 5))
    waves = f'<path d="M264 98 C270 102 272 110 270 116 M276 88 C286 96 288 112 284 124" stroke="{Y}" stroke-width="4" fill="none" stroke-linecap="round"></path>'
    return (f'<svg viewBox="40 -2 270 306" width="{size}" height="{round(size * 306 / 270)}" role="img" aria-label="{label}" style="display:block">'
            f'{sh}{feet}{rim}{crest}{head}{eyes}{blush}{body}{wing}{wattles}{beak}{waves}</svg>')


if __name__ == '__main__':
    from fofa2 import preci_fofa2
    open('fofa3_test.html', 'w').write(
        '<html><body style="margin:0;display:grid;grid-template-columns:repeat(3,440px)">'
        f'<div style="background:#F6F5F1">{preci_fofa2(False, 400, uid="o")}</div>'
        f'<div style="background:#F6F5F1">{preci_fofa3(False, 400, uid="a")}</div>'
        f'<div style="background:#004d47">{preci_fofa3(True, 400, uid="b")}</div>'
        '</body></html>')
