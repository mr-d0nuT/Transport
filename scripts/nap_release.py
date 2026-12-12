#!/usr/bin/env python3
"""Empaqueta, verifica y desempaqueta los datos NAP fuera de git.

El artefacto durable vive como asset de una GitHub Release (gratis en un
repo público, sin caducidad de artefacto de Actions). El workflow de
Pages lo descarga, verifica su SHA-256 contra el manifiesto publicado y
lo desempaqueta en el sitio; la app sigue pidiendo ./nap/<celda>.json
por viewport, igual que cuando nap/ vivía en el repo.

Uso:
  nap_release.py pack   --source . --out-dir dist
  nap_release.py verify --archive dist/nap-data-....tar.gz \
                        --metadata dist/nap-data-....json
  nap_release.py unpack --archive ... --metadata ... --dest _site
"""
import argparse
import gzip
import hashlib
import io
import json
import os
import sys
import tarfile

EXTRA = ("nap-catalog.json", "nap-catalog-summary.json")


def _sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for bloque in iter(lambda: f.read(1 << 20), b""):
            h.update(bloque)
    return h.hexdigest()


def _miembros(source):
    """(ruta en disco, nombre en el tar) ordenados, solo ficheros."""
    nap = os.path.join(source, "nap")
    if not os.path.isfile(os.path.join(nap, "celdas.json")):
        raise SystemExit(f"falta {nap}/celdas.json: nada que empaquetar")
    out = []
    for raiz, dirs, ficheros in os.walk(nap):
        dirs.sort()
        for nombre in sorted(ficheros):
            disco = os.path.join(raiz, nombre)
            if os.path.islink(disco) or not os.path.isfile(disco):
                continue
            out.append((disco, os.path.relpath(disco, source).replace(os.sep, "/")))
    for extra in EXTRA:
        disco = os.path.join(source, extra)
        if os.path.isfile(disco) and not os.path.islink(disco):
            out.append((disco, "catalog/" + extra))
    return sorted(out, key=lambda par: par[1])


def pack(source, out_dir):
    with open(os.path.join(source, "nap", "celdas.json"), encoding="utf-8") as f:
        manifiesto = json.load(f)
    version = str(manifiesto.get("v") or "")
    if not version or "/" in version or ".." in version:
        raise SystemExit(f"versión de manifiesto no válida: {version!r}")
    miembros = _miembros(source)
    os.makedirs(out_dir, exist_ok=True)
    # Nombre provisional para hashear el contenido antes de nombrar el
    # asset: mismo contenido -> mismo nombre, rerun del mismo día incluido.
    provisional = os.path.join(out_dir, ".nap-data-provisional.tar.gz")
    with open(provisional, "wb") as crudo:
        with gzip.GzipFile(filename="", mode="wb", fileobj=crudo, mtime=0) as gz:
            with tarfile.open(fileobj=gz, mode="w", format=tarfile.PAX_FORMAT) as tar:
                for disco, nombre in miembros:
                    info = tarfile.TarInfo(nombre)
                    info.size = os.path.getsize(disco)
                    info.mtime = 0
                    info.mode = 0o644
                    info.uid = info.gid = 0
                    info.uname = info.gname = ""
                    with open(disco, "rb") as f:
                        tar.addfile(info, f)
    sha = _sha256(provisional)
    base = f"nap-data-{version}-{sha[:8]}"
    archivo = os.path.join(out_dir, base + ".tar.gz")
    os.replace(provisional, archivo)
    meta = {
        "schema": 1,
        "version": version,
        "archive": base + ".tar.gz",
        "sha256": sha,
        "bytes": os.path.getsize(archivo),
        "files": len(miembros),
        "paradas": manifiesto.get("paradas"),
        "lineas": manifiesto.get("lineas"),
        "celdas": len(manifiesto.get("celdas") or {}),
        "source_sha": os.environ.get("GITHUB_SHA") or None,
    }
    for nombre in (base + ".json", "nap-data-current.json"):
        with open(os.path.join(out_dir, nombre), "w", encoding="utf-8") as f:
            json.dump(meta, f, ensure_ascii=False, indent=1, sort_keys=True)
            f.write("\n")
    print(json.dumps(meta, ensure_ascii=False))
    return meta


def _seguro(nombre):
    return (nombre and not nombre.startswith("/")
            and ".." not in nombre.split("/")
            and (nombre.startswith("nap/") or nombre.startswith("catalog/")))


def verify(archive, metadata):
    with open(metadata, encoding="utf-8") as f:
        meta = json.load(f)
    if os.path.basename(archive) != meta.get("archive"):
        raise SystemExit("el archivo no es el que nombra el manifiesto")
    sha = _sha256(archive)
    if sha != meta.get("sha256"):
        raise SystemExit(f"SHA-256 no coincide: {sha} != {meta.get('sha256')}")
    if os.path.getsize(archive) != meta.get("bytes"):
        raise SystemExit("el tamaño no coincide con el manifiesto")
    nombres = []
    manifiesto = None
    with tarfile.open(archive, "r:gz") as tar:
        for miembro in tar.getmembers():
            if not miembro.isfile() or not _seguro(miembro.name):
                raise SystemExit(f"miembro no seguro en el tar: {miembro.name!r}")
            nombres.append(miembro.name)
            if miembro.name == "nap/celdas.json":
                manifiesto = json.load(tar.extractfile(miembro))
    if len(nombres) != meta.get("files"):
        raise SystemExit(f"ficheros {len(nombres)} != manifiesto {meta.get('files')}")
    if not manifiesto or str(manifiesto.get("v")) != str(meta.get("version")):
        raise SystemExit("la versión de celdas.json no coincide con el manifiesto")
    if manifiesto.get("paradas") != meta.get("paradas"):
        raise SystemExit("las paradas de celdas.json no coinciden con el manifiesto")
    print(f"OK {meta['archive']}: v{meta['version']}, {meta['files']} ficheros, "
          f"{meta['paradas']} paradas, sha256 verificado")
    return meta


def unpack(archive, metadata, dest):
    meta = verify(archive, metadata)
    os.makedirs(dest, exist_ok=True)
    with tarfile.open(archive, "r:gz") as tar:
        for miembro in tar.getmembers():
            if not miembro.name.startswith("nap/"):
                continue  # el catálogo viaja en el asset, no al sitio
            destino = os.path.join(dest, miembro.name)
            os.makedirs(os.path.dirname(destino), exist_ok=True)
            with tar.extractfile(miembro) as origen, open(destino, "wb") as salida:
                salida.write(origen.read())
    print(f"Desempaquetado nap/ v{meta['version']} en {dest}")
    return meta


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("pack")
    p.add_argument("--source", default=".")
    p.add_argument("--out-dir", default="dist")
    for nombre in ("verify", "unpack"):
        p = sub.add_parser(nombre)
        p.add_argument("--archive", required=True)
        p.add_argument("--metadata", required=True)
        if nombre == "unpack":
            p.add_argument("--dest", required=True)
    args = ap.parse_args(argv)
    if args.cmd == "pack":
        pack(args.source, args.out_dir)
    elif args.cmd == "verify":
        verify(args.archive, args.metadata)
    else:
        unpack(args.archive, args.metadata, args.dest)
    return 0


if __name__ == "__main__":
    sys.exit(main())
