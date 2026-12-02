# -*- coding: utf-8 -*-
"""Regras de segurança do serviço HTTP do extrator (app.py). Só biblioteca padrão: dá para testar sem FastAPI.

- Com EXTRATOR_KEY definida, TODO pedido (menos /saude) precisa mandar a mesma chave no cabeçalho x-api-key.
- Sem chave, o serviço só aceita conexões do próprio computador (127.0.0.1 / ::1), a menos que se defina
  EXTRATOR_PERMITIR_SEM_CHAVE=1 (não use fora de uma rede fechada). Antes, sem chave, o serviço ficava aberto para todo mundo.
"""
import hmac
import ipaddress
import threading
from dataclasses import dataclass


def origem_local(host):
    """O pedido veio do próprio computador? (127.0.0.0/8, ::1, ::ffff:127.x e "localhost")."""
    if not host:
        return False
    h = host.strip().strip("[]").lower()
    if h == "localhost":
        return True
    try:
        ip = ipaddress.ip_address(h)
    except ValueError:
        return False
    ip = getattr(ip, "ipv4_mapped", None) or ip
    return ip.is_loopback


def chave_confere(esperada, recebida):
    """Comparação em tempo constante (não deixa descobrir a chave medindo o tempo de resposta)."""
    if not esperada or not recebida:
        return False
    return hmac.compare_digest(esperada.encode("utf-8"), recebida.encode("utf-8"))


@dataclass(frozen=True)
class Decisao:
    ok: bool
    status: int = 200
    mensagem: str = ""


def decidir_acesso(chave_config, chave_recebida, host_cliente, permitir_sem_chave=False):
    if chave_config:
        return Decisao(True) if chave_confere(chave_config, chave_recebida) else Decisao(False, 401, "Chave inválida.")
    if permitir_sem_chave or origem_local(host_cliente):
        return Decisao(True)
    return Decisao(False, 403, "O extrator está sem EXTRATOR_KEY e só aceita conexões do próprio computador. "
                               "Defina EXTRATOR_KEY no serviço e a mesma chave no site.")


class ArquivoGrande(Exception):
    pass


def ler_limitado(arq, max_bytes, bloco=1 << 20):
    """Lê o arquivo em pedaços e para assim que passar do limite (não carrega um envio gigante na memória)."""
    partes, total = [], 0
    while True:
        p = arq.read(bloco)
        if not p:
            return b"".join(partes)
        total += len(p)
        if total > max_bytes:
            raise ArquivoGrande()
        partes.append(p)


class Ocupado(Exception):
    pass


class Portao:
    """Limita quantos pedidos pesados ficam dentro do serviço ao mesmo tempo (o resto recebe 503 em vez de travar o servidor)."""

    def __init__(self, maximo):
        self._max, self._n, self._lock = max(1, int(maximo)), 0, threading.Lock()

    def __enter__(self):
        with self._lock:
            if self._n >= self._max:
                raise Ocupado()
            self._n += 1
        return self

    def __exit__(self, *_):
        with self._lock:
            self._n -= 1
