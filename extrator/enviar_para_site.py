# -*- coding: utf-8 -*-
"""Envia a saída de uma prova (SAIDA/<prova>/) para o site e cria o lote para revisão em /admin/lotes.

Só biblioteca padrão. Normalmente é chamado por `processar_pasta.py ... --enviar URL`, mas também roda sozinho:

    python enviar_para_site.py SAIDA/pas3-2023 http://127.0.0.1:3000 [--sem-paginas]

A chave vem de IMPORTAR_KEY (variável de ambiente), a mesma do .env.local do site. Nada vira público: o lote nasce como rascunho.
Protocolo (POST {site}/api/importar-extrator, multipart): campo id_prova, um campo "f:<caminho>" por arquivo e, no último
pedido, finalizar=1. As imagens vão em pedidos de até LIMITE_PEDIDO bytes; prova.json e os outros .json vão por último.
"""
import json
import os
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

EXT_IMAGEM = {".webp", ".png", ".jpg", ".jpeg"}
PASTAS = ("imagens", "recortes", "paginas")
JSONS = ("prova.json", "relatorio.json", "gabarito.json", "paginas.json")
LIMITE_PEDIDO = 6 * 1024 * 1024  # bytes de arquivo por pedido
LIMITE_ARQUIVO = 8 * 1024 * 1024  # o site recusa arquivo maior que isso
CAMINHO = "/api/importar-extrator"


def listar_arquivos(pasta, com_paginas=True):
    """Devolve (imagens, jsons, ignorados): listas de (caminho_relativo_com_barra, Path). Só o que o site aceita."""
    pasta = Path(pasta)
    imagens, jsons, ignorados = [], [], []
    for sub in PASTAS:
        if sub == "paginas" and not com_paginas:
            continue
        d = pasta / sub
        if not d.is_dir():
            continue
        for p in sorted(d.iterdir()):
            if not p.is_file():
                continue
            rel = f"{sub}/{p.name}"
            if p.suffix.lower() in EXT_IMAGEM and p.stat().st_size <= LIMITE_ARQUIVO:
                imagens.append((rel, p))
            else:
                ignorados.append(rel)
    for nome in JSONS:
        if nome == "paginas.json" and not com_paginas:
            continue
        if (pasta / nome).is_file():
            jsons.append((nome, pasta / nome))
    return imagens, jsons, ignorados


def agrupar(arquivos, limite=LIMITE_PEDIDO):
    """Divide a lista de arquivos em grupos de no máximo `limite` bytes (um arquivo grande fica sozinho)."""
    grupos, atual, tam = [], [], 0
    for rel, p in arquivos:
        t = p.stat().st_size
        if atual and tam + t > limite:
            grupos.append(atual)
            atual, tam = [], 0
        atual.append((rel, p))
        tam += t
    if atual:
        grupos.append(atual)
    return grupos


def montar_multipart(campos, arquivos):
    """Monta o corpo multipart/form-data. `arquivos` = [(caminho_relativo, Path)]; o NOME do campo leva o caminho."""
    sep = "----extrator" + uuid.uuid4().hex
    partes = []
    for k, v in campos.items():
        partes.append(f'--{sep}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode("utf-8"))
    for rel, p in arquivos:
        tipo = "application/json" if rel.endswith(".json") else "application/octet-stream"
        partes.append(f'--{sep}\r\nContent-Disposition: form-data; name="f:{rel}"; filename="{Path(rel).name}"\r\n'
                      f"Content-Type: {tipo}\r\n\r\n".encode("utf-8"))
        partes.append(p.read_bytes())
        partes.append(b"\r\n")
    partes.append(f"--{sep}--\r\n".encode("utf-8"))
    return b"".join(partes), f"multipart/form-data; boundary={sep}"


def _pedido(url, chave, campos, arquivos, timeout):
    corpo, tipo = montar_multipart(campos, arquivos)
    req = urllib.request.Request(url.rstrip("/") + CAMINHO, data=corpo, method="POST",
                                 headers={"x-api-key": chave, "Content-Type": tipo})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read().decode("utf-8")).get("error")
        except Exception:
            msg = None
        raise RuntimeError(f"o site respondeu {e.code}: {msg or e.reason}") from None
    except urllib.error.URLError as e:
        raise RuntimeError(f"não consegui falar com o site em {url} ({e.reason}). O 'npm run dev' está rodando?") from None
    except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
        # o site recusa a chave errada sem ler o envio; no Windows isso aparece como conexão derrubada
        raise RuntimeError("o site fechou a conexão no meio do envio. Confira se a chave IMPORTAR_KEY é a mesma do .env.local "
                           "e se o 'npm run dev' foi reiniciado depois de criá-la.") from None


def enviar_pasta(pasta, url, chave, com_paginas=True, limite=LIMITE_PEDIDO, timeout=120):
    """Envia uma pasta de prova e cria o lote. Devolve a resposta final do site ({batchId, novos, atualizados, preservadas, url})."""
    pasta = Path(pasta)
    if not chave:
        raise RuntimeError("falta a chave: defina IMPORTAR_KEY (a mesma do .env.local do site) ou use --chave.")
    if not (pasta / "prova.json").is_file():
        raise RuntimeError(f"não achei {pasta / 'prova.json'}.")
    id_prova = json.loads((pasta / "prova.json").read_text(encoding="utf-8"))["meta"]["id_prova"]
    imagens, jsons, ignorados = listar_arquivos(pasta, com_paginas)
    if ignorados:
        print(f"   aviso: {len(ignorados)} arquivo(s) não enviados (formato ou tamanho não aceito): {ignorados[:3]}")
    _pedido(url, chave, {"id_prova": id_prova}, [], timeout)  # pedido vazio: confere site e chave antes de mandar as imagens
    for grupo in agrupar(imagens, limite):
        _pedido(url, chave, {"id_prova": id_prova}, grupo, timeout)
    return _pedido(url, chave, {"id_prova": id_prova, "finalizar": "1"}, jsons, timeout)


def main(argv=None):
    a = list(argv if argv is not None else sys.argv[1:])
    sem_paginas = "--sem-paginas" in a
    a = [x for x in a if x != "--sem-paginas"]
    if len(a) != 2:
        print(__doc__)
        return 2
    try:
        r = enviar_pasta(a[0], a[1], os.environ.get("IMPORTAR_KEY", ""), com_paginas=not sem_paginas)
    except RuntimeError as e:
        print("Erro:", e)
        return 1
    print(f"Lote criado: {r.get('novos', 0)} novas, {r.get('atualizados', 0)} atualizadas, {r.get('preservadas', 0)} preservadas. "
          f"Revise em {a[1].rstrip('/')}{r.get('url', '/admin/lotes')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
