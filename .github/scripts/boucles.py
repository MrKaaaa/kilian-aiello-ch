"""Prépare les extraits vidéo en boucle des projets (vidéos réglées « En boucle » dans l'éditeur).

Pour chaque x.mp4 avec « boucle: true », trois fichiers dans assets/boucles/ (même chemin que la vidéo) :
    x.mp4       version ordinateur (1600 px)     x-tel.mp4   version téléphone (1080 px)
    x.jpg       la toute première image, montrée le temps que la vidéo arrive
Sans piste son : une piste son crée un petit arrêt à chaque tour de boucle. Le débit est plafonné pour que la lecture
ne s'arrête jamais en route. Le site s'en sert dès qu'ils existent, sinon il lit la vidéo d'origine.
Les fichiers dont l'extrait a disparu sont supprimés. Lancé avant optimiser_videos.sh, pour partir de la meilleure qualité.
"""
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.parse import unquote

import yaml

RACINE = Path("assets/boucles")
POIDS_MAX = 20e6  # octets ; Cloudflare refuse un fichier de plus de 25 Mo


def extraits():
    for f in sorted(Path("_projets").rglob("*.md")):
        parties = re.split(r"^---\s*$", f.read_text(encoding="utf-8"), maxsplit=2, flags=re.M)
        try:
            infos = yaml.safe_load(parties[1]) if len(parties) == 3 else None
        except yaml.YAMLError as e:
            sys.exit(f"{f} : en-tête illisible, extraits laissés tels quels ({e}).")
        for v in (infos or {}).get("videos") or []:
            if isinstance(v, dict) and v.get("boucle") is True and v.get("fichier"):
                adresse = str(v["fichier"]).lstrip("/")
                chemin = Path(adresse if Path(adresse).exists() else unquote(adresse))
                if chemin.suffix.lower() == ".mp4" and chemin.is_file() and Path("assets/medias") in chemin.parents and ".." not in chemin.parts:
                    yield chemin


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", *map(str, args)], check=True)


def convertir(source, cible, bord, crf, debit):
    duree = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", source],
                                 check=True, capture_output=True, text=True).stdout.strip() or 0)
    if duree:
        debit = min(debit, int(POIDS_MAX * 8 / duree))
    ffmpeg("-i", source, "-map", "0:v:0", "-an", "-map_metadata", "-1",
           "-vf", f"scale='if(gte(iw,ih),min({bord},iw),-2)':'if(gte(iw,ih),-2,min({bord},ih))',scale='trunc(iw/2)*2':'trunc(ih/2)*2',setsar=1,format=yuv420p",
           "-c:v", "libx264", "-preset", "slow", "-crf", crf, "-maxrate", debit, "-bufsize", debit * 2,
           "-movflags", "+faststart", cible)


def main():
    attendus, faits = set(), 0
    for source in dict.fromkeys(extraits()):
        base = RACINE / source.with_suffix("")
        ordi, tel, image = (base.with_name(base.name + fin) for fin in (".mp4", "-tel.mp4", ".jpg"))
        attendus |= {ordi, tel, image}
        if ordi.exists() and tel.exists() and image.exists():
            continue
        if not shutil.which("ffmpeg"):
            subprocess.run("sudo apt-get update -q && sudo apt-get install -y -q ffmpeg", shell=True, check=True)
        base.parent.mkdir(parents=True, exist_ok=True)
        try:
            convertir(source, ordi, 1600, 24, 5_000_000)
            convertir(source, tel, 1080, 26, 2_500_000)
            ffmpeg("-i", ordi, "-frames:v", "1", "-q:v", "4", image)
        except (subprocess.CalledProcessError, ValueError) as e:
            # Une vidéo abîmée ne doit pas bloquer les autres : le site lira le fichier d'origine
            print(f"{source} : extrait impossible à préparer ({e})")
            for x in (ordi, tel, image):
                x.unlink(missing_ok=True)
            continue
        print(f"extrait prêt : {source} -> {ordi.stat().st_size // 1024} Ko (ordi), {tel.stat().st_size // 1024} Ko (téléphone)")
        faits += 1
    for f in sorted(RACINE.rglob("*")):
        if f.is_file() and f.name != ".gitkeep" and f not in attendus:
            f.unlink()
            faits += 1
            print(f"extrait retiré : {f}")
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as s:
            s.write(f"boucles={faits}\n")


if __name__ == "__main__":
    main()
