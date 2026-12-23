"""Reação 'chorando' da Precí (super triste), 23/12/2026. Mesmo sistema do reacoes.py.

Uso no app: despedida pesada, como excluir a conta. Para apagar um produto, use 'triste'.

  python3 reacoes_chorando.py          exporta preci-frente-chorando(.svg|-escuro.svg) em cabaca-svg/
  python3 reacoes_chorando.py quadro   escreve no stdout o quadro (HTML) com triste e chorando
"""
import os, sys
import reacoes_mais  # noqa: F401  (registra os olhos extras)
import reacoes as r
from reacoes import INK, TEAL, L, R, EY, branco, gota, riscos, nada


def _olho_fechado_triste(x):
    # olho bem fechado (curva para baixo) com a sobrancelha alta no meio (cara de choro)
    s = 1 if x == L else -1
    return (f'<path d="M{x-8} {EY+1} Q{x} {EY+8} {x+8} {EY+1}" stroke="{INK}" stroke-width="4" fill="none" stroke-linecap="round"/>'
            f'<path d="M{x-9*s} {EY-13} L{x+7*s} {EY-19}" stroke="{INK}" stroke-width="3.5" stroke-linecap="round"/>')


r.OLHOS_EXTRA['chorando'] = lambda: branco(L) + branco(R) + _olho_fechado_triste(L) + _olho_fechado_triste(R)


def lagrimas(O):
    # duas cachoeirinhas de lágrima descendo do canto de cada olho + gotas voando
    rio = lambda x, d: (f'<path d="M{x} {EY+8} C{x+3*d} {EY+26} {x-5*d} {EY+40} {x+2*d} {EY+64}" stroke="{TEAL}" '
                        f'stroke-width="7" fill="none" stroke-linecap="round" opacity=".9"/>')
    return (rio(L - 8, -1) + rio(R + 8, 1)
            + gota(L - 26, EY + 6, .8) + gota(R + 26, EY + 6, .8) + gota(L - 18, EY + 80, .7) + gota(R + 18, EY + 80, .7))


r.REACOES['chorando'] = ('Chorando', 'chorando', 'aberto', 'baixa', 'baixa', nada, lagrimas,
                         'Despedida pesada: excluir a conta')

if __name__ == '__main__':
    if 'quadro' in sys.argv:
        sys.stdout.write(r.quadro(['triste', 'chorando']))
    else:
        d = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cabaca-svg')
        for dark in (False, True):
            open(f'{d}/preci-frente-chorando{"-escuro" if dark else ""}.svg', 'w').write(r.limpa(r.reacao('chorando', dark)))
        print('chorando exportada')
