"""Crée une version légère (1200 px de côté max) de chaque photo de projet, pour les téléphones.

Les versions légères sont rangées à part, dans assets/leger/ (même chemin que sur le site),
pour ne pas encombrer la médiathèque du CMS. Le site les utilise automatiquement quand elles existent.
Les versions dont la photo d'origine a disparu sont supprimées.
"""
import os
from pathlib import Path

from PIL import Image, ImageOps

BORD = 1200
RACINE = Path("assets/leger")
EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


def url_de(chemin: Path) -> str:
    """Chemin du fichier tel qu'il apparaît sur le site (le dossier _projets devient /projets)."""
    p = chemin.as_posix()
    if p.startswith("_projets/"):
        p = "projets/" + p[len("_projets/"):]
    return p


attendus = set()
crees = 0
for dossier in ["assets/projets", "_projets"]:
    for chemin in Path(dossier).rglob("*"):
        if chemin.suffix.lower() not in EXTENSIONS or not chemin.is_file():
            continue
        cible = RACINE / url_de(chemin)
        with Image.open(chemin) as im:
            if max(im.size) <= BORD * 1.15:
                continue  # déjà assez légère
            attendus.add(cible)
            # Déjà faite et à la bonne proportion : rien à refaire
            if cible.exists():
                with Image.open(cible) as l:
                    if abs(l.size[0] / l.size[1] - im.size[0] / im.size[1]) < 0.01:
                        continue
            im = ImageOps.exif_transpose(im)
            im.thumbnail((BORD, BORD), Image.LANCZOS)
            cible.parent.mkdir(parents=True, exist_ok=True)
            ext = cible.suffix.lower()
            if ext in (".jpg", ".jpeg"):
                im.convert("RGB").save(cible, "JPEG", quality=78, optimize=True, progressive=True)
            elif ext == ".webp":
                im.save(cible, "WEBP", quality=78)
            else:
                im.save(cible, "PNG", optimize=True)
            crees += 1
            print(f"version légère : {cible}")

supprimees = 0
if RACINE.exists():
    for f in RACINE.rglob("*"):
        if f.is_file() and f not in attendus:
            f.unlink()
            supprimees += 1

# Orientation de chaque photo (v = verticale, h = horizontale), pour que le site
# puisse mettre deux photos verticales côte à côte sans attendre leur chargement.
orientations = {}
for dossier in ["assets/projets", "_projets"]:
    for chemin in sorted(Path(dossier).rglob("*")):
        if chemin.suffix.lower() not in EXTENSIONS or not chemin.is_file():
            continue
        try:
            with Image.open(chemin) as im:
                im = ImageOps.exif_transpose(im)
                w, h = im.size
        except Exception:
            continue
        orientations["/" + url_de(chemin)] = "v" if h > w * 1.05 else "h"
fichier = Path("_data/orientations.yml")
contenu = "# Fichier créé automatiquement (orientation des photos). Ne pas modifier.\n" + "".join(f'"{k}": {v}\n' for k, v in orientations.items())
if not fichier.exists() or fichier.read_text(encoding="utf-8") != contenu:
    fichier.write_text(contenu, encoding="utf-8")
    crees += 1
    print("orientations des photos mises à jour")

print(f"{crees} version(s) légère(s) créée(s), {supprimees} supprimée(s).")
if "GITHUB_OUTPUT" in os.environ:
    with open(os.environ["GITHUB_OUTPUT"], "a") as fo:
        fo.write(f"legeres={crees + supprimees}\n")
