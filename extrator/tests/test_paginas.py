import json
import tempfile
import unittest
from pathlib import Path

import extrair_geo
import renderizar_paginas

AQUI = Path(__file__).resolve().parent


class TestPaginas(unittest.TestCase):
    def test_mesmo_dpi_do_extrator(self):
        # o editor converte pontos do PDF em pixels com DPI/72: precisa ser igual ao dos recortes
        self.assertEqual(renderizar_paginas.DPI, extrair_geo.DPI)

    def test_renderiza_e_reaproveita(self):
        pdfs = sorted((AQUI / "amostras").glob("*prova*.pdf"))
        if not pdfs:
            self.skipTest("sem PDFs de amostra")
        with tempfile.TemporaryDirectory() as tmp:
            ind = renderizar_paginas.renderizar(pdfs[0], tmp, paginas=[1, 2])
            self.assertEqual([p["n"] for p in ind["paginas"]], [1, 2])
            pg = ind["paginas"][0]
            self.assertTrue((Path(tmp) / pg["arquivo"]).exists())
            # a imagem tem o tamanho da página em pontos × DPI/72 (±1 px)
            esc = ind["dpi"] / 72
            self.assertLessEqual(abs(pg["w"] - pg["w_pt"] * esc), 1.5)
            self.assertLessEqual(abs(pg["h"] - pg["h_pt"] * esc), 1.5)
            salvo = json.loads((Path(tmp) / "paginas.json").read_text(encoding="utf-8"))
            self.assertEqual(salvo["pdf"], pdfs[0].name)
            self.assertTrue(Path(salvo["caminho"]).is_file())
            # segunda rodada não refaz a imagem
            antes = (Path(tmp) / pg["arquivo"]).stat().st_mtime_ns
            renderizar_paginas.renderizar(pdfs[0], tmp, paginas=[1])
            self.assertEqual((Path(tmp) / pg["arquivo"]).stat().st_mtime_ns, antes)


if __name__ == "__main__":
    unittest.main()
