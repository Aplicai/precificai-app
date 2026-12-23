"""Reações extras da Precí cabaça (23/12/2026). Usa as formas do cabaca.py (a fonte).

Cada reação = olhos + bico + asinhas + objeto. Nenhuma tem texto, todas cabem no
quadro do app (x -40..280, y -10..310) e a crista nunca fica coberta.

  python3 reacoes.py            exporta os SVGs para cabaca-svg/ (claro e escuro)
  python3 reacoes.py quadro     escreve no stdout o quadro com todas (HTML)
"""
import functools, math, os, re, sys
import cabaca as c
from cabaca import G, LINE, Y, YD, C, INK, RED

TEAL = '#72dbd3'; MID = '#39948d'; GD = '#003833'; OK = '#2E7D32'; MOUTH = '#7a2c1d'; YL = '#ffe6a1'
L, R, EY = 106, 134, 62

# ---------- olhos ----------
def branco(x, r=15):
    return f'<circle cx="{x}" cy="{EY}" r="{r}" fill="#fff" stroke="{INK}" stroke-width="1.5"/>'

def pupila(x, dx=0, dy=2, r=7):
    return (f'<circle cx="{x+dx}" cy="{EY+dy}" r="{r}" fill="{INK}"/>'
            f'<circle cx="{x+dx+2}" cy="{EY+dy-3}" r="{r*.32:.1f}" fill="#fff"/>')

def palpebra(x, off=3, tilt=0, baixo=False, r=15):
    """Pedaço do olho coberto: acima (ou abaixo) de uma linha inclinada."""
    t = math.radians(tilt); s = -1 if baixo else 1
    ux, uy = s*math.sin(t), -s*math.cos(t)
    h = math.sqrt(r*r - off*off); px, py = x + ux*off, EY + uy*off
    ax, ay, bx, by = px-h*math.cos(t), py-h*math.sin(t), px+h*math.cos(t), py+h*math.sin(t)
    return (f'<path d="M{ax:.1f} {ay:.1f} A{r} {r} 0 {int(off < 0)} {int(not baixo)} {bx:.1f} {by:.1f} Z" fill="{G}"/>'
            f'<path d="M{ax:.1f} {ay:.1f} L{bx:.1f} {by:.1f}" stroke="{INK}" stroke-width="2.5" stroke-linecap="round"/>')

def arco(x, cima=True):
    a, b = (3, -8) if cima else (-1, 9)
    return (f'<path d="M{x-8} {EY+a} Q{x} {EY+b} {x+8} {EY+a}" stroke="{INK}" stroke-width="4" '
            f'fill="none" stroke-linecap="round"/>')

def coracao(x, y, s=1.0, cor=RED):
    return (f'<path transform="translate({x} {y}) scale({s})" d="M0 9 C-14 0 -10 -10 -4 -9 C-2 -9 -1 -8 0 -6 '
            f'C1 -8 2 -9 4 -9 C10 -10 14 0 0 9 Z" fill="{cor}"/>')

def estrela(x, y, r=10, cor=Y, extra=''):
    pts = ' '.join(f'{x + (r if k % 2 == 0 else r*.48)*math.sin(k*math.pi/5):.1f},'
                   f'{y - (r if k % 2 == 0 else r*.48)*math.cos(k*math.pi/5):.1f}' for k in range(10))
    return f'<polygon points="{pts}" fill="{cor}" stroke="{cor}" stroke-width="2" stroke-linejoin="round"{extra}/>'

OLHOS_EXTRA = {}  # preenchido pelo reacoes_mais.py
def olhos(k):
    if k in OLHOS_EXTRA: return OLHOS_EXTRA[k]()
    b = branco(L) + branco(R)
    olha = lambda dx, dy: b + pupila(L, dx, dy) + pupila(R, dx, dy)
    return {
        'olha': lambda: b + pupila(L, 3) + pupila(R, -3),
        'feliz': lambda: b + arco(L) + arco(R),
        'dorme': lambda: b + arco(L, False) + arco(R, False),
        'coracao': lambda: b + coracao(L, EY+1) + coracao(R, EY+1),
        'estrela': lambda: b + estrela(L, EY+1) + estrela(R, EY+1),
        'uau': lambda: b + pupila(L, 0, 0, 4.6) + pupila(R, 0, 0, 4.6),
        'pisca': lambda: b + pupila(L, 3) + arco(R),
        'direita': lambda: olha(6, 2),
        'direita_cima': lambda: olha(5, -4),
        'direita_baixo': lambda: olha(5, 5),
        'esquerda': lambda: olha(-6, 3),
        'desconfia': lambda: (b + pupila(L, 5, 1) + pupila(R, 5, 1) + palpebra(L, 5) + palpebra(L, 8, 0, True)
                              + palpebra(R, 9, 8)),
        'preocupa': lambda: b + pupila(L, 3, 3) + pupila(R, -3, 3) + palpebra(L, 6, -20) + palpebra(R, 6, 20),
        'triste': lambda: b + pupila(L, 1, 6) + pupila(R, -1, 6) + palpebra(L, 2, -22) + palpebra(R, 2, 22),
        'foco': lambda: b + pupila(L, 3, 3) + pupila(R, -3, 3) + palpebra(L, 5, 20) + palpebra(R, 5, -20),
        'espera': lambda: olha(5, 4) + palpebra(L, 2) + palpebra(R, 2),
    }[k]()

# ---------- bico ----------
def bico(k):
    """Devolve (desenho, y do papo)."""
    if k == 'sorriso':
        return (f'<path d="M107 84 Q120 88 133 84 C132 98 127 105 120 105 C113 105 108 98 107 84 Z" fill="{MOUTH}"/>'
                f'<path d="M113 100 Q120 95 127 100 C125 104 123 105 120 105 C117 105 115 104 113 100 Z" fill="{RED}"/>'
                f'<path d="M106 83 C108 75 132 75 134 83 C129 87 124 91 120 92 C116 91 111 87 106 83 Z" fill="{Y}"/>', 110)
    if k == 'o':
        return (f'<ellipse cx="120" cy="90" rx="9.5" ry="11" fill="{Y}"/>'
                f'<ellipse cx="120" cy="91" rx="5" ry="6.5" fill="{MOUTH}"/>', 106)
    return c.beak(k), (100 if k == 'fechado' else 116)

# ---------- asinhas ----------
ASA = {'baixa': (176, 196, 20), 'acena': (186, 170, -58), 'cima': (182, 166, -80), 'segura': (184, 186, -24),
       'aponta': (186, 178, -14), 'quadril': (172, 206, -62)}
ASA_D = ('M0 0 C14 -6 34 -2 40 14 C42 22 36 26 30 22 C30 30 22 32 18 26 C16 32 8 32 6 26 C-2 24 -4 8 0 0 Z')

def asa(lado, nome):
    x, y, g = ASA[nome]
    p = (f'<path transform="translate({x} {y}) rotate({g})" d="{ASA_D}" fill="{G}" stroke="{LINE}" '
         f'stroke-width="3" stroke-linejoin="round"/>')
    return f'<g transform="translate(240 0) scale(-1 1)">{p}</g>' if lado == 'e' else p

def asa_poligono(lado, nome):
    x, y, g = ASA[nome]; t = math.radians(g); out = []
    for a, b in c._flatten(ASA_D):
        px, py = x + a*math.cos(t) - b*math.sin(t), y + a*math.sin(t) + b*math.cos(t)
        out.append((240-px if lado == 'e' else px, py))
    return out

@functools.lru_cache(maxsize=1)
def _pintas_base(): return c.dots(skip=c.WSKIP)  # igual em todas: calcula uma vez

def pintas(asas):
    """As mesmas 22 pintas de sempre, menos a que ficaria cortada por uma asinha."""
    out = []
    for m in re.finditer(r'<ellipse cx="([\d.]+)" cy="([\d.]+)" rx="([\d.]+)".*?/>', _pintas_base()):
        x, y, r = map(float, m.groups())
        if any(c._inside_poly(x, y, p) or c._dist(x, y, p) < r + 3 for p in asas): continue
        out.append(m.group(0))
    return ''.join(out)

# ---------- objetos (O = contorno, muda no fundo escuro) ----------
def st(O, w=3): return f'stroke="{O}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"'
def riscos(d, cor, w=3.5): return f'<path d="{d}" stroke="{cor}" stroke-width="{w}" stroke-linecap="round" fill="none"/>'
def bochechas(): return (f'<ellipse cx="99" cy="84" rx="6" ry="4" fill="{RED}" opacity=".55"/>'
                         f'<ellipse cx="141" cy="84" rx="6" ry="4" fill="{RED}" opacity=".55"/>')
def gota(x, y, s=1, cor=TEAL):
    return (f'<path transform="translate({x} {y}) scale({s})" d="M0 -11 C5 -3 8 1 8 5 A8 8 0 0 1 -8 5 C-8 1 -5 -3 0 -11 Z" fill="{cor}"/>')

def lampada(O):
    return (f'<path d="M238 90 a25 25 0 0 1 14 46 c-3 3 -4 6 -4 10 h-20 c0 -4 -1 -7 -4 -10 a25 25 0 0 1 14 -46 Z" fill="{Y}" {st(O)}/>'
            f'<path d="M232 128 l-4 -11 l10 5 l10 -5 l-4 11" fill="none" {st(O, 2.5)}/>'
            f'<path d="M229 146 h18 v10 a6 6 0 0 1 -6 6 h-6 a6 6 0 0 1 -6 -6 Z" fill="{C}" {st(O)}/><path d="M229 153 h18" {st(O, 2.5)}/>'
            + riscos('M238 78 v-11 M206 92 l-9 -7 M270 92 l7 -6', Y))

def calculadora(O):
    teclas = ''.join(f'<rect x="{217+15*i}" y="{139+14*j}" width="10" height="9" rx="2.5" fill="{Y if i == 2 and j == 2 else MID}"/>'
                     for i in range(3) for j in range(3))
    return (f'<g transform="rotate(8 237 148)"><rect x="209" y="104" width="56" height="82" rx="8" fill="{C}" {st(O)}/>'
            f'<rect x="217" y="112" width="40" height="18" rx="4" fill="{GD}"/><path d="M243 121 h8" stroke="{TEAL}" stroke-width="3.5" stroke-linecap="round"/>{teclas}</g>')

def prancheta(O):
    linhas = ''.join(f'<path d="M218 {y} l4 5 l8 -9" fill="none" stroke="{OK}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>'
                     f'<path d="M237 {y} h18" stroke="{MID}" stroke-width="3.5" stroke-linecap="round"/>' for y in (126, 144))
    return (f'<g transform="rotate(6 237 144)"><rect x="207" y="100" width="60" height="84" rx="7" fill="{Y}" {st(O)}/>'
            f'<rect x="213" y="109" width="48" height="69" rx="3" fill="#fff"/><rect x="226" y="93" width="22" height="14" rx="5" fill="{MID}" {st(O, 2.5)}/>'
            f'{linhas}<rect x="218" y="158" width="9" height="9" rx="2" fill="none" stroke="{MID}" stroke-width="2.5"/>'
            f'<path d="M237 163 h12" stroke="{MID}" stroke-width="3.5" stroke-linecap="round"/></g>')

def tigela(O):
    return (f'<path d="M246 144 L262 96" stroke="{YD}" stroke-width="7" stroke-linecap="round"/>'
            f'<ellipse cx="236" cy="146" rx="33" ry="9" fill="{YL}" {st(O)}/>'
            f'<path d="M216 143 q8 -14 18 -4 q8 -10 20 4 Z" fill="{YL}"/>'
            f'<path d="M203 146 C204 176 220 186 236 186 C252 186 268 176 269 146 C256 156 216 156 203 146 Z" fill="{RED}" {st(O)}/>'
            + riscos('M214 122 q-6 -8 0 -15 q6 -7 0 -15 M232 116 q-6 -8 0 -15 q6 -7 0 -15', MID, 3))

def moeda(x, y, r, O):
    k = r/22
    return (f'<circle cx="{x}" cy="{y}" r="{r}" fill="{Y}" {st(O)}/><circle cx="{x}" cy="{y}" r="{r*.74:.1f}" fill="none" stroke="{YD}" stroke-width="2"/>'
            f'<path transform="translate({x} {y}) scale({k:.2f})" d="M7 -6 C5 -10 -7 -11 -7 -4.500 C-7 2 7 -1.500 7 5 C7 11 -6 11 -7.500 6 M0 -13 V13" '
            f'fill="none" stroke="{GD}" stroke-width="3.2" stroke-linecap="round"/>')

def moedas(O):
    pilha = ''.join(f'<path d="M212 {y} v9 a24 7 0 0 0 48 0 v-9" fill="{Y}" {st(O, 2.5)}/><ellipse cx="236" cy="{y}" rx="24" ry="7" fill="{YL}" {st(O, 2.5)}/>'
                    for y in (166, 156, 146))
    return pilha + moeda(236, 104, 22, O) + riscos('M206 84 l-7 -7 M236 72 v-10 M266 84 l7 -7', Y)

def lupa_no_olho(O):
    return (f'<path d="M162 86 L196 132" stroke="{O}" stroke-width="12" stroke-linecap="round"/><path d="M162 86 L196 132" stroke="{Y}" stroke-width="6" stroke-linecap="round"/>'
            f'<circle cx="146" cy="64" r="25" fill="#fff" {st(O, 9)}/><circle cx="146" cy="64" r="25" fill="none" stroke="{Y}" stroke-width="4"/>'
            f'<circle cx="149" cy="66" r="12.500" fill="{INK}"/><circle cx="153" cy="61" r="4" fill="#fff"/>')

def ampulheta(O):
    return (f'<g transform="rotate(8 238 142)"><path d="M218 104 h40 c0 22 -14 28 -14 38 c0 10 14 16 14 38 h-40 c0 -22 14 -28 14 -38 c0 -10 -14 -16 -14 -38 Z" fill="#fff" {st(O)}/>'
            f'<path d="M223 119 h30 c-3 10 -10 15 -12 20 h-6 c-2 -5 -9 -10 -12 -20 Z" fill="{Y}"/><path d="M223 177 c2 -12 9 -13 15 -19 c6 6 13 7 15 19 Z" fill="{Y}"/>'
            f'<path d="M238 140 v18" stroke="{Y}" stroke-width="2.500"/><rect x="211" y="96" width="54" height="9" rx="4" fill="{YD}" {st(O, 2.5)}/>'
            f'<rect x="211" y="179" width="54" height="9" rx="4" fill="{YD}" {st(O, 2.5)}/></g>')

def selo_certo(O):
    return (f'<circle cx="240" cy="136" r="31" fill="{OK}" stroke="#fff" stroke-width="5"/><circle cx="240" cy="136" r="34" fill="none" {st(O, 2.5)}/>'
            f'<path d="M225 137 l11 12 l20 -24" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>')

def sino(O):
    return (f'<g transform="rotate(14 238 140)"><circle cx="238" cy="172" r="8" fill="{YD}" {st(O)}/><path d="M238 102 c18 0 23 14 23 30 c0 16 3 22 9 32 h-64 c6 -10 9 -16 9 -32 c0 -16 5 -30 23 -30 Z" fill="{Y}" {st(O)}/>'
            f'<circle cx="238" cy="99" r="5.500" fill="{YD}" {st(O, 2.5)}/><path d="M225 130 c0 -8 3 -14 9 -16" fill="none" stroke="{YL}" stroke-width="4" stroke-linecap="round"/></g>'
            + riscos('M206 106 q-9 10 -6 23 M273 116 q6 9 2 20', RED))

def trofeu(O):
    return (f'<path d="M216 104 h-9 c-3 18 4 28 15 30 M258 104 h9 c3 18 -4 28 -15 30" fill="none" stroke="{O}" stroke-width="9" stroke-linecap="round"/>'
            f'<path d="M216 104 h-9 c-3 18 4 28 15 30 M258 104 h9 c3 18 -4 28 -15 30" fill="none" stroke="{Y}" stroke-width="4" stroke-linecap="round"/>'
            f'<path d="M231 142 h12 l4 20 h-20 Z" fill="{YD}" {st(O)}/><path d="M213 96 h48 c1 28 -6 50 -24 50 c-18 0 -25 -22 -24 -50 Z" fill="{Y}" {st(O)}/>'
            f'<rect x="217" y="162" width="40" height="14" rx="4" fill="{MID}" {st(O)}/>' + estrela(237, 118, 10, '#fff')
            + riscos('M202 82 l-7 -7 M237 80 v-11 M272 82 l5 -6', Y))

def presente(O):
    return (f'<rect x="209" y="134" width="56" height="48" rx="5" fill="{RED}" {st(O)}/><rect x="204" y="120" width="66" height="17" rx="5" fill="{RED}" {st(O)}/>'
            f'<path d="M237 121 V182" stroke="{Y}" stroke-width="10"/>'
            f'<path d="M237 119 C222 121 210 112 215 103 C221 94 234 106 237 119 C240 106 253 94 259 103 C264 112 252 121 237 119 Z" fill="{Y}" {st(O)}/>'
            + riscos('M205 96 l-7 -6 M237 90 v-11 M269 96 l7 -6', Y))

def sacola(O):
    return (f'<path d="M224 116 v-10 a13 13 0 0 1 26 0 v10" fill="none" {st(O, 4)}/>'
            f'<path d="M209 114 h56 l5 70 h-66 Z" fill="{C}" {st(O)}/><path d="M207.500 134 h59" stroke="{Y}" stroke-width="7"/>' + coracao(237, 160, 1.35))

def grafico(O):
    return (f'<rect x="202" y="98" width="72" height="84" rx="8" fill="#fff" {st(O)}/>'
            f'<rect x="211" y="154" width="13" height="19" rx="3" fill="{TEAL}"/><rect x="231" y="142" width="13" height="31" rx="3" fill="{MID}"/><rect x="251" y="128" width="13" height="45" rx="3" fill="{Y}"/>'
            f'<path d="M212 138 L230 126 L242 128 L260 109 M249 108 h12 v12" fill="none" stroke="{OK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>')

def confete(O):
    cores = [Y, RED, TEAL, MID]
    pos = [(-24, 60, 20), (4, 22, -30), (-8, 108, 50), (34, 54, 70), (62, 8, 10), (178, 8, -20), (206, 50, 40), (236, 18, -50), (264, 64, 15), (246, 104, -35)]
    s = ''.join(f'<rect x="{x-4}" y="{y-8}" width="8" height="16" rx="2" transform="rotate({g} {x} {y})" fill="{cores[i % 4]}"/>' for i, (x, y, g) in enumerate(pos))
    return s + riscos('M20 84 q8 -8 14 0 q6 8 14 0', Y, 4) + riscos('M196 90 q8 -8 14 0 q6 8 14 0', RED, 4)

def zzz(O):
    cor = C if O == MID else MID
    z = lambda x, y, s: f'<path transform="translate({x} {y}) scale({s})" d="M0 0 H16 L0 18 H16" fill="none" stroke="{cor}" stroke-width="{5/s**.5:.1f}" stroke-linecap="round" stroke-linejoin="round"/>'
    return z(166, 48, .8) + z(188, 22, 1.15) + z(218, -4, 1.5)

# chave: (nome, olhos, bico, asa esquerda, asa direita, atrás da asinha, por cima de tudo, onde usar)
nada = lambda O: ''
REACOES = {
 'amor': ('Amei', 'coracao', 'sorriso', 'baixa', 'baixa', lambda O: coracao(174, 40, 1.3) + coracao(204, 14, 1.9) + coracao(64, 30, 1.5), nada,
          'Agradecer: avaliou o app, indicou uma amiga, mandou sugestão'),
 'uau': ('Uau!', 'uau', 'o', 'cima', 'cima', lambda O: riscos('M78 30 l-10 -9 M66 54 l-14 -3 M162 30 l10 -9 M174 54 l14 -3', Y), nada,
         'Número melhor que o esperado: lucro acima da meta, recorde de vendas'),
 'pisca': ('Piscadinha', 'pisca', 'sorriso', 'baixa', 'quadril', lambda O: estrela(176, 48, 9), nada,
           'Segredinho ou atalho: "sabia que dá pra…"'),
 'festa': ('Festa', 'feliz', 'sorriso', 'cima', 'cima', confete, lambda O: bochechas(),
           'Conquista grande: 1º preço, trilha completa, fim da Entrada'),
 'trofeu': ('Campeã', 'estrela', 'sorriso', 'quadril', 'segura', trofeu, nada,
            'Meta batida, etapa da trilha concluída, produto campeão do ranking'),
 'certo': ('Tudo certo', 'feliz', 'fechado', 'baixa', 'segura', selo_certo, nada,
           'Confirmação: salvo, preço atualizado, mês em dia'),
 'lucro': ('Dinheiro no bolso', 'estrela', 'sorriso', 'baixa', 'segura', moedas, nada,
           'Lucro do produto ou do mês no positivo'),
 'bora': ('Bora!', 'foco', 'sorriso', 'quadril', 'cima', lambda O: riscos('M214 104 l8 -9 M226 122 l12 -4 M196 98 l1 -12', Y), nada,
          'Começar uma tarefa: próxima parada da trilha, fechamento do mês'),
 'dica': ('Tive uma ideia', 'direita_cima', 'sorriso', 'baixa', 'segura', lampada, nada,
          'Dica da tela (dica.*), sugestão de preço'),
 'aponta': ('Olha aqui', 'direita', 'falando', 'baixa', 'aponta', lambda O: riscos('M240 164 h14 M238 150 l12 -7 M238 180 l12 6', Y), nada,
            'Apontar para o botão ou o campo ao lado dela'),
 'calcula': ('Fazendo a conta', 'direita_baixo', 'fechado', 'baixa', 'segura', calculadora, nada,
             'Ver a conta, custo da receita, Simulador'),
 'lista': ('Na lista', 'direita_baixo', 'falando', 'baixa', 'segura', prancheta, nada,
           'Lista de compras, ingredientes, passo a passo'),
 'cozinha': ('Mão na massa', 'direita_baixo', 'sorriso', 'baixa', 'segura', tigela, nada,
             'Receitas base, montar receita, rendimento'),
 'entrega': ('Saiu pra entrega', 'olha', 'sorriso', 'quadril', 'segura', sacola, nada,
             'Delivery, plataformas, combos, embalagens'),
 'grafico': ('De olho nos números', 'direita', 'falando', 'baixa', 'segura', grafico, nada,
             'Relatórios, ranking, comparativo de canais'),
 'lupa': ('Procurando', 'olha', 'fechado', 'baixa', 'cima', nada, lupa_no_olho,
          'Conferir preços, revisar a nota importada, item sem preço'),
 'espera': ('Só um minutinho', 'espera', 'fechado', 'baixa', 'segura', ampulheta, nada,
            'Espera mais longa: lendo a nota, IA montando a receita, gerando PDF'),
 'lembrete': ('Lembrete', 'direita', 'falando', 'baixa', 'segura', sino, nada,
              'Preço velho (30 dias), fechamento no dia 1º, notificações'),
 'presente': ('Novidade', 'feliz', 'sorriso', 'baixa', 'segura', presente, nada,
              'Função nova, boas-vindas'),
 'desconfia': ('Hum, sei não', 'desconfia', 'fechado', 'quadril', 'quadril', nada, nada,
               'Valor estranho: preço muito baixo ou muito alto, rendimento fora do comum'),
 'preocupa': ('Fiquei preocupada', 'preocupa', 'o', 'baixa', 'baixa', lambda O: gota(163, 44, 1.1), nada,
              'Lucro apertado, preço abaixo do certo (antes de virar prejuízo)'),
 'triste': ('Que pena', 'triste', 'fechado', 'baixa', 'baixa', nada, lambda O: gota(94, 82, .75),
            'Despedida: apagar produto ou conta, mês no vermelho'),
 'ops': ('Ops!', 'esquerda', 'falando', 'baixa', 'acena', lambda O: gota(163, 44, .95) + riscos('M174 34 l9 -7 M178 52 l12 0', MID, 3), lambda O: bochechas(),
         'Faltou preencher algo, desfazer'),
 'sono': ('Soninho', 'dorme', 'fechado', 'baixa', 'baixa', zzz, nada,
          'Nada para fazer agora, notificações pausadas, faz dias que não abre'),
}
VIRA = {'lucro', 'certo', 'sono', 'grafico', 'lista'}  # ficam erradas espelhadas

def reacao(k, dark=False, size=320):
    nome, o, b, ae, ad, atras, cima, _ = REACOES[k]
    O = MID if dark else GD
    borda = f' stroke="{MID}" stroke-width="4"' if dark else ''
    bic, wy = bico(b)
    inner = (c.shadow(dark) + c.feet() + f'<path d="{c.FRONT}" fill="{G}"{borda}/>' + c.HI
             + pintas([asa_poligono('e', ae), asa_poligono('d', ad)]) + atras(O) + asa('e', ae) + asa('d', ad)
             + c.crest() + olhos(o) + bic + c.wattle(y=wy) + cima(O))
    return c.svg(inner, size, vb='-40 -10 320 320', label=f'Precí: {nome}')

def limpa(s):
    return re.sub(r'<svg viewBox="([^"]+)" width="[^"]+" height="[^"]+" (role="img" aria-label="[^"]+") style="[^"]*">',
                  r'<svg xmlns="http://www.w3.org/2000/svg" viewBox="\1" \2>', s, count=1)

def quadro(chaves=None):
    def cel(svg, bg, fg, nome, chave):
        return (f'<div style="background:{bg};border-radius:14px;padding:16px 12px;display:flex;flex-direction:column;align-items:center;gap:4px">{svg}'
                f'<p style="margin:0;font:700 17px \'DM Sans\',sans-serif;color:{fg}">{nome}</p><p style="margin:0;font:500 14px \'DM Sans\',sans-serif;color:{fg};opacity:.7">{chave}</p></div>')
    out = ''
    for bg, dark, fg in (('#ffffff', False, INK), ('#000000', True, '#ffffff')):
        out += ('<div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:14px">'
                + ''.join(cel(reacao(k, dark, 200), bg, fg, v[0], k) for k, v in REACOES.items() if chaves is None or k in chaves) + '</div>')
    return f'<div id="g" style="display:flex;flex-direction:column;gap:32px">{out}</div>'

if __name__ == '__main__':
    if 'quadro' in sys.argv: sys.stdout.write(quadro())
    else:
        d = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cabaca-svg')
        for k in REACOES:
            for dark in (False, True):
                open(f'{d}/preci-frente-{k}{"-escuro" if dark else ""}.svg', 'w').write(limpa(reacao(k, dark)))
        print(len(REACOES), 'reações exportadas')
