"""Dessine les icônes d'onglet des outils, toutes de la même famille (« KA » noir sur un tirage blanc) :
- galeries clients : le tirage est posé sur un second tirage ;
- boutique : le tirage devient un sac, avec une anse ;
- CMS (dashboard du site) : un crayon passe sur le coin du tirage.
À lancer à la main depuis la racine du dépôt : python .github/scripts/generer_icones_outils.py"""
import os
from PIL import Image, ImageDraw, ImageFont

POLICE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "inter-tight.ttf")
ENCRE, BLANC, GRIS = (17, 17, 17, 255), (255, 255, 255, 255), (125, 125, 125, 255)
S = 1920

def initiales(largeur, taille=1000):
    f = ImageFont.truetype(POLICE, taille)
    f.set_variation_by_axes([750])
    im = Image.new("RGBA", (2400, 1800), (0, 0, 0, 0))
    d, x = ImageDraw.Draw(im), 300
    for lettre in "KA":
        d.text((x, 200), lettre, font=f, fill=ENCRE)
        x += f.getlength(lettre) - 0.04 * taille
    im = im.crop(im.getchannel("A").getbbox())
    return im.resize((round(largeur), round(im.height * largeur / im.width)), Image.LANCZOS)

def icone(px, marge, tirage, joint, part):
    """marge, tirage (côté) et joint sont en % de l'icône ; part = largeur du KA dans le tirage."""
    im = Image.new("RGBA", (S, S), ENCRE)
    d = ImageDraw.Draw(im)
    def carre(x, y, cote, couleur):
        d.rectangle([round(v * S / 100) for v in (x, y, x + cote, y + cote)], fill=couleur)
    bas = 100 - marge - tirage
    carre(bas, marge, tirage, GRIS)
    carre(marge - joint, bas - joint, tirage + 2 * joint, ENCRE)
    carre(marge, bas, tirage, BLANC)
    ka = initiales(tirage * part * S / 100)
    im.alpha_composite(ka, (round((marge + tirage / 2) * S / 100 - ka.width / 2),
                            round((bas + tirage / 2) * S / 100 - ka.height / 2)))
    return im.resize((px, px), Image.LANCZOS).convert("RGB")

# Petite taille : tirages plus grands et calés sur la grille de 32 px pour rester nets.
u = 100 / 32
icone(32, 2 * u, 23 * u, 1 * u, 0.86).save("assets/galerie/icone-32.png")
icone(192, 14, 60, 2.6, 0.79).save("assets/galerie/icone-192.png")
icone(180, 17, 56, 2.6, 0.79).save("assets/galerie/icone-telephone.png")

def pct(*v):
    return [round(x * S / 100) for x in v]

def finir(im, px, cx, cy, largeur):
    ka = initiales(largeur * S / 100)
    im.alpha_composite(ka, (round(cx * S / 100 - ka.width / 2), round(cy * S / 100 - ka.height / 2)))
    return im.resize((px, px), Image.LANCZOS).convert("RGB")

def boutique(px, x, haut, anse, y, bas, trait, joint, part):
    """Sac de x à 100-x, de y à bas ; anse grise de largeur « anse » qui part de « haut »."""
    im = Image.new("RGBA", (S, S), ENCRE)
    d = ImageDraw.Draw(im)
    d.rectangle(pct(50 - anse / 2, haut, 50 + anse / 2, y), fill=GRIS)
    d.rectangle(pct(50 - anse / 2 + trait, haut + trait, 50 + anse / 2 - trait, y), fill=ENCRE)
    d.rectangle(pct(x - joint, y - joint, 100 - x + joint, bas), fill=ENCRE)
    d.rectangle(pct(x, y, 100 - x, bas), fill=BLANC)
    return finir(im, px, 50, (y + bas) / 2, (100 - 2 * x) * part)

def cms(px, marge, tirage, pointe, long, demi, joint, part):
    """Tirage en haut à gauche, crayon gris à 45° dont la pointe est en « pointe » (x, y)."""
    im = Image.new("RGBA", (S, S), ENCRE)
    d = ImageDraw.Draw(im)
    d.rectangle(pct(marge, marge, marge + tirage, marge + tirage), fill=BLANC)
    r = 2 ** -0.5
    def forme(debut, fin, w, couleur):
        pts = [(debut, 0), (debut + 1.6 * w, -w), (fin, -w), (fin, w), (debut + 1.6 * w, w)]
        d.polygon([tuple(pct(pointe[0] + (a + b) * r, pointe[1] + (b - a) * r)) for a, b in pts], fill=couleur)
    forme(-2 * joint, long + joint, demi + joint, ENCRE)
    forme(0, long, demi, GRIS)
    return finir(im, px, marge + tirage / 2, marge + tirage * 0.45, tirage * part)

os.makedirs("assets/cms", exist_ok=True)
boutique(32, 3 * u, 2 * u, 14 * u, 10 * u, 30 * u, 3 * u, 1 * u, 0.82).save("assets/boutique/icone-32.png")
boutique(192, 19, 12, 36, 34, 86, 8, 2.6, 0.79).save("assets/boutique/icone-192.png")
boutique(180, 21.5, 15.5, 34, 36, 84, 7.5, 2.6, 0.79).save("assets/boutique/icone-telephone.png")
cms(32, 2 * u, 23 * u, (16 * u, 30 * u), 18 * u, 2.4 * u, 1 * u, 0.86).save("assets/cms/icone-32.png")
cms(192, 14, 60, (52, 88), 46, 6.3, 3, 0.79).save("assets/cms/icone-192.png")
cms(180, 17, 56, (52.5, 85), 43, 5.9, 2.8, 0.79).save("assets/cms/icone-telephone.png")
