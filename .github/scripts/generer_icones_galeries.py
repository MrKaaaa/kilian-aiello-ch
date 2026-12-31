"""Dessine l'icône des galeries clients : « KA » sur un tirage blanc, posé sur un second tirage.
À lancer à la main depuis la racine du dépôt : python .github/scripts/generer_icones_galeries.py"""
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
