"""Preci fofinha v2: bem cartunesca (silhueta de feijão, rosto 3/4, bico aberto, asa-mãozinha)."""
G = '#004d47'; GD = '#003833'; GL = '#1d716a'; GM = '#39948d'; Y = '#e3b842'; YD = '#c99a2a'; YL = '#f1cf72'
C = '#F6F5F1'; FACE = '#bfeee9'; INK = '#1B2A27'; LINE = '#0f2b28'; BLUSH = '#f3a38b'; MOUTH = '#7a2e22'; TONGUE = '#e3704d'
CREST = 'M70 62 C68 55 71 50 78 48 L104 40 C107 39 109 42 107 45 L100 56 C97 60 93 62 88 63 L75 66 C72 66 71 65 70 62 Z'

SIL = ('M92 100 C90 60 120 36 154 40 C188 44 204 72 198 102 C196 116 202 124 216 130 '
       'C254 148 270 188 258 220 C246 252 206 264 162 262 C112 260 78 238 70 202 C64 174 72 150 84 136 C90 126 92 114 92 100 Z')
MASK = 'M96 98 C94 66 118 48 146 50 C172 52 190 70 188 96 C186 120 166 136 140 136 C114 136 98 122 96 98 Z'
WING = ('M198 176 C200 150 214 126 232 114 C242 108 254 112 254 122 C262 122 266 134 258 140 '
        'C262 148 256 158 248 156 C240 170 224 182 206 190 Z')
DOTS = [(212, 150, 6.5), (236, 176, 7), (226, 210, 7.5), (196, 232, 7), (160, 244, 7.5), (120, 232, 7), (96, 206, 6.5),
        (92, 168, 6), (128, 200, 6.5), (166, 214, 7), (196, 200, 6), (160, 178, 6), (124, 164, 5.5), (212, 118, 5), (186, 150, 5)]


def blob(x, y, r, i):
    return f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{round(r * .88, 2)}" transform="rotate({(i * 41) % 50 - 25} {x} {y})" fill="{C}"></ellipse>'


def preci_fofa2(dark=False, size=360, label='Preci fofinha', uid='f'):
    o5 = f'stroke="{LINE}" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round"'
    o3 = f'stroke="{LINE}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"'
    rim = f'<path d="{SIL}" fill="{G}" stroke="{GM}" stroke-width="12" stroke-linejoin="round"></path>' if dark else ''
    sh = f'<ellipse cx="166" cy="284" rx="84" ry="8" fill="{"#000" if dark else G}" opacity="{.35 if dark else .14}"></ellipse>'
    # pés gordinhos com três dedos
    feet = ''
    for lx in (138, 186):
        feet += (f'<path d="M{lx} 254 L{lx - 1} 274" stroke="{LINE}" stroke-width="11" stroke-linecap="round"></path>'
                 f'<path d="M{lx} 254 L{lx - 1} 274" stroke="{Y}" stroke-width="6" stroke-linecap="round"></path>'
                 f'<g fill="{Y}" {o3}><ellipse cx="{lx - 13}" cy="279" rx="9" ry="5.5"></ellipse>'
                 f'<ellipse cx="{lx + 12}" cy="279" rx="9" ry="5.5"></ellipse><ellipse cx="{lx - 1}" cy="281" rx="9" ry="6"></ellipse></g>')
    # crista (acento) atrás da cabeça
    crest = (f'<g transform="translate(158 30) rotate(-24) scale(1.05) translate(-88 -62)">'
             f'<path d="{CREST}" fill="{Y}" {o5}></path><path d="M80 51 L101 44" stroke="{YL}" stroke-width="3" stroke-linecap="round"></path></g>')
    body = (f'<clipPath id="c-{uid}"><path d="{SIL}"></path></clipPath>'
            f'<path d="{SIL}" fill="{G}" {o5}></path>'
            f'<g clip-path="url(#c-{uid})">'
            f'<path d="M66 214 C110 262 220 270 264 196 L280 300 L50 300 Z" fill="{GD}" opacity=".5"></path>'
            + ''.join(blob(x, y, r, i) for i, (x, y, r) in enumerate(DOTS))
            + f'<path d="M206 136 C228 142 246 156 254 174" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" opacity=".35"></path>'
            f'</g><path d="{SIL}" fill="none" {o5}></path>')
    # rosto 3/4
    face = (f'<path d="{MASK}" fill="{FACE}" {o3}></path>'
            f'<path d="M110 74 C118 62 132 56 146 56" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"></path>')
    eyes = (
        # olho de longe (menor)
        f'<ellipse cx="118" cy="88" rx="11" ry="15" fill="#fff" {o3}></ellipse>'
        f'<ellipse cx="114.5" cy="91" rx="7" ry="9.5" fill="{INK}"></ellipse>'
        f'<circle cx="112" cy="86" r="3" fill="#fff"></circle><circle cx="116.5" cy="95.5" r="1.4" fill="#fff"></circle>'
        # olho de perto (maior)
        f'<ellipse cx="154" cy="88" rx="15" ry="19" fill="#fff" {o3}></ellipse>'
        f'<ellipse cx="149" cy="92" rx="9.5" ry="12.5" fill="{INK}"></ellipse>'
        f'<circle cx="145.5" cy="85.5" r="4" fill="#fff"></circle><circle cx="152" cy="98.5" r="1.8" fill="#fff"></circle>'
        # sobrancelhas
        f'<path d="M106 66 C111 61 119 60 125 63" stroke="{LINE}" stroke-width="3.8" fill="none" stroke-linecap="round"></path>'
        f'<path d="M142 62 C149 56 160 55 168 60" stroke="{LINE}" stroke-width="3.8" fill="none" stroke-linecap="round"></path>')
    blush = (f'<ellipse cx="172" cy="114" rx="10" ry="6" fill="{BLUSH}"></ellipse>'
             f'<ellipse cx="106" cy="112" rx="6" ry="4.2" fill="{BLUSH}"></ellipse>')
    # bico aberto, sorrindo
    beak = (f'<path d="M126 104 C118 102 104 104 92 112 C102 120 116 124 128 122 C136 120 138 108 126 104 Z" fill="{MOUTH}" {o3}></path>'
            f'<path d="M104 116 C110 113 118 114 122 119 C116 122 108 122 104 116 Z" fill="{TONGUE}"></path>'
            f'<path d="M128 100 C116 96 100 98 86 108 C96 111 112 110 130 108 C134 106 133 101 128 100 Z" fill="{Y}" {o3}></path>'
            f'<path d="M108 101 C102 102 96 104 92 106" stroke="{YL}" stroke-width="2.4" fill="none" stroke-linecap="round"></path>'
            f'<path d="M98 116 C106 124 118 127 128 122 C124 130 110 132 100 124 Z" fill="{YD}" {o3}></path>')
    wattles = (f'<path d="M116 130 C110 136 110 146 116 149 C122 146 123 136 116 130 Z" fill="{Y}" {o3}></path>'
               f'<path d="M128 131 C123 138 124 147 130 149 C135 145 135 137 128 131 Z" fill="{YD}" {o3}></path>')
    wing = (f'<path d="{WING}" fill="{G}" {o5}></path>'
            f'<path d="M232 128 C236 132 240 136 244 138 M240 146 C244 148 248 150 252 150" stroke="{GL}" stroke-width="3" fill="none" stroke-linecap="round"></path>'
            + blob(220, 160, 4.5, 3) + blob(232, 146, 4, 5))
    waves = f'<path d="M262 96 C268 100 270 108 268 114 M274 86 C284 94 286 110 282 122" stroke="{Y}" stroke-width="4" fill="none" stroke-linecap="round"></path>'
    return (f'<svg viewBox="40 -6 270 306" width="{size}" height="{round(size * 306 / 270)}" role="img" aria-label="{label}" style="display:block">'
            f'{sh}{feet}{crest}{rim}{body}{wing}'
            f'<g transform="translate(2 0) translate(150 92) scale(.86) translate(-150 -92)">{face}{eyes}{blush}</g>'
            f'<g transform="translate(-4 -2) translate(150 92) scale(.9) translate(-150 -92)">{wattles}{beak}</g>{waves}</svg>')


if __name__ == '__main__':
    from cartoon import preci_cartoon
    open('fofa2_test.html', 'w').write(
        '<html><body style="margin:0;display:grid;grid-template-columns:repeat(3,440px)">'
        f'<div style="background:#F6F5F1">{preci_cartoon("fofa", False, 440, label="old")}</div>'
        f'<div style="background:#F6F5F1">{preci_fofa2(False, 400, uid="a")}</div>'
        f'<div style="background:#004d47">{preci_fofa2(True, 400, uid="b")}</div>'
        '</body></html>')
