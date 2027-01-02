# Galeries privées pour les clients

Un outil caché dans le site pour envoyer des photos et vidéos à un client avec un lien privé, le laisser choisir (valider / peut-être / refuser), puis récupérer la liste des noms de fichiers. Le client ne crée jamais de compte.

- **Admin** : `https://beta.kilian-aiello.ch/g/admin` (mot de passe admin)
- **Client** : `https://beta.kilian-aiello.ch/g/<lien-de-la-galerie>`

## Pourquoi les photos ne sont pas sur GitHub

Le dépôt GitHub est public : tout ce qui s'y trouve peut être vu par n'importe qui. Les photos des clients vont donc dans un **stockage privé Cloudflare R2** (comme un disque dur en ligne fermé à clé) et les infos (galeries, choix, commentaires) dans une **petite base Cloudflare D1**. Rien n'est public : chaque image passe par le serveur, qui vérifie le lien, le mot de passe et une clé temporaire (un lien d'image copié ne marche que quelques heures).

**Coût** : 0 CHF tant que vous restez sous 10 Go de fichiers stockés (environ 4 000 photos en pleine qualité, ou 20 000 si vous ne gardez que les aperçus). **Garde-fou anti-frais** : l'outil refuse tout nouvel envoi dès que le stockage atteint 9,5 Go (message « Stockage plein »). Il suffit alors de supprimer une ancienne galerie. Le reste est aussi bloqué gratuitement par Cloudflare (pages et base : au-delà des quotas gratuits, ça s'arrête au lieu d'être facturé). Seul cas théorique de frais : plus d'un million d'envois de fichiers dans le même mois, hors de portée en pratique. Pour une sécurité de plus, activez une alerte de facturation dans Cloudflare (Manage Account › Billing › Notifications).

## Installation (une seule fois, ~5 minutes, sur dash.cloudflare.com)

1. **Créer le stockage** : menu **R2 Object Storage** › **Create bucket** › nom : `kilian-galeries` › Create. (Cloudflare peut demander d'activer R2 avec une carte : le palier gratuit n'est pas facturé.)
2. **Créer la base** : menu **Storage & Databases** › **D1 SQL Database** › **Create** › nom : `kilian-galeries` › Create. Rien d'autre à faire : les tables se créent toutes seules.
3. **Relier les deux au site** : **Workers & Pages** › le projet du site beta › **Settings** › **Bindings** › **Add** :
   - **R2 bucket** : Variable name `GALERIES`, bucket `kilian-galeries`
   - **D1 database** : Variable name `DB`, base `kilian-galeries`
4. **Mot de passe admin** : même page **Settings** › **Variables and Secrets** › **Add** › Type **Secret**, nom `ADMIN_MOT_DE_PASSE`, valeur = un mot de passe solide que vous seul connaissez › Save.
5. **Redéployer** : onglet **Deployments** › sur le dernier déploiement, **⋯** › **Retry deployment** (les réglages ne s'appliquent qu'au déploiement suivant).
6. Ouvrir `https://beta.kilian-aiello.ch/g/admin` et se connecter.

Tant que ces réglages manquent, `/g/admin` affiche « Pas encore configuré ».

## Utilisation

1. **+ Nouvelle galerie** › titre (vu par le client) et nom du client.
2. **Glissez les photos et vidéos** dans le cadre. Le navigateur fabrique lui-même les aperçus (2048 px) et les vignettes : le client ne voit jamais la pleine qualité tant que vous ne l'autorisez pas.
   - Photos : JPEG conseillés.
   - Vidéos : MP4 (H.264), 1080p de préférence pour que ça se lise partout. Les gros fichiers sont envoyés en morceaux.
   - **Version légère d'une vidéo** : bouton cadenas sur la vignette. Ajoutez un export réduit (720p, avec filigrane si vous voulez) : le client regarde celui-là, et l'original reste bloqué jusqu'à la livraison. Sans version légère, la vignette affiche « ⚠ Original » : le client regarde alors le fichier original.
   - « Garder la pleine qualité » : décochez si vous livrerez par SwissTransfer (envoi plus rapide, moins de stockage).
   - ★ sur une vignette = photo de couverture.
3. **Réglages** : lien personnalisé, mot de passe (facultatif), date d'expiration, nombre de photos à choisir (ex. 60), commentaires, filigrane (désactivé par défaut, à cocher si besoin).
4. **Copier le lien** et l'envoyer au client (avec le mot de passe s'il y en a un).
5. Le client choisit, puis clique **Envoyer ma sélection** : vous recevez un email sur contact@ (via Resend s'il est relié dans la boutique, sinon Web3Forms) et la galerie affiche « Sélection reçue ».
6. **Sélection du client** : listes des noms de fichiers par choix (validées, peut-être, refusées, sans avis), à copier :
   - *Un par ligne* ou *Avec virgules*
   - *Lightroom* : noms sans extension (trouve aussi les RAW). Dans Lightroom Classic › Bibliothèque › filtre **Texte** › **Tout champ consultable** › **Contient**, puis collez.
   - *Tableau (.csv)* : tout, avec les commentaires, pour Excel / Numbers.
7. **Versions et albums** (bouton « ＋ Ajouter » à côté des onglets) :
   - **Nouvelle version** : la suite d'une série (« Ambiance v1 » → « Ambiance v2 »). La version d'avant de cet album passe automatiquement en « terminée » : le client la voit encore, mais ne peut plus y choisir. S'il y a plusieurs albums, vous choisissez lequel continuer.
   - **Nouvel album** : une autre série en parallèle (« Concert v1 » à côté d'« Ambiance v2 »), avec ses propres versions. Rien d'autre ne change.
   - Menu ⋯ d'une version : « Renommer l'album » (renomme toutes ses versions), cacher au client, supprimer. La case « Terminée » se coche ou décoche à la main si besoin.
8. **Livraison** : bouton **✓ Terminer et livrer** en haut de la galerie. Pour chaque version ou album, choisissez « Seulement les validées », « Tout » ou « Ne pas livrer ». Le client retrouve, sur le même lien, uniquement ces fichiers, sans filigrane, avec un bouton « Tout télécharger » (.zip) ou un par un. Tout le reste est fermé : impossible de télécharger une photo refusée ou d'une ancienne version. Avec plusieurs versions ou albums livrés, le .zip contient un dossier par album. « Rouvrir » annule la livraison. Sous « ✓ Livré », vous voyez si le client a téléchargé ses fichiers, quand, et combien (aussi sur la liste des galeries : « Téléchargée » ou « Pas encore téléchargée »).
9. **Expiration** : à la création (ou dans Réglages), choisissez « Après la livraison, supprimer la galerie » : jamais (par défaut), 30, 60, 90 jours, 6 mois ou 1 an. Avec une durée, la date de fin est posée à la livraison et affichée au client et dans l'admin. Ensuite les fichiers sont supprimés automatiquement (au prochain passage dans l'admin ou d'un visiteur) et le client voit « Galerie expirée » avec un bouton pour vous écrire. Pour prolonger : Réglages › Expire le.

## Ce que fait la protection (et ses limites)

- Les fichiers ne sont pas publics : sans le lien (et le mot de passe), impossible de les voir. Les adresses des images expirent.
- Le client ne voit que des aperçus réduits, la pleine qualité reste fermée jusqu'à la livraison, et seulement pour les fichiers livrés.
- Pour les vidéos, l'original n'est vraiment bloqué que si une version légère a été ajoutée.
- Cacher une version, faire expirer une galerie ou changer son mot de passe coupe aussitôt l'accès aux images, même avec une ancienne adresse.
- Clic droit, glisser-déposer, enregistrer (⌘S) et imprimer sont bloqués.
- **Captures d'écran** : aucun site ne peut les empêcher (même Snapchat ne fait que prévenir). La vraie protection, ce sont les aperçus réduits + le **filigrane** (texte répété sur les photos, réglable).

## Côté technique (pour plus tard)

- Serveur : `functions/g/[[chemin]].js` (Cloudflare Pages Functions, gratuit jusqu'à 100 000 requêtes par jour).
- Interface : `assets/galerie/` (`client.js`, `admin.js`, `galerie.css`).
- Fichiers dans R2 : `g/<galerie>/<fichier>/mini|apercu|original|lecture` (lecture = version légère d'une vidéo).
- Les galeries ne s'ouvrent que sur `galerie.kilian-aiello.ch` et `beta.kilian-aiello.ch`, pas sur les adresses techniques en `.pages.dev`.
- Ne pas revenir à une version du site d'avant janvier 2027 dans Cloudflare (Rollback) : la liste des galeries paraîtrait vide (voir `renommerTable` dans le code serveur).
- Variables facultatives : `SECRET` (clé de signature ; sinon elle est créée au hasard et gardée dans la base), `WEB3FORMS_CLE`. Changer le mot de passe admin déconnecte tous les appareils de l'admin, comme le bouton « Déconnecter tous mes appareils » dans les réglages du dashboard du site (/g/site).
- Les liens en `galerie.kilian-aiello.ch` et `beta.kilian-aiello.ch` restent valables. Une fois `kilian-aiello.ch` relié à Cloudflare, les galeries s'ouvrent aussi sur `kilian-aiello.ch/g/...`, même pendant la page d'attente.
