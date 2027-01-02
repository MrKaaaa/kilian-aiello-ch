# La boutique

- **Dashboard** : `/g/boutique` (même mot de passe que les galeries, `/g/admin`)
- **Boutique** : `/boutique`

Tout se règle dans le dashboard, sans passer par le CMS ni attendre une mise en ligne. Les changements sont visibles dans la minute.

| Onglet | Ce qu'on y fait |
|---|---|
| Commandes | Rétractations à rembourser, voir quoi envoyer et à qui, copier l'adresse, marquer « envoyée » (un email tout écrit s'ouvre), rembourser |
| Produits | Créer, ranger (glisser ⋮⋮), photos, formats, prix, stock, édition limitée, fichier à télécharger |
| Mise en avant | Dates de la vente, bandeau en haut du site, grand bloc sur l'accueil |
| Livraison | Zones, pays et prix par poids, pour les enveloppes et les colis |
| Export | Télécharger commandes, articles, clients, stock ou totaux en CSV : filtres, colonnes, modèles à garder |
| Réglages | Ouvrir ou fermer, « Boutique » dans la barre du haut, adresse publique, responsable dans l'UE, Stripe, emails, conditions de vente, et la liste de ce qui manque avant de vendre |

## Comment ça marche

- **Stock** : les exemplaires sont réservés quand le client part payer, et rendus s'il abandonne (tout de suite s'il revient en arrière, sinon après 31 minutes). − et + dans la liste des produits corrigent le stock tout de suite, et « Rembourser » propose de remettre les exemplaires en vente. Deux personnes ne peuvent pas acheter le dernier, et le stock ne dépasse jamais l'édition limitée.
- **Port** : se règle par produit, au poids ou à prix fixe. Au poids, les poids s'additionnent, un seul envoi, et dès qu'un article part en colis, tout est au tarif colis. À prix fixe, chaque zone a un prix pour le premier exemplaire et un pour chaque exemplaire en plus. La fiche du produit montre ce que paiera le client pour 1, 2, 5 et 10 exemplaires.
- **Maximum par commande** : par produit, tous formats confondus (20 si rien n'est réglé). Le client saisit son adresse dans le panier et les frais s'affichent avant le paiement. Cette adresse va telle quelle dans la commande : Stripe ne la redemande pas. Un code postal qui ne correspond pas au pays est refusé (vingtaine de pays courants).
- **Fichiers à télécharger** : gardés dans le stockage privé, jamais sur GitHub. Le lien n'existe qu'après le paiement (30 téléchargements au plus par achat). Une commande de test reçoit un petit fichier témoin à la place du vrai.
- **Suivre ma commande** : `/boutique/suivi`, en bas de la boutique. Le client entre son numéro et son email. Ouvert même quand la boutique est fermée.
- **Emails aux clients** : confirmation dès le paiement, puis annonce du départ quand la commande est marquée envoyée. Ils passent par Resend (gratuit, 100 par jour et 3000 par mois). Si un envoi échoue, il est retenté pendant un jour, et le dashboard l'affiche. Les commandes de test en reçoivent aussi, avec TEST écrit dans l'objet et en haut (20 par jour au plus). TEST disparaît avec une clé Stripe réelle (`sk_live_…`).
- **Accords du client** : dans le panier, il coche « J'accepte les conditions de vente ». Le pays est demandé aussi pour un fichier. Un client européen qui achète un fichier accepte en plus de perdre son droit de rétractation. Ces accords sont gardés avec la commande et rappelés dans l'email de confirmation, qui contient les conditions en entier.
- **Rétractation** : `/boutique/retractation`, lien « Renoncer au contrat ici » en bas de la boutique, ouvert même quand elle est fermée. Le client remplit, vérifie, confirme, et reçoit un accusé de réception daté. Tu es prévenu par email, et la demande s'affiche en haut de Commandes avec la date limite de remboursement (14 jours). « Rembourser » la fait disparaître.
- **Adresse et responsable UE** : dans Réglages › Qui vend, jamais dans le dépôt GitHub, qui est public. Ils s'affichent dans les conditions, les mentions légales (`/mentions-legales/`) et les fiches des zines et tirages.
- **Conditions de vente** : tant que le texte n'est pas modifié, il suit les mises à jour du modèle. Sinon, « Reprendre le modèle à jour ».
- **Messages du site** : une fois Resend relié, le formulaire de contact, les nouvelles commandes et les sélections des galeries passent par Resend. Avant, par Web3Forms. Les mentions légales citent celui qui sert.
- **Sans clé Stripe** : faux paiement, pour essayer. Ne pas mettre un vrai fichier en vente à ce moment-là.

## Passer aux vrais paiements

1. Créer un compte sur stripe.com, puis activer TWINT dans Paramètres › Moyens de paiement.
2. Essayer avec la clé de test (`sk_test_…`) dans Réglages › Paiement. Carte de test : 4242 4242 4242 4242.
3. Régler tout ce que liste Réglages › « À régler avant de vendre pour de vrai », et relire les conditions de vente.
4. Effacer les commandes de test (en bas de Commandes), mettre les vrais produits, poids et prix.
5. Coller la clé `sk_live_…`. Dans Stripe, activer les reçus par email pour les paiements réussis : le reçu contient le lien de la commande.

## Relier les emails (Resend)

1. Créer un compte gratuit sur resend.com.
2. Domains › Add domain : `kilian-aiello.ch`, puis accepter l'ajout automatique des enregistrements dans Cloudflare. Ils s'ajoutent à ceux des emails Infomaniak sans les remplacer : ne rien supprimer.
3. API keys › Create : droit « Sending access ». Coller la clé dans Réglages › Emails aux clients. Elle n'est gardée que si l'email d'essai part.

## Tarifs de port de départ (exemples)

Prix de La Poste, sans emballage, relevés le 31 décembre 2026. À vérifier avant d'ouvrir.

- Suisse, enveloppe : Courrier A Plus, prix 2027 (3.10 jusqu'à 500 g en B5, 4.90 jusqu'à 1 kg en B4, 2 cm d'épaisseur).
- Suisse, colis : PostPac Economy (9 jusqu'à 2 kg, 12 jusqu'à 10 kg).
- Étranger : « Petites marchandises International » jusqu'à 2 kg (brochure de janvier 2026), puis PostPac International au prix d'une zone chère du groupe.
- Les États-Unis, la Russie et la Biélorussie ne sont pas cochés : envois et douane à vérifier d'abord.

## Côté technique

- Serveur : `functions/_boutique/commun.js` (commun), `juridique.js` (conditions, pays avec rétractation), `emails.js`, `functions/boutique/` (public), `functions/g/boutique/` (dashboard). Interface : `assets/boutique/`. Habillage : `boutique-gabarit.html`.
- Base D1 (`DB`), tables `boutique_*`, créées toutes seules. Fichiers R2 (`GALERIES`) sous `boutique/`, 400 Mo au maximum pour rester dans l'offre gratuite avec les galeries.
- Les trois exemples sont créés au premier passage. `assets/boutique/exemples/` ne sert qu'à ça.
- La boutique a besoin des Functions Cloudflare. Si le site public reste sur GitHub Pages, le lien « Boutique » n'y apparaît pas : héberger le site public sur Cloudflare Pages au moment du lancement.
