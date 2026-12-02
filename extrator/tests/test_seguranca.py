import io
import threading
import unittest

import seguranca as seg


class TestOrigem(unittest.TestCase):
    def test_locais(self):
        for h in ("127.0.0.1", "127.5.5.5", "::1", "[::1]", "localhost", "LOCALHOST", "::ffff:127.0.0.1"):
            self.assertTrue(seg.origem_local(h), h)

    def test_nao_locais(self):
        for h in (None, "", "testclient", "10.0.0.5", "172.17.0.1", "192.168.0.4", "8.8.8.8", "2001:db8::1", "127.0.0.1.evil.com", "::ffff:10.0.0.1"):
            self.assertFalse(seg.origem_local(h), h)


class TestAcesso(unittest.TestCase):
    def test_com_chave(self):
        self.assertTrue(seg.decidir_acesso("segredo", "segredo", "8.8.8.8").ok)  # de fora, mas com a chave certa
        for errada in (None, "", "segred", "segredo ", "SEGREDO"):
            d = seg.decidir_acesso("segredo", errada, "127.0.0.1")  # até do próprio computador a chave é exigida
            self.assertFalse(d.ok, errada)
            self.assertEqual(d.status, 401)

    def test_chave_com_acento_nao_quebra(self):
        self.assertTrue(seg.decidir_acesso("sé-gredo", "sé-gredo", None).ok)
        self.assertFalse(seg.decidir_acesso("sé-gredo", "se-gredo", None).ok)

    def test_sem_chave_so_local(self):
        self.assertTrue(seg.decidir_acesso(None, None, "127.0.0.1").ok)
        self.assertTrue(seg.decidir_acesso("", None, "::1").ok)  # chave vazia = sem chave
        d = seg.decidir_acesso(None, None, "10.1.2.3")
        self.assertFalse(d.ok)
        self.assertEqual(d.status, 403)
        self.assertIn("EXTRATOR_KEY", d.mensagem)

    def test_sem_chave_mas_liberado_de_proposito(self):
        self.assertTrue(seg.decidir_acesso(None, None, "10.1.2.3", permitir_sem_chave=True).ok)

    def test_chave_enviada_sem_chave_configurada_nao_libera_de_fora(self):
        self.assertFalse(seg.decidir_acesso(None, "qualquer", "10.1.2.3").ok)


class TestLimites(unittest.TestCase):
    def test_leitura_limitada(self):
        self.assertEqual(seg.ler_limitado(io.BytesIO(b"x" * 100), 100), b"x" * 100)
        with self.assertRaises(seg.ArquivoGrande):
            seg.ler_limitado(io.BytesIO(b"x" * 101), 100)

    def test_leitura_limitada_nao_carrega_tudo(self):
        class Infinito:  # um envio sem fim: tem que parar no limite, sem estourar a memória
            lidos = 0

            def read(self, n):
                Infinito.lidos += n
                return b"x" * n

        with self.assertRaises(seg.ArquivoGrande):
            seg.ler_limitado(Infinito(), 10 * 1024 * 1024, bloco=1 << 20)
        self.assertLessEqual(Infinito.lidos, 11 * 1024 * 1024)

    def test_portao(self):
        p = seg.Portao(2)
        with p:
            with p:
                with self.assertRaises(seg.Ocupado):
                    with p:
                        pass
            with p:  # saiu um: entra outro
                pass

    def test_portao_libera_mesmo_com_erro(self):
        p = seg.Portao(1)
        with self.assertRaises(RuntimeError):
            with p:
                raise RuntimeError("falhou")
        with p:
            pass

    def test_portao_com_varias_threads(self):
        p, dentro, pico, lock = seg.Portao(3), [0], [0], threading.Lock()
        recusados = []

        def tarefa():
            try:
                with p:
                    with lock:
                        dentro[0] += 1
                        pico[0] = max(pico[0], dentro[0])
                    threading.Event().wait(0.05)
                    with lock:
                        dentro[0] -= 1
            except seg.Ocupado:
                recusados.append(1)

        ts = [threading.Thread(target=tarefa) for _ in range(10)]
        [t.start() for t in ts]
        [t.join() for t in ts]
        self.assertLessEqual(pico[0], 3)
        self.assertGreater(len(recusados), 0)


if __name__ == "__main__":
    unittest.main()
