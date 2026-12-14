#!/usr/bin/env python3
"""Servidor de desarrollo de Som-hi!

Sirve el árbol de trabajo tal cual, con dos diferencias respecto a
`python3 -m http.server`:

1. Nada se cachea (`Cache-Control: no-store`), para que un cambio se vea
   al recargar sin pelearse con el service worker.
2. Lo que falte bajo `/nap/` se redirige al sitio publicado. Los datos del
   NAP (246 MB, miles de ficheros) no están en git: viven como asset de la
   Release «nap-data» y los monta el workflow de Pages. Sin este reenvío,
   en local el índice daba 404 y la app se veía como si media España no
   tuviera transporte: en Madrid solo salían las paradas de Renfe.

Uso:  python3 scripts/dev_server.py [puerto]
"""
import functools
import http.server
import os
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLICADO = 'https://mr-d0nut.github.io/Transport'
PUERTO = int(sys.argv[1]) if len(sys.argv) > 1 else 8797


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, max-age=0')
        self.send_header('Access-Control-Allow-Origin', '*')
        super().end_headers()

    def send_head(self):
        ruta = self.path.split('?', 1)[0].split('#', 1)[0]
        if ruta.startswith('/nap/') and not os.path.exists(self.translate_path(ruta)):
            self.send_response(302)
            self.send_header('Location', PUBLICADO + ruta)
            self.end_headers()
            return None
        return super().send_head()

    def log_message(self, fmt, *args):
        pass


if __name__ == '__main__':
    os.chdir(RAIZ)
    servidor = http.server.ThreadingHTTPServer(
        ('127.0.0.1', PUERTO), functools.partial(Handler, directory=RAIZ))
    print('Som-hi! en http://127.0.0.1:%d  (nap/ se reenvía a %s)' % (PUERTO, PUBLICADO), flush=True)
    servidor.serve_forever()
