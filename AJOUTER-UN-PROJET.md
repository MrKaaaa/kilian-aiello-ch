# Ajouter un projet

## Méthode simple : le CMS (recommandée)

1. Va sur **https://app.pagescms.org** et connecte-toi avec ton compte GitHub.
2. Ouvre le dépôt **kilian-aiello-ch**.
3. Rubrique **Projets** → **Add an entry** (ajouter), remplis le formulaire :
   titre, catégorie, date, image de couverture, photos, lien vidéo, texte.
4. Clique **Save**. Le site se met à jour tout seul en 1 à 2 minutes.

Les rubriques **Services** et **Contact** se modifient de la même façon.

**Catégories** : dans un projet, choisis une ou plusieurs catégories (Mariage, Musique…).
Chaque catégorie a sa propre page à envoyer à un client : `kilian-aiello.ch/mariage`, `kilian-aiello.ch/musique`…
Tu crées ou modifies les catégories dans la rubrique **Catégories** du CMS (nom, accroche, texte, ordre).
Une catégorie sans projet n'apparaît pas dans le menu, mais son lien fonctionne.
« Ne pas afficher dans le menu » garde une page accessible seulement par son lien.

**Qui peut modifier ?** Seulement toi (et les personnes que tu invites). Le dépôt est public en lecture,
comme n'importe quel site web, mais personne ne peut y écrire sans ton compte GitHub.
Active la double authentification sur GitHub pour plus de sécurité.

**Photos** : envoie-les telles quelles (20 Mo max par photo). Après chaque envoi, GitHub les réduit tout seul à 2400 px et moins de 1,2 Mo, et retire les données GPS. Compte 1 à 2 minutes.

---

## Méthode manuelle : directement sur GitHub (5 minutes, depuis ton navigateur)

Chaque projet = **un dossier** dans `_projets/`, avec dedans **un fichier `index.md`** (le texte) et **tes photos**.
Le site se met à jour tout seul 1 à 2 minutes après l'enregistrement.

## Étape 1 : préparer les photos

- Exporte-les en **JPG, 2400 px de large maximum**, qualité ~80 % (Lightroom : « Redimensionner : bord long 2400 px »).
  Une photo doit peser idéalement **moins de 1 Mo** (le site reste rapide sur téléphone).
- Nomme-les dans l'ordre d'affichage : `01.jpg`, `02.jpg`, `03.jpg`…
  Elles s'affichent dans l'ordre alphabétique de leur nom.

## Étape 2 : créer le dossier et le texte

1. Sur GitHub, ouvre le dossier **`_projets`** du dépôt.
2. Clique **Add file → Create new file**.
3. Dans le nom du fichier, tape : `nom-du-projet/index.md`
   (le `/` crée le dossier automatiquement ; pas d'espaces ni d'accents dans le nom, utilise des tirets).
4. Colle ce modèle et remplis-le :

```
---
title: Mariage de Léa et Tom
categorie: photo
date: 2026-09-14
client: Léa et Tom
couverture: 01.jpg
---
Un petit texte de 2 à 4 phrases pour raconter le projet.
```

5. Clique **Commit changes**.

## Étape 3 : ajouter les photos

1. Ouvre le dossier `_projets/nom-du-projet/` que tu viens de créer.
2. Clique **Add file → Upload files**, glisse tes photos, puis **Commit changes**.

C'est tout. Toutes les images du dossier apparaissent automatiquement dans la page du projet.

## Les champs possibles

| Champ | Obligatoire | Exemple | À quoi ça sert |
|---|---|---|---|
| `title` | oui | `Clip pour Nina` | Titre affiché |
| `categorie` | oui | `photo` ou `video` | Pour les filtres Photo / Vidéo |
| `date` | oui | `2026-09-14` | Sert à trier : le plus récent en premier |
| `couverture` | non | `03.jpg` | Image de la vignette sur l'accueil (sinon la première) |
| `video` | non | `https://vimeo.com/123456` | Lien YouTube ou Vimeo, la vidéo s'affiche en grand |
| `videos` | non | voir plus bas | Plusieurs vidéos dans un même projet |
| `client` | non | `Nina` | Affiché sous le titre |
| `role` | non | `Cadrage et montage` | Affiché sous le titre |
| `fond` | non | `"#e9d44c"` | Couleur de fond de la page du projet (jaune, bleu clair…) |
| `texte` | non | `"#ffffff"` | Couleur du texte si tu choisis un fond foncé (noir par défaut avec `fond`) |
| `une` | non | `true` | Met ce projet en grand en haut de l'accueil (un seul à la fois) |
| `montrer_couverture` | non | `true` | Remontre l'image de couverture dans la galerie (masquée par défaut, elle est déjà en haut) |
| `cacher` | non | `true` | Cache le projet sans le supprimer |

## Projet vidéo

Les vidéos ne sont **pas** mises sur le site directement (trop lourdes) : mets-les sur **Vimeo** ou **YouTube**
(elles peuvent être « non répertoriées »), puis colle le lien dans `video:`.
Ajoute quand même **une image de couverture** (une capture d'un beau plan) dans le dossier, pour la vignette.

```
---
title: Clip pour Nina
categorie: video
date: 2026-08-20
role: Cadrage et montage
couverture: couverture.jpg
video: https://vimeo.com/123456789
---
Tournage en une nuit à Lausanne.
```

Plusieurs vidéos :

```
videos:
  - https://vimeo.com/111
  - https://youtu.be/abc
```

## Modifier ou supprimer

- **Modifier un texte** : ouvre le `index.md`, clique sur le crayon ✏️, modifie, **Commit changes**.
- **Supprimer un projet** : ouvre le dossier, chaque fichier → menu `…` → **Delete file**. Ou mets `cacher: true`.
- **Tes coordonnées** (email, Instagram…) : fichier `_data/contact.yml`.
- **Tes services** : fichier `_data/services.yml`.
- **Les couleurs** : en haut du fichier `assets/css/style.css`.
- **Vidéo plein écran sur l'accueil** : CMS → rubrique **Accueil**. Envoie un extrait .mp4 de 10 à 20 s (tes meilleurs plans) et une image de repli. La vidéo est compressée automatiquement ; sur téléphone et avec une connexion lente, l'image s'affiche à la place.

**Astuce** : pour la couverture, choisis une image **horizontale** pour le projet à la une (elle s'affiche plein écran), et plutôt **verticale** pour les autres (les vignettes sont verticales).
