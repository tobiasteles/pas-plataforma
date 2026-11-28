# -*- coding: utf-8 -*-
import sys
import unittest
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parent))

import gabarito_geo as gg  # noqa: E402
from extrair_geo import extrair_prova  # noqa: E402

# valores conferidos à mão nos PDFs oficiais
ESPERADO = {
    2023: {"status": "definitivo", "numericos": {("fra", 9): "742", ("ing", 9): "247", ("esp", 9): "150", (None, 59): "054",
                                                  (None, 61): "152", (None, 92): "033", (None, 93): "108", (None, 103): "144"},
           "anulados": [("ing", 6), (None, 20), (None, 109), (None, 110)], "discursivas": [(None, 114)]},
    2015: {"status": "preliminar", "caderno": "SALGADO",
           "numericos": {(None, 72): "352", (None, 92): "536", (None, 102): "350", (None, 115): "315", (None, 119): "160"},
           "anulados": [], "discursivas": [(None, 99), (None, 108)]},
    2008: {"status": "definitivo", "numericos": {(None, 53): "190", (None, 81): "850", (None, 107): "128"},
           "anulados": [(None, 14), (None, 58)], "discursivas": [(None, 54), (None, 69), (None, 108)]},
}


def pdf(nome, ano):
    p = AQUI / "amostras" / f"pas3-{nome}-{ano}.pdf"
    if not p.exists():
        raise unittest.SkipTest(f"falta {p}")
    return p


class TestGabarito(unittest.TestCase):
    def test_leitura_por_posicao(self):
        for ano, esp in ESPERADO.items():
            g = gg.ler_gabarito(pdf("gabarito", ano))
            self.assertEqual(len(g["itens"]), 140, ano)
            self.assertEqual(g["status"], esp["status"])
            self.assertEqual(g.get("caderno"), esp.get("caderno"))
            for k, v in esp["numericos"].items():
                self.assertEqual(g["itens"][k]["resposta"], v, (ano, k))
            for k in esp["anulados"]:
                self.assertEqual(g["itens"][k]["situacao"], "anulado", (ano, k))
            for k in esp["discursivas"]:
                self.assertEqual(g["itens"][k]["situacao"], "discursiva", (ano, k))
            self.assertFalse([k for k, it in g["itens"].items() if it["situacao"] in ("vazio", "ilegivel")])

    def test_casamento_sem_conflitos(self):
        for ano in ESPERADO:
            r = extrair_prova(pdf("prova", ano), AQUI / "_saida", com_imagens=False)
            rel = gg.aplicar_gabarito(r, gg.ler_gabarito(pdf("gabarito", ano)))
            self.assertEqual(rel["conflitos"], [], ano)
            self.assertEqual(rel["sem_gabarito"], [], ano)
            self.assertEqual(rel["gabarito_sem_questao"], [], ano)
            self.assertEqual(rel["tipos_corrigidos_pelo_gabarito"], [], ano)   # a heurística de tipo já bate com o gabarito
            self.assertGreaterEqual(rel["pct_com_gabarito"], 90)
            q = {x["id"]: x for x in r["questoes"]}
            self.assertEqual(q[f"pas3-{ano}-q011"]["status_gabarito"], esp_status(ano))
            for x in r["questoes"]:
                if x["tipo"] == "discursiva":
                    self.assertIsNone(x["gabarito"])
                    self.assertEqual(x["gabarito_obs"], "sem gabarito (discursiva)")

    def test_anulado_guarda_estado(self):
        r = extrair_prova(pdf("prova", 2008), AQUI / "_saida", com_imagens=False)
        gg.aplicar_gabarito(r, gg.ler_gabarito(pdf("gabarito", 2008)))
        q = {x["id"]: x for x in r["questoes"]}["pas3-2008-q058"]
        self.assertIsNone(q["gabarito"])
        self.assertEqual(q["status_gabarito"], "anulado")


def esp_status(ano):
    return ESPERADO[ano]["status"]


if __name__ == "__main__":
    unittest.main()
