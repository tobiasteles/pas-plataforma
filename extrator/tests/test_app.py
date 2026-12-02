"""Testa o app.py (o serviço HTTP).

1) Com um "FastAPI de mentira" (sempre roda): confere as regras e a ligação entre as peças, sem precisar de servidor.
2) Com o FastAPI de verdade e o TestClient (só roda se fastapi, httpx e python-multipart estiverem instalados).
"""
import asyncio
import importlib
import io
import sys
import types
import unittest
from unittest import mock


class _HTTPException(Exception):
    def __init__(self, status_code, detail=None):
        self.status_code, self.detail = status_code, detail


class _FastAPI:
    def __init__(self, **kw):
        self.kw, self.rotas, self.mw = kw, {}, None

    def _reg(self, metodo, caminho):
        def deco(f):
            self.rotas[(metodo, caminho)] = f
            return f
        return deco

    def get(self, caminho, **_):
        return self._reg("GET", caminho)

    def post(self, caminho, **_):
        return self._reg("POST", caminho)

    def middleware(self, _tipo):
        def deco(f):
            self.mw = f
            return f
        return deco


class _JSONResponse:
    def __init__(self, content, status_code=200):
        self.content, self.status_code = content, status_code


def _montar_modulos():
    fa = types.ModuleType("fastapi")
    fa.FastAPI, fa.HTTPException = _FastAPI, _HTTPException
    fa.File = fa.Form = lambda *a, default=None, **k: default
    fa.Request = fa.UploadFile = type("X", (), {})
    resp = types.ModuleType("fastapi.responses")
    resp.JSONResponse = _JSONResponse
    return {"fastapi": fa, "fastapi.responses": resp}


class _Req:
    def __init__(self, caminho="/extrair", metodo="POST", host="127.0.0.1", **cab):
        self.url = types.SimpleNamespace(path=caminho)
        self.method = metodo
        self.headers = {k.replace("_", "-"): str(v) for k, v in cab.items()}
        self.client = types.SimpleNamespace(host=host) if host else None


class _Arq:
    def __init__(self, dados):
        self.file = io.BytesIO(dados)


class TestAppComFastapiFalso(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._antes = {k: sys.modules.get(k) for k in ("fastapi", "fastapi.responses", "app")}
        sys.modules.pop("app", None)
        sys.modules.update(_montar_modulos())
        cls.m = importlib.import_module("app")

    @classmethod
    def tearDownClass(cls):
        for k, v in cls._antes.items():
            sys.modules.pop(k, None)
            if v is not None:
                sys.modules[k] = v

    def setUp(self):
        self.m.CHAVE, self.m.SEM_CHAVE_OK, self.m.MAX_BYTES = None, False, 1000
        self.m.extrair_bytes = lambda dados, nome, ano, etapa: {"ok": True, "n": len(dados), "etapa": etapa}
        self.m.ler_gabarito_bytes = lambda dados: {"gab": True}

    def passar(self, req):
        async def prox(_):
            return "PASSOU"
        return asyncio.run(self.m.app.mw(req, prox))

    def test_docs_desligados_por_padrao(self):
        self.assertIsNone(self.m.app.kw["docs_url"])
        self.assertIsNone(self.m.app.kw["openapi_url"])

    def test_rotas_existem(self):
        for r in (("GET", "/saude"), ("POST", "/extrair"), ("POST", "/gabarito")):
            self.assertIn(r, self.m.app.rotas)

    def test_saude_aberta_para_qualquer_um(self):
        self.assertEqual(self.passar(_Req("/saude", "GET", host="8.8.8.8")), "PASSOU")

    def test_sem_chave_so_do_proprio_computador(self):
        self.assertEqual(self.passar(_Req(host="127.0.0.1")), "PASSOU")
        r = self.passar(_Req(host="172.17.0.1"))
        self.assertEqual(r.status_code, 403)

    def test_cliente_desconhecido_e_recusado(self):
        self.assertEqual(self.passar(_Req(host=None)).status_code, 403)

    def test_com_chave_exige_o_cabecalho(self):
        self.m.CHAVE = "segredo"
        self.assertEqual(self.passar(_Req(host="127.0.0.1")).status_code, 401)
        self.assertEqual(self.passar(_Req(host="8.8.8.8", x_api_key="errada")).status_code, 401)
        self.assertEqual(self.passar(_Req(host="8.8.8.8", x_api_key="segredo")), "PASSOU")

    def test_documentacao_tambem_e_protegida(self):
        self.m.CHAVE = "segredo"
        self.assertEqual(self.passar(_Req("/docs", "GET", host="8.8.8.8")).status_code, 401)

    def test_content_length_gigante_recusado_antes_de_ler(self):
        r = self.passar(_Req(content_length=10_000_000))
        self.assertEqual(r.status_code, 413)
        self.assertEqual(self.passar(_Req(content_length=500)), "PASSOU")
        self.assertEqual(self.passar(_Req(content_length="abc")), "PASSOU")  # inválido: a leitura limitada pega depois

    def test_nao_pdf(self):
        with self.assertRaises(_HTTPException) as c:
            self.m.extrair_prova(_Arq(b"<html>"), None, None, None)
        self.assertEqual(c.exception.status_code, 422)

    def test_arquivo_grande_na_leitura(self):
        with self.assertRaises(_HTTPException) as c:
            self.m.extrair_prova(_Arq(b"%PDF" + b"x" * 2000), None, None, None)
        self.assertEqual(c.exception.status_code, 413)

    def test_extrair_ok_e_etapa_invalida_ignorada(self):
        self.assertEqual(self.m.extrair_prova(_Arq(b"%PDF-1.4 ok"), "x", 2020, "PAS2")["etapa"], "PAS2")
        self.assertIsNone(self.m.extrair_prova(_Arq(b"%PDF-1.4 ok"), "x", 2020, "'; DROP")["etapa"])

    def test_gabarito_ok(self):
        self.assertEqual(self.m.ler_gabarito_pdf(_Arq(b"%PDF-1.4 ok")), {"gab": True})

    def test_erros_do_extrator_viram_http(self):
        def erro_valor(*a): raise ValueError("Não achei questões")
        def erro_geral(*a): raise RuntimeError("PDF quebrado")
        self.m.extrair_bytes = erro_valor
        with self.assertRaises(_HTTPException) as c:
            self.m.extrair_prova(_Arq(b"%PDF-1.4"), None, None, None)
        self.assertEqual((c.exception.status_code, c.exception.detail), (422, "Não achei questões"))
        self.m.extrair_bytes = erro_geral
        with mock.patch("traceback.print_exc"), self.assertRaises(_HTTPException) as c:  # (sem o traceback no terminal)
            self.m.extrair_prova(_Arq(b"%PDF-1.4"), None, None, None)
        self.assertEqual(c.exception.status_code, 500)

    def test_ocupado_vira_503_e_libera_depois(self):
        def lento(*a):
            with self.m.PORTAO:  # simula pedidos já dentro do serviço
                with self.m.PORTAO:
                    with self.m.PORTAO:
                        return self.m.extrair_prova(_Arq(b"%PDF-1.4"), None, None, None)
        self.m.extrair_bytes = lambda *a: {"ok": 1}
        with self.assertRaises(_HTTPException) as c:
            lento()
        self.assertEqual(c.exception.status_code, 503)
        self.assertEqual(self.m.extrair_prova(_Arq(b"%PDF-1.4"), None, None, None), {"ok": 1})  # voltou ao normal


def _tem_fastapi_real():
    try:
        import fastapi, httpx, multipart  # noqa: F401
        return not isinstance(fastapi, types.ModuleType) or hasattr(fastapi, "__version__")
    except ImportError:
        return False


@unittest.skipUnless(_tem_fastapi_real(), "fastapi/httpx/python-multipart não instalados")
class TestAppComFastapiReal(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sys.modules.pop("app", None)
        cls.m = importlib.import_module("app")
        from fastapi.testclient import TestClient
        cls.c = TestClient(cls.m.app)  # o cliente de teste NÃO é "127.0.0.1": serve para provar a recusa de fora

    def setUp(self):
        self.m.CHAVE, self.m.SEM_CHAVE_OK = None, False
        self.m.extrair_bytes = lambda dados, nome, ano, etapa: {"ok": True}

    def post(self, **cab):
        return self.c.post("/extrair", files={"arquivo": ("p.pdf", b"%PDF-1.4 x", "application/pdf")}, headers=cab)

    def test_saude_aberta(self):
        self.assertEqual(self.c.get("/saude").status_code, 200)

    def test_de_fora_sem_chave_403(self):
        self.assertEqual(self.post().status_code, 403)

    def test_com_chave(self):
        self.m.CHAVE = "segredo"
        self.assertEqual(self.post().status_code, 401)
        self.assertEqual(self.post(**{"x-api-key": "errada"}).status_code, 401)
        r = self.post(**{"x-api-key": "segredo"})
        self.assertEqual((r.status_code, r.json()), (200, {"ok": True}))

    def test_docs_fechados(self):
        self.m.CHAVE = "segredo"
        self.assertEqual(self.c.get("/docs", headers={"x-api-key": "segredo"}).status_code, 404)


if __name__ == "__main__":
    unittest.main()
