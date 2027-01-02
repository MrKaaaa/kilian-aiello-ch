// ─────────────────────────────────────────────────────────────
//  Emails aux clients, envoyés par Resend (offre gratuite : 100 par jour, 3000 par mois)
//    - confirmation, dès que le paiement est confirmé
//    - départ du colis, quand la commande est marquée envoyée
//  La clé est dans la base privée D1 (réglage « emails »), jamais dans le dépôt. Sans clé, rien ne part.
// ─────────────────────────────────────────────────────────────
import { Erreur, esc, prix, numero, nomPays, articlesDe, lireReglages, lienSuivi, aleatoire, maintenant } from './commun.js';

const CONTACT = 'contact@kilian-aiello.ch';
export const EMAILS_DEPART = { cle: '', de: CONTACT, reponse: CONTACT };
export async function lireEmails(env) {
  const l = await env.DB.prepare("SELECT valeur FROM boutique_reglages WHERE nom = 'emails'").first();
  return { ...EMAILS_DEPART, ...(l ? JSON.parse(l.valeur) : {}) };
}

// ─── Envoi ───
const ERREURS = [
  [/not verified|verify (a|your) domain/i, 'Le domaine de l’adresse d’envoi n’est pas encore vérifié dans Resend.'],
  [/testing emails/i, 'Ton domaine n’est pas encore relié dans Resend : sans lui, Resend n’écrit qu’à ta propre adresse.'],
  [/api key/i, 'Resend refuse cette clé.'],
  [/daily.*quota/i, 'La limite gratuite de 100 emails par jour est atteinte. Réessaie demain.'],
  [/monthly.*quota/i, 'La limite gratuite de 3000 emails par mois est atteinte.'],
  [/suspended/i, 'Ton compte Resend est suspendu.'],
  [/invalid `?to|invalid.*email/i, 'L’adresse email n’est pas valable.'],
];
export async function envoyer(env, reglages, a, message, idempotence) {
  let r, d;
  try {
    r = await fetch((env.RESEND_API || 'https://api.resend.com') + '/emails', {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { authorization: 'Bearer ' + reglages.cle, 'content-type': 'application/json', 'user-agent': 'boutique', 'idempotency-key': idempotence },
      body: JSON.stringify({ from: `Kilian Aiello <${reglages.de}>`, to: [a], reply_to: reglages.reponse, ...message }),
    });
    d = await r.json().catch(() => ({}));
  } catch { throw new Erreur(502, 'Resend ne répond pas.'); }
  if (r.ok) return d.id;
  const m = `${d.name || ''} ${d.message || ''}`.replaceAll('_', ' ');
  throw new Erreur(502, ERREURS.find(([x]) => x.test(m))?.[1] || `Resend : ${d.message || 'réponse ' + r.status}`);
}

// ─── Contenu ───
const POLICE = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#111111;";
const TRAIT = 'border-top:1px solid #dddddd;';
function message({ c, articles, images, origine, delai, genre }) {
  const lien = `${origine}/boutique/commande/${c.jeton}`, fichier = articles.some((a) => a.type === 'numerique'), colis = genre === 'envoi' && lienSuivi(c.suivi);
  const a = JSON.parse(c.adresse || '{}');
  const adresse = c.pays ? [c.nom, a.line1, a.line2, [a.postal_code, a.city].filter(Boolean).join(' '), a.state, nomPays(c.pays)].filter(Boolean) : [];
  const n = numero(c), essai = c.mode === 'reel' ? '' : 'Commande de test : rien n’a été débité, rien ne sera envoyé.';
  const titre = genre === 'envoi' ? 'C’est parti !' : 'Merci !';
  const phrases = genre === 'envoi' ? ['Votre colis est parti.', c.suivi ? `Numéro de suivi : ${c.suivi}` : '']
    : [c.pays ? 'Votre paiement est confirmé. Je prépare votre colis, et je vous écris quand il part.' : 'Votre paiement est confirmé. Votre fichier est prêt.', c.pays && fichier ? 'Votre fichier est déjà prêt à télécharger.' : '', delai ? `Délai de livraison : ${delai}.` : ''];
  const textes = phrases.filter(Boolean);
  const lignes = articles.map((x) => ({ nom: x.titre + (x.nom ? `, ${x.nom}` : '') + (x.qte > 1 ? ` × ${x.qte}` : ''), prix: prix(x.prix * x.qte), image: images.get(x.produit) }));
  if (c.pays) lignes.push({ nom: 'Livraison : ' + nomPays(c.pays), prix: prix(c.port) });
  const boutons = [...(colis ? [['Suivre le colis', colis]] : []), [fichier && genre !== 'envoi' ? 'Voir ma commande et télécharger' : 'Suivre ma commande', lien]];
  const bouton = ([t, l], i) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 12px"><tr><td style="border-radius:99px;border:2px solid #111111;background:${i ? '#ffffff' : '#111111'}"><a href="${esc(l)}" style="${POLICE}display:inline-block;padding:13px 26px;font-size:16px;font-weight:bold;text-decoration:none;color:${i ? '#111111' : '#ffffff'}">${esc(t)}</a></td></tr></table>`;
  const p = (t, style = '') => `<p style="${POLICE}font-size:17px;line-height:1.45;margin:0 0 10px;${style}">${esc(t)}</p>`;
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>Commande ${n}</title></head>
<body style="margin:0;padding:0;background:#ffffff"><div style="display:none;max-height:0;overflow:hidden">${esc(textes.join(' '))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff"><tr><td align="center" style="padding:36px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px"><tr><td align="left">
<p style="${POLICE}font-size:15px;font-weight:bold;margin:0 0 44px"><a href="${esc(origine)}" style="color:#111111;text-decoration:none">Kilian Aiello</a></p>
<h1 style="${POLICE}font-size:44px;line-height:1;letter-spacing:-2px;text-transform:uppercase;font-weight:bold;margin:0 0 20px">${titre}</h1>
${textes.map((t) => p(t)).join('')}${essai ? p(essai, 'font-weight:bold;') : ''}
<div style="height:16px"></div>${boutons.map(bouton).join('')}
<p style="${POLICE}font-size:19px;font-weight:bold;margin:30px 0 12px">Commande ${n}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lignes.map((l) => `<tr><td width="64" style="${TRAIT}padding:12px 14px 12px 0">${l.image ? `<img src="${esc(origine)}/boutique/m/${l.image}/mini" width="64" alt="" style="display:block;width:64px;height:auto">` : ''}</td><td style="${POLICE}${TRAIT}font-size:16px;padding:12px 12px 12px 0">${esc(l.nom)}</td><td align="right" style="${POLICE}${TRAIT}font-size:16px;padding:12px 0;white-space:nowrap">${l.prix}</td></tr>`).join('')}
<tr><td colspan="2" style="${POLICE}border-top:2px solid #111111;font-size:20px;font-weight:bold;padding:14px 0">Total payé</td><td align="right" style="${POLICE}border-top:2px solid #111111;font-size:20px;font-weight:bold;padding:14px 0;white-space:nowrap">${prix(c.total)}</td></tr></table>
${adresse.length ? `<p style="${POLICE}font-size:15px;font-weight:bold;margin:22px 0 4px">Adresse de livraison</p><p style="${POLICE}font-size:15px;line-height:1.45;margin:0">${adresse.map(esc).join('<br>')}</p>` : ''}
<p style="${POLICE}font-size:14px;line-height:1.5;color:#666666;margin:34px 0 0">Une question ou une erreur dans l’adresse ? Répondez à cet email.<br><a href="${esc(origine)}/boutique/conditions" style="color:#666666">Conditions de vente</a></p>
</td></tr></table></td></tr></table></body></html>`;
  const text = [titre, ...textes, essai, '', ...boutons.map(([t, l]) => `${t} : ${l}`), '', `Commande ${n}`, ...lignes.map((l) => `- ${l.nom} : ${l.prix}`), `Total payé : ${prix(c.total)}`, ...(adresse.length ? ['', 'Adresse de livraison', ...adresse] : []), '', 'Une question ou une erreur dans l’adresse ? Répondez à cet email.', `Conditions de vente : ${origine}/boutique/conditions`, '', 'Kilian Aiello'].join('\n');
  return { subject: `${essai ? '[Test] ' : ''}${genre === 'envoi' ? `Votre commande ${n} est partie` : `Votre commande ${n}`}`, html, text };
}

async function composer(env, c, genre, origine) {
  const articles = await articlesDe(env, c.jeton);
  const ids = [...new Set(articles.map((a) => a.produit))];
  const { results } = await env.DB.prepare(`SELECT id, images FROM boutique_produits WHERE id IN (${ids.map(() => '?').join()})`).bind(...ids).all();
  const images = new Map(results.map((p) => [p.id, JSON.parse(p.images || '[]')[0]?.id]));
  const delai = c.pays && genre !== 'envoi' ? (await lireReglages(env)).zones.find((z) => z.pays.includes(c.pays))?.delai : '';
  return message({ c, articles, images, origine, delai, genre });
}

// Demandé depuis le dashboard : départ du colis, ou confirmation renvoyée
export async function envoyerPour(env, c, genre, origine) {
  const r = await lireEmails(env);
  if (!r.cle) throw new Erreur(409, 'Les emails ne sont pas encore reliés (Réglages).');
  if (!c.email) throw new Erreur(409, 'Cette commande n’a pas d’email.');
  await envoyer(env, r, c.email, await composer(env, c, genre, origine), `${genre}-${aleatoire(20)}`);
  await env.DB.prepare(`UPDATE boutique_commandes SET ${genre === 'envoi' ? 'email_envoi' : 'email_confirme'} = ?, email_erreur = '' WHERE jeton = ?`).bind(maintenant(), c.jeton).run();
}

// Confirmations à envoyer. Une seule par commande : on la réserve d'abord dans la base, et Resend refuse aussi les doublons.
// Si l'envoi échoue, un prochain passage réessaie après dix minutes, pendant un jour.
// Commandes réelles seulement : en mode test, n'importe qui peut saisir l'adresse de quelqu'un d'autre.
export async function envoyerConfirmations(env, origine) {
  const r = await lireEmails(env);
  if (!r.cle) return;
  const t = Date.now();
  const { results } = await env.DB.prepare(`UPDATE boutique_commandes SET email_prise = ?1 WHERE id IN (
      SELECT id FROM boutique_commandes WHERE mode = 'reel' AND etat IN ('a_envoyer', 'envoyee', 'terminee') AND email <> '' AND email_confirme = '' AND email_prise < ?2 AND payee_le > ?3 ORDER BY id LIMIT 3)
    RETURNING *`).bind(t, t - 600000, new Date(t - 864e5).toISOString()).all();
  for (const c of results) {
    try {
      await envoyer(env, r, c.email, await composer(env, c, 'confirmation', origine), 'confirmation-' + c.jeton);
      await env.DB.prepare("UPDATE boutique_commandes SET email_confirme = ?, email_erreur = '' WHERE jeton = ?").bind(maintenant(), c.jeton).run();
    } catch (e) {
      console.error('Email', e.message);
      await env.DB.prepare('UPDATE boutique_commandes SET email_erreur = ? WHERE jeton = ?').bind(e.status ? e.message : 'L’email n’a pas pu partir.', c.jeton).run();
    }
  }
}

// Email d'essai, avec une fausse commande faite d'un vrai produit
export async function envoyerEssai(env, reglages, a, produit, origine) {
  const v = produit?.variantes[0], sousTotal = v?.prix ?? 2500;
  const c = { id: 234, jeton: 'exemple', mode: 'essai', pays: 'CH', nom: 'Camille Exemple', adresse: JSON.stringify({ line1: 'Rue de l’Essai 1', postal_code: '1000', city: 'Lausanne' }), port: 310, total: sousTotal + 310, suivi: '' };
  const articles = [{ produit: produit?.id, type: 'zine', titre: produit?.titre || 'Exemple', nom: v?.nom || '', qte: 1, prix: sousTotal }];
  await envoyer(env, reglages, a, message({ c, articles, images: new Map([[produit?.id, produit?.images[0]?.id]]), origine, delai: '', genre: 'confirmation' }), 'essai-' + aleatoire(20));
}
