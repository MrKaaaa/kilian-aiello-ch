"""Refait les icônes (onglet, téléphone, Google) et l'image de partage à partir du logo
choisi dans le CMS (_data/logo.yml), posé sur la couleur signature (_data/style.yml).
Ne refait rien si ni le logo ni la couleur n'ont changé."""
import hashlib, os, sys
import yaml
from PIL import Image

racine = os.getcwd()
def chemin(url):
    return os.path.join(racine, url.lstrip("/")) if url else None

logo_cfg = yaml.safe_load(open("_data/logo.yml", encoding="utf-8")) or {}
style = yaml.safe_load(open("_data/style.yml", encoding="utf-8")) or {}
couleur = str(style.get("couleur_signature") or "#EB3F1C").strip()
if couleur == "autre":
    couleur = str(style.get("couleur_perso") or "#EB3F1C").strip()
if not couleur.startswith("#"):
    couleur = "#" + couleur
mode = (logo_cfg.get("couleur_logo") or "noir").strip()
logo = chemin(logo_cfg.get("logo"))
court = chemin(logo_cfg.get("logo_court")) or logo
if not logo or not os.path.exists(logo):
    print("Pas de logo, rien à faire."); sys.exit(0)
if not os.path.exists(court):
    court = logo

empreinte = hashlib.sha1()
for f in (logo, court):
    empreinte.update(open(f, "rb").read())
empreinte.update(f"{couleur}|{mode}|v1".encode())
empreinte = empreinte.hexdigest()
fichier_empreinte = "assets/logo/.empreinte"
if os.path.exists(fichier_empreinte) and open(fichier_empreinte).read().strip() == empreinte:
    print("Icônes déjà à jour."); sys.exit(0)

def charger(f):
    im = Image.open(f).convert("RGBA")
    bbox = im.getchannel("A").getbbox()
    if bbox:
        im = im.crop(bbox)
    if mode in ("noir", "blanc"):
        teinte = (17, 17, 17) if mode == "noir" else (255, 255, 255)
        plein = Image.new("RGBA", im.size, teinte + (255,))
        plein.putalpha(im.getchannel("A"))
        im = plein
    return im

def poser(marque, w, h, part, fond):
    toile = Image.new("RGBA", (w, h), fond)
    r = min(w * part / marque.width, h * part / marque.height)
    m = marque.resize((max(1, round(marque.width * r)), max(1, round(marque.height * r))), Image.LANCZOS)
    toile.alpha_composite(m, ((w - m.width) // 2, (h - m.height) // 2))
    return toile

fond = couleur
m_logo, m_court = charger(logo), charger(court)
os.makedirs("assets/logo", exist_ok=True)
poser(m_court, 32, 32, 0.84, fond).save("assets/favicon-32.png")
poser(m_court, 192, 192, 0.74, fond).save("assets/favicon-192.png")
poser(m_court, 180, 180, 0.72, fond).save("assets/apple-touch-icon.png")
poser(m_logo, 512, 512, 0.74, fond).save("assets/logo/icone-512.png")
poser(m_logo, 1200, 630, 0.56, fond).convert("RGB").save("assets/logo/partage.jpg", quality=88)
open(fichier_empreinte, "w").write(empreinte + "\n")
print(f"Icônes refaites (couleur {couleur}, logo {mode}).")
if os.environ.get("GITHUB_OUTPUT"):
    open(os.environ["GITHUB_OUTPUT"], "a").write("icones=1\n")
