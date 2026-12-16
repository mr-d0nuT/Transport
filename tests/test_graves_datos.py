#!/usr/bin/env python3
"""Bugs graves de datos/CI/seguridad (v246), sintético y sin red.

- Un horario caducado no pasa por tener la 'v' fresca; a <=3 días avisa.
- El TRAM de ayer es error, no un dato más.
- Pages no publica sin CI y un dispatch HTTP caído no queda verde.
- La clave de TMB no vive en el cliente y el relé cubre lo que se le pide.
- CDN fijado con SRI; CSP sin marcos/formularios/objetos.
"""
import json, pathlib, re, subprocess, sys, tempfile

R = pathlib.Path(__file__).resolve().parent.parent
HOY = "2026-12-15"

def valida(*rutas, today=HOY):
    return subprocess.run(
        [sys.executable, str(R / "scripts/validate_data.py"),
         "--today", today, "--max-age-days", "60", *map(str, rutas)],
        capture_output=True, text=True)

def escribe(d, nombre, datos):
    p = pathlib.Path(d) / nombre
    p.parent.mkdir(parents=True, exist_ok=True)
    # relleno: el validador rechaza JSON sospechosamente pequeños
    datos = {**datos, "_relleno": "x" * 200} if isinstance(datos, dict) else datos
    p.write_text(json.dumps(datos))
    return p

with tempfile.TemporaryDirectory() as d:
    # El bug exacto: v fresca (14 días) y último servicio hace 5 días.
    caducado = escribe(d, "amb/1.json", {"v": "2026-12-01",
                       "dates": {"20261209": [0], "20261210": [0]}})
    r = valida(pathlib.Path(d) / "amb")
    assert r.returncode == 1 and "CADUCADO" in r.stdout, r.stdout

    # Cubre hoy pero se acaba en 2 días: pasa, avisando en voz alta.
    escribe(d, "cat/1.json", {"v": "2026-12-08", "dates": {"20261215": [0], "20261217": [0]}})
    r = valida(pathlib.Path(d) / "cat")
    assert r.returncode == 0 and "::warning::" in r.stdout and "2026-12-17" in r.stdout, r.stdout

    # Con margen: verde sin aviso. Sin hoy aunque haya futuro: error.
    escribe(d, "ok/1.json", {"v": "2026-12-15", "dates": {"20261215": [0], "20261224": [0]}})
    r = valida(pathlib.Path(d) / "ok")
    assert r.returncode == 0 and "::warning::" not in r.stdout, r.stdout
    escribe(d, "hueco/1.json", {"v": "2026-12-15", "dates": {"20261216": [0], "20261224": [0]}})
    assert valida(pathlib.Path(d) / "hueco").returncode == 1

    # Por conjunto, no por trozo: un trozo sin servicio hoy no tumba la red.
    escribe(d, "red/a.json", {"v": "2026-12-15", "dates": {"20261215": [0], "20261224": [0]}})
    escribe(d, "red/b.json", {"v": "2026-12-15", "dates": {"20261220": [0]}})
    assert valida(pathlib.Path(d) / "red").returncode == 0

    # TRAM: el de ayer (2026-12-14) el 15 es inútil; el de hoy pasa.
    tram = lambda h, a: {"v": h, "hoy": {"fecha": h.replace("-", ""), "s": [[41.4, 2.1, "X", []]]},
                         "ayer": {"fecha": a.replace("-", ""), "s": [[41.4, 2.1, "X", []]]}}
    escribe(d, "viejo/tram-sched.json", tram("2026-12-14", "2026-12-13"))
    r = valida(pathlib.Path(d) / "viejo/tram-sched.json")
    assert r.returncode == 1 and "no de hoy" in r.stdout, r.stdout
    escribe(d, "nuevo/tram-sched.json", tram("2026-12-15", "2026-12-14"))
    assert valida(pathlib.Path(d) / "nuevo/tram-sched.json").returncode == 0

wf = {p.name: p.read_text() for p in (R / ".github/workflows").glob("*.yml")}
assert "workflow_call:" in wf["ci.yml"], "CI reutilizable"
assert "uses: ./.github/workflows/ci.yml" in wf["pages.yml"]
assert re.search(r"build:\n\s+needs: ci", wf["pages.yml"]), "Pages espera al CI"
for nombre, s in wf.items():
    for linea in s.splitlines():
        if "curl " in linea and "dispatches" not in linea and "-X POST" in linea:
            assert "-fsS" in linea, f"{nombre}: dispatch sin -f (HTTP caído quedaría verde)"
    if "/dispatches" in s:
        assert "exit 1" in s.split("/dispatches")[1][:400], f"{nombre}: dispatch fallido no falla"
for conjunto in ("tram-sched.json", "amb-bus", "cat-bus", "tmb-sched", "catbus.json"):
    assert conjunto in wf["ci.yml"], f"CI no valida {conjunto}"
assert '"tmb":true' in wf["relay.yml"], "el despliegue del relé exige los secretos TMB"

cliente = {n: (R / n).read_text() for n in
           ("app.js", "estimados.js", "network.js", "paradas.js", "index.html")}
for n, s in cliente.items():
    assert "TMB_AUTH" not in s and "api.tmb.cat" not in s, f"{n}: TMB directo"
    assert not re.search(r"(APP_ID|APP_KEY)\s*=\s*'[^']+'", s), f"{n}: clave en el cliente"
worker = (R / "relay/worker.js").read_text()
prefijos = set(re.findall(r"'(v1/[a-z]+/)'", worker))
pedidos = {f"v1/{m}/" for s in cliente.values() for m in re.findall(r"/tmb/v1/([a-z]+)/", s)}
assert pedidos and pedidos <= prefijos, f"el relé no cubre {pedidos - prefijos}"
for script in ("scripts/build_tmb.py", "scripts/build_corresp.py"):
    assert "const APP_" not in (R / script).read_text(), f"{script}: ya no lee la clave del cliente"

html = cliente["index.html"]
cdn = re.findall(r'https://unpkg\.com/[^"]+\.(?:js|css)', html)
assert len(cdn) == 5, cdn
for u in cdn:
    linea = next(l for l in html.splitlines() if u in l)
    assert re.search(r"@\d+\.\d+\.\d+/", u) and 'integrity="sha384-' in linea, u
csp = re.search(r'Content-Security-Policy" content="([^"]+)"', html).group(1)
for regla in ("object-src 'none'", "frame-src 'none'", "form-action 'none'", "base-uri 'self'"):
    assert regla in csp, regla
assert "script-src 'self' https://unpkg.com " not in csp, "unpkg entero ya no: rutas versionadas"

# Sin verdes vacíos.
assert "assert" in (R / "tests/test_maplibre.js").read_text()
assert "createBaseLayer" in (R / "tests/test_maplibre.js").read_text()
pagina = (R / "tests/test_page.js").read_text()
assert "::warning::" in pagina and "TRANSPORT_REQUIRE_PUPPETEER" in pagina

print("✓ graves datos/CI/seguridad: caducidad, Pages tras CI, dispatch, TMB por relé, SRI/CSP")
