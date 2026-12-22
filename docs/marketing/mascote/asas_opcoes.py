from asa import smooth, inside, dist
G='#004d47'; GD='#003833'; GL='#1d716a'; Y='#e3b842'; C='#F6F5F1'; FACE='#bfeee9'; INK='#1B2A27'; RIM='#39948d'
dots=[[118,112,4.5],[142,101,5],[168,99,4],[194,108,5],[214,126,4],[104,136,4],[128,132,3.5],[100,162,5],[124,176,4.5],[92,190,3.5],[118,204,5],[146,212,4],[176,214,4.5],[204,204,4],[226,170,4.5],[156,118,3],[182,122,3.5]]
under=[[152,146,3.5],[174,140,4],[198,148,3.5],[164,162,3],[188,166,3.5],[208,160,3]]
extra=[[242,178,4],[230,204,4],[236,146,3.5]]
BODY='M76 160 C74 140 67 120 69 100 L99 97 C101 108 109 108 124 99 C138 92 150 91 164 92 C212 94 248 126 254 166 C258 198 236 226 192 232 C146 238 100 230 86 204 C79 190 76 174 76 160 Z'
GOTA=[(130,150),(140,132),(164,124),(196,128),(220,146),(238,176),(214,178),(186,180),(156,176),(136,166)]
LEQUE_D='M130 148 C140 128 180 120 214 136 C226 142 233 152 233 160 C227 166 221 166 217 162 C215 172 207 176 201 172 C197 182 187 184 181 178 C171 184 151 180 141 170 C133 164 128 156 130 148 Z'
LEQUE=[(130,148),(150,128),(184,124),(214,136),(233,158),(217,163),(201,173),(181,179),(150,178),(132,162)]

def el(x,y,r,i,k,f):
    return f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{round(r*k,2)}" transform="rotate({(i*37)%60-30} {x} {y})" fill="{f}"></ellipse>'

def dots_svg(lst, keep):
    return ''.join(el(x,y,r,i,.88,C) for i,(x,y,r) in enumerate(lst) if keep(x,y,r))

def outside(P, pad=4):
    return lambda x,y,r: (not inside(x,y,P)) and dist(x,y,P) > r+pad

def inner(P, pad=2.5):
    return lambda x,y,r: inside(x,y,P) and dist(x,y,P) > r+pad

def wing(kind):
    """devolve (pintas do corpo, desenho da asa)"""
    allb = dots + extra
    if kind == 'sem':
        return dots_svg(dots + under, lambda *a: True), ''
    if kind == 'gota':
        return dots_svg(allb, outside(GOTA)), f'<path d="{smooth(GOTA)}" fill="{GD}"></path>'
    if kind == 'linha':
        keep = lambda x,y,r: dist(x,y,GOTA) > r+3.5
        return dots_svg(dots + under + extra, keep), f'<path d="{smooth(GOTA)}" fill="none" stroke="{GL}" stroke-width="3.5"></path>'
    if kind == 'clara':
        wd = [(152,148,3.2),(172,138,3.4),(194,138,3.4),(212,150,3),(164,162,3),(186,158,3.2),(206,164,2.8)]
        return dots_svg(allb, outside(GOTA)), f'<path d="{smooth(GOTA)}" fill="{GL}"></path>' + dots_svg(wd, inner(GOTA))
    if kind == 'leque':
        wd = [(152,146,3),(174,138,3.2),(196,140,3.2),(214,150,2.8),(162,162,2.8),(184,158,3)]
        return dots_svg(allb, outside(LEQUE)), f'<path d="{LEQUE_D}" fill="{GD}"></path>' + dots_svg(wd, inner(LEQUE))
    if kind == 'linha_leque':
        keep = lambda x,y,r: dist(x,y,LEQUE) > r+3.5
        return dots_svg(dots + under + extra, keep), f'<path d="{LEQUE_D}" fill="none" stroke="{GL}" stroke-width="3.5" stroke-linejoin="round"></path>'
    if kind == 'listras':
        bars = ''
        for row, (y0, xs) in enumerate([(140, range(150, 214, 12)), (154, range(144, 226, 12)), (168, range(156, 220, 12))]):
            for x in xs:
                if inside(x, y0, GOTA) and dist(x, y0, GOTA) > 5:
                    bars += f'<rect x="{x-4}" y="{y0-1.6}" width="8" height="3.2" rx="1.6" fill="{C}" transform="rotate(-8 {x} {y0})"></rect>'
        return dots_svg(allb, outside(GOTA)), f'<path d="{smooth(GOTA)}" fill="{GD}"></path>' + bars

def preci_asa(kind, dark=False, size=300, label='Preci'):
    o = f' stroke="{RIM}" stroke-width="4"' if dark else ''
    bd, wg = wing(kind)
    sh = f'<ellipse cx="160" cy="252" rx="70" ry="6" fill="{"#000" if dark else G}" opacity="{.35 if dark else .12}"></ellipse>'
    return (f'<svg viewBox="0 0 270 270" width="{size}" height="{size}" role="img" aria-label="{label}" style="display:block">{sh}'
            f'<path d="M136 226 L134 248 M170 226 L172 248 M128 248 h14 M166 248 h14" stroke="{Y}" stroke-width="5" stroke-linecap="round"></path>'
            f'<path d="{BODY}" fill="{G}"{o}></path>'
            f'<path d="M156 102 C184 100 210 112 224 132" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" opacity=".35"></path><circle cx="230" cy="146" r="3" fill="#fff" opacity=".35"></circle>'
            f'{bd}{wg}'
            f'<circle cx="84" cy="84" r="27" fill="{FACE}"></circle><ellipse cx="74" cy="96" rx="6" ry="3.5" fill="#e3704d" opacity=".35"></ellipse>'
            f'<circle cx="88" cy="80" r="9.5" fill="#fff"></circle><circle cx="90" cy="81" r="5.2" fill="{INK}"></circle><circle cx="92" cy="78.5" r="1.8" fill="#fff"></circle>'
            f'<path d="M60 84 L42 90 L60 96 Z" fill="{Y}" stroke="{Y}" stroke-width="3" stroke-linejoin="round"></path>'
            f'<path d="M62 102 C58 110 60 116 66 116 C70 112 68 106 62 102 Z" fill="{Y}" opacity=".85"></path>'
            f'<path d="M70 62 C68 55 71 50 78 48 L104 40 C107 39 109 42 107 45 L100 56 C97 60 93 62 88 63 L75 66 C72 66 71 65 70 62 Z" fill="{Y}"></path></svg>')

OPCOES = [
 ('sem', '1 · Sem asa', 'Corpo limpo, só pintas. O mais “porta-ovos”: a asa só aparece quando ela gesticula.'),
 ('gota', '2 · Gota lisa', 'Uma gota verde-escura, sem pintas e sem penas. Simples e chapada como o resto do desenho.'),
 ('linha', '3 · Só o contorno', 'A asa é uma linha clara pintada por cima, como desenho em louça. As pintas continuam por baixo.'),
 ('clara', '4 · Gota clara', 'A mesma gota num verde mais claro, com pintinhas. Destaca a asa sem escurecer.'),
 ('leque', '5 · Penas redondas', 'Gota com a ponta em três penas arredondadas, mais fofa que as pontas afiadas.'),
 ('linha_leque', '3 + 5 · Contorno com penas redondas', 'A linha clara do 3 desenhando a asa com a ponta em três penas redondas do 5. As pintas continuam por baixo.'),
 ('listras', '6 · Listrinhas', 'Gota escura com listrinhas claras, como as barras que a galinha-d’angola tem de verdade na asa.'),
]

if __name__ == '__main__':
    cells = ''
    for dark in (False, True):
        for k, t, _ in OPCOES:
            bg = G if dark else '#ffffff'
            cells += f'<div style="background:{bg};padding:6px"><div style="color:{"#fff" if dark else "#000"};font:13px sans-serif">{t}</div>{preci_asa(k, dark, 250)}</div>'
    open('asas_test.html', 'w').write(f'<!doctype html><html><body style="margin:0;display:grid;grid-template-columns:repeat(6,262px)">{cells}</body></html>')
