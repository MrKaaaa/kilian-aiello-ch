# L'éditeur du site

Adresse : **beta.kilian-aiello.ch/g/site**. Le menu du haut passe du site aux galeries et à la boutique.

## Première fois : relier GitHub
1. Ouvre `/g/site` et entre avec ton mot de passe admin habituel.
2. Clique sur **Relier GitHub**, puis sur **Create GitHub App** (tout est prérempli).
3. Choisis **Only select repositories**, puis `kilian-aiello-ch`, et clique sur **Install**.
4. Clique sur **Authorize**. C'est fini : tu te connectes maintenant à tous tes dashboards avec GitHub, et le mot de passe est désactivé (tu peux le garder en plus dans Réglages).

Seul le compte GitHub MrKaaaa peut entrer. L'app ne peut modifier que le contenu de ce dépôt.

## Ajouter un projet
Glisse tes photos dans la page Projets, donne un titre, enregistre. Tu peux envoyer tes exports en pleine taille : ils sont réduits sur ton appareil avant l'envoi (2400 px, 1,2 Mo au plus) et leurs métadonnées sont retirées.

- **Ordre** : glisse les photos. Sur téléphone, garde le doigt appuyé un instant.
- **Projets épinglés** : toujours en tête de liste. Dans la page Projets, glisse-les entre eux pour choisir leur ordre.
- **Couverture** : l'icône image sur une photo, ou « Autre image ».
- **Instagram** : colle le lien d'un reel ou d'un post **public** dans « Vidéos et Instagram ». Il s'ouvre sur la page du projet quand le visiteur clique.
- **Vidéos** : un lien YouTube ou Vimeo, ou « Importer une vidéo .mp4 » pour un fichier de 25 Mo au plus (au-delà, Cloudflare refuse de l'afficher).
- **Extraits en boucle** : « Ajouter un extrait en boucle », pour montrer quelques secondes d'un clip. Il tourne tout seul, sans le son, dès qu'on le voit. Plusieurs extraits qui se suivent se mettent côte à côte. Vise 5 à 20 secondes ; le site fabrique lui-même une version légère pour ordinateur et une pour téléphone (`.github/scripts/boucles.py`). Un .mp4 déjà envoyé se change avec « Au clic » / « En boucle ».
- **Pas de photo ?** Sous chaque vidéo, « Prendre une image » en tire une image et l'ajoute à tes photos (la première devient la couverture). Pour un .mp4 : n'importe quel moment. Pour un lien : les images données par YouTube, Vimeo ou Instagram, ou un moment précis si tu es dans Chrome sur ordinateur (accepte de partager « Cet onglet »).
- **Enregistrer trop tôt** n'est plus un problème : l'éditeur attend la fin des envois.

## Enregistrer et publier
**Enregistrer** garde ton travail sur GitHub, sans toucher au site en ligne. **Publier** montre la liste de ce qui a changé et met tout en ligne d'un coup, en 3 minutes environ.

Si tu fermes la page sans enregistrer, tes changements restent dans ce navigateur et reviennent quand tu rouvres la page.

## Où sont les photos
Dans le dépôt GitHub, pas dans le stockage des galeries. GitHub conseille de rester sous 10 Go ; la place utilisée est dans Réglages.

## En cas de souci (technique)
- Compte GitHub perdu ou app supprimée : ajouter la variable `MOT_DE_PASSE_SECOURS` = `1` dans Cloudflare réactive le mot de passe.
- Code : `functions/g/site` (serveur), `functions/_dashboard/github.js` (lien avec GitHub), `assets/editeur` (interface). Après un changement dans `assets/editeur`, augmenter `VERSION_EDITEUR`.
- Un nouveau champ de page s'ajoute dans `PAGES`, en haut de `assets/editeur/editeur.js`.
