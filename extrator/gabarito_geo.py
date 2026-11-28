# -*- coding: utf-8 -*-
"""Gabarito do Cebraspe em PDF (grade) -> respostas por item, lido PELA POSIÇÃO na página.

O texto corrido do PDF sai embaralhado (letras coladas, "tipo D" em outra linha), então cada
caractere da linha de respostas é ligado à célula (número do item) mais próxima em x.

Sem IA e sem internet. Uso:  python gabarito_geo.py gabarito.pdf     (mostra o que leu)
"""
import re
import sys
from collections import defaultdict
from pathlib import Path

import pdfplumber

import ids

LINGUAS = {"espanhola": "esp", "francesa": "fra", "inglesa": "ing"}
RE_INT = re.compile(r"^\d{1,3}$")


def _linhas(words, tol=2.5):
    out = []
    for w in sorted(words, key=lambda w: (w["top"], w["x0"])):
        for l in out:
            if abs(l["top"] - w["top"]) <= tol:
                l["w"].append(w)
                break
        else:
            out.append({"top": w["top"], "w": [w]})
    for l in out:
        l["w"].sort(key=lambda w: w["x0"])
        l["texto"] = " ".join(w["text"] for w in l["w"])
    return sorted(out, key=lambda l: l["top"])


def _cabecalho(l):
    nums = [w for w in l["w"] if RE_INT.match(w["text"])]
    if not (len(nums) >= 8 and len(nums) >= 0.8 * len(l["w"])):
        return False
    v = [int(w["text"]) for w in nums]
    return v[0] >= 1 and sum(1 for a, b in zip(v, v[1:]) if b == a + 1) >= 0.8 * (len(v) - 1)   # 1,2,3... (não "0 0 0")


def _normalizar(bruto):
    """'C'|'E'|'A..D'|'742'|'anular'|'X'|'tipoD' -> (resposta, situacao, obs)"""
    t = bruto.strip()
    tl = t.lower().replace(" ", "")
    if tl in ("x", "anular", "anulado"):
        return None, "anulado", "item anulado"
    if tl in ("tipod", "discursiva"):
        return None, "discursiva", "sem gabarito (discursiva)"
    if re.fullmatch(r"\d{1,3}", t):
        return t.zfill(3), "ok", None
    if re.fullmatch(r"[A-E]", t):
        return t, "ok", None
    return None, "ilegivel", f"valor não reconhecido: {bruto!r}"


def ler_gabarito(caminho):
    caminho = Path(caminho)
    with pdfplumber.open(caminho) as pdf:
        pg = pdf.pages[0]
        words = pg.extract_words()
        linhas = _linhas(words)
        texto = " ".join(l["texto"] for l in linhas)
        status = "preliminar" if re.search(r"PRELIMINAR", texto, re.I) else ("definitivo" if re.search(r"DEFINITIV", texto, re.I) else None)
        m = re.search(r"Aplica[çc][ãa]o:\s*(\d{1,2}/\d{1,2}/(\d{4}))", texto)
        aplicacao, ano_app = (m.group(1), int(m.group(2))) if m else (None, None)
        caderno = None
        for i, l in enumerate(linhas):
            if re.search(r"GABARITOS", l["texto"]):
                for k in range(max(0, i - 4), i):
                    mm = re.fullmatch(r"[A-ZÀ-Ú]{4,}", linhas[k]["texto"].strip())
                    if mm and mm.group(0) not in ("UNIVERSIDADE", "GABARITOS"):
                        caderno = mm.group(0)
                break
        # idiomas na ordem em que aparecem (legenda ou rótulos acima das tabelas)
        langs = []
        for l in linhas:
            for mm in re.finditer(r"L[ÍI]NGUA\s+(ESPANHOLA|FRANCESA|INGLESA)", l["texto"], re.I):
                cod = LINGUAS[mm.group(1).lower()]
                if cod not in langs:
                    langs.append(cod)
        cab = [l for l in linhas if _cabecalho(l)]
        entradas = []   # (numero, bruto) em ordem de leitura
        chars = [c for c in pg.chars if c["text"].strip()]
        for hi, h in enumerate(cab):
            hnums = [w for w in h["w"] if RE_INT.match(w["text"])]
            cx = [(w["x0"] + w["x1"]) / 2 for w in hnums]
            esp = (cx[-1] - cx[0]) / max(1, len(cx) - 1)
            topo, fim = h["top"] + 3, h["top"] + 13
            if hi + 1 < len(cab):
                fim = min(fim, cab[hi + 1]["top"] - 1)
            cel = defaultdict(list)
            for c in chars:
                if topo <= c["top"] <= fim:
                    x = (c["x0"] + c["x1"]) / 2
                    j = min(range(len(cx)), key=lambda j: abs(cx[j] - x))
                    if abs(cx[j] - x) <= 0.6 * esp:
                        cel[j].append(c)
            for j, w in enumerate(hnums):
                cs = sorted(cel.get(j, []), key=lambda c: (round(c["top"] / 3), c["x0"]))
                bruto = "".join(c["text"] for c in cs)
                entradas.append((int(w["text"]), bruto))
        itens, g, parte2, prev = {}, 0, False, None
        for num, bruto in entradas:
            if not parte2:
                if num == 1:
                    g += 1
                if prev == 10 and num == 11:
                    parte2 = True
            lingua = None if parte2 else (langs[g - 1] if 0 < g <= len(langs) else None)
            resp, sit, obs = _normalizar(bruto) if bruto else (None, "vazio", "célula sem resposta")
            itens[(lingua, num)] = {"lingua": lingua, "numero": num, "bruto": bruto, "resposta": resp,
                                    "situacao": sit, "obs": obs}
            prev = num
    return {"arquivo": caminho.name, "status": status, "caderno": caderno, "aplicacao": aplicacao,
            "ano_aplicacao": ano_app, "linguas": langs, "itens": itens}


def _categoria(it):
    if it["situacao"] == "discursiva":
        return "D"
    r = it["resposta"]
    if r is None:
        return None
    if r.isdigit():
        return "B"
    return "CE" if r in ("C", "E") else "ABCD"


def aplicar_gabarito(prova, gab):
    """Preenche gabarito/status_gabarito nas questões e devolve o relatório de casamento."""
    qs = prova["questoes"]
    conflitos, sem_gab, tipo_corrigido = [], [], []
    usados = set()
    st = gab["status"]
    cad_prova = prova["meta"].get("caderno")
    avisos = []
    if gab.get("caderno") and cad_prova and gab["caderno"].lower() != cad_prova.lower():
        avisos.append(f"caderno do gabarito ({gab['caderno']}) diferente do da prova ({cad_prova})")
    if gab.get("ano_aplicacao") and gab["ano_aplicacao"] != prova["meta"]["ano"]:
        avisos.append(f"ano de aplicação do gabarito ({gab['ano_aplicacao']}) diferente do da prova ({prova['meta']['ano']})")
    for q in qs:
        k = (q["lingua"], q["numero"])
        it = gab["itens"].get(k)
        if not it or it["situacao"] in ("vazio", "ilegivel"):
            sem_gab.append(q["id"])
            if it:
                conflitos.append({"id": q["id"], "problema": it["obs"]})
            continue
        usados.add(k)
        cat = _categoria(it)
        q["status_gabarito"] = "anulado" if it["situacao"] == "anulado" else st
        if it["situacao"] == "discursiva":
            q["gabarito"] = None
            q["gabarito_obs"] = "sem gabarito (discursiva)"
            if q["tipo"] != "discursiva":
                tipo_corrigido.append(q["id"]); q["tipo"], q["tipo_origem"] = "discursiva", "gabarito"
            continue
        if it["situacao"] == "anulado":
            q["gabarito"], q["gabarito_obs"] = None, "item anulado"
            continue
        r = it["resposta"]
        ok = {"certo_errado": cat == "CE", "multipla_escolha": cat in ("CE", "ABCD") and r != "E",
              "numerica": cat == "B", "discursiva": False}[q["tipo"]]
        if not ok:   # o gabarito é mais confiável que a heurística de tipo quando a categoria é inequívoca
            novo = {"B": "numerica", "ABCD": "multipla_escolha", "D": "discursiva"}.get(cat)
            if novo:
                tipo_corrigido.append(q["id"])
                q["tipo"], q["tipo_origem"] = novo, "gabarito"
            else:
                conflitos.append({"id": q["id"], "problema": f"resposta {r!r} não combina com o tipo {q['tipo']}"})
                q["revisar"] = True
                q["motivos_revisao"].append(f"gabarito {r!r} não combina com o tipo {q['tipo']}")
        q["gabarito"] = r
    sobras = sorted(f"{(lg or '')}{n}" for (lg, n) in gab["itens"] if (lg, n) not in usados)
    anulados = [q["id"] for q in qs if q.get("status_gabarito") == "anulado" and q["gabarito"] is None
                and q.get("gabarito_obs") == "item anulado"]
    disc = [q["id"] for q in qs if q.get("gabarito_obs") == "sem gabarito (discursiva)"]
    total = len(qs)
    com = sum(1 for q in qs if q["gabarito"] is not None)
    esperam = total - len(disc) - len(anulados)
    return {"gabarito": gab["arquivo"], "status": st, "caderno": gab.get("caderno"), "aplicacao": gab.get("aplicacao"),
            "questoes": total, "com_gabarito": com, "discursivas": len(disc), "anuladas": len(anulados),
            "pct_com_gabarito": round(100 * com / max(1, esperam), 1),
            "sem_gabarito": sem_gab, "gabarito_sem_questao": sobras, "conflitos": conflitos,
            "tipos_corrigidos_pelo_gabarito": tipo_corrigido, "avisos": avisos}


def preview_md(prova, rel):
    L = [f"# Gabarito — {prova['meta']['id_prova']}  ({rel['status'] or 'status desconhecido'}"
         + (f", caderno {rel['caderno']}" if rel.get("caderno") else "") + ")",
         f"- Respostas casadas: {rel['com_gabarito']} de {rel['questoes']} questões "
         f"({rel['pct_com_gabarito']}% das que deveriam ter); discursivas: {rel['discursivas']}; anuladas: {rel['anuladas']}",
         f"- Sem gabarito: {', '.join(rel['sem_gabarito']) or 'nenhuma'}",
         f"- Gabarito sem questão: {', '.join(rel['gabarito_sem_questao']) or 'nenhum'}",
         f"- Tipos corrigidos pelo gabarito: {', '.join(rel['tipos_corrigidos_pelo_gabarito']) or 'nenhum'}",
         f"- Conflitos: {len(rel['conflitos'])}" + "".join(f"\n    - {c['id']}: {c['problema']}" for c in rel["conflitos"]),
         "- Avisos: " + ("; ".join(rel["avisos"]) or "nenhum"), "",
         "| item | tipo | resposta | situação |", "|---|---|---|---|"]
    for q in prova["questoes"]:
        L.append(f"| {(q['lingua'] or '')}{q['numero']} | {q['tipo']} | {q['gabarito'] or '—'} | "
                 f"{q.get('status_gabarito') or 'sem gabarito'}{' (' + q['gabarito_obs'] + ')' if q.get('gabarito_obs') else ''} |")
    return "\n".join(L) + "\n"


def achar_gabarito(pdf_prova, pasta=None):
    """pas3-prova-2023.pdf -> pas3-gabarito-2023.pdf (mesma pasta); aceita sufixo _p1/_p2."""
    p = Path(pdf_prova)
    cand = p.with_name(re.sub(r"prova", "gabarito", p.name, flags=re.I))
    if pasta:
        cand = Path(pasta) / cand.name
    return cand if cand.exists() else None


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    g = ler_gabarito(sys.argv[1])
    print({k: v for k, v in g.items() if k != "itens"})
    cont = {}
    for (lg, n), it in g["itens"].items():
        cont[it["situacao"]] = cont.get(it["situacao"], 0) + 1
    print("itens lidos:", len(g["itens"]), cont)
    print("especiais:", [(f"{lg or ''}{n}", it["bruto"]) for (lg, n), it in g["itens"].items() if it["situacao"] != "ok" or (it["resposta"] or "").isdigit()])
