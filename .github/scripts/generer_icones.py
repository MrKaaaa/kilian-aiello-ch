"""Refait les icônes (onglet, téléphone, Google) et l'image de partage à partir du logo
choisi dans le CMS (_data/logo.yml), dans l'esprit du zine :
- icônes : logo court (KA) crème sur fond encre (ou papier / couleur signature, au choix) ;
- image de partage : comme la couverture du zine, la photo de couverture de l'accueil
  en plein cadre avec le logo crème au centre.
Ne refait rien si ni le logo, ni les réglages, ni la photo de couverture n'ont changé."""
import glob, hashlib, os, sys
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
accueil = lire("_data/accueil.yml")
config = lire("_config.yml")
nom = str(config.get("title") or "Kilian Aiello").upper()
initiales = "".join(m[0] for m in nom.split())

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
typo = (logo_cfg.get("style_logo") or "typo").strip() == "typo"
if not typo and (not logo or not os.path.exists(logo)):
    print("Pas de logo, rien à faire."); sys.exit(0)
if court and not os.path.exists(court):
    court = logo

# Photo de couverture : celle choisie pour l'accueil, sinon le projet « à la une »,
# sinon le projet le plus récent (comme sur la page d'accueil).
def photo_couverture():
    choisie = chemin(accueil.get("image_couverture"))
    if choisie and os.path.exists(choisie):
        return choisie
    projets = []
    for f in glob.glob("_projets/*/index.md") + glob.glob("_projets/*.md"):
        fm = front_matter(f)
        if fm.get("cacher") or not fm.get("couverture"):
            continue
        projets.append((bool(fm.get("une")), str(fm.get("date") or ""), chemin(fm["couverture"])))
    for _, _, c in sorted(projets, reverse=True):
        if c and os.path.exists(c):
            return c
    return None

photo = photo_couverture()

empreinte = hashlib.sha1()
for f in (logo, court, photo):
    if f and os.path.exists(f):
        empreinte.update(open(f, "rb").read())
empreinte.update(f"{mode}|{fond}|{typo}|{nom}|v3-typo".encode())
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

# Typo du site (Inter Tight 750, lettres serrées comme le titre de l'accueil)
POLICE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "inter-tight.ttf")

def texte(lignes, couleur, taille=400, graisse=750, interligne=0.93, approche=-0.04):
    from PIL import ImageDraw, ImageFont
    f = ImageFont.truetype(POLICE, taille)
    f.set_variation_by_axes([graisse])
    def largeur(l):
        return sum(f.getlength(c) for c in l) + approche * taille * (len(l) - 1)
    W = int(max(largeur(l) for l in lignes)) + taille
    H = int(taille * interligne * len(lignes) + taille)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for i, l in enumerate(lignes):
        x = (W - largeur(l)) / 2
        for c in l:
            d.text((x, taille / 2 + i * taille * interligne), c, font=f, fill=couleur)
            x += f.getlength(c) + approche * taille
    return im.crop(im.getchannel("A").getbbox())

os.makedirs("assets/logo", exist_ok=True)
if typo:
    m_court = texte([initiales], teinte_logo(fond) or CREME)
    m_logo = texte(nom.split(), teinte_logo(fond) or CREME)
else:
    m_court = charger(court, teinte_logo(fond))
    m_logo = charger(logo, teinte_logo(fond))
poser(m_court, Image.new("RGBA", (32, 32), fond), 0.80).save("assets/favicon-32.png")
poser(m_court, Image.new("RGBA", (192, 192), fond), 0.66).save("assets/favicon-192.png")
poser(m_court, Image.new("RGBA", (180, 180), fond), 0.62).save("assets/apple-touch-icon.png")
poser(m_logo, Image.new("RGBA", (512, 512), fond), 0.70).save("assets/logo/icone-512.png")

# Image de partage façon couverture du zine
W, H = 1200, 630
if photo:
    ph = Image.open(photo).convert("RGB")
    r = max(W / ph.width, H / ph.height)
    ph = ph.resize((round(ph.width * r), round(ph.height * r)), Image.LANCZOS)
    x, y = (ph.width - W) // 2, (ph.height - H) // 2
    ph = ImageEnhance.Brightness(ph.crop((x, y, x + W, y + H))).enhance(0.82)
    toile = ph.convert("RGBA")
    couleur_partage = CREME if mode in ("creme", "noir") else teinte_logo(ENCRE)
else:
    toile = Image.new("RGBA", (W, H), fond)
    couleur_partage = teinte_logo(fond)
poser(texte(nom.split(), couleur_partage) if typo else charger(logo, couleur_partage), toile, 0.40).convert("RGB").save("assets/logo/partage.jpg", quality=88)

open(fichier_empreinte, "w").write(empreinte + "\n")
print(f"Icônes refaites (logo {mode}, fond {fond}, photo {photo and os.path.relpath(photo)}).")
if os.environ.get("GITHUB_OUTPUT"):
    open(os.environ["GITHUB_OUTPUT"], "a").write("icones=1\n")
