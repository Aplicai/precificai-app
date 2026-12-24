"""Contorno branco fino no logo e nos ícones de e-mail: some no fundo claro e os mantém legíveis no modo escuro.

    python3 scripts/email-halo.py <pasta assets/email> <pasta de saída>
"""
import glob
import os
import sys
from PIL import Image, ImageFilter

origem, saida = sys.argv[1], sys.argv[2]
os.makedirs(os.path.join(saida, 'icones'), exist_ok=True)


def halo(src, dst, raio, borda):
    im = Image.open(src).convert('RGBA')
    tela = Image.new('RGBA', (im.width + 2 * borda, im.height + 2 * borda), (255, 255, 255, 0))
    tela.paste(im, (borda, borda))
    alfa = tela.split()[3].filter(ImageFilter.MaxFilter(2 * raio + 1)).filter(ImageFilter.GaussianBlur(0.8))
    out = Image.new('RGBA', tela.size, (255, 255, 255, 0))
    out.putalpha(alfa)
    out.alpha_composite(tela)
    out.save(dst, optimize=True)


halo(os.path.join(origem, 'logo-email-verde.png'), os.path.join(saida, 'logo-email-halo.png'), 2, 4)
for f in glob.glob(os.path.join(origem, 'icones', '*.png')):
    nome = os.path.basename(f)
    if nome != 'check-branco.png':  # já fica sobre círculo verde
        halo(f, os.path.join(saida, 'icones', nome), 2, 0)
