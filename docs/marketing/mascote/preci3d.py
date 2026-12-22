"""Preci aprovada em 3D: mesmas formas e cores do gen.py (modo comadre), com volume de brinquedo de vinil."""
from asa import keep_linha
from asas_opcoes import LEQUE_D, dots as DOTS, under as UNDER, extra as EXTRA

BODY = ('M76 160 C74 140 67 120 69 100 L99 97 C101 108 109 108 124 99 C138 92 150 91 164 92 '
        'C212 94 248 126 254 166 C258 198 236 226 192 232 C146 238 100 230 86 204 C79 190 76 174 76 160 Z')
CREST = 'M70 62 C68 55 71 50 78 48 L104 40 C107 39 109 42 107 45 L100 56 C97 60 93 62 88 63 L75 66 C72 66 71 65 70 62 Z'
WATTLE = 'M62 102 C58 110 60 116 66 116 C70 112 68 106 62 102 Z'
BEAK = 'M60 84 L42 90 L60 96 Z'


def preci_3d(dark=False, size=400, uid='p', label='Preci em 3D', vb='22 26 250 236'):
    u = lambda s: f'{s}-{uid}'
    defs = f'''<defs>
<radialGradient id="{u('corpo')}" cx="34%" cy="26%" r="82%"><stop offset="0" stop-color="#2a8a81"></stop><stop offset=".32" stop-color="#0f6159"></stop><stop offset=".7" stop-color="#004d47"></stop><stop offset="1" stop-color="#00302b"></stop></radialGradient>
<radialGradient id="{u('cabeca')}" cx="36%" cy="30%" r="78%"><stop offset="0" stop-color="#f2fdfb"></stop><stop offset=".45" stop-color="#c6f0eb"></stop><stop offset="1" stop-color="#9bd9d2"></stop></radialGradient>
<radialGradient id="{u('pinta')}" cx="38%" cy="32%" r="70%"><stop offset="0" stop-color="#ffffff"></stop><stop offset=".6" stop-color="#f3f1ea"></stop><stop offset="1" stop-color="#c9c6bb"></stop></radialGradient>
<linearGradient id="{u('amarelo')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6d77e"></stop><stop offset=".55" stop-color="#e3b842"></stop><stop offset="1" stop-color="#b8892a"></stop></linearGradient>
<radialGradient id="{u('olho')}" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#ffffff"></stop><stop offset="1" stop-color="#dfe9e7"></stop></radialGradient>
<radialGradient id="{u('pupila')}" cx="38%" cy="32%" r="70%"><stop offset="0" stop-color="#3a4d49"></stop><stop offset="1" stop-color="#0d1715"></stop></radialGradient>
<radialGradient id="{u('ao')}" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#001f1c" stop-opacity=".55"></stop><stop offset="1" stop-color="#001f1c" stop-opacity="0"></stop></radialGradient>
<radialGradient id="{u('chao')}" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="{"#000" if dark else "#003833"}" stop-opacity="{.55 if dark else .32}"></stop><stop offset="1" stop-color="#000" stop-opacity="0"></stop></radialGradient>
<linearGradient id="{u('perna')}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b8892a"></stop><stop offset=".45" stop-color="#f1cf72"></stop><stop offset="1" stop-color="#c99a2a"></stop></linearGradient>
<clipPath id="{u('cb')}"><path d="{BODY}"></path></clipPath>
<clipPath id="{u('ch')}"><circle cx="84" cy="84" r="27"></circle></clipPath>
</defs>'''
    rim = ''
    if dark:
        rim = (f'<path d="{BODY}" fill="none" stroke="#39948d" stroke-width="4" stroke-linejoin="round"></path>'
               f'<circle cx="84" cy="84" r="27" fill="none" stroke="#39948d" stroke-width="4"></circle>')
    # sombra de contato no chão
    floor = f'<ellipse cx="160" cy="252" rx="86" ry="11" fill="url(#{u("chao")})"></ellipse>'
    # pernas cilíndricas e pés com dedos arredondados
    legs = ''
    for (x0, x1) in ((136, 134), (170, 172)):
        legs += (f'<path d="M{x0 - 3} 224 L{x1 - 3} 246 L{x1 + 3} 246 L{x0 + 3} 224 Z" fill="url(#{u("perna")})"></path>'
                 f'<ellipse cx="{x1 - 7}" cy="248.5" rx="8" ry="3.6" fill="url(#{u("amarelo")})"></ellipse>'
                 f'<ellipse cx="{x1 + 7}" cy="248.5" rx="8" ry="3.6" fill="url(#{u("amarelo")})"></ellipse>'
                 f'<ellipse cx="{x1}" cy="249.5" rx="6" ry="3.4" fill="#e3b842"></ellipse>')
    # pintas como pequenas esferas (com sombrinha embaixo)
    pts = [(x, y, r) for (x, y, r) in list(DOTS) + list(UNDER) + list(EXTRA) if keep_linha(x, y, r)]
    spots = ''.join(f'<ellipse cx="{x + .8}" cy="{y + 1.6}" rx="{r}" ry="{r * .88}" fill="#00221f" opacity=".35"></ellipse>'
                    f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{r * .88}" fill="url(#{u("pinta")})"></ellipse>'
                    f'<circle cx="{x - r * .32}" cy="{y - r * .34}" r="{r * .28}" fill="#fff" opacity=".9"></circle>' for x, y, r in pts)
    body = (f'<path d="{BODY}" fill="url(#{u("corpo")})"></path>'
            f'<g clip-path="url(#{u("cb")})">'
            # sombra de oclusão onde a cabeça encosta no corpo
            f'<ellipse cx="96" cy="118" rx="38" ry="22" fill="url(#{u("ao")})"></ellipse>'
            # luz de recorte na borda direita
            f'<path d="M236 120 C258 150 262 196 232 222" stroke="#5fc1b8" stroke-width="7" fill="none" stroke-linecap="round" opacity=".45"></path>'
            f'{spots}'
            # asa 3 + 5 em relevo: sombra embaixo, luz em cima
            f'<path d="{LEQUE_D}" fill="none" stroke="#00221f" stroke-width="4" stroke-linejoin="round" opacity=".55" transform="translate(1 2)"></path>'
            f'<path d="{LEQUE_D}" fill="none" stroke="#3fa59b" stroke-width="3.2" stroke-linejoin="round"></path>'
            f'</g>'
            # brilho de vinil nas costas
            f'<path d="M150 104 C178 100 206 110 222 130" stroke="#fff" stroke-width="9" stroke-linecap="round" fill="none" opacity=".42"></path>'
            f'<path d="M156 103 C170 101 184 102 196 106" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".75"></path>'
            f'<ellipse cx="230" cy="146" rx="4" ry="5" fill="#fff" opacity=".5"></ellipse>')
    head = (f'<circle cx="84" cy="84" r="27" fill="url(#{u("cabeca")})"></circle>'
            
            f'<ellipse cx="74" cy="70" rx="9" ry="5.5" fill="#fff" opacity=".75" transform="rotate(-30 74 70)"></ellipse>'
            f'<ellipse cx="74" cy="96" rx="6.5" ry="3.8" fill="#e3704d" opacity=".42"></ellipse>')
    eye = (f'<circle cx="88" cy="80" r="9.5" fill="url(#{u("olho")})"></circle>'
           f'<circle cx="90" cy="81" r="5.4" fill="url(#{u("pupila")})"></circle>'
           f'<circle cx="92.2" cy="78.2" r="2" fill="#fff"></circle><circle cx="88.6" cy="83.6" r=".9" fill="#fff" opacity=".8"></circle>')
    beak = (f'<path d="{BEAK}" fill="url(#{u("amarelo")})" stroke="url(#{u("amarelo")})" stroke-width="3" stroke-linejoin="round"></path>'
            f'<path d="M58 87 L47 90" stroke="#fff6d6" stroke-width="1.8" stroke-linecap="round" opacity=".9"></path>'
            f'<path d="{WATTLE}" fill="url(#{u("amarelo")})"></path><ellipse cx="62.5" cy="108" rx="1.4" ry="2.6" fill="#fff6d6" opacity=".8"></ellipse>')
    crest = (f'<path d="{CREST}" fill="#9a7222" transform="translate(1.2 2)" opacity=".55"></path>'
             f'<path d="{CREST}" fill="url(#{u("amarelo")})"></path>'
             f'<path d="M79 50.5 L101 43.5" stroke="#fff6d6" stroke-width="2.6" stroke-linecap="round" opacity=".95"></path>')
    w = size; h = round(size * float(vb.split()[3]) / float(vb.split()[2]))
    return (f'<svg viewBox="{vb}" width="{w}" height="{h}" role="img" aria-label="{label}" style="display:block">'
            f'{defs}{floor}{legs}{rim}{body}{head}{eye}{beak}{crest}</svg>')


if __name__ == '__main__':
    import io, contextlib
    with contextlib.redirect_stdout(io.StringIO()):
        import gen
    open('p3d_test.html', 'w').write(
        '<html><body style="margin:0;display:grid;grid-template-columns:repeat(3,460px)">'
        f'<div style="background:#F6F5F1;display:flex;justify-content:center">{gen.preci("comadre", False, 440)}</div>'
        f'<div style="background:#F6F5F1">{preci_3d(False, 460, uid="a")}</div>'
        f'<div style="background:#004d47">{preci_3d(True, 460, uid="b")}</div>'
        '</body></html>')
