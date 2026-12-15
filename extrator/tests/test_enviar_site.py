# -*- coding: utf-8 -*-
"""Testa o cliente de envio contra um servidor de mentira (sem rede externa, sem o site)."""
import email
import json
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import enviar_para_site as ep  # noqa: E402


class Falso(BaseHTTPRequestHandler):
    pedidos = []
    chave = "segredo"

    def log_message(self, *a):
        pass

    def do_POST(self):
        corpo = self.rfile.read(int(self.headers["Content-Length"]))
        if self.headers.get("x-api-key") != self.chave:
            return self._resp(401, {"error": "Chave inválida."})
        msg = email.message_from_bytes(b"Content-Type: " + self.headers["Content-Type"].encode() + b"\r\n\r\n" + corpo)
        campos = {p.get_param("name", header="content-disposition"): p.get_payload(decode=True) for p in msg.get_payload()}
        arquivos = sorted(k[2:] for k in campos if k.startswith("f:"))
        final = campos["finalizar"].decode() if "finalizar" in campos else None
        Falso.pedidos.append({"id": campos["id_prova"].decode(), "final": final, "arquivos": arquivos})
        if final == "1":
            return self._resp(200, {"ok": True, "batchId": 7, "novos": 2, "atualizados": 0, "preservadas": 0, "url": "/admin/lotes/7"})
        self._resp(200, {"ok": True, "gravados": len(arquivos)})

    def _resp(self, status, corpo):
        b = json.dumps(corpo).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)


def pasta_de_teste(base):
    p = Path(base) / "pas3-2023"
    for d in ("imagens", "recortes", "paginas", "manuais"):
        (p / d).mkdir(parents=True)
    (p / "prova.json").write_text(json.dumps({"meta": {"id_prova": "pas3-2023"}, "contextos": [], "questoes": []}), encoding="utf-8")
    (p / "relatorio.json").write_text("{}", encoding="utf-8")
    for i in range(4):
        (p / "imagens" / f"fig_{i}.webp").write_bytes(b"x" * 1000)
    (p / "recortes" / "pas3-2023-q001.webp").write_bytes(b"y" * 1000)
    (p / "paginas" / "p001.webp").write_bytes(b"z" * 1000)
    (p / "manuais" / "feito-a-mao.webp").write_bytes(b"m" * 1000)  # nunca deve ser enviado
    (p / "imagens" / "lixo.svg").write_bytes(b"<svg/>")            # formato não aceito
    return p


class TesteEnvio(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = HTTPServer(("127.0.0.1", 0), Falso)
        cls.url = f"http://127.0.0.1:{cls.srv.server_port}"
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()

    def setUp(self):
        Falso.pedidos = []

    def test_lista_so_o_que_o_site_aceita(self):
        with tempfile.TemporaryDirectory() as d:
            p = pasta_de_teste(d)
            img, js, ign = ep.listar_arquivos(p)
            self.assertEqual(len(img), 6)  # 4 figuras + 1 recorte + 1 página
            self.assertEqual([r for r, _ in js], ["prova.json", "relatorio.json"])
            self.assertEqual(ign, ["imagens/lixo.svg"])
            self.assertFalse(any("manuais" in r for r, _ in img))
            img2, _, _ = ep.listar_arquivos(p, com_paginas=False)
            self.assertEqual(len(img2), 5)

    def test_agrupar_respeita_o_limite(self):
        with tempfile.TemporaryDirectory() as d:
            img, _, _ = ep.listar_arquivos(pasta_de_teste(d))
            g = ep.agrupar(img, limite=2500)
            self.assertEqual([len(x) for x in g], [2, 2, 2])
            self.assertEqual(sum(len(x) for x in ep.agrupar(img, limite=1)), 6)  # arquivo maior que o limite vai sozinho

    def test_envio_completo_em_varios_pedidos_e_finaliza_por_ultimo(self):
        with tempfile.TemporaryDirectory() as d:
            r = ep.enviar_pasta(pasta_de_teste(d), self.url, "segredo", limite=2500)
        self.assertEqual(r["batchId"], 7)
        finais = [x["final"] for x in Falso.pedidos]
        self.assertEqual(finais, [None, None, None, None, "1"])  # 1º = pedido vazio que confere a chave
        self.assertEqual(Falso.pedidos[-1]["arquivos"], ["prova.json", "relatorio.json"])
        enviados = [a for x in Falso.pedidos[:-1] for a in x["arquivos"]]  # o pedido vazio não leva arquivos
        self.assertEqual(len(enviados), 6)
        self.assertTrue(all(x["id"] == "pas3-2023" for x in Falso.pedidos))

    def test_chave_errada_da_erro_claro(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaisesRegex(RuntimeError, "401.*Chave inválida"):
                ep.enviar_pasta(pasta_de_teste(d), self.url, "errada")

    def test_sem_chave_ou_sem_prova_json(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaisesRegex(RuntimeError, "IMPORTAR_KEY"):
                ep.enviar_pasta(pasta_de_teste(d), self.url, "")
            with self.assertRaisesRegex(RuntimeError, "prova.json"):
                ep.enviar_pasta(Path(d) / "nao-existe", self.url, "segredo")

    def test_site_fora_do_ar(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaisesRegex(RuntimeError, "não consegui falar"):
                ep.enviar_pasta(pasta_de_teste(d), "http://127.0.0.1:9", "segredo", timeout=3)


if __name__ == "__main__":
    unittest.main()
