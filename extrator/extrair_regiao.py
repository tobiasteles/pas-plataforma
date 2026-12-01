# -*- coding: utf-8 -*-
"""Lê o texto do PDF dentro de retângulos: é o que o botão "Extrair texto da área" do editor de recorte usa.

Usa as MESMAS funções do extrator (montar_linhas, limpar, separar_opcoes), então o texto sai igual ao das questões
que ele acha sozinho. Só lê a camada de texto do PDF: em PDF escaneado não há texto para ler (OCR não existe aqui).

Entrada (JSON em stdin):  {"pdf": "caminho.pdf", "caixas": [{"pagina": 5, "bbox": [x0, topo, x1, base]}, ...],
                           "numero": 21, "opcoes": false}
    bbox em PONTOS do PDF (a mesma unidade da proveniência do prova.json). "numero" (opcional) é o número do item:
    se a primeira linha começa com ele, o número é tirado. "opcoes": true separa as alternativas A-D.
Saída (JSON em stdout, sempre ASCII):  {"enunciado": "...", "opcoes": [{"letra": "A", "texto": "..."}] | null, "avisos": [...]}
Em caso de erro: {"erro": "mensagem"} e código de saída 1.
"""
import json
import re
import sys

import pdfplumber

import extrair_geo as g

MAX_CAIXAS = 8


def _caixa_valida(c):
    b = c.get("bbox") if isinstance(c, dict) else None
    return (isinstance(c, dict) and isinstance(c.get("pagina"), int) and c["pagina"] >= 1
            and isinstance(b, list) and len(b) == 4 and all(isinstance(v, (int, float)) for v in b))


def _partes(page, bbox, chars):
    """Uma caixa que atravessa a calha entre as duas colunas é lida coluna por coluna (senão as linhas se misturam)."""
    x0, t, x1, b = bbox
    mid = g.achar_calha(chars, page.width)
    if x0 < mid - 8 and x1 > mid + 8:
        return [(x0, t, mid, b), (mid, t, x1, b)]
    return [bbox]


def extrair(pdf_path, caixas, numero=None, separar=False):
    if not isinstance(caixas, list) or not 1 <= len(caixas) <= MAX_CAIXAS or not all(_caixa_valida(c) for c in caixas):
        raise ValueError("caixas inválidas")
    avisos, linhas = [], []
    with pdfplumber.open(pdf_path) as pdf:
        for c in caixas:
            if c["pagina"] > len(pdf.pages):
                raise ValueError(f"a prova só tem {len(pdf.pages)} páginas (pedida: {c['pagina']})")
            page = pdf.pages[c["pagina"] - 1]
            x0, t, x1, b = c["bbox"]
            bbox = (max(0, min(x0, x1)), max(0, min(t, b)), min(page.width, max(x0, x1)), min(page.height, max(t, b)))
            todos = page.chars
            if not any(ch["text"].strip() for ch in todos):
                avisos.append(f"A página {c['pagina']} não tem texto (PDF escaneado?): não dá para extrair daqui.")
                continue
            for parte in _partes(page, bbox, todos):
                dentro = [ch for ch in todos if g._dentro(ch, [parte])]
                ls = [l for l in g.montar_linhas(dentro) if not g.RE_CAB.search(l["text"]) and not g.RE_LIXO.match(l["text"].strip())]
                if not ls:
                    avisos.append(f"Nada de texto dentro da área marcada na página {c['pagina']}.")
                linhas.extend(ls)

    ls = g.texto_das_linhas(linhas)
    if numero and ls and re.match(rf"^{int(numero)}(\s|$)", ls[0]):
        ls[0] = re.sub(rf"^{int(numero)}\s*", "", ls[0])
    corpo, ops = g.separar_opcoes(ls) if separar else (ls, None)
    enun = g.limpar("\n".join(corpo)).replace("\n", " ").strip()
    todo = enun + " " + " ".join(o["texto"] for o in (ops or []))
    if "(cid:" in todo:
        avisos.append("O PDF tem símbolos que não saem como texto (aparecem como (cid:N)). Confira com o recorte e corrija à mão.")
    if separar and ops is None and corpo:
        avisos.append("Não achei as 4 alternativas (A, B, C, D) no começo das linhas; o texto veio inteiro no enunciado.")
    if not enun and not ops:
        avisos.append("Não saiu texto. Marque a área um pouco maior ou escreva o texto à mão.")
    return {"enunciado": enun, "opcoes": ops, "avisos": avisos}


def main():
    try:
        dados = json.loads(sys.stdin.buffer.read().decode("utf-8"))
        saida = extrair(dados["pdf"], dados.get("caixas"), dados.get("numero"), bool(dados.get("opcoes")))
        code = 0
    except Exception as e:  # o site mostra a mensagem
        saida, code = {"erro": f"{type(e).__name__}: {e}"}, 1
    sys.stdout.write(json.dumps(saida, ensure_ascii=True))
    return code


if __name__ == "__main__":
    sys.exit(main())
