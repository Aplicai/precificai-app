G='#004d47'; GD='#003833'; Y='#e3b842'; C='#F6F5F1'; FACE='#bfeee9'; INK='#1B2A27'; RIM='#39948d'
dots=[[118,112,4.5],[142,101,5],[168,99,4],[194,108,5],[214,126,4],[104,136,4],[128,132,3.5],[100,162,5],[124,176,4.5],[92,190,3.5],[118,204,5],[146,212,4],[176,214,4.5],[204,204,4],[226,170,4.5],[156,118,3],[182,122,3.5]]
wdots=[[152,146,3.5],[174,140,4],[198,148,3.5],[164,162,3],[188,166,3.5],[208,160,3]]
BODY='M76 156 C76 112 118 90 164 92 C212 94 248 126 254 166 C258 198 236 226 192 232 C146 238 100 230 86 204 C79 190 76 172 76 156 Z'
CREST='M70 62 C68 55 71 50 78 48 L104 40 C107 39 109 42 107 45 L100 56 C97 60 93 62 88 63 L75 66 C72 66 71 65 70 62 Z'

def el(x,y,r,i,k,f):
    return f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{round(r*k,2)}" transform="rotate({(i*37)%60-30} {x} {y})" fill="{f}"></ellipse>'

def crest(tx=0, ty=0, s=1, rot=0):
    return f'<path d="{CREST}" fill="{Y}" transform="translate({tx} {ty}) rotate({rot} 88 54) translate(88 54) scale({s}) translate(-88 -54)"></path>'

def head(v, o):
    if v == 'atual':
        return (f'<path d="M76 140 C70 112 72 100 80 92 L106 102 C100 116 100 128 106 140 Z" fill="{G}"{o}></path>',
                f'<path d="M80 120 C80 108 82 100 86 96 L104 104 C100 114 100 124 104 134 L84 140 Z" fill="{G}"></path>'
                f'<circle cx="84" cy="84" r="27" fill="{FACE}"></circle><ellipse cx="74" cy="96" rx="6" ry="3.5" fill="#e3704d" opacity=".35"></ellipse>'
                f'<circle cx="88" cy="80" r="9.5" fill="#fff"></circle><circle cx="90" cy="81" r="5.2" fill="{INK}"></circle><circle cx="92" cy="78.5" r="1.8" fill="#fff"></circle>'
                f'<path d="M60 84 L42 90 L60 96 Z" fill="{Y}" stroke="{Y}" stroke-width="3" stroke-linejoin="round"></path>'
                f'<path d="M62 102 C58 110 60 116 66 116 C70 112 68 106 62 102 Z" fill="{Y}" opacity=".85"></path>' + crest())
    if v == 'ave':
        # slim neck rising from the body, small bald head, pale face patch, casque, two wattles
        back = f'<path d="M84 150 C80 128 76 108 72 94 C70 80 80 70 92 72 C102 74 106 84 104 96 C102 110 104 126 112 140 Z" fill="{G}"{o}></path>'
        front = (f'<path d="M86 148 C82 128 78 110 75 96 L100 98 C99 112 102 126 110 140 Z" fill="{G}"></path>'
                 f'<path d="M72 88 C72 76 82 70 92 72 C101 74 104 82 102 92 C98 100 86 102 78 98 C74 96 72 92 72 88 Z" fill="{FACE}"></path>'
                 f'<circle cx="88" cy="84" r="5.6" fill="#fff"></circle><circle cx="89" cy="84.5" r="3.4" fill="{INK}"></circle><circle cx="90.3" cy="83" r="1.1" fill="#fff"></circle>'
                 f'<path d="M73 86 C66 86 60 90 57 95 C63 95 69 94 74 92 Z" fill="{Y}" stroke="{Y}" stroke-width="2.5" stroke-linejoin="round"></path>'
                 f'<path d="M70 94 C66 100 67 106 72 107 C75 103 74 98 70 94 Z" fill="{Y}"></path><path d="M77 96 C75 103 77 108 81 108 C83 104 81 99 77 96 Z" fill="#eac35a"></path>'
                 + crest(6, 15, .58, -8))
        back = f'<g transform="translate(86 146) scale(1.35) translate(-86 -146)">{back}</g>'
        front = f'<g transform="translate(86 146) scale(1.35) translate(-86 -146)">{front}</g>'
        return back, front
    if v == 'peca':
        # one continuous ceramic silhouette, head is a bump of the body, face painted on
        back = (f'<path d="M58 96 C56 72 76 58 96 62 C114 66 118 86 112 100 C110 108 112 104 124 97 C154 84 214 92 246 132 C264 162 252 214 200 230 C150 240 98 232 84 204 C76 186 74 168 80 150 C68 136 58 118 58 96 Z" fill="{G}"{o}></path>')
        front = (f'<path d="M66 90 C66 76 78 68 90 70 C102 72 106 84 102 96 C98 106 84 108 74 104 C68 101 66 96 66 90 Z" fill="{FACE}"></path>'
                 f'<circle cx="86" cy="86" r="7" fill="#fff"></circle><circle cx="87.5" cy="87" r="4.2" fill="{INK}"></circle><circle cx="89" cy="85.2" r="1.4" fill="#fff"></circle>'
                 f'<ellipse cx="77" cy="98" rx="5" ry="2.8" fill="#e3704d" opacity=".35"></ellipse>'
                 f'<path d="M62 90 L46 95 L62 100 Z" fill="{Y}" stroke="{Y}" stroke-width="3" stroke-linejoin="round"></path>'
                 f'<path d="M62 104 C59 110 61 115 66 115 C68 111 67 107 62 104 Z" fill="{Y}"></path>'
                 + crest(2, 8, .8, -6))
        return back, front
    if v == 'frente':
        # head turned to the viewer: two eyes, beak in the middle, wattles both sides
        back = f'<path d="M78 150 C74 132 78 118 86 112 L118 116 C114 128 116 140 124 150 Z" fill="{G}"{o}></path><circle cx="98" cy="86" r="32" fill="{G}"{o}></circle>'
        front = (f'<path d="M80 140 C78 128 82 118 88 112 L116 116 C112 126 114 136 120 146 Z" fill="{G}"></path><circle cx="98" cy="86" r="32" fill="{G}"></circle>'
                 f'<path d="M72 84 C72 72 84 66 98 70 C112 66 124 72 124 84 C124 98 112 106 98 104 C84 106 72 98 72 84 Z" fill="{FACE}"></path>'
                 f'<circle cx="87" cy="84" r="7.5" fill="#fff"></circle><circle cx="88.5" cy="85" r="4.4" fill="{INK}"></circle><circle cx="90" cy="83" r="1.5" fill="#fff"></circle>'
                 f'<circle cx="109" cy="84" r="7.5" fill="#fff"></circle><circle cx="110.5" cy="85" r="4.4" fill="{INK}"></circle><circle cx="112" cy="83" r="1.5" fill="#fff"></circle>'
                 f'<ellipse cx="80" cy="96" rx="4.5" ry="2.6" fill="#e3704d" opacity=".35"></ellipse><ellipse cx="116" cy="96" rx="4.5" ry="2.6" fill="#e3704d" opacity=".35"></ellipse>'
                 f'<path d="M92 94 L104 94 L98 104 Z" fill="{Y}" stroke="{Y}" stroke-width="3" stroke-linejoin="round"></path>'
                 f'<path d="M90 102 C86 108 88 114 92 114 C95 110 94 106 90 102 Z" fill="{Y}"></path><path d="M106 102 C110 108 108 114 104 114 C101 110 102 106 106 102 Z" fill="{Y}"></path>'
                 f'<ellipse cx="78" cy="70" rx="3" ry="2.6" fill="{C}"></ellipse><ellipse cx="118" cy="68" rx="3" ry="2.6" fill="{C}"></ellipse><ellipse cx="124" cy="96" rx="2.6" ry="2.2" fill="{C}"></ellipse>'
                 + crest(16, 6, .85, -10))
        back = f'<g transform="translate(100 120) scale(1.25) translate(-100 -120)">{back}</g>'
        front = f'<g transform="translate(100 120) scale(1.25) translate(-100 -120)">{front}</g>'
        return back, front

def preci(v, dark=False, size=300, vb='0 0 270 270', label='Preci'):
    o = f' stroke="{RIM}" stroke-width="4"' if dark else ''
    d = ''.join(el(x, y, r, i, .88, C) for i, (x, y, r) in enumerate(dots))
    wd = ''.join(el(x, y, r, i, .85, C) for i, (x, y, r) in enumerate(wdots))
    back, front = head(v, o)
    body = '' if v == 'peca' else f'<path d="{BODY}" fill="{G}"{o}></path>'
    if dark:
        # rim only on the outer silhouette: stroked shapes first, then the same shapes filled on top
        back_fill, _ = head(v, '')
        body_fill = '' if v == 'peca' else f'<path d="{BODY}" fill="{G}"></path>'
        back = back + body + back_fill
        body = body_fill
    seam = '' if dark is False else ''
    sh = f'<ellipse cx="160" cy="252" rx="70" ry="6" fill="{"#000" if dark else G}" opacity="{.35 if dark else .12}"></ellipse>'
    # for 'peca' in dark mode the rim is drawn by the back path itself
    return (f'<svg viewBox="{vb}" width="{size}" height="{size}" role="img" aria-label="{label}" style="display:block">{sh}'
            f'<path d="M136 226 L134 248 M170 226 L172 248 M128 248 h14 M166 248 h14" stroke="{Y}" stroke-width="5" stroke-linecap="round"></path>'
            f'{back}{body}'
            f'<path d="M156 102 C184 100 210 112 224 132" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" opacity=".35"></path><circle cx="230" cy="146" r="3" fill="#fff" opacity=".35"></circle>'
            f'{d}<path d="M134 134 C160 116 204 116 224 142 C214 176 176 186 146 170 Z" fill="{GD}"></path>{wd}{front}</svg>')

VARIANTS = [('atual', 'Atual', 'Esboço 1, para comparar'),
            ('ave', 'A · Fiel à ave', 'Pescoço fino, cabeça pequena, rosto claro só em volta do olho, duas barbelas.'),
            ('peca', 'B · Peça única', 'Cabeça e corpo numa silhueta só, como o porta-ovos de cerâmica. Rosto pintado.'),
            ('frente', 'C · De frente', 'Cabeça virada para quem olha: dois olhos, bico no meio. Mais expressiva, estilo mascote de app.')]

if __name__ == '__main__':
    cells = ''
    for dark in (False, True):
        for v, t, _ in VARIANTS:
            bg = '#004d47' if dark else '#ffffff'
            cells += f'<div style="background:{bg};padding:10px;display:flex;flex-direction:column;align-items:center"><div style="color:{"#fff" if dark else "#000"};font:14px sans-serif">{t}</div>{preci(v, dark, 280, vb="30 20 160 160")}</div>'
    open('heads_test.html', 'w').write(f'<!doctype html><html><body style="margin:0;display:grid;grid-template-columns:repeat(4,300px)">{cells}</body></html>')
