# Ajouter un projet

## Méthode simple : le CMS (recommandée)

1. Va sur **https://app.pagescms.org** et connecte-toi avec ton compte GitHub.
2. Ouvre le dépôt **kilian-aiello-ch**.
3. Rubrique **Projets** → **Add an entry** (ajouter), remplis le formulaire :
   titre, date, catégories, photo de couverture, photos, vidéo, texte.
4. Clique **Save**. Tes changements sont enregistrés, mais le site ne bouge pas encore : tu peux en faire autant que tu veux.
5. Quand tout est prêt, clique **Publier les modifications** dans le menu du CMS. Tout part en ligne en une fois, en quelques minutes.

Le CMS ne contient que ce que tu risques de modifier : Projets, Catégories, Accueil, Services,
Contact et à propos, Petits textes et Mise en ligne. Les réglages fixes (Google, clé du formulaire,
petits textes d'interface) sont dans `_data/fixe.yml`.

**Catégories** : dans un projet, choisis une ou plusieurs catégories (Mariage, Musique…).
Chaque catégorie a sa propre page à envoyer à un client : `kilian-aiello.ch/mariage`, `kilian-aiello.ch/musique`…
Tu crées ou modifies les catégories dans la rubrique **Catégories** du CMS (nom, accroche, texte, ordre).
Une catégorie sans projet n'apparaît pas dans le menu, mais son lien fonctionne.
« Masquer des filtres » garde une page accessible seulement par son lien.

**Qui peut modifier ?** Seulement toi (et les personnes que tu invites). Le dépôt est public en lecture,
comme n'importe quel site web, mais personne ne peut y écrire sans ton compte GitHub.
Active la double authentification sur GitHub pour plus de sécurité.

**Photos** : envoie-les telles quelles (20 Mo max par photo). GitHub les réduit tout seul, après l'envoi ou au moment de publier, à 2400 px et moins de 1,2 Mo, et retire les données GPS. Compte 1 à 2 minutes.

**Où sont rangés les médias ?** Tout est dans **Médias** (`assets/medias`), avec un dossier par projet :

```
projets/nom-du-projet/   photos et vidéos du projet (même nom que son fichier)
accueil/                 photo ou vidéo de couverture de l'accueil
services/                photos de la page Services
a-propos/                ton portrait
```

Tu n'as rien à trier. Chaque nuit, les médias posés ailleurs sont déplacés dans le dossier du projet
ou de la page qui les utilise, et ceux qui ne servent plus nulle part sont supprimés
(sauf s'ils ont moins de 7 jours, au cas où ton projet n'est pas fini).
Pour lancer le ménage tout de suite : GitHub → **Actions** → **Ménage des médias** → **Run workflow**.

---

## Méthode manuelle : directement sur GitHub (5 minutes, depuis ton navigateur)

Chaque projet = **un fichier** `_projets/nom-du-projet.md` (le texte) + **un dossier de photos** `assets/medias/projets/nom-du-projet/` (même nom).
Le site se met à jour tout seul 1 à 2 minutes après l'enregistrement.

## Étape 1 : préparer les photos

- Exporte-les en **JPG, 2400 px de large maximum**, qualité ~80 % (Lightroom : « Redimensionner : bord long 2400 px »).
  Une photo doit peser idéalement **moins de 1 Mo** (le site reste rapide sur téléphone).
- Nomme-les dans l'ordre d'affichage : `01.jpg`, `02.jpg`, `03.jpg`…
  Elles s'affichent dans l'ordre alphabétique de leur nom.

## Étape 2 : créer le texte

1. Sur GitHub, ouvre le dossier **`_projets`** du dépôt.
2. Clique **Add file → Create new file**.
3. Dans le nom du fichier, tape : `nom-du-projet.md`
   (pas d'espaces ni d'accents dans le nom, utilise des tirets).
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

1. Ouvre le dossier **`assets/medias/projets`** du dépôt.
2. Clique **Add file → Upload files**, glisse tes photos, et en haut tape `nom-du-projet/` devant les noms pour créer le dossier (même nom que le fichier texte). Puis **Commit changes**.

C'est tout. Toutes les images du dossier apparaissent automatiquement dans la page du projet.

## Les champs possibles

| Champ | Obligatoire | Exemple | À quoi ça sert |
|---|---|---|---|
| `title` | oui | `Clip pour Nina` | Titre affiché |
| `categorie` | oui | `photo`, `video` ou `mixte` | Écrit « Photo », « Vidéo » ou « Photo et vidéo » sous le titre |
| `date` | oui | `2026-09-14` | Sert à trier : le plus récent en premier |
| `couverture` | non | `03.jpg` | Image de la vignette sur l'accueil (sinon la première) |
| `videos` | non | voir plus bas | Une ou plusieurs vidéos, avec ou sans photos |
| `client` | non | `Nina` | Affiché sous le titre. Le même nom sur plusieurs projets les relie en bas de page (« Avec Nina ») |
| `role` | non | `Cadrage et montage` | Affiché sous le titre |
| `credits` | non | voir plus bas | L'équipe, en bas du projet |
| `texte` | non | `"#ffffff"` | Couleur du texte si tu choisis un fond foncé (noir par défaut avec `fond`) |
| `montrer_couverture` | non | `true` | Remontre l'image de couverture dans la galerie (masquée par défaut, elle est déjà en haut) |
| `cacher` | non | `true` | Cache le projet sans le supprimer |

## Vidéos (avec ou sans photos)

Un projet peut mélanger des photos et autant de vidéos que tu veux. Pour un clip, mets-le sur **YouTube** ou **Vimeo**
et colle le lien. Un reel court peut être envoyé directement en `.mp4` (90 Mo au maximum).

```
---
title: Les saisons passent sans toi
categorie: mixte
date: 2026-08-20
couverture: couverture.jpg
videos:
  - titre: Clip officiel
    lien: https://youtu.be/abc
    format: horizontale
    place: avant
  - titre: Reel 1
    fichier: /assets/medias/projets/nom-du-projet/reel-1.mp4
    format: verticale
    place: apres
---
Toute l'image d'un album, du clip aux reels.
```

- `place` : `avant` ou `apres` les photos.
- `format` : `horizontale` ou `verticale`. Les verticales qui se suivent se mettent côte à côte.
- `boucle: true` : pour un `.mp4` court (5 à 20 secondes), l'extrait tourne tout seul, sans le son.
- `image` : image montrée avant la lecture. Sans elle, le site prend une image de la vidéo.

## Crédits

Une ligne par crédit, de une à plusieurs centaines. Une ligne vide sépare les groupes. Un générique plus haut que l'écran est replié, avec un bouton pour tout voir.

```
credits: |
  Réalisation : Prénom Nom
  Danse :
  Prénom Nom
  Prénom Nom

  Lumière
  Chef électro : Prénom Nom
```

## Modifier ou supprimer

- **Modifier un texte** : ouvre le fichier du projet (`nom-du-projet.md`), clique sur le crayon ✏️, modifie, **Commit changes**.
- **Supprimer un projet** : ouvre `nom-du-projet.md` → menu `…` → **Delete file** (ses photos sont supprimées la nuit suivante). Ou mets `cacher: true`.
- **Tes coordonnées** (email, Instagram…) : fichier `_data/contact.yml`.
- **Tes services** : fichier `_data/services.yml`.
- **Les couleurs** : en haut du fichier `assets/css/style.css`.
- **Vidéo plein écran sur l'accueil** : CMS → rubrique **Accueil**. Envoie un extrait .mp4 de 10 à 20 s (tes meilleurs plans) et une image de repli. La vidéo est compressée automatiquement ; sur téléphone et avec une connexion lente, l'image s'affiche à la place.

**Astuce** : pour la couverture, choisis une image **horizontale** pour le projet à la une (elle s'affiche plein écran), et plutôt **verticale** pour les autres (les vignettes sont verticales).
