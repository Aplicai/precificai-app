"""Mais 50 reações da Precí cabaça (23/12/2026). Mesmo sistema do reacoes.py.

  python3 reacoes_mais.py            exporta os SVGs para cabaca-svg/ (claro e escuro)
  python3 reacoes_mais.py quadro     escreve no stdout o quadro com as 50 (HTML)
"""
import math, os, sys
import reacoes as r
from reacoes import (G, LINE, Y, YD, C, INK, RED, TEAL, MID, GD, OK, MOUTH, YL, L, R, EY, MID as M,
                     branco, pupila, palpebra, arco, coracao, estrela, st, riscos, bochechas, gota, nada)
BR = '#a8612e'; BR2 = '#6b3a1c'; PAO = '#e0a45c'; PELE = '#f0c987'; VERDE = '#5fae5a'; VE = '#3d7f3b'; ROSA = '#f3a9a0'

def P(d, f, O, w=3): return f'<path d="{d}" fill="{f}" {st(O, w)}/>'
def Ret(x, y, w, h, rx, f, O=None, sw=3): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{f}"' + (f' {st(O, sw)}/>' if O else '/>')
def Cir(x, y, rr, f, O=None, sw=3): return f'<circle cx="{x}" cy="{y}" r="{rr}" fill="{f}"' + (f' {st(O, sw)}/>' if O else '/>')
def Eli(x, y, a, b, f, O=None, sw=3): return f'<ellipse cx="{x}" cy="{y}" rx="{a}" ry="{b}" fill="{f}"' + (f' {st(O, sw)}/>' if O else '/>')
def giro(g, s, x=238, y=145): return f'<g transform="rotate({g} {x} {y})">{s}</g>'
def vapor(x, y): return riscos(f'M{x} {y} q-6 -8 0 -15 q6 -7 0 -15 M{x+16} {y} q-6 -8 0 -15 q6 -7 0 -15', M, 3)

# ---------- olhos novos ----------
def _dois(f): return branco(L) + branco(R) + f(L) + f(R)
def _ri(x):
    s = 1 if x == L else -1
    return f'<path d="M{x-7*s} {EY-7} L{x+6*s} {EY} L{x-7*s} {EY+7}" fill="none" stroke="{INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'
def _espiral(x):
    pts = ' '.join(f'{"M" if i == 0 else "L"}{x + i*.27*math.cos(i*.42):.1f} {EY + i*.27*math.sin(i*.42):.1f}' for i in range(42))
    return f'<path d="{pts}" fill="none" stroke="{INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'
def _brilho(x):
    return Cir(x, EY+1, 11, INK) + Cir(x+4, EY-4, 4, '#fff') + Cir(x-4, EY+5, 2.4, '#fff') + Cir(x+4, EY+6, 1.5, '#fff')
r.OLHOS_EXTRA.update({
    'ri': lambda: _dois(_ri), 'espiral': lambda: _dois(_espiral), 'brilho': lambda: _dois(_brilho),
    'baixo': lambda: _dois(lambda x: pupila(x, -4, 6)),
    'cima': lambda: _dois(lambda x: pupila(x, -4, -5)),
    'susto': lambda: _dois(lambda x: Cir(x, EY, 3.6, INK)),
    'tedio': lambda: _dois(lambda x: pupila(x, -6, 5) + palpebra(x, -1)),
    'cansado': lambda: _dois(lambda x: pupila(x, 0, 6) + palpebra(x, -2, -8 if x == L else 8)),
    'bravo': lambda: _dois(lambda x: pupila(x, 3 if x == L else -3, 4) + palpebra(x, 3, 26 if x == L else -26)),
    'nada': lambda: branco(L) + branco(R),
})

# ---------- por cima do rosto ----------
def oculos_sol(O):
    lente = lambda x: P(f'M{x-15} 52 H{x+15} V60 C{x+15} 72 {x+9} 77 {x} 77 C{x-9} 77 {x-15} 72 {x-15} 60 Z', INK, M if O == M else INK, 2.5)
    return lente(104) + lente(136) + riscos('M118 55 h4', INK, 6) + riscos('M96 58 l7 8 M128 58 l7 8', '#fff', 3)
def oculos_grau(O):
    return ''.join(f'<circle cx="{x}" cy="{EY}" r="17" fill="none" stroke="{YD}" stroke-width="4"/>' for x in (105, 135))
def lingua(O): return P('M114.500 94 h11 v9 a5.500 5.500 0 0 1 -11 0 Z', RED, MOUTH, 1.5)
def lagrimas_riso(O): return gota(86, 72, .6) + gota(154, 72, .6)
def fumaca(O):
    n = lambda x, y, s: f'<g transform="translate({x} {y}) scale({s} 1)">' + ''.join(Cir(a, b, c, C if O == M else M) for a, b, c in ((0, 0, 6), (10, -5, 8), (21, -1, 6))) + '</g>'
    return n(158, 46, 1) + n(82, 46, -1)
def sopro(O):
    f = C if O == M else M
    return Cir(158, 100, 3.5, f) + Cir(172, 95, 6, f) + Cir(182, 90, 8, f) + Cir(193, 94, 6.5, f) + Cir(183, 98, 6.5, f)
def notas_tontura(O): return estrela(76, 40, 7) + estrela(166, 34, 8) + estrela(178, 58, 6)
def tremor(O): return riscos('M80 52 q-6 6 0 12 q6 6 0 12 M160 52 q6 6 0 12 q-6 6 0 12 M22 200 q-6 8 0 16 M218 200 q6 8 0 16', M, 3.5)
def reticencias(O): return ''.join(Cir(170 + 15*i, 40, 4.5, C if O == M else M) for i in range(3))

# ---------- comidas ----------
def bolo(O):
    return (Eli(238, 184, 37, 5, C, O) + P('M208 146 h60 v34 h-60 Z', PAO, O) + riscos('M210 163 h56', C, 5)
            + P('M206 146 c0 -10 6 -14 12 -14 h40 c6 0 12 4 12 14 c0 9 -9 9 -10 1 c-1 13 -13 13 -13 1 c-1 9 -12 9 -13 0 c-1 13 -13 12 -14 -1 c-1 8 -14 9 -14 -1 Z', ROSA, O)
            + Ret(234.5, 110, 7, 22, 2, TEAL, O, 2.5) + P('M238 90 c6 7 7 14 0 16 c-7 -2 -6 -9 0 -16 Z', Y, YD, 2))
def cupcake(O):
    return (P('M214 148 h48 l-7 36 h-34 Z', RED, O) + riscos('M227 152 l3 28 M238 152 v28 M249 152 l-3 28', ROSA, 3)
            + P('M212 148 c-9 -10 0 -20 9 -19 c-1 -11 9 -15 13 -13 c2 -9 10 -8 12 0 c8 -1 11 7 9 13 c9 0 17 9 9 19 Z', YL, O)
            + Cir(240, 104, 6.5, RED, O, 2.5))
def pao(O):
    return giro(-24, P('M206 146 c0 -16 14 -20 32 -20 c18 0 33 4 33 20 c0 15 -15 19 -33 19 c-18 0 -32 -4 -32 -19 Z', PAO, O)
                + riscos('M222 136 q6 6 4 16 M237 133 q6 7 4 19 M252 135 q6 6 4 16', BR, 4)) + vapor(226, 112)
def pizza(O):
    return giro(10, P('M208 112 q31 -16 60 2 l-34 70 Z', Y, O) + P('M205 114 q33 -20 66 2 l-4 9 q-29 -17 -58 -2 Z', PAO, O)
                + ''.join(Cir(x, y, 6, RED, None) for x, y in ((228, 134), (247, 138), (236, 156))) + riscos('M240 128 l5 -2 M222 142 l1 4', VE, 4))
def coxinha(O):
    return (P('M238 92 c6 0 5 7 6 13 c2 15 28 23 28 51 c0 20 -14 29 -34 29 c-20 0 -34 -9 -34 -29 c0 -28 26 -36 28 -51 c1 -6 0 -13 6 -13 Z', PAO, O)
            + ''.join(Cir(x, y, 1.9, BR) for x, y in ((228, 140), (240, 128), (250, 146), (222, 160), (236, 152), (258, 164), (244, 170), (228, 174)))
            + riscos('M218 154 q3 -12 11 -20', YL, 4))
def marmita(O):
    return (Ret(205, 146, 66, 38, 9, RED, O) + Ret(205, 140, 66, 11, 5, C, O)
            + P('M211 140 q5 -14 17 -8 q8 -10 16 0 q12 -5 21 8 Z', '#fff', O) + Cir(226, 135, 3.5, BR2) + Cir(235, 131, 3.5, BR2) + riscos('M248 134 q6 -5 11 1', VERDE, 5)
            + Ret(231, 153, 14, 9, 3, Y, O, 2.5)) + vapor(228, 118)
def cafe(O):
    return (Eli(236, 184, 34, 5, C, O) + '<path d="M259 146 h6 a10 10 0 0 1 0 21 h-9" fill="none" ' + st(O, 5) + '/>'
            + P('M211 140 h50 v22 c0 12 -8 19 -18 19 h-14 c-10 0 -18 -7 -18 -19 Z', '#fff', O) + Eli(236, 141, 25, 6, BR2, O) + coracao(236, 163, .85)) + vapor(228, 126)
def suco(O):
    return (riscos('M243 118 L252 90 l12 -3', RED, 6) + P('M214 116 h48 l-6 66 a4 4 0 0 1 -4 4 h-28 a4 4 0 0 1 -4 -4 Z', '#fff', O)
            + '<path d="M216.500 130 h43 l-4.600 50 h-33.800 Z" fill="#f2a33c"/>' + Cir(218, 114, 12, Y, O) + riscos('M218 106 v16 M210 114 h16', YL, 3)
            + Ret(228, 142, 10, 10, 2, YL) + Ret(240, 156, 10, 10, 2, YL))

# ---------- cozinha e estoque ----------
def balanca(O):
    return (P('M214 134 h48 l8 50 h-64 Z', MID, O) + Cir(238, 160, 15, '#fff', O) + riscos('M238 160 l7 -8', RED, 3.5) + Cir(238, 160, 2.5, INK)
            + P('M204 122 h68 c-2 9 -12 12 -20 12 h-28 c-8 0 -18 -3 -20 -12 Z', C, O) + P('M218 122 q2 -20 20 -20 q18 0 20 20 Z', YL, O))
def timer(O):
    return (Ret(232, 96, 12, 11, 3, YD, O) + riscos('M262 114 l6 -6', O, 6) + Cir(238, 146, 38, RED, O) + Cir(238, 146, 28, '#fff', O, 2.5)
            + '<path d="M238 146 V120 A26 26 0 0 1 260.500 159 Z" fill="' + Y + '"/>' + riscos('M238 146 V126 M238 146 l12 7', INK, 4) + Cir(238, 146, 3.5, INK))
def feira(O):
    return (riscos('M256 128 L266 92 M266 92 l-7 6 M264 98 l8 4', VE, 7) + P('M218 130 c-10 -14 -6 -28 6 -30 c4 -8 16 -6 17 3 c11 3 11 18 3 27 Z', VERDE, O)
            + Cir(250, 124, 11, RED, O) + P('M208 126 h58 l4 58 h-66 Z', PAO, O) + riscos('M216 126 l4 6 l5 -6 M249 126 l5 6 l4 -6', BR, 3) + coracao(237, 158, 1.1, C))
def caixa(O):
    return (P('M205 126 h66 v58 h-66 Z', PAO, O) + P('M205 126 l10 -18 h46 l10 18 Z', PELE, O) + Ret(230, 108, 16, 34, 1, YL, O, 2.5) + riscos('M214 172 h14 M214 164 h8', BR, 3.5))

# ---------- negocio ----------
def megafone(O):
    return (giro(-14, P('M226 158 l5 22 h11 l-5 -24 Z', YD, O) + Ret(207, 128, 20, 30, 6, RED, O) + P('M224 128 L258 108 V178 L224 158 Z', C, O) + Eli(258, 143, 7, 35, Y, O))
            + riscos('M262 98 l8 -8 M268 128 l8 -3', Y))
def nota(O):
    return giro(6, P('M212 94 h52 v88 l-6.500 -6 l-6.500 6 l-6.500 -6 l-6.500 6 l-6.500 -6 l-6.500 6 l-6.500 -6 l-6.500 6 Z', '#fff', O)
                + riscos('M220 106 h22 M220 118 h14 M220 130 h18 M220 142 h12', M, 3.5) + riscos('M250 118 h7 M250 130 h7 M250 142 h7', RED, 3.5) + riscos('M220 157 h36', INK, 5))
def celular(O):
    return giro(8, Ret(214, 94, 48, 92, 9, GD, O) + Ret(219, 103, 38, 70, 3, '#fff') + Ret(224, 108, 28, 15, 4, TEAL) + Ret(224, 128, 12, 17, 3, Y) + Ret(240, 128, 12, 17, 3, ROSA)
                + Ret(224, 151, 28, 7, 3, M) + Ret(224, 162, 18, 5, 2, C) + Cir(238, 179.5, 3, C))
def cofrinho(O):
    return (r.moeda(240, 100, 14, O) + P('M214 170 v14 h11 v-10 M248 174 v10 h11 v-14', ROSA, O) + '<path d="M206 142 q-8 -2 -6 -10" fill="none" ' + st(O) + '/>'
            + P('M206 150 c0 -18 16 -26 34 -26 c6 0 10 1 14 3 l9 -7 l1 14 c4 4 6 7 7 11 h5 v14 h-7 c-5 12 -17 18 -32 18 c-18 0 -31 -9 -31 -27 Z', ROSA, O)
            + Cir(256, 144, 3, INK) + riscos('M232 131 h16', BR2, 4.5))
def maquininha(O):
    t = ''.join(Ret(222 + 12*i, 142 + 11*j, 8, 7, 2, (OK if i == 2 and j == 2 else C)) for i in range(3) for j in range(3))
    return giro(8, Ret(226, 84, 24, 24, 2, '#fff', O, 2.5) + riscos('M232 91 h12 M232 97 h8', M, 2.5) + Ret(213, 104, 50, 80, 9, MID, O) + Ret(220, 112, 36, 23, 4, YL)
                + riscos('M230 124 l5 5 l10 -11', OK, 4) + t)
def calendario(O):
    d = ''.join(Ret(215 + 13*i, 138 + 14*j, 8, 8, 2, RED if (i, j) == (2, 1) else TEAL) for i in range(4) for j in range(3))
    return Ret(206, 104, 64, 80, 7, '#fff', O) + P('M206 128 v-17 a7 7 0 0 1 7 -7 h50 a7 7 0 0 1 7 7 v17 Z', RED, O) + d + Cir(245, 156, 9.5, 'none', RED, 2.5) + riscos('M221 97 v14 M255 97 v14', O, 6)
def caderno(O):
    return (giro(-6, Ret(207, 104, 54, 80, 6, TEAL, O) + Ret(217, 112, 38, 64, 2, '#fff') + riscos('M224 124 h24 M224 136 h24 M224 148 h14', M, 3)
                 + riscos('M203 118 h9 M203 134 h9 M203 150 h9 M203 166 h9', O, 3.5))
            + P('M242 160 L264 106 l11 4 L253 165 l-10 8 Z', Y, O) + P('M242 160 l11 5 l-10 8 Z', PELE, O, 2.5) + P('M264 106 l3 -7 l10 4 l-2 7 Z', ROSA, O, 2.5))
def cadeado(O):
    return ('<path d="M220 138 v-14 a18 18 0 0 1 36 0 v14" fill="none" ' + st(O, 13) + f'/><path d="M220 138 v-14 a18 18 0 0 1 36 0 v14" fill="none" stroke="{C}" stroke-width="7"/>'
            + Ret(208, 134, 60, 50, 9, Y, O) + Cir(238, 154, 6.5, GD) + riscos('M238 156 v12', GD, 5.5))
def engrenagem(O):
    d = ''.join(f'<rect x="230" y="104" width="16" height="16" rx="3" transform="rotate({45*i} 238 145)" fill="{MID}" {st(O)}/>' for i in range(8))
    return d + Cir(238, 145, 29, MID, O) + ''.join(f'<rect x="232.500" y="110" width="11" height="14" rx="2" transform="rotate({45*i} 238 145)" fill="{MID}"/>' for i in range(8)) + Cir(238, 145, 12, C, O)
def nuvem(O):
    return (P('M216 172 c-19 0 -21 -25 -4 -28 c0 -19 24 -25 32 -10 c14 -7 26 5 22 17 c12 4 9 21 -4 21 Z', '#fff', O)
            + riscos('M229 163 v-15 M223 153 l6 -6 l6 6', OK, 4.5) + riscos('M247 147 v15 M241 157 l6 6 l6 -6', M, 4.5))
def bandeira(O):
    q = ''.join(f'<rect x="{218 + 13*i}" y="{98 + 12*j}" width="13" height="12" fill="{GD if (i + j) % 2 == 0 else "#fff"}"/>' for i in range(4) for j in range(3))
    return riscos('M215 96 V186', O, 9) + riscos('M215 96 V186', YD, 4) + q + f'<rect x="218" y="98" width="52" height="36" fill="none" {st(O)}/>'
def alvo(O):
    return (riscos('M222 172 l-7 14 M250 172 l7 14', O, 6) + Cir(236, 144, 33, RED, O) + Cir(236, 144, 22, '#fff') + Cir(236, 144, 11, RED)
            + riscos('M236 144 L262 112', GD, 5) + P('M260 114 l2 -13 l10 -9 l1 11 l5 5 l-9 5 Z', Y, O, 2.5))
def foguete(O):
    return giro(18, P('M226 164 c0 16 6 20 12 28 c6 -8 12 -12 12 -28 Z', Y, YD, 2) + P('M220 136 l-13 20 v13 l15 -8 Z', RED, O) + P('M256 136 l13 20 v13 l-15 -8 Z', RED, O)
                + P('M238 88 c15 13 20 30 20 46 c0 12 -2 22 -6 31 h-28 c-4 -9 -6 -19 -6 -31 c0 -16 5 -33 20 -46 Z', '#fff', O)
                + P('M238 88 c7 6 11 12 14 19 h-28 c3 -7 7 -13 14 -19 Z', RED, O) + Cir(238, 130, 9, TEAL, O))
def estrelona(O):
    return estrela(238, 140, 37, Y).replace(f'stroke="{Y}" stroke-width="2"', f'stroke="{O}" stroke-width="4"') + riscos('M226 134 l8 -14', YL, 5) + riscos('M204 100 l-6 -7 M238 91 v-9 M271 100 l5 -7', Y)
def medalha(O):
    return (P('M216 92 h17 l12 36 h-15 Z', RED, O) + P('M260 92 h-17 l-12 36 h15 Z', MID, O) + Cir(238, 152, 28, Y, O) + f'<circle cx="238" cy="152" r="20" fill="none" stroke="{YD}" stroke-width="2.5"/>' + estrela(238, 152, 12, '#fff'))
def balao(O):
    b = lambda x, y, f: f'<path d="M{x} {y+24} Q{x+2} {y+52} 224 184" fill="none" {st(O, 2.5)}/>' + P(f'M{x} {y+20} l-4 7 h8 Z', f, O, 2.5) + Eli(x, y, 16, 20, f, O) + riscos(f'M{x-6} {y-8} q2 -5 6 -6', '#fff', 3)
    return b(256, 104, TEAL) + b(210, 100, Y) + b(234, 80, RED)
def planta(O):
    return (riscos('M238 152 V112', VE, 6) + P('M238 134 c-24 2 -30 -12 -30 -23 c18 -1 29 6 30 23 Z', VERDE, O) + P('M238 122 c0 -22 12 -30 31 -30 c1 19 -9 31 -31 30 Z', VERDE, O)
            + P('M213 156 h50 l-6 28 h-38 Z', RED, O) + Ret(208, 148, 60, 11, 4, RED, O))
def fogo(O):
    return (P('M240 88 c2 18 30 28 30 60 c0 24 -14 38 -32 38 c-18 0 -32 -13 -32 -34 c0 -16 8 -22 12 -34 c5 4 8 8 9 14 c9 -10 14 -26 13 -44 Z', RED, O)
            + '<path d="M239 128 c2 12 16 17 16 34 c0 13 -7 20 -17 20 c-10 0 -17 -7 -17 -18 c0 -10 5 -13 8 -20 c3 2 5 5 6 8 c4 -6 5 -15 4 -24 Z" fill="' + Y + '"/>')
def atencao(O):
    return P('M238 98 c4 0 6 2 8 5 l28 70 c2 6 -1 11 -7 11 h-58 c-6 0 -9 -5 -7 -11 l28 -70 c2 -3 4 -5 8 -5 Z', Y, O, 4) + riscos('M238 126 v26', GD, 9) + Cir(238, 169, 5.2, GD)
def xis(O):
    return Cir(240, 136, 31, '#c74040', '#fff', 5) + f'<circle cx="240" cy="136" r="34" fill="none" {st(O, 2.5)}/>' + riscos('M228 124 l24 24 M252 124 l-24 24', '#fff', 8)

# ---------- datas ----------
def pinheiro(O):
    return (Ret(231, 168, 14, 17, 2, BR, O) + P('M238 132 l31 38 h-62 Z', VE, O) + P('M238 116 l26 32 h-52 Z', VERDE, O) + P('M238 100 l20 26 h-40 Z', VERDE, O)
            + ''.join(Cir(x, y, 4, f) for x, y, f in ((228, 140, RED), (246, 137, Y), (222, 162, Y), (240, 158, RED), (256, 162, TEAL))) + estrela(238, 95, 10))
def ovo_pascoa(O):
    return (P('M238 102 c20 0 31 27 31 47 c0 22 -13 35 -31 35 c-18 0 -31 -13 -31 -35 c0 -20 11 -47 31 -47 Z', ROSA, O) + riscos('M211 136 l9 -8 l9 8 l9 -8 l9 8 l9 -8 l9 8', '#fff', 4.5)
            + f'<path d="M207 150 h62" stroke="{Y}" stroke-width="7"/>' + ''.join(Cir(x, 167, 3.8, RED) for x in (222, 238, 254))
            + P('M238 103 c-14 1 -23 -6 -18 -14 c6 -7 15 3 18 14 c3 -11 12 -21 18 -14 c5 8 -4 15 -18 14 Z', TEAL, O))
def bandeirinhas(O):
    f = lambda x, y, c, g: f'<path transform="translate({x} {y}) rotate({g})" d="M-9 0 h18 v24 l-9 -8 l-9 8 Z" fill="{c}" {st(O, 2.5)}/>'
    return (riscos('M-32 60 Q6 104 60 104', O, 3) + f(-15, 77, RED, 32) + f(8, 92, Y, 20) + f(33, 101, TEAL, 8)
            + riscos('M180 104 Q236 104 274 60', O, 3) + f(207, 102, Y, -8) + f(232, 93, RED, -20) + f(256, 77, TEAL, -34))

# ---------- a lista ----------
E, H, A, S_, B_ = 'baixa', 'quadril', 'acena', 'segura', 'cima'
NOVAS = {
 # emoções
 'rindo': ('Rindo muito', 'ri', 'sorriso', H, H, nada, lagrimas_riso, 'Momento leve: brincadeira, curiosidade do mês'),
 'timida': ('Sem jeito', 'baixo', 'fechado', E, E, nada, lambda O: bochechas(), 'Quando recebe elogio, pedido de avaliação do app'),
 'brava': ('Que absurdo!', 'bravo', 'aberto', H, H, nada, fumaca, 'Brava com o preço, nunca com a pessoa: ingrediente que subiu demais'),
 'tonta': ('Tonta de conta', 'espiral', 'o', E, E, notas_tontura, nada, 'Conta complicada que o app resolve: "deixa que eu faço"'),
 'cansada': ('Ufa, que dia', 'cansado', 'falando', E, E, lambda O: gota(163, 48, 1), nada, 'Fim do dia, muita coisa cadastrada de uma vez'),
 'aliviada': ('Que alívio', 'dorme', 'sorriso', E, E, sopro, nada, 'Saiu do prejuízo, preço corrigido'),
 'emocionada': ('Emocionada', 'brilho', 'sorriso', E, E, lambda O: gota(163, 72, .75) + gota(77, 72, .75), nada, 'Marco importante: 1 ano de app, primeiro mês no lucro'),
 'curiosa': ('Curiosa', 'cima', 'o', E, H, reticencias, nada, 'Fazer uma pergunta, pedir uma informação'),
 'estilosa': ('Toda estilosa', 'nada', 'sorriso', H, H, lambda O: estrela(170, 40, 8) + estrela(70, 52, 6), oculos_sol, 'Tudo no azul, cardápio inteiro com preço certo'),
 'estudiosa': ('Estudiosa', 'olha', 'falando', E, H, nada, oculos_grau, 'Explicar de onde vem o preço, Como funciona'),
 'sapeca': ('Sapeca', 'pisca', 'falando', H, E, nada, lingua, 'Dica esperta, novidade divertida'),
 'beijo': ('Beijinho', 'pisca', 'o', E, A, lambda O: coracao(160, 92, .8) + coracao(184, 70, 1.15) + coracao(214, 44, 1.6), nada, 'Despedida carinhosa, fim da conversa com o suporte'),
 'assustada': ('Que susto!', 'susto', 'o', E, E, tremor, nada, 'Aumento repentino de custo, valor muito fora'),
 'entediada': ('Cadê você?', 'tedio', 'fechado', H, E, nada, nada, 'Saudade: faz tempo que a pessoa não aparece'),
 'obrigada': ('De coração', 'feliz', 'sorriso', E, S_, lambda O: P('M238 178 C192 148 204 104 226 108 C233 109 237 114 238 120 C239 114 243 109 250 108 C272 104 284 148 238 178 Z', RED, O) + riscos('M218 130 q0 -9 7 -11', ROSA, 5), nada, 'Obrigada por assinar, por responder a pesquisa'),
 # comidas
 'bolo': ('Bolo de festa', 'feliz', 'sorriso', E, S_, bolo, nada, 'Bolos e confeitaria, aniversário da conta'),
 'cupcake': ('Docinho', 'olha', 'sorriso', E, S_, cupcake, nada, 'Doces, produto de confeitaria'),
 'pao': ('Pão quentinho', 'feliz', 'fechado', E, S_, pao, nada, 'Padaria, receita de pão'),
 'pizza': ('Fatia de pizza', 'direita', 'sorriso', E, S_, pizza, nada, 'Pizzaria, produto vendido por fatia'),
 'coxinha': ('Coxinha', 'brilho', 'sorriso', E, S_, coxinha, nada, 'Salgados, lanchonete, festa'),
 'marmita': ('Marmita', 'olha', 'sorriso', E, S_, marmita, nada, 'Marmitas, almoço, porções'),
 'cafe': ('Cafezinho', 'dorme', 'fechado', E, S_, cafe, nada, 'Bom dia, pausa, cafeteria'),
 'suco': ('Suco gelado', 'pisca', 'sorriso', E, S_, suco, nada, 'Bebidas, verão'),
 # cozinha e estoque
 'balanca': ('Na balança', 'direita_baixo', 'fechado', E, S_, balanca, nada, 'Pesar, quantidade e unidade do ingrediente'),
 'timer': ('No tempo certo', 'direita', 'falando', E, S_, timer, nada, 'Tempo de preparo, tarefa rápida'),
 'feira': ('Voltei da feira', 'olha', 'sorriso', H, S_, feira, nada, 'Compras feitas, entrada de estoque, fornecedores'),
 'caixa': ('Embalando', 'direita_baixo', 'fechado', E, S_, caixa, nada, 'Embalagens, estoque'),
 # negócio
 'anuncia': ('Atenção, freguesia!', 'foco', 'aberto', H, S_, megafone, nada, 'Divulgar, promoção, aviso para todos'),
 'nota': ('Li a nota', 'direita_baixo', 'falando', E, S_, nota, nada, 'Importar nota, conferir compras'),
 'celular': ('No celular', 'direita_baixo', 'sorriso', E, S_, celular, nada, 'Instalar o app, pedidos, compartilhar'),
 'cofrinho': ('Guardando', 'feliz', 'fechado', E, S_, cofrinho, nada, 'Economia, reserva, custo que baixou'),
 'maquininha': ('Vendi!', 'olha', 'sorriso', E, S_, maquininha, nada, 'Registrar venda, taxa do cartão e do Pix'),
 'calendario': ('Dia marcado', 'direita', 'falando', E, S_, calendario, nada, 'Fechamento do mês, contas do mês'),
 'anota': ('Anotando', 'direita_baixo', 'fechado', E, S_, caderno, nada, 'Observações, passo da receita, sugestão recebida'),
 'seguro': ('Bem guardado', 'feliz', 'fechado', E, S_, cadeado, nada, 'Privacidade, conta e segurança, dados salvos'),
 'ajusta': ('Ajustando', 'direita', 'fechado', E, S_, engrenagem, nada, 'Configurações, Financeiro'),
 'nuvem': ('Tudo na nuvem', 'direita_cima', 'fechado', E, S_, nuvem, nada, 'Dados sincronizados, entrar em outro aparelho'),
 'chegada': ('Chegamos!', 'feliz', 'sorriso', B_, S_, bandeira, nada, 'Último passo da trilha, cadastro completo'),
 'meta': ('Na mosca', 'foco', 'sorriso', E, S_, alvo, nada, 'Definir a meta de lucro, preço no ponto'),
 'decola': ('Decolando', 'uau', 'sorriso', B_, S_, foguete, nada, 'Vendas subindo, começar o plano, versão nova'),
 'favorita': ('A favorita', 'brilho', 'sorriso', E, S_, estrelona, nada, 'Produto favorito, pedir nota na loja de apps'),
 'medalha': ('Orgulho', 'feliz', 'sorriso', H, S_, medalha, nada, 'Conquista individual, posição no ranking'),
 'cresce': ('Crescendo', 'direita', 'sorriso', E, S_, planta, nada, 'Melhora aos poucos: lucro maior que o do mês passado'),
 'fogo': ('Pegando fogo', 'foco', 'sorriso', H, S_, fogo, nada, 'Dias seguidos de uso, produto que mais sai'),
 'atencao': ('Atenção', 'olha', 'falando', E, S_, atencao, nada, 'Conferir antes de continuar, sem ser prejuízo'),
 'nao': ('Assim não', 'desconfia', 'fechado', H, S_, xis, nada, 'O que não fazer, preço copiado do concorrente'),
 # datas
 'balao': ('Parabéns!', 'feliz', 'sorriso', B_, S_, balao, nada, 'Aniversário da pessoa ou da conta'),
 'natal': ('Natal', 'brilho', 'sorriso', E, S_, pinheiro, nada, 'Dezembro: panetone, ceia, encomendas'),
 'pascoa': ('Páscoa', 'pisca', 'sorriso', E, S_, ovo_pascoa, nada, 'Ovos de Páscoa, encomendas'),
 'junina': ('Festa junina', 'feliz', 'sorriso', H, H, bandeirinhas, nada, 'Junho e julho: comidas de festa junina'),
}
GRUPOS = [
 ('Emoções', ['rindo', 'timida', 'brava', 'tonta', 'cansada', 'aliviada', 'emocionada', 'curiosa', 'estilosa', 'estudiosa', 'sapeca', 'beijo', 'assustada', 'entediada', 'obrigada']),
 ('Comidas de quem vende', ['bolo', 'cupcake', 'pao', 'pizza', 'coxinha', 'marmita', 'cafe', 'suco']),
 ('Cozinha e estoque', ['balanca', 'timer', 'feira', 'caixa']),
 ('Negócio', ['anuncia', 'nota', 'celular', 'cofrinho', 'maquininha', 'calendario', 'anota', 'seguro', 'ajusta', 'nuvem', 'chegada', 'meta', 'decola', 'favorita', 'medalha', 'cresce', 'fogo', 'atencao', 'nao']),
 ('Datas', ['balao', 'natal', 'pascoa', 'junina']),
]
VIRA = {'maquininha', 'cofrinho'}  # têm sinal que fica ao contrário se espelhar
assert len(NOVAS) == 50 and sorted(NOVAS) == sorted(sum((k for _, k in GRUPOS), [])) and not set(NOVAS) & set(r.REACOES), len(NOVAS)
r.REACOES.update(NOVAS)

if __name__ == '__main__':
    if 'quadro' in sys.argv: sys.stdout.write(r.quadro(list(NOVAS)))
    else:
        d = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cabaca-svg')
        for k in NOVAS:
            for dark in (False, True):
                open(f'{d}/preci-frente-{k}{"-escuro" if dark else ""}.svg', 'w').write(r.limpa(r.reacao(k, dark)))
        print(len(NOVAS), 'reações exportadas')
