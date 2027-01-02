// ─────────────────────────────────────────────────────────────
//  Boutique : tout ce que partagent la boutique publique (functions/boutique)
//  et son dashboard (functions/g/boutique) : base, réglages, frais de port, commandes, Stripe.
//
//  Rien n'est sur GitHub : produits, stock et commandes sont dans la base D1 « DB »,
//  photos et fichiers à télécharger dans le stockage privé R2 « GALERIES » (dossier boutique/).
//  Guide : BOUTIQUE.md
// ─────────────────────────────────────────────────────────────

import { esc, CONDITIONS, VENDEUR_DEPART, PAYS_RETRACTATION, ancienModele } from './juridique.js';
export { esc };
import { reseau } from '../g/[[chemin]].js';

export const VERSION_BOUTIQUE = '10';
const STRIPE_VERSION = '2026-12-16.endive';
const DUREE_PAIEMENT = 31 * 60; // Stripe demande au moins 30 minutes ; le stock est réservé pendant ce temps
const ATTENTE_MAX = DUREE_PAIEMENT + 60;
export const LIMITE_STOCKAGE = 400e6; // les galeries s'arrêtent à 9,5 Go : la boutique tient dans la marge restante des 10 Go gratuits
export const TELECHARGEMENTS_MAX = 30;

export class Erreur extends Error {
  constructor(status, message, data) { super(message); this.status = status; this.data = data; }
}

export const maintenant = () => new Date().toISOString();
export const prix = (c) => (c % 100 ? (c / 100).toFixed(2) : String(c / 100)) + ' CHF';
export const numero = (c) => 'KA-' + (1000 + c.id);

export function aleatoire(n) {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789'; // 32 signes : aucun biais
  let s = '';
  for (const o of crypto.getRandomValues(new Uint8Array(n))) s += alphabet[o % 32];
  return s;
}

export function json(data, status = 200, entetes = {}) {
  return new Response(JSON.stringify(data), {
    status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', ...entetes },
  });
}

export async function corps(request) {
  let b;
  try { b = await request.json(); } catch { throw new Erreur(400, 'Requête illisible'); }
  if (!b || typeof b !== 'object') throw new Erreur(400, 'Requête illisible');
  return b;
}

export function reponseErreur(e) {
  const status = e.status || 500;
  if (status === 500) console.error(e);
  return json({ erreur: status === 500 ? 'Erreur du serveur, réessayez.' : e.message, ...(e.data || {}) }, status);
}

// ─── Pays et frais de port ───
const EUROPE = 'AL AD AT BE BA BG HR CY CZ DE DK EE ES FI FO FR GB GI GL GR HU IE IS IT LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK SM TR UA VA XK'.split(' ');
const MONDE = 'AU BR CA HK JP KR MX NZ SG'.split(' ');

// Tarifs de départ = prix de La Poste relevés le 31.12.2026 (voir BOUTIQUE.md). Tout se change dans le dashboard.
// « jusqua » en grammes, « prix » en centimes.
const g = (...paliers) => paliers.map(([jusqua, p]) => ({ jusqua, prix: Math.round(p * 100) }));
const ZONES = [
  { nom: 'Suisse et Liechtenstein', active: true, pays: ['CH', 'LI'],
    enveloppe: g([500, 3.1], [1000, 4.9]), colis: g([2000, 9], [10000, 12]), delai: '2 à 4 jours ouvrables' },
  { nom: 'Europe', active: true, pays: EUROPE,
    enveloppe: g([250, 9.5], [500, 14.5], [1000, 20.5], [2000, 30.5]), colis: g([500, 14.5], [1000, 20.5], [2000, 30.5], [5000, 57], [10000, 68]), delai: '1 à 2 semaines' },
  { nom: 'Reste du monde', active: true, pays: MONDE,
    enveloppe: g([250, 12.5], [500, 17.5], [1000, 27.5], [2000, 37.5]), colis: g([500, 17.5], [1000, 27.5], [2000, 37.5], [5000, 89], [10000, 137]), delai: '2 à 4 semaines' },
];

export const REGLAGES_DEPART = {
  etat: 'ouverte',        // ouverte | ventes (ouverte seulement pendant une période de vente) | fermee
  menu: 'toujours',       // « Boutique » dans la barre du haut : toujours | vente | jamais
  titre: 'Boutique',
  intro: '',
  vente: { active: false, debut: '', fin: '', produit: '', bandeau: true, texte_bandeau: '', accueil: true, titre: '', texte: '', bouton: 'Découvrir' },
  zones: ZONES,
  conditions: CONDITIONS,
  vendeur: VENDEUR_DEPART, // adresse affichée, et responsable des produits dans l'Union européenne
  exports: [],            // modèles de l'onglet Export : { nom, x: réglages }
};

// ─── Base (créée toute seule au premier passage) ───
let basePrete = false;
export async function preparerBase(env, origine) {
  if (basePrete) return;
  const tables = Object.fromEntries((await env.DB.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name IN ('boutique_produits', 'boutique_commandes')").all()).results.map((t) => [t.name, t.sql]));
  const existe = tables.boutique_produits;
  // Colonnes ajoutées après coup : prix de livraison propre au produit, maximum par commande, stock remis et date d'un remboursement, emails envoyés,
  // pays du client (demandé aussi pour un fichier) et ce qu'il a accepté dans le panier
  for (const [table, colonne, type] of [['boutique_produits', 'port', "TEXT DEFAULT '{}'"], ['boutique_produits', 'max_commande', 'INTEGER DEFAULT 0'], ['boutique_commandes', 'stock_rendu', 'INTEGER DEFAULT 0'], ['boutique_commandes', 'remboursee_le', "TEXT DEFAULT ''"],
    ['boutique_commandes', 'email_confirme', "TEXT DEFAULT ''"], ['boutique_commandes', 'email_prise', 'INTEGER DEFAULT 0'], ['boutique_commandes', 'email_erreur', "TEXT DEFAULT ''"], ['boutique_commandes', 'email_envoi', "TEXT DEFAULT ''"],
    ['boutique_commandes', 'pays_client', "TEXT DEFAULT ''"], ['boutique_commandes', 'accords', "TEXT DEFAULT '{}'"]]) {
    if (!existe || new RegExp(`\\b${colonne} `).test(tables[table] || '')) continue;
    try { await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${colonne} ${type}`).run(); }
    catch (e) { if (!/duplicate column/i.test(String(e.message))) throw e; } // une autre visite vient de le faire
  }
  if (!existe) await env.DB.batch([
    `CREATE TABLE IF NOT EXISTS boutique_reglages (nom TEXT PRIMARY KEY, valeur TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS boutique_produits (
      id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, titre TEXT NOT NULL, type TEXT NOT NULL,
      texte TEXT DEFAULT '', details TEXT DEFAULT '[]', images TEXT DEFAULT '[]', envoi TEXT DEFAULT 'enveloppe',
      visible INTEGER DEFAULT 1, ordre INTEGER DEFAULT 0, fichier_nom TEXT DEFAULT '', fichier_taille INTEGER DEFAULT 0, cree_le TEXT,
      port TEXT DEFAULT '{}', max_commande INTEGER DEFAULT 0)`,
    // stock vide (NULL) = pas de limite. CHECK : la base elle-même refuse de vendre un exemplaire de trop.
    `CREATE TABLE IF NOT EXISTS boutique_variantes (
      id TEXT PRIMARY KEY, produit TEXT NOT NULL, nom TEXT DEFAULT '', prix INTEGER NOT NULL, poids INTEGER DEFAULT 0,
      stock INTEGER CHECK (stock IS NULL OR stock >= 0), edition INTEGER DEFAULT 0, ordre INTEGER DEFAULT 0)`,
    `CREATE INDEX IF NOT EXISTS boutique_variantes_produit ON boutique_variantes(produit)`,
    `CREATE TABLE IF NOT EXISTS boutique_commandes (
      id INTEGER PRIMARY KEY AUTOINCREMENT, jeton TEXT UNIQUE NOT NULL, etat TEXT NOT NULL, mode TEXT NOT NULL,
      pays TEXT DEFAULT '', sous_total INTEGER, port INTEGER, total INTEGER, nom TEXT DEFAULT '', email TEXT DEFAULT '', adresse TEXT DEFAULT '{}',
      suivi TEXT DEFAULT '', stripe_session TEXT DEFAULT '', stripe_paiement TEXT DEFAULT '', annoncee INTEGER DEFAULT 0,
      cree INTEGER NOT NULL, payee_le TEXT DEFAULT '', envoyee_le TEXT DEFAULT '', stock_rendu INTEGER DEFAULT 0, remboursee_le TEXT DEFAULT '',
      email_confirme TEXT DEFAULT '', email_prise INTEGER DEFAULT 0, email_erreur TEXT DEFAULT '', email_envoi TEXT DEFAULT '',
      pays_client TEXT DEFAULT '', accords TEXT DEFAULT '{}')`,
    `CREATE INDEX IF NOT EXISTS boutique_commandes_etat ON boutique_commandes(etat, cree)`,
    `CREATE INDEX IF NOT EXISTS boutique_commandes_session ON boutique_commandes(stripe_session)`,
    `CREATE TABLE IF NOT EXISTS boutique_articles (
      id TEXT PRIMARY KEY, commande TEXT NOT NULL, produit TEXT NOT NULL, variante TEXT NOT NULL, titre TEXT NOT NULL, nom TEXT DEFAULT '',
      type TEXT NOT NULL, prix INTEGER NOT NULL, qte INTEGER NOT NULL, telechargements INTEGER DEFAULT 0)`,
    `CREATE INDEX IF NOT EXISTS boutique_articles_commande ON boutique_articles(commande)`,
    `CREATE TABLE IF NOT EXISTS boutique_images (id TEXT PRIMARY KEY, taille INTEGER DEFAULT 0, cree INTEGER NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS essais (cle TEXT PRIMARY KEY, n INTEGER, depuis INTEGER)`,
  ].map((sql) => env.DB.prepare(sql)));
  // Rétractations reçues. Table ajoutée après coup : créée aussi quand la boutique existe déjà.
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS boutique_retractations (
    id TEXT PRIMARY KEY, commande TEXT NOT NULL, nom TEXT NOT NULL, email TEXT NOT NULL, articles TEXT DEFAULT '', recue_le TEXT NOT NULL,
    accuse_le TEXT DEFAULT '', accuse_prise INTEGER DEFAULT 0, accuse_erreur TEXT DEFAULT '', traitee_le TEXT DEFAULT '')`).run();
  // Un souci avec les exemples ne doit jamais bloquer la boutique : on réessaie au passage suivant.
  try { basePrete = await amorcer(env, origine); } catch (e) { console.error(e); }
}

// ─── Exemples de départ : un zine en exemplaires limités, un tirage, un preset. Créés une seule fois. ───
// « amorce » = 'fait', écrit dans le même lot que les produits, ou l'heure de l'essai en cours. S'il a été coupé (visiteur parti trop tôt), un autre passage le reprend après une minute.
async function amorcer(env, origine) {
  const fini = await env.DB.prepare("SELECT 1 FROM boutique_reglages WHERE nom = 'amorce' AND valeur = 'fait' UNION ALL SELECT 1 FROM boutique_produits WHERE slug IN ('le-temps-de-souffler-un-peu', 'tirage-eclipse', 'preset-soleil-dur') LIMIT 1").first();
  if (fini) return true;
  const pris = await env.DB.prepare(`INSERT INTO boutique_reglages (nom, valeur) VALUES ('amorce', ?1)
    ON CONFLICT(nom) DO UPDATE SET valeur = excluded.valeur WHERE CAST(valeur AS INTEGER) < ?2`).bind(String(Date.now()), Date.now() - 60000).run();
  if (!pris.meta.changes) return false;
  // Peu de requêtes : l'offre gratuite de Cloudflare en limite le nombre par visite.
  const inserer = (table, colonnes, lignes) => env.DB.prepare(`INSERT INTO ${table} (${colonnes}) VALUES ${lignes.map((l) => `(${l.map(() => '?')})`)}`).bind(...lignes.flat());
  const photos = [];
  try {
    const image = async (nom, l, h) => {
      const id = aleatoire(12);
      let taille = 0;
      for (const t of ['grand', 'mini']) {
        const r = await env.ASSETS.fetch(new Request(`${origine}/assets/boutique/exemples/${nom}-${t}.jpg`));
        if (!r.ok) throw new Error('image exemple absente : ' + nom);
        const b = await r.arrayBuffer();
        taille += b.byteLength;
        await env.GALERIES.put(`boutique/images/${id}/${t}`, b, { httpMetadata: { contentType: 'image/jpeg' } });
      }
      photos.push([id, taille, Date.now()]);
      return { id, l, h };
    };
    const zine = aleatoire(10), tirage = aleatoire(10), preset = aleatoire(10);
    await env.GALERIES.put(`boutique/fichiers/${preset}`, PRESET_TEST, { httpMetadata: { contentType: 'application/octet-stream' } });
    const produits = [
      [zine, 'le-temps-de-souffler-un-peu', 'Le temps de souffler un peu', 'zine',
        "Mon premier zine, photographié à Amsterdam.\n\nEn arrivant à Amsterdam, on est d'abord submergé par le bruit, la foule, l'énergie brute du centre. Et puis soudain, quelque chose se dépose, sans qu'on s'en rende compte.",
        [{ nom: 'Format', valeur: 'A5, 40 pages' }, { nom: 'Année', valeur: '2026' }],
        [await image('zine-1', 1390, 1800), await image('zine-2', 1800, 1393), await image('zine-3', 1800, 1393)], 'enveloppe', '', 0],
      [tirage, 'tirage-eclipse', 'Éclipse', 'tirage',
        "L'éclipse solaire du 12 août 2026, vue de Majorque. Tirage signé au dos.",
        [{ nom: 'Papier', valeur: 'Mat, 230 g' }, { nom: 'Envoi', valeur: 'Roulé dans un tube' }],
        [await image('tirage-1', 1440, 1800)], 'colis', '', 0],
      [preset, 'preset-soleil-dur', 'Soleil dur', 'numerique',
        "Un preset Lightroom pour les photos en plein soleil : ciels profonds, peaux chaudes, grain visible.",
        [{ nom: 'Fonctionne avec', valeur: 'Lightroom et Lightroom Classic' }, { nom: 'Fichier', valeur: '.xmp' }],
        [await image('preset-1', 1800, 1200)], 'enveloppe', 'soleil-dur-TEST.xmp', new TextEncoder().encode(PRESET_TEST).length],
    ];
    const variantes = [
      [zine, '', 2500, 150, 50, 50], [tirage, '24 × 30 cm', 6000, 300, null, 0], [tirage, '40 × 50 cm', 12000, 500, 20, 20], [preset, '', 1500, 0, null, 0],
    ];
    const dans30j = new Date(Date.now() + 30 * 864e5).toISOString();
    const vente = { active: true, debut: '', fin: dans30j, produit: zine, bandeau: true, texte_bandeau: 'Nouveau zine : 50 exemplaires seulement', accueil: true, titre: '', texte: 'Mon premier zine est disponible. *50 exemplaires, pas un de plus.*', bouton: 'Découvrir le zine' };
    await env.DB.batch([
      inserer('boutique_images', 'id, taille, cree', photos),
      inserer('boutique_produits', 'id, slug, titre, type, texte, details, images, envoi, fichier_nom, fichier_taille, ordre, cree_le',
        produits.map((p, i) => [...p.slice(0, 5), JSON.stringify(p[5]), JSON.stringify(p[6]), ...p.slice(7), i, maintenant()])),
      inserer('boutique_variantes', 'id, produit, nom, prix, poids, stock, edition, ordre', variantes.map((v, i) => [aleatoire(10), ...v, i])),
      env.DB.prepare("INSERT OR IGNORE INTO boutique_reglages (nom, valeur) VALUES ('vente', ?)").bind(JSON.stringify(vente)),
      env.DB.prepare("UPDATE boutique_reglages SET valeur = 'fait' WHERE nom = 'amorce'"),
    ]);
    return true;
  } catch (e) {
    // On réessaiera au prochain passage
    await env.DB.prepare("DELETE FROM boutique_reglages WHERE nom = 'amorce' AND valeur <> 'fait'").run();
    throw e;
  }
}

const PRESET_TEST = `<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about="" xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"
   crs:PresetType="Normal" crs:UUID="6B1F0C2E8A5D4E3F9C7A1D2B3E4F5A60" crs:SupportsAmount="True" crs:SupportsColor="True"
   crs:SupportsMonochrome="True" crs:SupportsHighDynamicRange="True" crs:SupportsNormalDynamicRange="True" crs:SupportsSceneReferred="True"
   crs:SupportsOutputReferred="True" crs:ProcessVersion="11.0" crs:Contrast2012="+18" crs:Highlights2012="-30" crs:Shadows2012="+12"
   crs:Vibrance="+10" crs:LuminanceAdjustmentBlue="-18" crs:GrainAmount="28" crs:GrainSize="30" crs:GrainFrequency="50" crs:HasSettings="True">
   <crs:Name><rdf:Alt><rdf:li xml:lang="x-default">TEST boutique (exemple)</rdf:li></rdf:Alt></crs:Name>
   <crs:Group><rdf:Alt><rdf:li xml:lang="x-default">Kilian Aiello</rdf:li></rdf:Alt></crs:Group>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
`;

// ─── Réglages ───
export async function lireReglages(env) {
  const r = structuredClone(REGLAGES_DEPART);
  const { results } = await env.DB.prepare('SELECT nom, valeur FROM boutique_reglages').all();
  for (const l of results) if (l.nom in r) r[l.nom] = ['vente', 'vendeur'].includes(l.nom) ? { ...r[l.nom], ...JSON.parse(l.valeur) } : JSON.parse(l.valeur);
  if (ancienModele(r.conditions)) r.conditions = CONDITIONS;
  r.zones.forEach((z, i) => { z.id ||= 'z' + i; }); // repère stable : les prix fixes des produits y sont attachés
  return r;
}
export const ecrireReglage = (env, nom, valeur) =>
  env.DB.prepare('INSERT INTO boutique_reglages (nom, valeur) VALUES (?1, ?2) ON CONFLICT(nom) DO UPDATE SET valeur = ?2').bind(nom, JSON.stringify(valeur));

export function venteEnCours(r, t = Date.now()) {
  const v = r.vente;
  return !!v.active && (!v.debut || Date.parse(v.debut) <= t) && (!v.fin || Date.parse(v.fin) > t);
}
export const boutiqueOuverte = (r) => r.etat === 'ouverte' || (r.etat === 'ventes' && venteEnCours(r));

// ─── Produits ───
export async function lireProduits(env, { tous = false } = {}) {
  const [p, v] = await env.DB.batch([
    env.DB.prepare(`SELECT * FROM boutique_produits ${tous ? '' : 'WHERE visible = 1'} ORDER BY ordre, cree_le`),
    env.DB.prepare('SELECT * FROM boutique_variantes ORDER BY ordre'),
  ]);
  return p.results.map((x) => ({ ...x, details: JSON.parse(x.details), images: JSON.parse(x.images), port: JSON.parse(x.port || '{}'), variantes: v.results.filter((y) => y.produit === x.id) }))
    // Un produit sans prix, ou un fichier à télécharger sans fichier, n'est jamais en vente
    .filter((x) => tous || (x.variantes.length && (x.type !== 'numerique' || x.fichier_nom)));
}
export const epuise = (p) => p.variantes.every((v) => v.stock === 0);

// ─── Frais de port ───
export const nomPays = (() => {
  let dn;
  return (code) => { try { dn ||= new Intl.DisplayNames(['fr'], { type: 'region' }); return dn.of(code) || code; } catch { return code; } };
})();
export function paysLivres(r) {
  const tous = r.zones.filter((z) => z.active).flatMap((z) => z.pays).map((code) => ({ code, nom: nomPays(code) }));
  return tous.sort((a, b) => (b.code === 'CH') - (a.code === 'CH') || a.nom.localeCompare(b.nom, 'fr'));
}
// Maximum par commande : réglé par produit, tous formats confondus (20 si rien n'est réglé)
export const maxDuProduit = (p) => (p.type === 'numerique' ? 1 : p.max_commande || 20);
export const maxParCommande = (p, v) => Math.min(maxDuProduit(p), v.stock ?? 99);

// lignes : [{ type, envoi, poids, qte, port }] → { prix, zone }
// Au poids (enveloppe, colis) : tout part ensemble, au tarif du colis dès qu'un article en a besoin.
// Prix fixe du produit : le « premier exemplaire » le plus cher est compté une fois, les autres exemplaires au prix « en plus ». Les deux s'ajoutent.
export function calculerPort(r, pays, lignes) {
  const physiques = lignes.filter((l) => l.type !== 'numerique');
  if (!physiques.length) return { prix: 0, zone: null };
  const zone = r.zones.find((z) => z.active && z.pays.includes(pays));
  if (!zone) throw new Erreur(422, 'Je ne livre pas encore dans ce pays. Écrivez-moi, on trouvera peut-être une solution.');
  const fixes = physiques.filter((l) => l.envoi === 'fixe'), auPoids = physiques.filter((l) => l.envoi !== 'fixe');
  let fixe = 0;
  if (fixes.length) {
    const tarifs = fixes.map((l) => ({ ...l.port?.[zone.id], qte: l.qte, titre: l.titre }));
    const sans = tarifs.find((x) => x.premier === undefined);
    if (sans) throw new Erreur(422, `Je ne livre pas ${sans.titre ? `« ${sans.titre} »` : 'cet article'} dans ce pays. Écrivez-moi, on trouvera peut-être une solution.`);
    const cher = tarifs.reduce((a, b) => (b.premier > a.premier ? b : a));
    fixe = cher.premier - cher.suivant + tarifs.reduce((s, x) => s + x.suivant * x.qte, 0);
  }
  if (!auPoids.length) return { prix: fixe, zone };
  const poids = auPoids.reduce((s, l) => s + l.poids * l.qte, 0);
  const palier = (grille) => [...grille].sort((a, b) => a.jusqua - b.jusqua).find((x) => poids <= x.jusqua);
  const p = (auPoids.every((l) => l.envoi === 'enveloppe') && palier(zone.enveloppe)) || palier(zone.colis);
  if (!p) throw new Erreur(422, 'Cette commande est trop lourde pour un envoi normal. Écrivez-moi et je vous fais un prix.');
  return { prix: p.prix + fixe, zone };
}

// ─── Adresse de livraison, saisie dans le panier ───
// Code postal attendu dans les pays les plus courants : une adresse brésilienne ne passe pas avec « Suisse ».
const POSTAL = {
  CH: /^[1-9]\d{3}$/, LI: /^94(8[5-9]|9\d)$/, FR: /^\d{5}$/, DE: /^\d{5}$/, IT: /^\d{5}$/, ES: /^\d{5}$/, FI: /^\d{5}$/, AT: /^\d{4}$/, BE: /^\d{4}$/, LU: /^\d{4}$/, DK: /^\d{4}$/, NO: /^\d{4}$/,
  NL: /^\d{4} ?[A-Z]{2}$/, SE: /^\d{3} ?\d{2}$/, PL: /^\d{2}-?\d{3}$/, PT: /^\d{4}-?\d{3}$/, GB: /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/,
  AU: /^\d{4}$/, BR: /^\d{5}-?\d{3}$/, CA: /^[A-Z]\d[A-Z] ?\d[A-Z]\d$/, JP: /^\d{3}-?\d{4}$/, US: /^\d{5}(-\d{4})?$/,
};
export const PAYS_AVEC_REGION = ['AU', 'BR', 'CA', 'JP', 'MX', 'US'];
export function lireAdresse(a, pays) {
  const t = (x, n = 120) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const refus = (champ, message) => { throw new Erreur(422, message, { champ }); };
  a = a && typeof a === 'object' ? a : {};
  const nom = t(a.nom), line1 = t(a.rue), line2 = t(a.complement), city = t(a.ville, 80), state = PAYS_AVEC_REGION.includes(pays) ? t(a.region, 80) : '';
  const npa = t(a.npa, 16).toUpperCase().replace(/^[A-Z]{1,2}-(?=\d)/, ''); // « CH-1000 »
  if (!nom) refus('nom', 'Il manque votre nom.');
  if (!line1) refus('rue', 'Il manque la rue et le numéro.');
  if (!npa && pays !== 'HK') refus('npa', 'Il manque le code postal.');
  if (POSTAL[pays] && !POSTAL[pays].test(npa)) refus('npa', `Ce code postal ne correspond pas au pays choisi (${nomPays(pays)}). Vérifiez le pays : les frais de livraison en dépendent.`);
  if (!city) refus('ville', 'Il manque la ville.');
  if (PAYS_AVEC_REGION.includes(pays) && !state) refus('region', 'Il manque la région ou l’État.');
  return { nom, adresse: { line1, line2, postal_code: npa, city, state, country: pays } };
}

// ─── Panier : tout est recalculé ici, rien de ce qu'envoie le navigateur n'est cru ───
export async function chiffrer(env, demande, r) {
  const voulus = new Map();
  for (const a of Array.isArray(demande.articles) ? demande.articles.slice(0, 30) : []) {
    const q = Math.floor(Number(a.qte));
    if (q > 0) voulus.set(String(a.variante), Math.min(99, (voulus.get(String(a.variante)) || 0) + q));
  }
  const produits = await lireProduits(env);
  const lignes = [], messages = [], pris = new Map(); // pris : exemplaires déjà comptés, par produit
  for (const [id, demandee] of voulus) {
    const p = produits.find((x) => x.variantes.some((v) => v.id === id));
    const v = p && p.variantes.find((x) => x.id === id);
    if (!v) { messages.push('Un article de votre panier n’est plus en vente.'); continue; }
    if (v.stock === 0) { messages.push(`« ${p.titre} » vient d’être épuisé.`); continue; }
    let qte = p.type === 'numerique' ? 1 : demandee;
    if (v.stock !== null && qte > v.stock) { qte = v.stock; messages.push(`Il ne reste que ${v.stock} exemplaire${v.stock > 1 ? 's' : ''} de « ${p.titre} ».`); }
    const deja = pris.get(p.id) || 0, limite = maxDuProduit(p);
    if (p.type !== 'numerique' && deja + qte > limite) { qte = limite - deja; messages.push(`« ${p.titre} » : ${limite} exemplaire${limite > 1 ? 's' : ''} au maximum par commande.`); }
    if (qte < 1) continue;
    pris.set(p.id, deja + qte);
    lignes.push({ variante: v.id, produit: p.id, slug: p.slug, titre: p.titre, nom: v.nom, type: p.type, envoi: p.envoi, port: p.port, poids: v.poids, prix: v.prix, qte, max: maxParCommande(p, v), image: p.images[0] || null });
  }
  // Le « + » du panier s'arrête au maximum du produit, tous formats confondus
  for (const l of lignes) l.max = Math.min(l.max, l.qte + maxDuProduit(produits.find((x) => x.id === l.produit)) - pris.get(l.produit));
  const sousTotal = lignes.reduce((s, l) => s + l.prix * l.qte, 0);
  const physique = lignes.some((l) => l.type !== 'numerique');
  const pays = String(demande.pays || '').toUpperCase().slice(0, 2);
  // Le pays est demandé aussi pour un fichier : les règles et les taxes en dépendent. Pas encore choisi : le total est affiché « + frais de livraison »
  const sansPays = lignes.length > 0 && !pays;
  let port = { prix: 0, zone: null }, erreurPort = '';
  if (!sansPays && !physique && lignes.length && !paysLivres(r).some((x) => x.code === pays)) erreurPort = 'Je ne vends pas encore dans ce pays. Écrivez-moi, on trouvera peut-être une solution.';
  else if (!sansPays) try { port = calculerPort(r, pays, lignes); } catch (e) { if (!e.status) throw e; erreurPort = e.message; }
  const retractation = PAYS_RETRACTATION.has(pays); // le client a 14 jours pour changer d'avis
  return { lignes, messages, physique, pays, sansPays, retractation, renonciation: retractation && lignes.some((l) => l.type === 'numerique'), sousTotal, port: port.prix, delai: port.zone?.delai || '', erreurPort, total: sousTotal + port.prix };
}

// ─── Stripe ───
export async function cleStripe(env) {
  const l = await env.DB.prepare("SELECT valeur FROM boutique_reglages WHERE nom = 'stripe_cle'").first();
  return l ? JSON.parse(l.valeur) : '';
}
export const modeDe = (cle) => (!cle ? 'demo' : /_live_/.test(cle) ? 'reel' : 'test');

function aplatir(obj, prefixe = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === '') continue;
    const nom = prefixe ? `${prefixe}[${k}]` : k;
    if (typeof v === 'object') aplatir(v, nom, out); else out.append(nom, String(v));
  }
  return out;
}
export async function stripe(env, cle, methode, chemin, donnees, idempotence) {
  const r = await fetch((env.STRIPE_API || 'https://api.stripe.com') + '/v1/' + chemin, {
    method: methode,
    headers: { authorization: 'Bearer ' + cle, 'stripe-version': STRIPE_VERSION, 'content-type': 'application/x-www-form-urlencoded', ...(idempotence ? { 'idempotency-key': idempotence } : {}) },
    body: donnees ? aplatir(donnees) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Erreur(502, 'Stripe : ' + (d.error?.message || 'réponse ' + r.status));
    e.stripe = d.error?.code || ''; e.statutStripe = r.status;
    throw e;
  }
  return d;
}

export async function creerSession(env, cle, origine, c, devis) {
  const s = await stripe(env, cle, 'POST', 'checkout/sessions', {
    mode: 'payment', locale: 'fr', client_reference_id: numero(c), metadata: { commande: numero(c) },
    // Carte (avec Apple Pay et Google Pay) et TWINT, s'ils sont activés dans le compte Stripe : le résultat est toujours immédiat
    allowed_payment_method_types: ['card', 'twint'],
    line_items: [...devis.lignes.map((l) => ({ quantity: l.qte, price_data: { currency: 'chf', unit_amount: l.prix, product_data: { name: l.titre + (l.nom ? ` (${l.nom})` : ''), images: l.image ? [`${origine}/boutique/m/${l.image.id}/mini`] : undefined } } })),
      ...(devis.physique ? [{ quantity: 1, price_data: { currency: 'chf', unit_amount: devis.port, product_data: { name: 'Livraison : ' + nomPays(devis.pays) } } }] : [])],
    // La description figure sur le reçu envoyé par Stripe : le client y retrouve le lien de sa commande
    // L'adresse a été saisie dans le panier : Stripe la reçoit, sans la redemander
    payment_intent_data: { description: `Commande ${numero(c)} : ${origine}/boutique/commande/${c.jeton}`, ...(devis.physique ? { shipping: { name: c.nom, address: JSON.parse(c.adresse) } } : {}) },
    success_url: `${origine}/boutique/commande/${c.jeton}`,
    cancel_url: `${origine}/boutique/panier?annule=${c.jeton}`,
    expires_at: Math.floor(Date.now() / 1000) + DUREE_PAIEMENT,
  }, 'commande-' + c.jeton);
  await env.DB.prepare('UPDATE boutique_commandes SET stripe_session = ? WHERE jeton = ?').bind(s.id, c.jeton).run();
  return s.url;
}

// ─── Commandes ───
// Le stock ne dépasse jamais l'édition limitée, quelle que soit la façon de le remonter
export const plafond = (stock, edition = 'edition') => `CASE WHEN ${edition} > 0 THEN MIN(${edition}, ${stock}) ELSE ${stock} END`;
export async function creerCommande(env, mode, devis, livraison, accords) {
  const jeton = aleatoire(32);
  const ordres = [
    env.DB.prepare('INSERT INTO boutique_commandes (jeton, etat, mode, pays, sous_total, port, total, nom, adresse, cree, pays_client, accords) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(jeton, 'attente', mode, devis.physique ? devis.pays : '', devis.sousTotal, devis.port, devis.total, livraison?.nom || '', JSON.stringify(livraison?.adresse || {}), Math.floor(Date.now() / 1000), devis.pays, JSON.stringify(accords)),
  ];
  for (const l of devis.lignes) {
    ordres.push(env.DB.prepare('INSERT INTO boutique_articles (id, commande, produit, variante, titre, nom, type, prix, qte) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(aleatoire(16), jeton, l.produit, l.variante, l.titre, l.nom, l.type, l.prix, l.qte));
    ordres.push(env.DB.prepare('UPDATE boutique_variantes SET stock = stock - ? WHERE id = ? AND stock IS NOT NULL').bind(l.qte, l.variante));
  }
  try {
    await env.DB.batch(ordres); // tout ou rien : s'il manque un exemplaire, rien n'est enregistré
  } catch (e) {
    if (/CHECK/i.test(String(e.message))) throw new Erreur(409, 'Quelqu’un vient d’acheter le dernier exemplaire. Votre panier a été mis à jour.');
    throw e;
  }
  return commandeParJeton(env, jeton);
}
// Le client de cette commande a-t-il un droit de rétractation ? Perdu pour un fichier demandé tout de suite.
export const peutSeRetracter = (c, articles) => PAYS_RETRACTATION.has(c.pays_client || c.pays) && c.etat !== 'remboursee'
  && !(articles.every((a) => a.type === 'numerique') && JSON.parse(c.accords || '{}').renonciation);
export const commandeParJeton = (env, jeton) => env.DB.prepare('SELECT * FROM boutique_commandes WHERE jeton = ?').bind(String(jeton)).first();
export const articlesDe = async (env, jeton) => (await env.DB.prepare('SELECT * FROM boutique_articles WHERE commande = ? ORDER BY rowid').bind(jeton).all()).results;

// Paiement confirmé. Sans effet si la commande n'est plus en attente (Stripe peut prévenir plusieurs fois).
export async function payer(env, c, infos) {
  const physique = (await articlesDe(env, c.jeton)).some((a) => a.type !== 'numerique');
  await env.DB.prepare("UPDATE boutique_commandes SET etat = ?, payee_le = ?, nom = ?, email = ?, adresse = ?, stripe_paiement = ? WHERE jeton = ? AND etat = 'attente'")
    .bind(physique ? 'a_envoyer' : 'terminee', maintenant(), c.nom || infos.nom || '', infos.email || '', c.nom ? c.adresse : JSON.stringify(infos.adresse || {}), infos.paiement || '', c.jeton).run();
}
// Paiement abandonné : les exemplaires réservés reviennent en vente (une seule fois, même si deux visites arrivent en même temps)
export async function liberer(env, c) {
  await env.DB.batch([
    env.DB.prepare(`UPDATE boutique_variantes SET stock = ${plafond('stock + (SELECT SUM(a.qte) FROM boutique_articles a WHERE a.commande = ?1 AND a.variante = boutique_variantes.id)')}
      WHERE stock IS NOT NULL AND id IN (SELECT variante FROM boutique_articles WHERE commande = ?1) AND EXISTS (SELECT 1 FROM boutique_commandes WHERE jeton = ?1 AND etat = 'attente')`).bind(c.jeton),
    env.DB.prepare("UPDATE boutique_commandes SET etat = 'abandonnee', nom = '', adresse = '{}' WHERE jeton = ? AND etat = 'attente'").bind(c.jeton),
  ]);
}
// Demande à Stripe où en est le paiement. « abandon » : le client est revenu en arrière.
export async function verifierPaiement(env, c, { abandon = false } = {}) {
  if (!c || c.etat !== 'attente') return c;
  const vieille = Math.floor(Date.now() / 1000) - c.cree > ATTENTE_MAX;
  if (c.mode === 'demo' || !c.stripe_session) {
    if (vieille || abandon) await liberer(env, c);
    return commandeParJeton(env, c.jeton);
  }
  const cle = await cleStripe(env);
  try {
    let s = await stripe(env, cle, 'GET', 'checkout/sessions/' + encodeURIComponent(c.stripe_session));
    if (s.status === 'open' && (abandon || vieille)) {
      try { s = await stripe(env, cle, 'POST', `checkout/sessions/${encodeURIComponent(c.stripe_session)}/expire`); }
      catch { s = await stripe(env, cle, 'GET', 'checkout/sessions/' + encodeURIComponent(c.stripe_session)); } // payée entre-temps ?
    }
    if (s.status === 'complete' && s.payment_status !== 'unpaid') {
      const livr = s.collected_information?.shipping_details;
      await payer(env, c, { nom: livr?.name || s.customer_details?.name, email: s.customer_details?.email, adresse: livr?.address, paiement: typeof s.payment_intent === 'string' ? s.payment_intent : '' });
    } else if (s.status === 'expired') await liberer(env, c);
  } catch (e) {
    // Session inconnue avec la clé actuelle (clé de test remplacée) : cette commande ne sera jamais payée
    if (e.statutStripe === 404 && vieille && c.mode !== modeDe(cle)) await liberer(env, c);
    else console.error('Stripe', e.message);
  }
  return commandeParJeton(env, c.jeton);
}
export async function nettoyerAttentes(env) {
  const { results } = await env.DB.prepare("SELECT * FROM boutique_commandes WHERE etat = 'attente' AND cree < ? LIMIT 5").bind(Math.floor(Date.now() / 1000) - ATTENTE_MAX).all();
  for (const c of results) await verifierPaiement(env, c);
}

// Lien de suivi de La Poste (format donné sur post.ch), si le numéro y ressemble : 18 chiffres écrits 99.00.123456.12345678, ou un envoi international (RX123456785CH)
export const lienSuivi = (n) => {
  const t = String(n || '').replace(/[.\s-]/g, '').toUpperCase();
  const code = /^\d{18}$/.test(t) ? t.replace(/^(..)(..)(.{6})/, '$1.$2.$3.') : /^[A-Z]{2}\d{9}[A-Z]{2}$/.test(t) ? t : '';
  return code && 'https://www.post.ch/swisspost-tracking?formattedParcelCodes=' + code;
};

// Freine les robots : n demandes au plus par période (un quart d'heure) et par connexion
async function compter(env, cle, max, duree, message) {
  const t = Math.floor(Date.now() / 1000), debut = t - duree;
  const { n } = await env.DB.prepare(`INSERT INTO essais (cle, n, depuis) VALUES (?1, 1, ?2)
    ON CONFLICT(cle) DO UPDATE SET n = CASE WHEN essais.depuis <= ?3 THEN 1 ELSE essais.n + 1 END, depuis = CASE WHEN essais.depuis <= ?3 THEN ?2 ELSE essais.depuis END RETURNING n`).bind(cle, t, debut).first();
  if (n > max) throw new Erreur(429, message);
}
export const limiter = (env, request, action, max) =>
  compter(env, `boutique-${action}:${reseau(request.headers.get('cf-connecting-ip') || 'local')}`, max, 900, 'Trop de demandes. Réessayez dans un quart d’heure.');
// « Suivre ma commande » : 15 erreurs par jour pour un même email. L'email n'est pas gardé en clair. Rend de quoi effacer l'essai s'il était juste.
export async function limiterEmail(env, email) {
  const empreinte = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.toLowerCase()));
  const cle = 'boutique-email:' + [...new Uint8Array(empreinte)].slice(0, 16).map((o) => o.toString(16).padStart(2, '0')).join('');
  await compter(env, cle, 15, 86400, 'Trop d’essais pour cet email. Réessayez demain, ou écrivez-moi.');
  return () => env.DB.prepare('UPDATE essais SET n = MAX(n - 1, 0) WHERE cle = ?').bind(cle).run();
}
