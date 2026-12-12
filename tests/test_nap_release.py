#!/usr/bin/env python3
"""Empaquetado NAP fuera de git: determinista, verificado y seguro."""
import json
import os
import sys
import tarfile
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts"))
import nap_release


def fuente(base, version="2026-12-12"):
    os.makedirs(os.path.join(base, "nap", "h"))
    manifiesto = {"v": version, "celda_grados": 0.2, "paradas": 3,
                  "lineas": 2, "celdas": {"200_-11": {"n": 3}}}
    with open(os.path.join(base, "nap", "celdas.json"), "w") as f:
        json.dump(manifiesto, f)
    with open(os.path.join(base, "nap", "200_-11.json"), "w") as f:
        json.dump({"s": [1, 2, 3]}, f)
    with open(os.path.join(base, "nap", "h", "200_-11.json"), "w") as f:
        json.dump({"lines": []}, f)
    with open(os.path.join(base, "nap-catalog.json"), "w") as f:
        json.dump({"conjuntosDatoDto": []}, f)
    return manifiesto


class TestNapRelease(unittest.TestCase):
    def test_pack_verify_unpack(self):
        with tempfile.TemporaryDirectory() as tmp:
            src, dist, site = (os.path.join(tmp, d) for d in ("src", "dist", "site"))
            fuente(src)
            meta = nap_release.pack(src, dist)
            self.assertEqual(meta["version"], "2026-12-12")
            self.assertEqual(meta["paradas"], 3)
            self.assertTrue(os.path.isfile(os.path.join(dist, "nap-data-current.json")))
            archivo = os.path.join(dist, meta["archive"])
            meta_json = os.path.join(dist, meta["archive"].replace(".tar.gz", ".json"))
            nap_release.verify(archivo, meta_json)
            nap_release.unpack(archivo, meta_json, site)
            self.assertTrue(os.path.isfile(os.path.join(site, "nap", "celdas.json")))
            self.assertTrue(os.path.isfile(os.path.join(site, "nap", "h", "200_-11.json")))
            # El catálogo viaja en el asset pero no se publica en el sitio.
            self.assertFalse(os.path.exists(os.path.join(site, "catalog")))

    def test_determinista(self):
        with tempfile.TemporaryDirectory() as tmp:
            src = os.path.join(tmp, "src")
            fuente(src)
            a = nap_release.pack(src, os.path.join(tmp, "a"))
            b = nap_release.pack(src, os.path.join(tmp, "b"))
            self.assertEqual(a["archive"], b["archive"])
            self.assertEqual(a["sha256"], b["sha256"])

    def test_corrupto_no_verifica(self):
        with tempfile.TemporaryDirectory() as tmp:
            src, dist = os.path.join(tmp, "src"), os.path.join(tmp, "dist")
            fuente(src)
            meta = nap_release.pack(src, dist)
            archivo = os.path.join(dist, meta["archive"])
            with open(archivo, "r+b") as f:
                f.seek(-8, os.SEEK_END)
                f.write(b"XXXXXXXX")
            with self.assertRaises(SystemExit):
                nap_release.verify(archivo, os.path.join(dist, "nap-data-current.json"))

    def test_tar_con_travesia_rechazado(self):
        with tempfile.TemporaryDirectory() as tmp:
            src, dist = os.path.join(tmp, "src"), os.path.join(tmp, "dist")
            fuente(src)
            meta = nap_release.pack(src, dist)
            archivo = os.path.join(dist, meta["archive"])
            # Reempaqueta con un miembro ../evil y manifiesto a juego en
            # hash/tamaño/ficheros: aun así debe rechazarse por inseguro.
            import gzip, hashlib, io
            crudo = os.path.join(tmp, "evil.tar.gz")
            with open(crudo, "wb") as out:
                with gzip.GzipFile(filename="", mode="wb", fileobj=out, mtime=0) as gz:
                    with tarfile.open(fileobj=gz, mode="w") as tar:
                        for nombre, datos in (
                                ("nap/celdas.json", json.dumps(
                                    {"v": meta["version"], "paradas": 3}).encode()),
                                ("../evil.json", b"{}")):
                            info = tarfile.TarInfo(nombre)
                            info.size = len(datos)
                            tar.addfile(info, io.BytesIO(datos))
            meta2 = dict(meta, archive=os.path.basename(crudo),
                         sha256=hashlib.sha256(open(crudo, "rb").read()).hexdigest(),  # noqa: SIM115
                         bytes=os.path.getsize(crudo), files=2)
            meta_json = os.path.join(tmp, "evil.json")
            with open(meta_json, "w") as f:
                json.dump(meta2, f)
            with self.assertRaises(SystemExit):
                nap_release.verify(crudo, meta_json)


if __name__ == "__main__":
    unittest.main(verbosity=2)
