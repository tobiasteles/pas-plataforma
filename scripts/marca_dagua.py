# -*- coding: utf-8 -*-
"""Gera public/marca-dagua.png (texto diagonal translúcido) usada no cabeçalho do Word.
Se o nome do site mudar:  python scripts/marca_dagua.py "Novo Nome"   (precisa do Pillow: pip install pillow)"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

TEXTO = sys.argv[1] if len(sys.argv) > 1 else "Triênio"
SAIDA = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parents[1] / "public" / "marca-dagua.png"
FONTES = ["arialbd.ttf", "C:/Windows/Fonts/arialbd.ttf", "DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
          "LiberationSans-Bold.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"]


def fonte(tam):
    for f in FONTES:
        try:
            return ImageFont.truetype(f, tam)
        except OSError:
            continue
    return ImageFont.load_default()


L = 1000
tam = 240
f = fonte(tam)
while ImageDraw.Draw(Image.new("L", (1, 1))).textlength(TEXTO, font=f) > L * 0.92 and tam > 40:  # cabe na largura
    tam -= 10
    f = fonte(tam)
camada = Image.new("RGBA", (L, L), (0, 0, 0, 0))
d = ImageDraw.Draw(camada)
w = d.textlength(TEXTO, font=f)
d.text(((L - w) / 2, L / 2 - tam * 0.6), TEXTO, font=f, fill=(90, 90, 90, 46))
camada = camada.rotate(35, resample=Image.BICUBIC)  # sobe para a direita, como no PDF
SAIDA.parent.mkdir(parents=True, exist_ok=True)
camada.save(SAIDA, optimize=True)
print("gerado:", SAIDA)
