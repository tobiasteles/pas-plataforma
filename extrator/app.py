"""API HTTP do extrator. Rodar (no seu computador): python -m uvicorn app:app --host 127.0.0.1 --port 8001

Segurança (veja seguranca.py): com EXTRATOR_KEY, todo pedido precisa do cabeçalho x-api-key; sem ela, só aceita
conexões do próprio computador. Variáveis: EXTRATOR_KEY, EXTRATOR_PERMITIR_SEM_CHAVE=1, EXTRATOR_MAX_MB (padrão 25),
EXTRATOR_MAX_SIMULTANEOS (padrão 3), EXTRATOR_DOCS=1 (liga /docs; fica desligado por padrão).
"""
import os
import traceback

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse

import seguranca as seg
from gabarito import ler_gabarito_bytes
from servico import extrair_bytes

CHAVE = os.environ.get("EXTRATOR_KEY") or None
SEM_CHAVE_OK = os.environ.get("EXTRATOR_PERMITIR_SEM_CHAVE") == "1"
MAX_MB = float(os.environ.get("EXTRATOR_MAX_MB", "25"))
MAX_BYTES = int(MAX_MB * 1024 * 1024)
PORTAO = seg.Portao(int(os.environ.get("EXTRATOR_MAX_SIMULTANEOS", "3")))
DOCS = os.environ.get("EXTRATOR_DOCS") == "1"

app = FastAPI(title="Extrator PAS", docs_url="/docs" if DOCS else None, redoc_url=None, openapi_url="/openapi.json" if DOCS else None)

if not CHAVE and not SEM_CHAVE_OK:
    print("Aviso: sem EXTRATOR_KEY. O extrator só vai aceitar conexões vindas do próprio computador (127.0.0.1).")


@app.middleware("http")
async def proteger(request: Request, call_next):
    """Barra quem não pode ANTES de ler o arquivo enviado (e arquivos grandes demais, pelo Content-Length)."""
    if request.url.path != "/saude":
        host = request.client.host if request.client else None
        dec = seg.decidir_acesso(CHAVE, request.headers.get("x-api-key"), host, SEM_CHAVE_OK)
        if not dec.ok:
            return JSONResponse({"detail": dec.mensagem}, status_code=dec.status)
        cl = request.headers.get("content-length", "")
        if request.method == "POST" and cl.isdigit() and int(cl) > MAX_BYTES + 1_000_000:
            return JSONResponse({"detail": f"Arquivo grande demais (máximo {MAX_MB:g} MB)."}, status_code=413)
    return await call_next(request)


def _ler_pdf(arquivo: UploadFile) -> bytes:
    try:
        dados = seg.ler_limitado(arquivo.file, MAX_BYTES)
    except seg.ArquivoGrande:
        raise HTTPException(413, f"Arquivo grande demais (máximo {MAX_MB:g} MB).")
    if not dados.startswith(b"%PDF"):
        raise HTTPException(422, "O arquivo enviado não é um PDF.")
    return dados


@app.get("/saude")
def saude():
    return {"ok": True}


@app.post("/extrair")
def extrair_prova(
    arquivo: UploadFile = File(...),
    nome: str | None = Form(default=None),
    ano: int | None = Form(default=None),
    etapa: str | None = Form(default=None),
):
    dados = _ler_pdf(arquivo)
    try:
        with PORTAO:
            return extrair_bytes(dados, nome or None, ano or None, etapa if etapa in ("PAS1", "PAS2", "PAS3") else None)
    except seg.Ocupado:
        raise HTTPException(503, "O extrator está ocupado com outros pedidos. Tente de novo em instantes.")
    except ValueError as e:
        raise HTTPException(422, str(e))
    except Exception as e:  # PDF corrompido, layout inesperado etc.: mostra o motivo no site
        traceback.print_exc()
        raise HTTPException(500, f"Falha ao processar o PDF ({type(e).__name__}): {e}")


@app.post("/gabarito")
def ler_gabarito_pdf(arquivo: UploadFile = File(...)):
    dados = _ler_pdf(arquivo)
    try:
        with PORTAO:
            return ler_gabarito_bytes(dados)
    except seg.Ocupado:
        raise HTTPException(503, "O extrator está ocupado com outros pedidos. Tente de novo em instantes.")
    except ValueError as e:
        raise HTTPException(422, str(e))
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(500, f"Falha ao ler o gabarito ({type(e).__name__}): {e}")
