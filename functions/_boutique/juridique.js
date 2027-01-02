// ─────────────────────────────────────────────────────────────
//  Ce que la loi demande à la boutique : qui vend, conditions de vente, droit de rétractation.
//  Les textes se changent dans le dashboard (Réglages). Ici : le modèle de départ et l'affichage.
//  N'importe rien de commun.js, qui s'en sert déjà.
// ─────────────────────────────────────────────────────────────
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const CONTACT = 'contact@kilian-aiello.ch';
export const SITE = 'https://kilian-aiello.ch';
export const PAYS_UE = 'AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK'.split(' ');
// Pays où le client peut changer d'avis pendant 14 jours : Union européenne, Espace économique européen, Royaume-Uni
export const PAYS_RETRACTATION = new Set([...PAYS_UE, 'IS', 'LI', 'NO', 'GB']);

export const VENDEUR_DEPART = { rue: '', npa: '1303', ville: 'Penthaz', ue_nom: '', ue_adresse: '', ue_contact: '' };
export const adresseVendeur = (v) => [v.rue, `${v.npa} ${v.ville}`.trim(), 'Suisse'].filter(Boolean).join(', ');

// {adresse} est remplacé par l'adresse des Réglages. [texte](/page) fait un lien.
export const CONDITIONS = `## Qui vend
Kilian Aiello, {adresse}. Contact : contact@kilian-aiello.ch.

## Commande
Vous pouvez vérifier et corriger votre panier avant de payer. Votre commande est ferme quand le paiement est confirmé. Vous recevez alors un email de confirmation, avec ces conditions.

## Prix et paiement
Les prix sont en francs suisses. Les frais de livraison dépendent du pays. Ils s'ajoutent au prix et s'affichent dans le panier avant le paiement. Le paiement se fait sur la page sécurisée de Stripe : aucun numéro de carte ne passe par ce site.

## Livraison
Je livre dans les pays proposés dans le panier. Les zines et les tirages partent en général dans les 7 jours. Le délai dépend ensuite du pays.

Hors de Suisse, le transporteur ou la douane peut vous demander la TVA de votre pays, des droits de douane et des frais de dossier. Ils ne sont pas compris dans le total et sont à votre charge.

## Fichiers à télécharger
Le lien apparaît dès que le paiement est confirmé. Les presets sont pour votre usage personnel ou professionnel. Ils ne peuvent être ni revendus ni partagés.

## Retours depuis la Suisse
La loi suisse ne prévoit pas de droit de retour pour un achat en ligne. Je ne reprends donc pas un article qui a simplement cessé de plaire, ni un fichier téléchargé. La garantie ci-dessous reste valable.

## Droit de rétractation (Union européenne, Islande, Liechtenstein, Norvège, Royaume-Uni)
Si vous habitez dans l'un de ces pays et achetez pour votre usage privé, vous pouvez changer d'avis pendant 14 jours, sans donner de raison. Le délai commence le jour où vous recevez le dernier article de la commande, ou le jour de l'achat pour un fichier.

Pour vous rétracter, utilisez la page [Renoncer au contrat ici](/boutique/retractation) : vous recevez un accusé de réception par email. Vous pouvez aussi m'écrire par email ou par courrier, avec vos propres mots ou avec le modèle ci-dessous. Il suffit d'envoyer votre message avant la fin du délai.

Je vous rembourse tout ce que vous m'avez payé, livraison standard comprise, dans les 14 jours après votre message et avec le même moyen de paiement. Je peux attendre d'avoir reçu l'article, ou la preuve que vous l'avez renvoyé. Renvoyez-le à l'adresse ci-dessus dans les 14 jours après votre message. Les frais de renvoi sont à votre charge. Si l'article a été abîmé par un usage qui va au-delà d'un simple examen, je peux réduire le remboursement.

Ce droit ne vaut pas pour un fichier, si vous avez demandé à le recevoir tout de suite et accepté de perdre votre droit de rétractation. Il ne vaut pas non plus pour un article fait spécialement pour vous.

## Modèle de rétractation
À Kilian Aiello, {adresse}, contact@kilian-aiello.ch :
Je vous informe que je me rétracte du contrat portant sur : [article]
Commandé le / reçu le : [dates]
Numéro de commande : [KA-…]
Nom et adresse : [nom et adresse]
Date, et signature si le message est envoyé sur papier

## Défauts et garantie
Un article abîmé, défectueux ou différent de la commande est remplacé ou remboursé, frais de livraison compris. Écrivez-moi dès que vous le remarquez, si possible avec une photo. La garantie légale de deux ans s'applique, aussi pour un fichier qui ne fonctionne pas. Si la loi de votre pays vous protège mieux, c'est elle qui compte.

## Données personnelles
Elles sont traitées comme expliqué dans la page [Mentions légales et confidentialité](/mentions-legales/).

## Droit applicable
Le droit suisse s'applique. Si vous achetez pour votre usage privé, vous gardez la protection des règles obligatoires du pays où vous habitez, et vous pouvez vous adresser aux tribunaux de ce pays.`;

// Le premier modèle (adresse « à compléter »), enregistré sans avoir été modifié : le nouveau le remplace
export const ancienModele = (t) => String(t).includes('[rue et numéro à compléter]') && String(t).length === 1334;

// *étoiles* = italique ; une ligne vide = nouveau paragraphe
const mots = (t) => esc(t).replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
export const paragraphes = (t, style = '', lien = (x) => x) => String(t || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => `<p${style}>${lien(mots(p)).replace(/\n/g, '<br>')}</p>`).join('');
const LIEN = /\[([^\]\n]+)\]\((\/[a-z0-9\/-]*|https:\/\/[^\s)]+)\)/g;
export const texteConditions = (r) => String(r.conditions || '').replaceAll('{adresse}', adresseVendeur(r.vendeur));
const parties = (r) => texteConditions(r).split(/\n(?=## )/).map((s) => s.match(/^## (.*)\n?([\s\S]*)$/) || [s, '', s]);

// Page du site, et même texte dans l'email de confirmation (le client doit pouvoir le garder)
export const conditionsHtml = (r, { origine = '', titre = '', texte = '' } = {}) => parties(r).map(([, t, x]) =>
  (t ? `<h2${titre}>${esc(t)}</h2>` : '') + paragraphes(x, texte, (h) => h.replace(LIEN, (_, n, u) => `<a href="${u[0] === '/' ? origine : ''}${u}"${titre ? ' style="color:#666666"' : ''}>${n}</a>`))).join('');
export const conditionsTexte = (r, origine) => parties(r).map(([, t, x]) => (t ? t.toUpperCase() + '\n' : '') + x.trim().replace(LIEN, (_, n, u) => `${n} (${u[0] === '/' ? origine : ''}${u})`)).join('\n\n');

export const dateSuisse = (iso) => new Date(iso).toLocaleString('fr-CH', { timeZone: 'Europe/Zurich', dateStyle: 'long', timeStyle: 'medium' });
