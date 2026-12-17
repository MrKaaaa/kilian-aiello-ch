"""Refait les icônes (onglet, téléphone, Google) et l'image de partage à partir du logo
choisi dans le CMS (_data/logo.yml), dans l'esprit du zine :
- icônes : logo court (KA) crème sur fond encre (ou papier / couleur signature, au choix) ;
- image de partage : le logo noir sur la couleur signature.
Ne refait rien si ni le logo ni les réglages n'ont changé."""
import hashlib, os, sys
import yaml
from PIL import Image, ImageEnhance

racine = os.getcwd()
ENCRE, PAPIER, CREME = "#111111", "#FFFFFF", "#FCEBD5"

def chemin(url):
    return os.path.join(racine, str(url).lstrip("/")) if url else None

def lire(f):
    try:
        return yaml.safe_load(open(f, encoding="utf-8")) or {}
    except FileNotFoundError:
        return {}

def front_matter(f):
    txt = open(f, encoding="utf-8").read()
    if not txt.startswith("---"):
        return {}
    try:
        return yaml.safe_load(txt.split("---", 2)[1]) or {}
    except yaml.YAMLError:
        return {}

logo_cfg = lire("_data/logo.yml")
style = lire("_data/style.yml")

signature = str(style.get("couleur_signature") or "#EB3F1C").strip()
if signature == "autre":
    signature = str(style.get("couleur_perso") or "#EB3F1C").strip()
if not signature.startswith("#"):
    signature = "#" + signature

mode = (logo_cfg.get("couleur_logo") or "creme").strip()
fond = {"encre": ENCRE, "papier": PAPIER, "signature": signature}.get(
    (logo_cfg.get("fond_icones") or "encre").strip(), ENCRE)
logo = chemin(logo_cfg.get("logo"))
court = chemin(logo_cfg.get("logo_court")) or logo
if not logo or not os.path.exists(logo):
    print("Pas de logo, rien à faire."); sys.exit(0)
if not os.path.exists(court):
    court = logo

empreinte = hashlib.sha1()
for f in (logo, court):
    if f:
        empreinte.update(open(f, "rb").read())
empreinte.update(f"{mode}|{fond}|{signature}|v3".encode())
empreinte = empreinte.hexdigest()
fichier_empreinte = "assets/logo/.empreinte"
if os.path.exists(fichier_empreinte) and open(fichier_empreinte).read().strip() == empreinte:
    print("Icônes déjà à jour."); sys.exit(0)

def teinte_logo(sur):
    if mode == "creme":
        return CREME if sur != PAPIER else ENCRE
    return {"noir": "#111111", "blanc": "#FFFFFF"}.get(mode)

def charger(f, couleur):
    im = Image.open(f).convert("RGBA")
    bbox = im.getchannel("A").getbbox()
    if bbox:
        im = im.crop(bbox)
    if couleur:
        plein = Image.new("RGBA", im.size, couleur)
        plein.putalpha(im.getchannel("A"))
        im = plein
    return im

def poser(marque, toile, part):
    w, h = toile.size
    r = min(w * part / marque.width, h * part / marque.height)
    m = marque.resize((max(1, round(marque.width * r)), max(1, round(marque.height * r))), Image.LANCZOS)
    toile.alpha_composite(m, ((w - m.width) // 2, (h - m.height) // 2))
    return toile

os.makedirs("assets/logo", exist_ok=True)
m_court = charger(court, teinte_logo(fond))
m_logo = charger(logo, teinte_logo(fond))
poser(m_court, Image.new("RGBA", (32, 32), fond), 0.80).save("assets/favicon-32.png")
poser(m_court, Image.new("RGBA", (192, 192), fond), 0.66).save("assets/favicon-192.png")
poser(m_court, Image.new("RGBA", (180, 180), fond), 0.62).save("assets/apple-touch-icon.png")
poser(m_logo, Image.new("RGBA", (512, 512), fond), 0.70).save("assets/logo/icone-512.png")

# Image de partage : le logo noir sur la couleur signature (version d'avant, choisie par Kilian)
toile = Image.new("RGBA", (1200, 630), signature)
poser(charger(logo, "#111111" if mode != "origine" else None), toile, 0.56).convert("RGB").save("assets/logo/partage.jpg", quality=88)

open(fichier_empreinte, "w").write(empreinte + "\n")
print(f"Icônes refaites (logo {mode}, fond {fond}).")
if os.environ.get("GITHUB_OUTPUT"):
    open(os.environ["GITHUB_OUTPUT"], "a").write("icones=1\n")
