// ─────────────────────────────────────────────────────────────
//  Dashboard de la boutique : /g/boutique (même mot de passe et même connexion que les galeries, /g/admin)
//    /g/boutique/api/...  → données, réservées à l'admin
// ─────────────────────────────────────────────────────────────
import { estAdmin, preparerBase as preparerGaleries, regleScripts } from '../[[chemin]].js';
import {
  VERSION_BOUTIQUE, LIMITE_STOCKAGE, REGLAGES_DEPART, Erreur, json, corps, reponseErreur, aleatoire, maintenant, numero, preparerBase, lireReglages, ecrireReglage,
  venteEnCours, boutiqueOuverte, lireProduits, calculerPort, nomPays, cleStripe, modeDe, stripe, nettoyerAttentes, lienSuivi, plafond, commandeParJeton,
} from '../../_boutique/commun.js';
import { PAYS_UE, CONDITIONS, adresseVendeur } from '../../_boutique/juridique.js';
import { lireEmails, envoyerConfirmations, envoyerAccuses, envoyerPour, envoyerEssai } from '../../_boutique/emails.js';

const TYPES = ['zine', 'tirage', 'numerique', 'autre'];
const RESERVES = new Set(['api', 'm', 'panier', 'commande', 'conditions', 'telecharger', 'paiement-test', 'suivi', 'retractation']);
const EVENEMENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.expired'];

export async function onRequest(ctx) {
  const { request, env } = ctx;
  const url = new URL(request.url);
  if (url.hostname.endsWith('.pages.dev')) return new Response('Introuvable', { status: 404 });
  const chemin = url.pathname.replace(/^\/g\/boutique\/?/, '').split('/').filter(Boolean);
  try {
    if (!env.DB || !env.GALERIES || !env.ADMIN_MOT_DE_PASSE) throw new Erreur(503, 'Le stockage, la base ou le mot de passe admin manque (voir GALERIES-CLIENTS.md).');
    if (chemin[0] !== 'api') return page();
    await preparerGaleries(env);
    if (!(await estAdmin(request, env))) throw new Erreur(401, 'Connexion nécessaire');
    const base = preparerBase(env, url.origin);
    ctx.waitUntil(base.catch(() => {})); // va au bout même si le visiteur quitte la page
    await base;
    const rep = await api(request, env, chemin.slice(1), url);
    if (chemin[1] === 'tout') ctx.waitUntil(envoyerConfirmations(env, url.origin).then(() => envoyerAccuses(env)).catch((e) => console.error('Emails', e))); // rattrape un email qui n'a pas pu partir
    return rep;
  } catch (e) { return reponseErreur(e); }
}

function page() {
  return new Response(`<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow"><meta name="referrer" content="same-origin"><meta name="color-scheme" content="light dark">
<title>Boutique · Admin</title>
<link rel="icon" href="/assets/boutique/icone-32.png" type="image/png" sizes="32x32">
<link rel="icon" href="/assets/boutique/icone-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/assets/boutique/icone-telephone.png">
<link rel="stylesheet" href="/assets/galerie/galerie.css?v=b${VERSION_BOUTIQUE}"><link rel="stylesheet" href="/assets/boutique/admin.css?v=${VERSION_BOUTIQUE}">
</head><body class="g-admin"><div id="app" class="g-chargement"></div><script src="/assets/boutique/export.js?v=${VERSION_BOUTIQUE}" defer></script><script src="/assets/boutique/admin.js?v=${VERSION_BOUTIQUE}" defer></script></body></html>`,
  { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'x-frame-options': 'DENY', 'content-security-policy': regleScripts() } });
}

const texte = (v, max) => String(v ?? '').trim().slice(0, max);
const entier = (v, min, max, quoi) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new Erreur(400, `${quoi} : valeur refusée.`);
  return n;
};

async function api(request, env, [a, b, c], url) {
  const m = request.method;

  if (a === 'tout' && m === 'GET') {
    await nettoyerAttentes(env);
    const [reglages, produits, cle, com, art, occupe, emails, retrait] = await Promise.all([
      lireReglages(env), lireProduits(env, { tous: true }), cleStripe(env),
      env.DB.prepare("SELECT * FROM boutique_commandes WHERE etat <> 'abandonnee' ORDER BY id DESC LIMIT 300").all(),
      env.DB.prepare("SELECT * FROM boutique_articles WHERE commande IN (SELECT jeton FROM boutique_commandes WHERE etat <> 'abandonnee' ORDER BY id DESC LIMIT 300) ORDER BY rowid").all(),
      stockage(env), lireEmails(env),
      env.DB.prepare('SELECT * FROM boutique_retractations ORDER BY recue_le DESC LIMIT 300').all(),
    ]);
    const parCommande = Map.groupBy(art.results, (x) => x.commande);
    return json({
      reglages, produits, ouverte: boutiqueOuverte(reglages), en_vente: venteEnCours(reglages),
      stripe: { mode: modeDe(cle), apercu: cle ? cle.slice(0, 8) + '…' + cle.slice(-4) : '' }, stockage: { occupe, limite: LIMITE_STOCKAGE },
      modele: { conditions: CONDITIONS, adresse: adresseVendeur(reglages.vendeur) }, pays_ue: PAYS_UE,
      retractations: retrait.results,
      emails: { actif: !!emails.cle, de: emails.de, reponse: emails.reponse },
      commandes: com.results.map((x) => ({ ...x, numero: numero(x), lien_suivi: lienSuivi(x.suivi), adresse: JSON.parse(x.adresse || '{}'), pays_nom: x.pays ? nomPays(x.pays) : '', articles: parCommande.get(x.jeton) || [] })),
    });
  }

  // Onglet Export : toutes les commandes payées, par lots (le temps de calcul par visite est court)
  if (a === 'export' && m === 'GET') {
    const apres = entier(b, 0, Number.MAX_SAFE_INTEGER, 'Export'), LOT = 300;
    const lot = `SELECT id FROM boutique_commandes WHERE id > ? AND etat NOT IN ('attente', 'abandonnee') ORDER BY id LIMIT ${LOT}`;
    const [com, art] = await env.DB.batch([
      env.DB.prepare(`SELECT id, cree, etat, mode, pays, sous_total, port, total, nom, email, adresse, suivi, stripe_paiement, payee_le, envoyee_le, remboursee_le, stock_rendu FROM boutique_commandes WHERE id IN (${lot}) ORDER BY id`).bind(apres),
      env.DB.prepare(`SELECT c.id AS de, a.produit, a.variante, a.titre, a.nom, a.type, a.prix, a.qte, a.telechargements FROM boutique_commandes c JOIN boutique_articles a ON a.commande = c.jeton WHERE c.id IN (${lot}) ORDER BY c.id, a.rowid`).bind(apres),
    ]);
    const parCommande = Map.groupBy(art.results, (x) => x.de);
    return json({
      commandes: com.results.map((x) => ({ ...x, numero: numero(x), adresse: JSON.parse(x.adresse || '{}'), pays_nom: x.pays ? nomPays(x.pays) : '', articles: parCommande.get(x.id) || [] })),
      apres: com.results.at(-1)?.id || apres, suite: com.results.length === LOT,
    });
  }

  if (a === 'reglages' && m === 'PUT') {
    const demande = await corps(request), ordres = [];
    for (const [nom, v] of Object.entries(demande)) {
      if (!(nom in REGLAGES_DEPART)) throw new Erreur(400, 'Réglage inconnu : ' + nom);
      // Conditions laissées telles quelles : rien n'est gardé, elles suivront les mises à jour du modèle
      if (nom === 'conditions' && validerReglage(nom, v) === CONDITIONS) ordres.push(env.DB.prepare("DELETE FROM boutique_reglages WHERE nom = 'conditions'"));
      else ordres.push(ecrireReglage(env, nom, validerReglage(nom, v)));
    }
    if (ordres.length) await env.DB.batch(ordres);
    return json({ ok: true });
  }

  if (a === 'produits') return produits(request, env, m, b, c, url);

  // Photo d'un produit : deux tailles, fabriquées par le navigateur
  if (a === 'images' && m === 'PUT') {
    const id = b === 'nouvelle' ? aleatoire(12) : b;
    if (!/^[a-z0-9]{12}$/.test(id) || !['grand', 'mini'].includes(c)) throw new Erreur(400, 'Image refusée');
    const donnees = await request.arrayBuffer();
    if (donnees.byteLength > 8e6 || new Uint8Array(donnees)[0] !== 0xff) throw new Erreur(400, 'Image refusée');
    await placeLibre(env, donnees.byteLength);
    await env.GALERIES.put(`boutique/images/${id}/${c}`, donnees, { httpMetadata: { contentType: 'image/jpeg' } });
    await env.DB.prepare('INSERT INTO boutique_images (id, taille, cree) VALUES (?1, ?2, ?3) ON CONFLICT(id) DO UPDATE SET taille = taille + ?2').bind(id, donnees.byteLength, Date.now()).run();
    return json({ id });
  }

  if (a === 'commandes' && b === 'test' && m === 'DELETE') {
    // Efface les commandes de test et remet leurs exemplaires en stock
    const de = "SELECT jeton FROM boutique_commandes WHERE mode <> 'reel' AND etat <> 'attente'";
    const deEnStock = "SELECT jeton FROM boutique_commandes WHERE mode <> 'reel' AND stock_rendu = 0 AND etat NOT IN ('attente', 'abandonnee')";
    await env.DB.batch([
      env.DB.prepare(`UPDATE boutique_variantes SET stock = ${plafond(`stock + COALESCE((SELECT SUM(x.qte) FROM boutique_articles x WHERE x.variante = boutique_variantes.id AND x.commande IN (${deEnStock})), 0)`)} WHERE stock IS NOT NULL`),
      env.DB.prepare(`DELETE FROM boutique_articles WHERE commande IN (${de})`),
      env.DB.prepare(`DELETE FROM boutique_retractations WHERE commande IN (${de})`),
      env.DB.prepare("DELETE FROM boutique_commandes WHERE mode <> 'reel' AND etat <> 'attente'"),
    ]);
    return json({ ok: true });
  }
  if (a === 'retractations' && b && m === 'PUT') {
    const r = await env.DB.prepare("UPDATE boutique_retractations SET traitee_le = ? WHERE id = ? AND traitee_le = ''").bind(maintenant(), b).run();
    if (!r.meta.changes) throw new Erreur(404, 'Rétractation introuvable, ou déjà classée.');
    return json({ ok: true });
  }
  // Renvoyer un email à la main (aussi pour essayer avec une commande de test)
  if (a === 'commandes' && b && c === 'email' && m === 'POST') {
    const d = await corps(request), x = await commandeParJeton(env, b);
    if (!x || !['a_envoyer', 'envoyee', 'terminee'].includes(x.etat)) throw new Erreur(404, 'Commande introuvable');
    await envoyerPour(env, x, d.genre === 'envoi' && x.etat === 'envoyee' ? 'envoi' : 'confirmation', url.origin);
    return json({ ok: true });
  }
  if (a === 'commandes' && b && !c && m === 'PUT') {
    const d = await corps(request);
    if (!['a_envoyer', 'envoyee', 'terminee', 'remboursee'].includes(d.etat)) throw new Erreur(400, 'État inconnu');
    // Remboursée et l'article ne part pas (ou revient) : ses exemplaires retournent en vente, une seule fois
    if (d.etat === 'remboursee' && d.restock === true) await env.DB.batch([
      env.DB.prepare(`UPDATE boutique_variantes SET stock = ${plafond('stock + (SELECT SUM(x.qte) FROM boutique_articles x WHERE x.commande = ?1 AND x.variante = boutique_variantes.id)')}
        WHERE stock IS NOT NULL AND id IN (SELECT variante FROM boutique_articles WHERE commande = ?1) AND EXISTS (SELECT 1 FROM boutique_commandes WHERE jeton = ?1 AND stock_rendu = 0 AND etat IN ('a_envoyer', 'envoyee', 'terminee'))`).bind(b),
      env.DB.prepare("UPDATE boutique_commandes SET stock_rendu = 1, etat = 'remboursee' WHERE jeton = ? AND stock_rendu = 0 AND etat IN ('a_envoyer', 'envoyee', 'terminee')").bind(b),
    ]);
    const r = await env.DB.prepare("UPDATE boutique_commandes SET etat = ?1, suivi = ?2, envoyee_le = CASE WHEN ?1 = 'envoyee' THEN ?3 ELSE envoyee_le END, remboursee_le = CASE WHEN ?1 = 'remboursee' AND remboursee_le = '' THEN ?3 ELSE remboursee_le END WHERE jeton = ?4 AND etat NOT IN ('attente', 'abandonnee')")
      .bind(d.etat, texte(d.suivi, 60), maintenant(), b).run();
    if (!r.meta.changes) throw new Erreur(404, 'Commande introuvable');
    // L'état est enregistré même si l'email ne part pas : le dashboard le dit et propose de réessayer
    let email = '';
    if (d.etat === 'envoyee' && d.prevenir === true) {
      try { await envoyerPour(env, await commandeParJeton(env, b), 'envoi', url.origin); email = 'ok'; }
      catch (e) { if (!e.status) console.error(e); email = e.status ? e.message : 'L’email n’a pas pu partir.'; await env.DB.prepare('UPDATE boutique_commandes SET email_erreur = ? WHERE jeton = ?').bind(email, b).run(); }
    }
    return json({ ok: true, email });
  }

  // Emails aux clients (Resend) : les réglages ne sont gardés que si l'email d'essai est bien parti
  if (a === 'emails' && m === 'DELETE') {
    await env.DB.prepare("DELETE FROM boutique_reglages WHERE nom = 'emails'").run();
    return json({ ok: true });
  }
  if (a === 'emails' && m === 'PUT') {
    const d = await corps(request), avant = await lireEmails(env);
    const adresse = (v, quoi) => { const t = texte(v, 200); if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(t)) throw new Erreur(400, `${quoi} : adresse email illisible.`); return t; };
    const r = { cle: texte(d.cle, 200) || avant.cle, de: adresse(d.de, 'Adresse d’envoi'), reponse: adresse(d.reponse, 'Réponses') }, essai = adresse(d.essai, 'Email d’essai');
    if (!/^re_[A-Za-z0-9_]+$/.test(r.cle)) throw new Erreur(400, 'Il faut la clé de Resend, qui commence par re_.');
    await envoyerEssai(env, r, essai, (await lireProduits(env)).find((p) => p.type !== 'numerique'), url.origin);
    await ecrireReglage(env, 'emails', r).run();
    return json({ ok: true });
  }

  if (a === 'stripe' && m === 'DELETE') {
    await env.DB.prepare("DELETE FROM boutique_reglages WHERE nom = 'stripe_cle'").run();
    return json({ ok: true });
  }
  if (a === 'stripe' && m === 'PUT') {
    const cle = texte((await corps(request)).cle, 300);
    if (/^pk_/.test(cle)) throw new Erreur(400, 'C’est la clé publique (pk_…). Il faut la clé secrète, qui commence par sk_ ou rk_.');
    if (!/^(sk|rk)_(test|live)_[A-Za-z0-9_]+$/.test(cle)) throw new Erreur(400, 'Cette clé n’a pas la bonne forme : elle commence par sk_test_, sk_live_, rk_test_ ou rk_live_.');
    await stripe(env, cle, 'GET', 'checkout/sessions?limit=1'); // la clé marche-t-elle ?
    // Stripe préviendra la boutique de chaque paiement, même si le client ferme la page trop tôt
    let alerte = '';
    try {
      const adresse = url.origin + '/boutique/api/stripe';
      const deja = await stripe(env, cle, 'GET', 'webhook_endpoints?limit=100');
      if (!deja.data.some((w) => w.url === adresse && w.status === 'enabled')) await stripe(env, cle, 'POST', 'webhook_endpoints', { url: adresse, enabled_events: EVENEMENTS });
    } catch { alerte = 'La clé marche, mais elle n’a pas le droit de créer l’alerte de paiement. Les commandes seront confirmées au retour du client sur le site, ou à l’ouverture du dashboard.'; }
    await ecrireReglage(env, 'stripe_cle', cle).run();
    return json({ ok: true, mode: modeDe(cle), alerte });
  }
  // Ce que paiera le client pour 1, 2, 5 ou 10 exemplaires, avec le même calcul que le panier
  if (a === 'apercu-port' && m === 'POST') {
    const d = await corps(request), r = await lireReglages(env);
    const port = validerPort(d.port), envoi = ENVOIS.includes(d.envoi) ? d.envoi : 'enveloppe', poids = entier(d.poids || 200, 1, 30000, 'Poids');
    const max = entier(d.max || 0, 0, 99, 'Maximum par commande');
    const quantites = [...new Set([1, 2, 5, 10].map((q) => Math.min(q, max || 99)))];
    return json({ quantites, zones: r.zones.filter((z) => z.active && z.pays.length).map((z) => ({ nom: z.nom, prix: quantites.map((qte) => {
      try { return calculerPort(r, z.pays[0], [{ type: 'zine', envoi, port, poids, qte }]).prix; } catch (e) { if (!e.status) throw e; return null; }
    }) })) });
  }
  throw new Erreur(404, 'Introuvable');
}

// Comment le prix de livraison d'un produit est calculé : au poids (grilles de l'onglet Livraison) ou prix fixe propre au produit
const ENVOIS = ['enveloppe', 'colis', 'fixe'];
function validerPort(v) {
  const out = {};
  for (const [zone, t] of Object.entries(v && typeof v === 'object' ? v : {}).slice(0, 12)) {
    if (!/^[a-z0-9]{1,12}$/.test(zone) || t?.premier === null || t?.premier === undefined) continue; // vide = pas livré dans cette zone
    const premier = entier(t.premier, 0, 100000, 'Prix de livraison');
    if (t.suivant === 'x') throw new Erreur(400, 'Livraison : indique aussi le prix de chaque exemplaire en plus (0 = gratuit).');
    out[zone] = { premier, suivant: entier(t.suivant ?? 'x', 0, 100000, 'Prix par exemplaire en plus') };
  }
  return out;
}

function validerReglage(nom, v) {
  const parmi = (l) => { if (!l.includes(v)) throw new Erreur(400, 'Choix inconnu'); return v; };
  const date = (d) => { if (!d) return ''; const t = Date.parse(d); if (Number.isNaN(t)) throw new Erreur(400, 'Date illisible'); return new Date(t).toISOString(); };
  if (nom === 'etat') return parmi(['ouverte', 'ventes', 'fermee']);
  if (nom === 'menu') return parmi(['toujours', 'vente', 'jamais']);
  if (nom === 'titre') return texte(v, 60) || 'Boutique';
  if (nom === 'intro') return texte(v, 1000);
  if (nom === 'conditions') return texte(v, 20000);
  if (nom === 'vendeur') return { rue: texte(v.rue, 120), npa: texte(v.npa, 10), ville: texte(v.ville, 80), ue_nom: texte(v.ue_nom, 120), ue_adresse: texte(v.ue_adresse, 200), ue_contact: texte(v.ue_contact, 200) };
  if (nom === 'vente') {
    const r = { active: !!v.active, debut: date(v.debut), fin: date(v.fin), produit: texte(v.produit, 20), bandeau: !!v.bandeau, texte_bandeau: texte(v.texte_bandeau, 90), accueil: !!v.accueil, titre: texte(v.titre, 80), texte: texte(v.texte, 400), bouton: texte(v.bouton, 40) };
    if (r.debut && r.fin && r.debut >= r.fin) throw new Erreur(400, 'La fin de la vente doit être après le début.');
    return r;
  }
  if (nom === 'exports') {
    if (!Array.isArray(v) || v.length > 30) throw new Erreur(400, 'Trop de modèles : supprimes-en un.');
    const l = v.map((e) => ({ nom: texte(e.nom, 40) || 'Modèle', x: e.x && typeof e.x === 'object' ? e.x : {} }));
    if (JSON.stringify(l).length > 60000) throw new Erreur(400, 'Modèles trop longs');
    return l;
  }
  if (nom === 'zones') {
    if (!Array.isArray(v) || !v.length || v.length > 12) throw new Erreur(400, 'Zones illisibles');
    const vus = new Set();
    const grille = (l, z, quoi) => (Array.isArray(l) ? l : []).slice(0, 12).map((p) => ({ jusqua: entier(p.jusqua, 1, 100000, `${z}, ${quoi}, poids`), prix: entier(p.prix, 0, 100000, `${z}, ${quoi}, prix`) })).sort((x, y) => x.jusqua - y.jusqua);
    return v.map((z) => {
      const nomZ = texte(z.nom, 60) || 'Zone';
      const pays = [...new Set((z.pays || []).map(String))].filter((p) => /^[A-Z]{2}$/.test(p));
      for (const p of pays) { if (vus.has(p)) throw new Erreur(400, `${nomPays(p)} est dans deux zones. Retire-le d’une des deux.`); vus.add(p); }
      return { id: /^[a-z0-9]{1,12}$/.test(z.id || '') ? z.id : aleatoire(8), nom: nomZ, active: !!z.active, pays, enveloppe: grille(z.enveloppe, nomZ, 'enveloppe'), colis: grille(z.colis, nomZ, 'colis'), delai: texte(z.delai, 80) };
    });
  }
  throw new Erreur(400, 'Réglage inconnu');
}

const slugifier = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');

async function produits(request, env, m, id, sous) {
  if (!id && m === 'POST') {
    const d = await corps(request);
    const titre = texte(d.titre, 100);
    if (!titre || !TYPES.includes(d.type)) throw new Erreur(400, 'Il faut un titre et un type.');
    const pid = aleatoire(10);
    let slug = slugifier(titre) || pid;
    if (RESERVES.has(slug) || await env.DB.prepare('SELECT 1 FROM boutique_produits WHERE slug = ?').bind(slug).first()) slug += '-' + aleatoire(4);
    await env.DB.batch([
      // Caché au départ : il n'apparaît que quand Kilian coche « En vente »
      env.DB.prepare('INSERT INTO boutique_produits (id, slug, titre, type, envoi, visible, ordre, cree_le) VALUES (?1, ?2, ?3, ?4, ?5, 0, (SELECT COALESCE(MIN(ordre), 0) - 1 FROM boutique_produits), ?6)').bind(pid, slug, titre, d.type, d.type === 'tirage' ? 'colis' : 'enveloppe', maintenant()),
      env.DB.prepare('INSERT INTO boutique_variantes (id, produit, prix, poids, stock) VALUES (?, ?, 2000, ?, NULL)').bind(aleatoire(10), pid, d.type === 'numerique' ? 0 : 200),
    ]);
    return json({ id: pid });
  }
  if (id === 'ordre' && m === 'PUT') {
    const { ids } = await corps(request);
    if (Array.isArray(ids) && ids.length) await env.DB.batch(ids.slice(0, 200).map((x, i) => env.DB.prepare('UPDATE boutique_produits SET ordre = ? WHERE id = ?').bind(i, String(x))));
    return json({ ok: true });
  }
  const p = id && await env.DB.prepare('SELECT * FROM boutique_produits WHERE id = ?').bind(id).first();
  if (!p) throw new Erreur(404, 'Produit introuvable');

  // − et + de la liste des produits : on ajoute ou retire, sans jamais réécrire le stock (une vente peut arriver en même temps)
  if (sous === 'stock' && m === 'PUT') {
    const d = await corps(request);
    const v = await env.DB.prepare(`UPDATE boutique_variantes SET stock = ${plafond('MAX(0, stock + ?1)')} WHERE id = ?2 AND produit = ?3 AND stock IS NOT NULL RETURNING stock`)
      .bind(entier(d.pas, -1, 1, 'Stock'), String(d.variante), p.id).first();
    if (!v) throw new Erreur(409, 'Ce format n’a pas de limite de stock. Ouvre la fiche du produit pour en mettre une.');
    return json({ stock: v.stock });
  }

  // Fichier vendu (preset, pdf…) : seulement dans le stockage privé
  if (sous === 'fichier' && m === 'PUT') {
    const taille = Number(request.headers.get('content-length'));
    if (!taille || taille > 95e6) throw new Erreur(413, 'Fichier trop lourd : 95 Mo au maximum.');
    await placeLibre(env, taille - p.fichier_taille);
    const nom = texte(new URL(request.url).searchParams.get('nom'), 150).replace(/[\\/\u0000-\u001f]/g, '_') || 'fichier';
    await env.GALERIES.put('boutique/fichiers/' + p.id, request.body, { customMetadata: { nom: encodeURIComponent(nom) } });
    await env.DB.prepare('UPDATE boutique_produits SET fichier_nom = ?, fichier_taille = ? WHERE id = ?').bind(nom, taille, p.id).run();
    return json({ ok: true });
  }

  if (!sous && m === 'DELETE') {
    const vendu = await env.DB.prepare("SELECT 1 FROM boutique_articles a JOIN boutique_commandes c ON c.jeton = a.commande WHERE a.produit = ? AND c.mode = 'reel' AND c.payee_le <> ''").bind(p.id).first();
    await env.DB.batch([env.DB.prepare('DELETE FROM boutique_produits WHERE id = ?').bind(p.id), env.DB.prepare('DELETE FROM boutique_variantes WHERE produit = ?').bind(p.id)]);
    await supprimerImages(env, JSON.parse(p.images).map((i) => i.id));
    if (!vendu) await env.GALERIES.delete('boutique/fichiers/' + p.id); // un acheteur garde l'accès à son fichier
    return json({ ok: true });
  }

  if (!sous && m === 'PUT') {
    const d = await corps(request);
    const titre = texte(d.titre, 100), slug = slugifier(d.slug || titre);
    if (!titre) throw new Erreur(400, 'Il faut un titre.');
    if (!slug || RESERVES.has(slug)) throw new Erreur(400, 'Cette adresse est réservée, choisis-en une autre.');
    if (await env.DB.prepare('SELECT 1 FROM boutique_produits WHERE slug = ? AND id <> ?').bind(slug, p.id).first()) throw new Erreur(409, 'Un autre produit a déjà cette adresse.');
    if (!TYPES.includes(d.type)) throw new Erreur(400, 'Type inconnu');
    if (!Array.isArray(d.variantes) || !d.variantes.length || d.variantes.length > 12) throw new Erreur(400, 'Il faut au moins un prix.');
    const avant = (await env.DB.prepare('SELECT id FROM boutique_variantes WHERE produit = ?').bind(p.id).all()).results.map((v) => v.id);
    const images = (Array.isArray(d.images) ? d.images : []).slice(0, 20).filter((i) => /^[a-z0-9]{12}$/.test(i.id)).map((i) => ({ id: i.id, l: entier(i.l, 1, 20000, 'Image'), h: entier(i.h, 1, 20000, 'Image') }));
    const details = (Array.isArray(d.details) ? d.details : []).slice(0, 15).map((x) => ({ nom: texte(x.nom, 60), valeur: texte(x.valeur, 200) })).filter((x) => x.nom && x.valeur);
    const envoi = ENVOIS.includes(d.envoi) ? d.envoi : 'enveloppe', port = d.port === undefined ? JSON.parse(p.port || '{}') : validerPort(d.port);
    if (d.type !== 'numerique' && envoi === 'fixe' && !Object.keys(port).length) throw new Erreur(400, 'Livraison : indique un prix pour au moins une zone.');
    const maxi = d.max_commande === undefined ? p.max_commande : entier(d.max_commande || 0, 0, 99, 'Maximum par commande');
    const ordres = [env.DB.prepare('UPDATE boutique_produits SET titre = ?, slug = ?, type = ?, texte = ?, details = ?, images = ?, envoi = ?, visible = ?, port = ?, max_commande = ? WHERE id = ?')
      .bind(titre, slug, d.type, texte(d.texte, 5000), JSON.stringify(details), JSON.stringify(images), envoi, d.visible ? 1 : 0, JSON.stringify(port), maxi, p.id)];
    const gardees = [];
    d.variantes.forEach((v, i) => {
      const nom = texte(v.nom, 60), pv = entier(v.prix, 100, 1000000, 'Prix (1 CHF au minimum)'), poids = d.type === 'numerique' ? 0 : entier(v.poids, 1, 30000, 'Poids');
      const stock = v.stock === null || v.stock === '' ? null : entier(v.stock, 0, 100000, 'Stock'), edition = entier(v.edition || 0, 0, 100000, 'Édition');
      if (d.variantes.length > 1 && !nom) throw new Erreur(400, 'Avec plusieurs formats, chacun a besoin d’un nom.');
      if (avant.includes(v.id)) {
        gardees.push(v.id);
        // Le stock est corrigé de la différence saisie : une vente faite pendant que la page était ouverte n'est jamais effacée
        const vu = v.stock_vu === null || v.stock_vu === undefined || v.stock_vu === '' ? null : entier(v.stock_vu, 0, 100000, 'Stock');
        ordres.push(env.DB.prepare(`UPDATE boutique_variantes SET nom = ?1, prix = ?2, poids = ?3, edition = ?4, ordre = ?5, stock = ${plafond('CASE WHEN ?6 IS NULL THEN NULL WHEN ?7 IS NULL OR stock IS NULL THEN ?6 ELSE MAX(0, stock + ?6 - ?7) END', '?4')} WHERE id = ?8`)
          .bind(nom, pv, poids, edition, i, stock, vu, v.id));
      } else ordres.push(env.DB.prepare('INSERT INTO boutique_variantes (id, produit, nom, prix, poids, edition, ordre, stock) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(aleatoire(10), p.id, nom, pv, poids, edition, i, stock !== null && edition ? Math.min(stock, edition) : stock));
    });
    for (const v of avant) if (!gardees.includes(v)) ordres.push(env.DB.prepare('DELETE FROM boutique_variantes WHERE id = ?').bind(v));
    await env.DB.batch(ordres);
    const garde = new Set(images.map((i) => i.id));
    await supprimerImages(env, JSON.parse(p.images).map((i) => i.id).filter((x) => !garde.has(x)));
    await menageImages(env);
    return json({ ok: true, slug });
  }
  throw new Erreur(404, 'Introuvable');
}

// ─── Stockage ───
async function stockage(env) {
  const r = await env.DB.prepare('SELECT (SELECT COALESCE(SUM(taille), 0) FROM boutique_images) + (SELECT COALESCE(SUM(fichier_taille), 0) FROM boutique_produits) AS n').first();
  return r.n;
}
async function placeLibre(env, prevu) {
  if (await stockage(env) + prevu > LIMITE_STOCKAGE) throw new Erreur(507, 'La boutique a atteint sa limite de 400 Mo. Supprime un ancien produit pour rester gratuit.');
}
async function supprimerImages(env, ids) {
  if (!ids.length) return;
  await env.GALERIES.delete(ids.flatMap((i) => [`boutique/images/${i}/grand`, `boutique/images/${i}/mini`]));
  await env.DB.batch(ids.map((i) => env.DB.prepare('DELETE FROM boutique_images WHERE id = ?').bind(i)));
}
// Photos envoyées puis jamais enregistrées dans un produit : supprimées après un jour
async function menageImages(env) {
  const { results } = await env.DB.prepare("SELECT i.id FROM boutique_images i WHERE i.cree < ? AND NOT EXISTS (SELECT 1 FROM boutique_produits p WHERE INSTR(p.images, i.id) > 0) LIMIT 50").bind(Date.now() - 864e5).all();
  await supprimerImages(env, results.map((x) => x.id));
}
