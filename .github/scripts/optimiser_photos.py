"""Réduit automatiquement les photos trop grandes du site.

- Bord long ramené à 2400 px maximum.
- Fichiers de plus de 1,2 Mo recompressés (JPEG qualité 82).
- Orientation de l'appareil appliquée, métadonnées (dont GPS) retirées.
Le nom du fichier ne change pas, donc les liens dans les projets restent valides.
"""
import os
import sys
from pathlib import Path

from PIL import Image, ImageOps

BORD_MAX = 2400
POIDS_MAX = 1_200_000  # octets
DOSSIERS = ["assets/projets", "assets/videos", "_projets"]
EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}

modifies = 0
for dossier in DOSSIERS:
    for chemin in Path(dossier).rglob("*"):
        if chemin.suffix.lower() not in EXTENSIONS or not chemin.is_file():
            continue
        poids = chemin.stat().st_size
        with Image.open(chemin) as im:
            trop_grand = max(im.size) > BORD_MAX
            if not trop_grand and poids <= POIDS_MAX:
                continue
            im = ImageOps.exif_transpose(im)
            if trop_grand:
                im.thumbnail((BORD_MAX, BORD_MAX), Image.LANCZOS)
            ext = chemin.suffix.lower()
            if ext in (".jpg", ".jpeg"):
                im.convert("RGB").save(chemin, "JPEG", quality=82, optimize=True, progressive=True)
            elif ext == ".webp":
                im.save(chemin, "WEBP", quality=82)
            else:
                im.save(chemin, "PNG", optimize=True)
        nouveau = chemin.stat().st_size
        print(f"{chemin} : {poids // 1024} Ko -> {nouveau // 1024} Ko")
        modifies += 1

print(f"{modifies} photo(s) optimisée(s).")
if "GITHUB_OUTPUT" in os.environ:
    with open(os.environ["GITHUB_OUTPUT"], "a") as f:
        f.write(f"modifies={modifies}\n")
