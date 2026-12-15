# -*- coding: utf-8 -*-
"""Uma linha de comando para processar uma pasta de PDFs de provas (sem IA, sem internet).

    python processar_pasta.py PASTA_COM_PDFS PASTA_DE_SAIDA [--sem-imagens] [--enviar http://127.0.0.1:3000]

Com --enviar, cada prova pronta é mandada ao site (POST /api/importar-extrator, chave em IMPORTAR_KEY ou --chave) e vira um
lote para revisar em /admin/lotes. Veja enviar_para_site.py.

Para cada *prova*.pdf: extrai, classifica por disciplina, grava prova.json + imagens + relatório.
No fim confere as metas de qualidade e sai com código 1 se alguma falhar.
"""
import argparse
import json
import os
import sys
from pathlib import Path

from extrair_geo import extrair_prova
from classificar_v2 import classificar_prova, carregar_lexico
import relatorio
import gabarito_geo
import renderizar_paginas
import enviar_para_site

META_FIG_MEDIA = 1.5


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("pasta")
    ap.add_argument("saida")
    ap.add_argument("--sem-imagens", action="store_true")
    ap.add_argument("--enviar", metavar="URL_DO_SITE", help="manda cada prova ao site e cria o lote para revisão")
    ap.add_argument("--chave", help="chave do site (padrão: variável de ambiente IMPORTAR_KEY)")
    ap.add_argument("--sem-paginas-no-envio", action="store_true", help="não manda as páginas inteiras (editor de recorte); envio mais leve")
    a = ap.parse_args(argv)
    pdfs = sorted(p for p in Path(a.pasta).rglob("*.pdf") if "prova" in p.name.lower())
    if not pdfs:
        print("Nenhum PDF com 'prova' no nome em", a.pasta)
        return 2
    lex = carregar_lexico()
    falhas, resumo = [], []
    for p in pdfs:
        try:
            r = extrair_prova(p, a.saida, com_imagens=not a.sem_imagens)
        except Exception as e:  # uma prova ruim não derruba o lote
            falhas.append(f"{p.name}: erro ao extrair ({type(e).__name__}: {e})")
            continue
        gpath = gabarito_geo.achar_gabarito(p)
        grel = None
        if gpath:
            try:
                gab = gabarito_geo.ler_gabarito(gpath)
                grel = gabarito_geo.aplicar_gabarito(r, gab)
            except Exception as e:
                falhas.append(f"{gpath.name}: erro ao ler o gabarito ({type(e).__name__}: {e})")
        classificar_prova(r["questoes"], r["contextos"], lex)
        rel = relatorio.gerar(r)
        rel["gabarito"] = grel
        pasta = Path(a.saida) / r["meta"]["id_prova"]
        (pasta / "prova.json").write_text(json.dumps(r, ensure_ascii=False, indent=1), encoding="utf-8")
        (pasta / "relatorio.json").write_text(json.dumps(rel, ensure_ascii=False, indent=1), encoding="utf-8")
        (pasta / "relatorio.md").write_text(relatorio.resumo_texto(rel), encoding="utf-8")
        if not a.sem_imagens:  # páginas inteiras para o editor manual de recorte (Etapa 4)
            try:
                renderizar_paginas.renderizar(p, pasta)
            except Exception as e:  # não derruba a prova: dá para rodar renderizar_paginas.py depois
                print(f"   aviso: não consegui gerar as páginas para o editor de recorte ({type(e).__name__}: {e})")
        if grel:
            pasta_g = Path(a.saida) / r["meta"]["id_prova"]
            (pasta_g / "gabarito.json").write_text(json.dumps(
                {"arquivo": gab["arquivo"], "status": gab["status"], "caderno": gab["caderno"], "aplicacao": gab["aplicacao"],
                 "itens": {f"{(lg or '')}{n}": {k: v for k, v in it.items() if k not in ("lingua", "numero")}
                           for (lg, n), it in gab["itens"].items()}}, ensure_ascii=False, indent=1), encoding="utf-8")
            (pasta_g / "gabarito_preview.md").write_text(gabarito_geo.preview_md(r, grel), encoding="utf-8")
            print(f"   gabarito {grel['status']}: {grel['com_gabarito']}/{grel['questoes']} ({grel['pct_com_gabarito']}% das esperadas), "
                  f"{grel['discursivas']} discursivas, {grel['anuladas']} anuladas, {len(grel['conflitos'])} conflitos, "
                  f"{len(grel['tipos_corrigidos_pelo_gabarito'])} tipos corrigidos")
            if grel["pct_com_gabarito"] < 90:
                falhas.append(f"{p.name}: só {grel['pct_com_gabarito']}% com gabarito (meta 90%); faltam {grel['sem_gabarito'][:8]}")
            for av in grel["avisos"]:
                print("   aviso gabarito:", av)
        else:
            print("   (sem PDF de gabarito ao lado: questões ficam sem resposta)")
        if a.enviar:
            try:
                resp = enviar_para_site.enviar_pasta(pasta, a.enviar, a.chave or os.environ.get("IMPORTAR_KEY", ""), com_paginas=not a.sem_paginas_no_envio)
                print(f"   enviado ao site: {resp.get('novos', 0)} novas, {resp.get('atualizados', 0)} atualizadas. Revise em {a.enviar.rstrip('/')}{resp.get('url', '/admin/lotes')}")
            except Exception as e:  # um envio que falha não derruba as outras provas
                falhas.append(f"{p.name}: não consegui enviar ao site ({e})")
        resumo.append(rel)
        print(f"{r['meta']['id_prova']}: {rel['itens_extraidos']} itens, {rel['revisar']} p/ revisar, "
              f"figuras/questão {rel['figuras_por_questao_media']}, lacunas {len(rel['lacunas'])}")
        ids_q = [q["id"] for q in r["questoes"]]
        if len(ids_q) != len(set(ids_q)):
            dup = sorted({i for i in ids_q if ids_q.count(i) > 1})
            falhas.append(f"{p.name}: {len(dup)} ids repetidos (ex.: {dup[:3]}): o extrator leu o mesmo item mais de uma vez")
        sem_texto = [a for a in r["meta"]["avisos"] if "sem_texto" in a["aviso"]]
        if rel["itens_extraidos"] == 0 or len(sem_texto) >= max(2, r["meta"]["paginas"] // 2):
            falhas.append(f"{p.name}: {rel['itens_extraidos']} itens e {len(sem_texto)}/{r['meta']['paginas']} páginas sem texto -> provável PDF ESCANEADO (precisa de OCR; ainda não implementado)")
        provavel = {1: 120, 2: 130}.get(r["meta"]["etapa"]) if not r["meta"].get("variante") else None
        if provavel and rel["itens_extraidos"] != provavel:
            print(f"   aviso: PAS{r['meta']['etapa']} costuma ter {provavel} itens; veio {rel['itens_extraidos']} (confira; edições antigas podem ser menores)")
        if rel["itens_esperados"] and rel["itens_extraidos"] != rel["itens_esperados"]:
            falhas.append(f"{p.name}: {rel['itens_extraidos']} itens extraídos, esperados {rel['itens_esperados']} (lacunas: {rel['lacunas'][:10]})")
        if rel["figuras_por_questao_media"] > META_FIG_MEDIA:
            falhas.append(f"{p.name}: média de figuras por questão {rel['figuras_por_questao_media']} > {META_FIG_MEDIA}")
        if rel["enunciado_curto_ou_longo_sem_revisar"]:
            falhas.append(f"{p.name}: enunciado <15 ou >3000 caracteres sem 'revisar': {rel['enunciado_curto_ou_longo_sem_revisar'][:5]}")
        if rel["sem_contexto"]:
            print(f"   aviso: {len(rel['sem_contexto'])} questões sem texto-base (pode ser normal)")
    (Path(a.saida) / "resumo_qualidade.json").write_text(json.dumps(resumo, ensure_ascii=False, indent=1), encoding="utf-8")
    if falhas:
        print("\nMETAS NÃO ATINGIDAS:")
        for f in falhas:
            print(" -", f)
        return 1
    print("\nTodas as metas automáticas atingidas.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
