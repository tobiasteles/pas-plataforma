# -*- coding: utf-8 -*-
"""Gera as imagens das páginas de uma prova, para o editor manual de recorte do site.

    python renderizar_paginas.py PROVA.pdf SAIDA/<prova> [--dpi 150] [--forcar]

Grava em SAIDA/<prova>/:
    paginas/p001.webp, p002.webp, ...   (uma imagem por página, mesma escala dos recortes do extrator)
    paginas.json                        (índice: tamanho de cada página em pixels e em pontos do PDF)

Sem IA e sem internet. Páginas já renderizadas são reaproveitadas (use --forcar para refazer).
O `processar_pasta.py` já chama isto sozinho; use o comando acima para lotes que você já tinha extraído.
"""
import argparse
import json
import sys
from pathlib import Path

import pdfplumber
from PIL import Image

DPI = 150  # igual ao DPI do extrair_geo.py: a caixa em pontos do PDF vira pixel multiplicando por DPI/72


def renderizar(pdf_path, pasta, dpi=DPI, forcar=False, qualidade=80, paginas=None):
    """Renderiza as páginas do PDF em `pasta/paginas/` e grava `pasta/paginas.json`.

    `paginas` (opcional): lista de números de página (1-based) para renderizar; as outras ficam de fora do índice.
    Devolve o dicionário do índice.
    """
    pdf_path, pasta = Path(pdf_path), Path(pasta)
    destino = pasta / "paginas"
    destino.mkdir(parents=True, exist_ok=True)
    itens = []
    with pdfplumber.open(pdf_path) as pdf:
        for n, pg in enumerate(pdf.pages, 1):
            if paginas is not None and n not in paginas:
                continue
            arq = destino / f"p{n:03d}.webp"
            if forcar or not arq.exists():
                im = pg.to_image(resolution=dpi).original.convert("RGB")
                im.save(arq, "WEBP", quality=qualidade)
                w, h = im.size
            else:
                with Image.open(arq) as im:
                    w, h = im.size
            itens.append({"n": n, "arquivo": f"paginas/{arq.name}", "w": w, "h": h,
                          "w_pt": round(float(pg.width), 2), "h_pt": round(float(pg.height), 2)})
    indice = {"pdf": pdf_path.name, "caminho": str(pdf_path.resolve()), "dpi": dpi, "paginas": itens}  # "caminho": o site usa para ler o texto do PDF
    tmp = pasta / "paginas.json.tmp"
    tmp.write_text(json.dumps(indice, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(pasta / "paginas.json")
    return indice


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("pdf")
    ap.add_argument("pasta", help="pasta da prova dentro da SAIDA (a que tem o prova.json)")
    ap.add_argument("--dpi", type=int, default=DPI)
    ap.add_argument("--forcar", action="store_true", help="refaz mesmo as páginas que já existem")
    a = ap.parse_args(argv)
    if not Path(a.pdf).is_file():
        print("PDF não encontrado:", a.pdf)
        return 2
    if not (Path(a.pasta) / "prova.json").exists():
        print(f"Aviso: {a.pasta} não tem prova.json (confira se é a pasta certa da prova).")
    ind = renderizar(a.pdf, a.pasta, dpi=a.dpi, forcar=a.forcar)
    print(f"{len(ind['paginas'])} páginas em {Path(a.pasta) / 'paginas'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
