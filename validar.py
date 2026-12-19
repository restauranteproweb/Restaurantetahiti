#!/usr/bin/env python3
"""Valida data/platos.json antes de publicar la carta."""
import json, sys
from pathlib import Path

db = json.loads((Path(__file__).parent / "data" / "platos.json").read_text(encoding="utf-8"))
platos = db["platos"]
oficiales = set(db["alergenos_oficiales"])
errores, avisos = [], []
ids = set()
for p in platos:
    if p["id"] in ids:
        errores.append(f"ID duplicado: {p['id']}")
    ids.add(p["id"])
    if not p["nombre"] or not p["categoria"]:
        errores.append(f"Plato sin nombre o categoría: {p['id']}")
    if not isinstance(p["precio_eur"], (int, float)) or p["precio_eur"] <= 0:
        errores.append(f"Precio no válido en {p['nombre']}: {p['precio_eur']}")
    if p["alergenos"] is not None:
        malos = set(p["alergenos"]) - oficiales
        if malos:
            errores.append(f"Alérgenos no oficiales en {p['nombre']}: {malos}")
    else:
        avisos.append(f"Alérgenos sin confirmar: {p['nombre']}")
    if not p["foto"]:
        avisos.append(f"Sin foto: {p['nombre']}")

print(f"{len(platos)} platos revisados.")
for a in avisos:
    print("AVISO:", a)
if errores:
    for e in errores:
        print("ERROR:", e)
    sys.exit(1)
print("Sin errores. Lista para publicar.")
