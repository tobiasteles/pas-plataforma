# -*- coding: utf-8 -*-
"""Mostra, página a página, o que o extrator enxerga num PDF (para achar por que uma prova falhou).

    python diagnosticar.py ARQUIVO.pdf          # resumo curto, dá para colar na conversa
"""
import sys

import pdfplumber

from extrair_geo import eventos_da_pagina, segmentar


def main(caminho):
    with pdfplumber.open(caminho) as pdf:
        print(f"{caminho}: {len(pdf.pages)} páginas")
        for i, pg in enumerate(pdf.pages, 1):
            n, im = len(pg.chars), len(pg.images)
            if n < 30:
                print(f" p{i:02d}: {n} caracteres, {im} imagens -> SEM TEXTO ({'escaneada?' if im else 'vazia/capa'})")
                continue
            ev = eventos_da_pagina(pg, i)
            banners = [f"{d['tipo']}={d['valor']}" for t, d in ev if t == "banner"]
            regras = sum(1 for t, _ in ev if t == "regra")
            figs = sum(1 for t, _ in ev if t == "fig")
            print(f" p{i:02d}: {n} caracteres, {figs} figuras, {regras} linhas separadoras, faixas: {banners or '-'}")
        blocos, avisos = segmentar(pdf)
        achados = [(it["lingua"] or "") + str(it["numero"]) for b in blocos for it in b.itens]
        print(f"itens achados ({len(achados)}): {' '.join(achados)}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    main(sys.argv[1])
