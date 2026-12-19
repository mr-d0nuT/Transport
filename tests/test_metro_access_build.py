"""Contrato del activo de accesos que se sirve junto al sitio."""
import importlib.util
import pathlib
import tempfile
import json

root = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("build", root / "scripts/build_metro_access.py")
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)


def entrada(i):
    return {"type": "Feature", "geometry": {"type": "Point", "coordinates": [2.16, 41.4]},
            "properties": {"ID_ACCES": i, "CODI_GRUP_ESTACIO": 7000+i//2,
                           "NOM_ESTACIO": f"Estación {i//2}", "NOM_ACCES": "Mismo nombre",
                           "NUM_ASCENSORS": 0, "DATA": "2025-01-02Z", "no_publicar": "otro metadato"}}


f = [entrada(i) for i in range(220)]
repite = entrada(1)
repite["properties"]["NUM_ASCENSORS"] = 1
ajena = entrada(999)
ajena["geometry"]["coordinates"] = [-3.6, 40.4]
data = {"features": f + [repite, ajena]}
comp = build.compacta(data)
assert len(comp["features"]) == 220
assert comp["estaciones"] == 110
assert comp["v"] == "2025-01-02"
assert comp["features"][1]["properties"]["NUM_ASCENSORS"] == 1
assert "no_publicar" not in comp["features"][0]["properties"]
try:
    build.compacta({"features": f[:10]})
except ValueError:
    pass
else:
    raise AssertionError("no se admite un respaldo incompleto")

with tempfile.TemporaryDirectory() as d:
    d = pathlib.Path(d)
    source, target = d / "directo.json", d / "site" / "accesos-metro-tmb.json"
    source.write_text(json.dumps(data))
    build.genera(target, source)
    assert json.loads(target.read_text()) == comp
    llamados = []
    def desc(u):
        llamados.append(u)
        if u != build.PREVIO:
            raise OSError("relé caído")
        return comp
    build.descarga = desc
    build.genera(target)
    assert llamados[-1] == build.PREVIO
    assert json.loads(target.read_text()) == comp

print("Copia oficial de TMB: valida, deduplica por acceso y conserva el último respaldo.")
