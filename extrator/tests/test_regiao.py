import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import extrair_geo
import extrair_regiao

AQUI = Path(__file__).resolve().parent
PDF = AQUI / "amostras" / "pas3-prova-2008.pdf"


class TestRegiao(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.prova = extrair_geo.extrair_prova(str(PDF), tempfile.mkdtemp(), com_imagens=False)

    def test_igual_ao_extrator(self):
        """Marcar a caixa de uma questão dá o mesmo texto e as mesmas alternativas que o extrator achou sozinho."""
        diferentes = []
        for q in self.prova["questoes"]:
            caixas = [{"pagina": c["pagina"], "bbox": c["bbox"]} for c in q.get("proveniencia", []) if c.get("bbox")]
            if not caixas:
                continue
            out = extrair_regiao.extrair(str(PDF), caixas, q["numero"], separar=q["tipo"] == "multipla_escolha")
            if out["enunciado"] != q["enunciado"] or (out["opcoes"] or []) != (q["opcoes"] or []):
                diferentes.append(q["id"])
        self.assertEqual(diferentes, [])

    def test_caixas_invalidas(self):
        for ruim in (None, [], [{"pagina": 0, "bbox": [0, 0, 1, 1]}], [{"pagina": 1, "bbox": [0, 0, 1]}], [{"pagina": 999, "bbox": [0, 0, 9, 9]}]):
            with self.assertRaises(ValueError):
                extrair_regiao.extrair(str(PDF), ruim)

    def test_area_sem_texto_avisa(self):
        out = extrair_regiao.extrair(str(PDF), [{"pagina": 1, "bbox": [1, 1, 3, 3]}])
        self.assertEqual(out["enunciado"], "")
        self.assertTrue(out["avisos"])

    def test_cli_saida_json_ascii(self):
        q = next(x for x in self.prova["questoes"] if x["id"] == "pas3-2008-q021")
        entrada = {"pdf": str(PDF), "caixas": [{"pagina": c["pagina"], "bbox": c["bbox"]} for c in q["proveniencia"]], "numero": 21}
        r = subprocess.run([sys.executable, str(AQUI.parent / "extrair_regiao.py")], input=json.dumps(entrada).encode("utf-8"), capture_output=True, cwd=AQUI.parent)
        self.assertEqual(r.returncode, 0, r.stderr.decode("utf-8", "replace"))
        r.stdout.decode("ascii")  # nunca depende da codificação do terminal (Windows)
        self.assertEqual(json.loads(r.stdout)["enunciado"], q["enunciado"])

    def test_cli_erro_vira_json(self):
        r = subprocess.run([sys.executable, str(AQUI.parent / "extrair_regiao.py")], input=b'{"pdf": "nao-existe.pdf", "caixas": [{"pagina": 1, "bbox": [0,0,9,9]}]}', capture_output=True, cwd=AQUI.parent)
        self.assertEqual(r.returncode, 1)
        self.assertIn("erro", json.loads(r.stdout))


if __name__ == "__main__":
    unittest.main()
