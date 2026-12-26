"""Range les médias du CMS et supprime ceux qui ne servent plus (lancé chaque nuit par menage-medias.yml).

Arborescence de assets/medias/ :
    projets/<nom-du-projet>/   photos et vidéos d'un projet (même nom que _projets/<nom-du-projet>.md)
    accueil/  services/  a-propos/   images de ces pages

1. Un média utilisé par un projet ou une page mais posé ailleurs est déplacé dans le bon dossier,
   et son adresse est corrigée dans le projet ou la page.
2. Un média que plus rien n'utilise est supprimé. Un fichier envoyé, déplacé ou modifié il y a moins
   de DELAI_JOURS est gardé, pour laisser le temps de finir un projet dont les photos sont déjà envoyées.
   (Une suppression se rattrape toujours dans l'historique GitHub.)

Au moindre doute (fichier illisible, historique git incomplet), le script s'arrête sans rien toucher.
Écrit menage=1 dans GITHUB_OUTPUT si quelque chose a changé. Option --essai : affiche sans rien faire.
"""
import filecmp
import os
import re
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import quote

import yaml

RACINE = Path("assets/medias")
PAGES = {"_data/accueil.yml": "accueil", "_data/services.yml": "services", "_data/apropos.yml": "a-propos"}
DOSSIERS_FIXES = {RACINE / d for d in ["projets", *PAGES.values()]}
IMAGES = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
DELAI_JOURS = 7
ESSAI = "--essai" in sys.argv

# Tout ce qui peut contenir l'adresse d'un média (orientations.yml est généré, il ne compte pas).
SOURCES = ["_projets/**/*.md", "_rubriques/**/*.md", "_data/**/*.yml", "_includes/**/*", "_layouts/**/*",
           "*.html", "*.md", "assets/css/**/*", "assets/js/**/*", "assets/galerie/**/*", "functions/**/*", "_config.yml"]
IGNORES = {"_data/orientations.yml"}


def git(*args):
    return subprocess.run(["git", *args], check=True, capture_output=True, text=True).stdout.strip()


def jours_depuis_modification(chemin):
    date = git("log", "-1", "--format=%ct", "--", chemin.as_posix())
    return (time.time() - int(date)) / 86400 if date else 0


def motif(chemin):
    """Retrouve l'adresse du média, même encodée (%20) ou coupée sur deux lignes par le CMS (YAML)."""
    url = "/" + chemin.as_posix()
    formes = {re.escape(url).replace(r"\ ", r"\s+"), re.escape(quote(url))}
    return re.compile("(?:" + "|".join(sorted(formes)) + ")")


def video_source(chemin):
    """« x-apercu.mp4 » est fabriqué à partir de « x.mp4 » : il suit le même sort."""
    if chemin.name.lower().endswith("-apercu.mp4"):
        for f in chemin.parent.iterdir():
            if f.name.lower() == chemin.name.lower().replace("-apercu.mp4", ".mp4"):
                return f
    return None


def lire_textes():
    textes = {}
    for source in SOURCES:
        for f in Path(".").glob(source):
            if f.is_file() and f.as_posix() not in IGNORES:
                textes[f.as_posix()] = f.read_text(encoding="utf-8")
    return textes


def lire_projets(textes):
    projets = {}
    for f, texte in textes.items():
        if not f.startswith("_projets/"):
            continue
        parties = re.split(r"^---\s*$", texte, maxsplit=2, flags=re.M)
        infos = yaml.safe_load(parties[1]) if len(parties) == 3 else None
        if not isinstance(infos, dict):
            sys.exit(f"{f} : en-tête illisible, ménage annulé.")
        projets[f] = infos
    return projets


def dossier_de(source):
    if source in PAGES:
        return RACINE / PAGES[source]
    if source.startswith("_projets/"):
        return RACINE / "projets" / Path(source).stem
    return None


def utilisateurs(chemin, textes, projets):
    """Fichiers du site qui utilisent ce média."""
    m = motif(chemin)
    trouves = {f for f, texte in textes.items() if m.search(texte)}
    for f, infos in projets.items():
        dossier = dossier_de(f)
        if dossier not in chemin.parents:
            continue
        # Sans liste « photos », la page du projet affiche toutes les images de son dossier.
        if not infos.get("photos") and chemin.suffix.lower() in IMAGES:
            trouves.add(f)
        # Un nom sans « / » (ex. couverture: 01.jpg) est cherché dans le dossier du projet.
        noms = [infos.get("couverture"), *(infos.get("photos") or [])]
        if chemin.relative_to(dossier).as_posix() in noms:
            trouves.add(f)
    return trouves


def bon_dossier(chemin, sources):
    """Dossier où ranger le média, ou None s'il est déjà à sa place (ou utilisé par le code du site)."""
    dossiers = [dossier_de(s) for s in sorted(sources, key=lambda s: (not s.startswith("_projets/"), s))]
    if not dossiers or None in dossiers or any(d in chemin.parents for d in dossiers):
        return None
    return dossiers[0]


def deplacer(chemin, dossier, sources, textes):
    cible, n = dossier / chemin.name, 2
    while cible.exists() and not filecmp.cmp(chemin, cible, shallow=False):
        cible, n = dossier / f"{chemin.stem}-{n}{chemin.suffix}", n + 1
    print(f"rangé : {chemin} -> {cible}")
    if ESSAI:
        return
    dossier.mkdir(parents=True, exist_ok=True)
    apercu = chemin.with_name(f"{chemin.stem}-apercu.mp4")
    if chemin.suffix.lower() == ".mp4" and apercu.exists():
        apercu.replace(cible.with_name(f"{cible.stem}-apercu.mp4"))
    chemin.replace(cible)
    m, url = motif(chemin), "/" + cible.as_posix()
    for s in sources:
        textes[s] = m.sub(lambda _: url, textes[s])
        Path(s).write_text(textes[s], encoding="utf-8")


def fichiers():
    return sorted(f for f in RACINE.rglob("*") if f.is_file() and f.name != ".gitkeep")


def ranger(textes, projets):
    change = False
    for chemin in fichiers():
        if not chemin.exists() or video_source(chemin):
            continue
        sources = utilisateurs(chemin, textes, projets)
        dossier = bon_dossier(chemin, sources)
        if dossier:
            deplacer(chemin, dossier, sources, textes)
            change = True
    return change


def supprimer(textes, projets):
    change = False
    for chemin in fichiers():
        if utilisateurs(video_source(chemin) or chemin, textes, projets) or utilisateurs(chemin, textes, projets):
            continue
        age = jours_depuis_modification(chemin)
        if age < DELAI_JOURS:
            print(f"inutilisé, gardé encore {DELAI_JOURS - age:.0f} jour(s) : {chemin}")
            continue
        print(f"supprimé : {chemin}")
        if not ESSAI:
            chemin.unlink()
        change = True
    return change


def nettoyer_dossiers():
    """Les « .gitkeep » créés par le CMS ne servent qu'aux dossiers vides."""
    change = False
    for garde in sorted(RACINE.rglob(".gitkeep"), reverse=True):
        dossier = garde.parent
        if dossier in DOSSIERS_FIXES:
            continue
        vide = not any(f != garde for f in dossier.iterdir())
        if vide and jours_depuis_modification(garde) < DELAI_JOURS:
            continue
        print(f"dossier nettoyé : {dossier}")
        if not ESSAI:
            garde.unlink()
            if vide:
                dossier.rmdir()
        change = True
    return change


def main():
    if git("rev-parse", "--is-shallow-repository") == "true":
        sys.exit("Historique git incomplet : impossible de connaître l'âge des fichiers, ménage annulé.")
    textes = lire_textes()
    projets = lire_projets(textes)
    change = ranger(textes, projets)
    change = supprimer(textes, projets) or change
    change = nettoyer_dossiers() or change
    if not change:
        print("Tout est déjà en ordre.")
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as f:
            f.write(f"menage={1 if change else 0}\n")


if __name__ == "__main__":
    main()
