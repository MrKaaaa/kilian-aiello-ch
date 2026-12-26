"""Retire de _data/ordre.yml (CMS « 🗂 Ordre des projets ») les projets qui n'existent plus.

Lancé par le workflow optimiser-photos.yml à chaque changement dans _projets/.
Ne touche qu'aux lignes « - _projets/... » dont le fichier a disparu ; le reste du fichier est gardé tel quel.
Écrit ordre=1 dans GITHUB_OUTPUT si le fichier a changé.
"""
import os
import re

CHEMIN = "_data/ordre.yml"


def main():
    change = False
    if os.path.exists(CHEMIN):
        with open(CHEMIN, encoding="utf-8") as f:
            lignes = f.readlines()
        gardees = []
        for ligne in lignes:
            m = re.match(r"""^\s*-\s*['"]?(_projets/[^'"\n]+?)['"]?\s*$""", ligne)
            if m and not os.path.exists(m.group(1)):
                print(f"Retiré de l'ordre : {m.group(1)}")
                change = True
                continue
            gardees.append(ligne)
        if change:
            with open(CHEMIN, "w", encoding="utf-8") as f:
                f.writelines(gardees)
    sortie = os.environ.get("GITHUB_OUTPUT")
    if sortie:
        with open(sortie, "a") as f:
            f.write(f"ordre={1 if change else 0}\n")


if __name__ == "__main__":
    main()
