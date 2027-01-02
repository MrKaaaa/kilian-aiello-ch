// ─────────────────────────────────────────────────────────────
//  Galeries privées pour les clients — serveur (Cloudflare Pages Functions)
//
//  Tout ce qui commence par /g/ passe ici :
//    /g/admin                      → outil admin (caché, protégé par mot de passe)
//    /g/<lien>                     → galerie d'un client
//    /g/api/...                    → données (JSON)
//    /g/m/<galerie>/<fichier>/<v>  → photos et vidéos (jamais publiques, droits vérifiés à chaque fichier)
//
//  Les photos ne sont PAS sur GitHub : elles vivent dans un stockage privé
//  Cloudflare R2 (binding « GALERIES »), les infos dans une base D1 (binding « DB »).
//  Réglage obligatoire : la variable secrète ADMIN_MOT_DE_PASSE.
//  Guide d'installation : GALERIES-CLIENTS.md
// ─────────────────────────────────────────────────────────────
import { prevenirKilian } from '../_boutique/emails.js';

export const VERSION_FRONT = '27';
const RESERVES = new Set(['admin', 'api', 'm', 'assets', 'boutique', 'site', 'github', 'connexion']); // les autres dashboards (functions/g/…)
const DUREE_JETON_MEDIA = 12 * 3600; // un lien d'image copié ne marche que quelques heures
const DUREE_SESSION_CLIENT = 30 * 86400;
export const DUREE_SESSION_ADMIN = 30 * 86400;
const ESSAIS_MAX = 8; // mauvais mots de passe tolérés…
const ESSAIS_FENETRE = 15 * 60; // …par quart d'heure et par adresse IP
const ESSAIS_MAX_TOTAL = 300; // …et toutes adresses confondues, pour une même galerie (ou l'admin)
// Garde-fou : on refuse tout nouvel envoi au-delà de cette taille, pour rester dans les 10 Go gratuits de R2.
// Modifiable avec la variable LIMITE_STOCKAGE_GO (par ex. 9.5).
const LIMITE_STOCKAGE_GO = 9.5;
// Après la livraison, le lien reste ouvert ce nombre de jours, puis la galerie et ses fichiers sont supprimés.
// Durée du lien après la livraison : réglée par galerie (0 = pas de suppression automatique)
const joursValides = (n) => Math.max(0, Math.min(3650, parseInt(n, 10) || 0));
const PROJET_PAGES = 'kilian-aiello-beta.pages.dev';
const ADRESSE_GALERIES = 'https://galerie.kilian-aiello.ch';
const CONTACT = 'contact@kilian-aiello.ch';
const STATUTS = new Set(['', 'oui', 'peut', 'non']);
// Tant que Resend n'est pas relié : Web3Forms (même clé que le formulaire de contact, _data/fixe.yml) pour prévenir Kilian
// quand un client envoie sa sélection. Peut être remplacée par la variable WEB3FORMS_CLE.
const WEB3FORMS_DEFAUT = '5609e00a-398c-4a5c-9bc5-566678e92adf';

class Erreur extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function onRequest(ctx) {
  const { request, env } = ctx;
  const url = new URL(request.url);
  const chemin = url.pathname.replace(/^\/g\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  // Les galeries ne s'ouvrent que par le vrai domaine. Cloudflare garde chaque ancienne version du site à une adresse
  // « xxxx.kilian-aiello-beta.pages.dev » : elle ne doit jamais donner accès aux galeries (ni toucher à la base).
  if (url.hostname === PROJET_PAGES) return Response.redirect(ADRESSE_GALERIES + url.pathname + url.search, 302);
  if (url.hostname.endsWith('.pages.dev')) return new Response('Introuvable', { status: 404 });
  try {
    if (!env.DB || !env.GALERIES || !env.ADMIN_MOT_DE_PASSE) {
      if (chemin[0] === 'api' || chemin[0] === 'm') throw new Erreur(503, 'Les galeries ne sont pas encore configurées (voir GALERIES-CLIENTS.md).');
      return page('Galeries — configuration', '<main class="g-vide"><h1>Pas encore configuré</h1><p>Il manque le stockage, la base ou le mot de passe admin. Suivez le guide <b>GALERIES-CLIENTS.md</b>.</p></main>', '', 503);
    }
    await preparerBase(env);
    if (chemin.length === 0) return new Response('Introuvable', { status: 404 });
    if (chemin[0] === 'admin') return pageAdmin(env);
    if (chemin[0] === 'm') return await media(request, env, chemin.slice(1), url, ctx);
    if (chemin[0] === 'api') {
      if (chemin[1] === 'admin') return await apiAdmin(request, env, chemin.slice(2), url);
      if (chemin[1] === 'c') return await apiClient(request, env, chemin.slice(2), ctx);
      throw new Erreur(404, 'Introuvable');
    }
    return pageClient(env, chemin[0]);
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    return json({ erreur: status === 500 ? 'Erreur du serveur, réessayez.' : e.message, ...(e.data || {}) }, status);
  }
}

// ─── Base de données (créée automatiquement au premier passage) ───
// La table s'appelait « galeries ». Sous son nouveau nom, les anciennes versions du site encore en ligne chez Cloudflare
// ne trouvent plus aucune galerie. Conséquence : ne pas revenir à une version d'avant ce changement (rollback) sans
// remettre l'ancien nom (ALTER TABLE galeries_clients RENAME TO galeries), sinon la liste paraît vide.
async function renommerTable(env) {
  const existe = async (nom) => !!(await env.DB.prepare("SELECT 1 AS oui FROM sqlite_master WHERE type = 'table' AND name = ?").bind(nom).first());
  if (await existe('galeries_clients') || !(await existe('galeries'))) return;
  try {
    await env.DB.prepare('ALTER TABLE galeries RENAME TO galeries_clients').run();
  } catch (e) {
    // Deux visites en même temps : l'autre l'a peut-être déjà fait. Sinon on s'arrête, sans créer de table vide.
    if (!(await existe('galeries_clients'))) throw e;
  }
}
let basePrete = false;
export async function preparerBase(env) {
  if (basePrete) return;
  await renommerTable(env);
  await env.DB.batch([
    `CREATE TABLE IF NOT EXISTS galeries_clients (
      id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, titre TEXT NOT NULL, client TEXT DEFAULT '',
      message TEXT DEFAULT '', date_shooting TEXT DEFAULT '',
      mdp_hash TEXT DEFAULT '', mdp_sel TEXT DEFAULT '', expire_le TEXT DEFAULT '',
      choix_actifs INTEGER DEFAULT 1, commentaires INTEGER DEFAULT 1, objectif INTEGER DEFAULT 0,
      telechargement INTEGER DEFAULT 0, filigrane INTEGER DEFAULT 1, filigrane_texte TEXT DEFAULT '',
      anti_capture INTEGER DEFAULT 1, couverture TEXT DEFAULT '',
      cree_le TEXT, maj_le TEXT, vue_le TEXT DEFAULT '')`,
    `CREATE TABLE IF NOT EXISTS versions (
      id TEXT PRIMARY KEY, galerie TEXT NOT NULL, nom TEXT NOT NULL, ordre INTEGER DEFAULT 0,
      visible INTEGER DEFAULT 1, envoyee_le TEXT DEFAULT '', envoi_nom TEXT DEFAULT '',
      envoi_message TEXT DEFAULT '', cree_le TEXT)`,
    `CREATE INDEX IF NOT EXISTS versions_galerie ON versions(galerie)`,
    `CREATE TABLE IF NOT EXISTS fichiers (
      id TEXT PRIMARY KEY, galerie TEXT NOT NULL, version TEXT NOT NULL, nom TEXT NOT NULL,
      type TEXT NOT NULL, ext TEXT DEFAULT '', mime TEXT DEFAULT '', largeur INTEGER DEFAULT 0, hauteur INTEGER DEFAULT 0,
      duree REAL DEFAULT 0, taille INTEGER DEFAULT 0, taille_apercu INTEGER DEFAULT 0,
      original INTEGER DEFAULT 0, pret INTEGER DEFAULT 0, cree_le TEXT)`,
    `CREATE INDEX IF NOT EXISTS fichiers_galerie ON fichiers(galerie)`,
    `CREATE TABLE IF NOT EXISTS choix (
      fichier TEXT PRIMARY KEY, galerie TEXT NOT NULL, statut TEXT DEFAULT '',
      commentaire TEXT DEFAULT '', maj_le TEXT)`,
    `CREATE INDEX IF NOT EXISTS choix_galerie ON choix(galerie)`,
    `CREATE TABLE IF NOT EXISTS cles (nom TEXT PRIMARY KEY, valeur TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS essais (cle TEXT PRIMARY KEY, n INTEGER, depuis INTEGER)`,
  ].map((sql) => env.DB.prepare(sql)));
  // Ajouts après la première version (ignorés si la colonne existe déjà)
  for (const sql of [
    'ALTER TABLE versions ADD COLUMN terminee INTEGER DEFAULT 0',
    "ALTER TABLE galeries_clients ADD COLUMN livree_le TEXT DEFAULT ''",
    'ALTER TABLE fichiers ADD COLUMN livre INTEGER DEFAULT 0',
    'ALTER TABLE galeries_clients ADD COLUMN purgee INTEGER DEFAULT 0',
    "ALTER TABLE versions ADD COLUMN partie TEXT DEFAULT ''",
    'ALTER TABLE versions ADD COLUMN numero INTEGER DEFAULT 0',
    "ALTER TABLE fichiers ADD COLUMN telecharge_le TEXT DEFAULT ''",
    "ALTER TABLE galeries_clients ADD COLUMN telecharge_premier TEXT DEFAULT ''",
    'ALTER TABLE galeries_clients ADD COLUMN jours_apres_livraison INTEGER DEFAULT 0',
    "ALTER TABLE galeries_clients ADD COLUMN telecharge_dernier TEXT DEFAULT ''",
    'ALTER TABLE fichiers ADD COLUMN taille_lecture INTEGER DEFAULT 0',
  ]) {
    try { await env.DB.prepare(sql).run(); } catch { /* colonne déjà là */ }
  }
  // Anciennes versions (avant les parties) : « Version 3 » garde son numéro, un nom libre (« Ambiance ») devient une partie
  await env.DB.batch([
    env.DB.prepare("UPDATE versions SET numero = CAST(SUBSTR(nom, 9) AS INTEGER) WHERE COALESCE(numero, 0) = 0 AND nom GLOB 'Version [0-9]*' AND COALESCE(partie, '') = ''"),
    env.DB.prepare("UPDATE versions SET partie = nom, numero = 1, nom = nom || ' v1' WHERE COALESCE(numero, 0) = 0"),
  ]);
  basePrete = true;
}

// ─── Petits outils ───
const enc = new TextEncoder();
const maintenant = () => new Date().toISOString();
const sec = () => Math.floor(Date.now() / 1000);
// « Ambiance v2 », ou « Version 2 » quand la galerie n'a pas de parties
const nomVersion = (partie, n) => (partie ? `${partie} v${n}` : `Version ${n}`);

function json(data, status = 200, entetes = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', ...entetes },
  });
}

function aleatoire(n = 10, alphabet = 'abcdefghijkmnpqrstuvwxyz23456789') {
  const octets = crypto.getRandomValues(new Uint8Array(n));
  let s = '';
  for (const o of octets) s += alphabet[o % alphabet.length];
  return s;
}

export function b64url(buf) {
  let s = '';
  for (const o of new Uint8Array(buf)) s += String.fromCharCode(o);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Clé qui signe les sessions et les liens d'images : tirée au hasard une fois pour toutes et gardée dans la base privée.
// Elle ne dépend pas du mot de passe admin. La variable SECRET, si elle existe, la remplace.
async function cleSignature(env) {
  if (env.SECRET) return env.SECRET;
  await env.DB.prepare("INSERT OR IGNORE INTO cles (nom, valeur) VALUES ('signature', ?)").bind(b64url(crypto.getRandomValues(new Uint8Array(32)))).run();
  return (await env.DB.prepare("SELECT valeur FROM cles WHERE nom = 'signature'").first()).valeur;
}

let cleHmac = null;
async function signer(env, texte) {
  if (!cleHmac) {
    const brut = await crypto.subtle.digest('SHA-256', enc.encode('ka-galeries:' + (await cleSignature(env))));
    cleHmac = await crypto.subtle.importKey('raw', brut, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  }
  return b64url(await crypto.subtle.sign('HMAC', cleHmac, enc.encode(texte))).slice(0, 32);
}

export function egal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function jeton(env, sujet, duree) {
  const exp = sec() + duree;
  return exp + '.' + (await signer(env, sujet + ':' + exp));
}

async function jetonValide(env, sujet, valeur) {
  if (!valeur) return false;
  const [exp, sig] = String(valeur).split('.');
  if (!exp || !sig || Number(exp) < sec()) return false;
  return egal(sig, await signer(env, sujet + ':' + exp));
}

// Les liens d'images changent toutes les heures (même lien pendant 1 h → le navigateur garde son cache).
// Changer le mot de passe d'une galerie annule les liens d'images déjà donnés.
const sujetMedia = (galerieId, sel) => 'm:' + galerieId + ':' + (sel || '');
async function jetonMedia(env, g) {
  const exp = (Math.floor(sec() / 3600) + 1) * 3600 + DUREE_JETON_MEDIA;
  return exp + '.' + (await signer(env, sujetMedia(g.id, g.mdp_sel) + ':' + exp));
}

export function cookies(request) {
  const out = {};
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

export const cookie = (nom, valeur, duree) =>
  `${nom}=${valeur}; Path=/g; Max-Age=${duree}; HttpOnly; Secure; SameSite=Lax`;

async function hacherMdp(mdp, sel) {
  const cle = await crypto.subtle.importKey('raw', enc.encode(mdp), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(sel), iterations: 20000, hash: 'SHA-256' }, cle, 256);
  return b64url(bits);
}

async function corps(request) {
  try { return await request.json(); } catch { throw new Erreur(400, 'Requête illisible'); }
}

function texte(v, max = 500) {
  return String(v ?? '').trim().slice(0, max);
}

function slugifier(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
}

// En IPv6, une même connexion dispose d'une plage entière (/64) : on compte par plage
export function reseau(ip) {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [avant, apres] = ip.split('::');
  const g = avant ? avant.split(':') : [];
  if (apres !== undefined) {
    const fin = apres ? apres.split(':').length : 0;
    while (g.length < 8 - fin) g.push('0');
  }
  return g.slice(0, 4).map((x) => x.toLowerCase().replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

// Limite les mots de passe essayés au hasard. L'essai est compté AVANT de vérifier le mot de passe,
// en une seule opération : des essais envoyés tous en même temps sont comptés aussi.
async function verifierEssais(env, request, cible) {
  const cleIp = cible + ':' + reseau(request.headers.get('cf-connecting-ip') || 'local');
  const cleTotal = cible + ':total';
  const debut = sec() - ESSAIS_FENETRE;
  const refus = () => { throw new Erreur(429, 'Trop d’essais. Réessayez dans un quart d’heure.'); };
  const bloque = await env.DB.prepare('SELECT 1 AS oui FROM essais WHERE depuis > ? AND ((cle = ? AND n >= ?) OR (cle = ? AND n >= ?))')
    .bind(debut, cleIp, ESSAIS_MAX, cleTotal, ESSAIS_MAX_TOTAL).first();
  if (bloque) refus();
  const compter = async (cle) => (await env.DB.prepare(`INSERT INTO essais (cle, n, depuis) VALUES (?1, 1, ?2)
    ON CONFLICT(cle) DO UPDATE SET n = CASE WHEN essais.depuis <= ?3 THEN 1 ELSE essais.n + 1 END,
      depuis = CASE WHEN essais.depuis <= ?3 THEN ?2 ELSE essais.depuis END
    RETURNING n`).bind(cle, sec(), debut).first()).n;
  const n = await compter(cleIp);
  if (n > ESSAIS_MAX) refus();
  if ((await compter(cleTotal)) > ESSAIS_MAX_TOTAL) refus();
  if (n === 1) await env.DB.prepare('DELETE FROM essais WHERE depuis < ?').bind(sec() - 86400).run();
  return {
    async reussite() {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM essais WHERE cle = ?').bind(cleIp),
        env.DB.prepare('UPDATE essais SET n = MAX(n - 1, 0) WHERE cle = ?').bind(cleTotal),
      ]);
    },
  };
}

// Un navigateur n'exécute que les scripts du site, et ceux que le serveur a marqués lui-même avec ce numéro à usage unique
export const numeroUnique = () => b64url(crypto.getRandomValues(new Uint8Array(16)));
export const regleScripts = (n = '') => ["default-src 'self'", `script-src 'self'${n ? ` 'nonce-${n}'` : ''}`, "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://i.ytimg.com", "media-src 'self' blob:", "connect-src 'self' blob: https://api.web3forms.com",
  "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"].join('; ');

// ─── Pages HTML (coquilles légères, tout le reste est chargé en JS) ───
function page(titre, contenu, script, status = 200, attrs = '') {
  const n = numeroUnique();
  const html = `<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow, noarchive, noimageindex">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#141312" media="(prefers-color-scheme: dark)">
<title>${titre}</title>
<meta property="og:title" content="Vos photos · Kilian Aiello">
<meta property="og:description" content="Galerie privée">
<meta property="og:image" content="/assets/logo/partage.jpg">
<link rel="icon" href="/assets/galerie/icone-32.png" type="image/png" sizes="32x32">
<link rel="icon" href="/assets/galerie/icone-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/assets/galerie/icone-telephone.png">
<link rel="preload" href="/assets/fonts/inter-tight-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/galerie/galerie.css?v=${VERSION_FRONT}">
</head><body ${attrs}>${contenu}${script.replace('<script>', `<script nonce="${n}">`)}</body></html>`;
  return new Response(html, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
      'x-frame-options': 'DENY',
      'content-security-policy': regleScripts(n),
      'referrer-policy': 'no-referrer',
    },
  });
}

function pageClient(env, slug) {
  const conf = { slug, web3forms: env.WEB3FORMS_CLE || WEB3FORMS_DEFAUT };
  return page('Galerie privée · Kilian Aiello', `<div id="app" class="g-chargement"></div><footer class="g-legal"><a href="${ADRESSE_GALERIES}/mentions-legales/" target="_blank" rel="noopener">Mentions légales et confidentialité</a></footer>`,
    `<script>window.GALERIE=${JSON.stringify(conf).replace(/</g, '\\u003c')}</script><script src="/assets/galerie/client.js?v=${VERSION_FRONT}" defer></script>`,
    200, 'class="g-client"');
}

function pageAdmin() {
  return page('Galeries · Admin', '<div id="app" class="g-chargement"></div>',
    `<script src="/assets/galerie/admin.js?v=${VERSION_FRONT}" defer></script>`, 200, 'class="g-admin"');
}

// ─── Lecture des galeries ───
async function galerieParSlug(env, slug) {
  return env.DB.prepare('SELECT * FROM galeries_clients WHERE slug = ?').bind(String(slug).toLowerCase()).first();
}

async function galerieParId(env, id) {
  const g = await env.DB.prepare('SELECT * FROM galeries_clients WHERE id = ?').bind(id).first();
  if (!g) throw new Erreur(404, 'Galerie introuvable');
  return g;
}

const expiree = (g) => g.expire_le && g.expire_le < maintenant().slice(0, 10);

function fichierPublic(f) {
  return {
    id: f.id, version: f.version, nom: f.nom, type: f.type, largeur: f.largeur, hauteur: f.hauteur,
    duree: f.duree, original: f.original, taille: f.taille, v: f.taille_apercu || 0,
  };
}

// ─── API client (pas de compte : le lien + éventuellement un mot de passe) ───
async function accesClient(request, env, g) {
  if (!g) throw new Erreur(404, 'Cette galerie n’existe pas ou plus.');
  if (expiree(g)) {
    const e = new Erreur(410, 'Cette galerie a expiré.');
    e.data = { expire_le: g.expire_le, contact: CONTACT };
    throw e;
  }
  if (!g.mdp_hash) return true;
  if (await estAdmin(request, env)) return true;
  return jetonValide(env, 'g:' + g.id + ':' + g.mdp_sel, cookies(request)['ka_g_' + g.id]);
}

async function apiClient(request, env, chemin, ctx) {
  const [slug, action] = chemin;
  const g = await galerieParSlug(env, slug || '');
  const methode = request.method;

  if (action === 'entrer' && methode === 'POST') {
    if (!g || expiree(g)) throw new Erreur(404, 'Cette galerie n’existe pas ou plus.');
    const { mot_de_passe } = await corps(request);
    const essais = await verifierEssais(env, request, 'g:' + g.id);
    if (!g.mdp_hash || !egal(await hacherMdp(String(mot_de_passe || ''), g.mdp_sel), g.mdp_hash)) {
      throw new Erreur(403, 'Mot de passe incorrect.');
    }
    await essais.reussite();
    const valeur = await jeton(env, 'g:' + g.id + ':' + g.mdp_sel, DUREE_SESSION_CLIENT);
    return json({ ok: true }, 200, { 'set-cookie': cookie('ka_g_' + g.id, valeur, DUREE_SESSION_CLIENT) });
  }

  if (g && expiree(g) && !g.purgee) ctx.waitUntil(purgerExpirees(env).catch(() => {}));
  const ok = await accesClient(request, env, g);
  if (!ok) return json({ mot_de_passe: true }, 401); // pas même le titre avant le mot de passe

  if (!action && methode === 'GET' && g.livree_le) {
    // Projet livré : uniquement les fichiers que Kilian a livrés, téléchargeables en pleine qualité
    const fichiers = await env.DB.prepare('SELECT * FROM fichiers WHERE galerie = ? AND pret = 1 AND livre = 1').bind(g.id).all();
    if (!(await estAdmin(request, env))) await env.DB.prepare('UPDATE galeries_clients SET vue_le = ? WHERE id = ?').bind(maintenant(), g.id).run();
    return json({
      galerie: {
        id: g.id, slug: g.slug, titre: g.titre, client: g.client, message: g.message, date_shooting: g.date_shooting,
        couverture: g.couverture, livree_le: g.livree_le, expire_le: g.expire_le,
      },
      versions: (await env.DB.prepare('SELECT id, nom, ordre, partie FROM versions WHERE galerie = ? AND id IN (SELECT version FROM fichiers WHERE galerie = ? AND livre = 1 AND pret = 1) ORDER BY ordre').bind(g.id, g.id).all()).results,
      fichiers: fichiers.results.map(fichierPublic), choix: [], jeton: await jetonMedia(env, g),
    });
  }

  if (!action && methode === 'GET') {
    const [versions, fichiers, choix] = await Promise.all([
      env.DB.prepare('SELECT id, nom, ordre, envoyee_le, terminee, partie FROM versions WHERE galerie = ? AND visible = 1 ORDER BY ordre').bind(g.id).all(),
      env.DB.prepare('SELECT f.* FROM fichiers f JOIN versions v ON v.id = f.version WHERE f.galerie = ? AND f.pret = 1 AND v.visible = 1').bind(g.id).all(),
      env.DB.prepare('SELECT c.fichier, c.statut, c.commentaire FROM choix c JOIN fichiers f ON f.id = c.fichier JOIN versions v ON v.id = f.version WHERE c.galerie = ? AND v.visible = 1').bind(g.id).all(),
    ]);
    if (!(await estAdmin(request, env))) {
      await env.DB.prepare('UPDATE galeries_clients SET vue_le = ? WHERE id = ?').bind(maintenant(), g.id).run();
    }
    return json({
      galerie: {
        id: g.id, slug: g.slug, titre: g.titre, client: g.client, message: g.message, date_shooting: g.date_shooting,
        choix_actifs: g.choix_actifs, commentaires: g.commentaires, objectif: g.objectif,
        telechargement: 0, filigrane: g.filigrane, filigrane_texte: g.filigrane_texte,
        anti_capture: g.anti_capture, couverture: g.couverture, expire_le: g.expire_le,
      },
      versions: versions.results,
      fichiers: fichiers.results.map(fichierPublic),
      choix: choix.results,
      jeton: await jetonMedia(env, g),
    });
  }

  if (action === 'choix' && methode === 'PUT') {
    if (!g.choix_actifs || g.livree_le) throw new Erreur(403, 'La sélection est fermée.');
    const b = await corps(request);
    const f = await env.DB.prepare('SELECT f.id, f.version FROM fichiers f JOIN versions v ON v.id = f.version WHERE f.id = ? AND f.galerie = ? AND v.visible = 1').bind(String(b.fichier || ''), g.id).first();
    if (!f) throw new Erreur(404, 'Photo introuvable');
    if (!(await versionModifiable(env, g.id, f.version))) throw new Erreur(403, 'Cette version est terminée : vous ne pouvez plus y changer vos choix.');
    const actuel = await env.DB.prepare('SELECT statut, commentaire FROM choix WHERE fichier = ?').bind(f.id).first();
    const statut = b.statut !== undefined ? String(b.statut) : (actuel?.statut || '');
    if (!STATUTS.has(statut)) throw new Erreur(400, 'Choix inconnu');
    const commentaire = b.commentaire !== undefined && g.commentaires ? texte(b.commentaire, 2000) : (actuel?.commentaire || '');
    await env.DB.prepare('INSERT OR REPLACE INTO choix (fichier, galerie, statut, commentaire, maj_le) VALUES (?, ?, ?, ?, ?)')
      .bind(f.id, g.id, statut, commentaire, maintenant()).run();
    return json({ ok: true, statut, commentaire });
  }

  if (action === 'envoyer' && methode === 'POST') {
    const b = await corps(request);
    const v = await env.DB.prepare('SELECT id FROM versions WHERE id = ? AND galerie = ? AND visible = 1').bind(String(b.version || ''), g.id).first();
    if (!v) throw new Erreur(404, 'Version introuvable');
    if (!(await versionModifiable(env, g.id, v.id))) throw new Erreur(403, 'Cette version est terminée.');
    const le = maintenant();
    await env.DB.prepare('UPDATE versions SET envoyee_le = ?, envoi_nom = ?, envoi_message = ? WHERE id = ?')
      .bind(le, texte(b.nom, 120), texte(b.message, 3000), v.id).run();
    return json({ ok: true, envoyee_le: le, prevenu: await prevenir(env, g, v.id, b) });
  }

  throw new Erreur(404, 'Introuvable');
}

// Email à Kilian par Resend, s'il est relié (dashboard de la boutique). Sinon, c'est le navigateur du client qui l'envoie par Web3Forms.
async function prevenir(env, g, vid, b) {
  try {
    const { results } = await env.DB.prepare(`SELECT COALESCE(c.statut, '') AS statut, COUNT(*) AS n FROM fichiers f LEFT JOIN choix c ON c.fichier = f.id WHERE f.version = ? GROUP BY 1`).bind(vid).all();
    const n = (s) => results.find((x) => x.statut === s)?.n || 0, v = await env.DB.prepare('SELECT nom FROM versions WHERE id = ?').bind(vid).first();
    const nom = texte(b.nom, 120), message = texte(b.message, 3000);
    return await prevenirKilian(env, `Sélection reçue : ${g.titre}`, [`Galerie : ${g.titre}${g.client ? ` (${g.client})` : ''}`, `Version : ${v.nom}`,
      `Validées : ${n('oui')} · Peut-être : ${n('peut')} · Refusées : ${n('non')} · Sans avis : ${n('')}`, nom ? `Envoyée par : ${nom}` : '', message ? `\nMessage :\n${message}` : '',
      `\nVoir le détail et copier les noms de fichiers : ${ADRESSE_GALERIES}/g/admin#${g.id}`].filter(Boolean).join('\n'), { de: 'Galeries kilian-aiello.ch' });
  } catch (e) {
    if (/no such table/i.test(String(e.message))) return false; // la boutique n'a jamais été ouverte : pas de réglages d'email
    console.error('Emails', e.message);
    return !!e.status; // Resend relié mais en panne : la sélection reste visible dans le dashboard
  }
}

// Une version « terminée » (case cochée par Kilian) reste visible mais n'accepte plus de choix
async function versionModifiable(env, gid, vid) {
  const v = await env.DB.prepare('SELECT terminee FROM versions WHERE id = ? AND galerie = ? AND visible = 1').bind(vid, gid).first();
  return !!v && !v.terminee;
}

// ─── Photos et vidéos ───
async function media(request, env, chemin, url, ctx) {
  const [gid, fid, variante] = chemin;
  if (!gid || !fid || !['mini', 'apercu', 'video', 'original'].includes(variante)) throw new Erreur(404, 'Introuvable');
  const admin = await estAdmin(request, env);
  const f = await env.DB.prepare(`SELECT f.*, g.livree_le, g.expire_le, g.mdp_sel, v.visible AS version_visible
    FROM fichiers f JOIN galeries_clients g ON g.id = f.galerie JOIN versions v ON v.id = f.version WHERE f.id = ? AND f.galerie = ?`).bind(fid, gid).first();
  if (!admin) {
    if (!f || !(await jetonValide(env, sujetMedia(gid, f.mdp_sel), url.searchParams.get('t')))) throw new Erreur(403, 'Lien expiré, rechargez la page.');
    // Mêmes règles que la page du client : galerie ouverte, version visible, et après la livraison seulement les fichiers livrés
    if (expiree(f) || !(f.livree_le ? f.livre : f.version_visible)) throw new Erreur(403, 'Ce fichier n’est pas disponible.');
  }
  if (!f) throw new Erreur(404, 'Introuvable');

  let cle = `g/${gid}/${fid}/${variante}`;
  let nomTelechargement = null;
  if (variante === 'video' || variante === 'original') {
    if (!f.original) throw new Erreur(404, 'Introuvable');
    if (variante === 'original' && !admin && !f.livree_le) throw new Erreur(403, 'Ce fichier n’est pas encore livré.');
    if (variante === 'video' && f.type !== 'video') throw new Erreur(404, 'Introuvable');
    cle = `g/${gid}/${fid}/original`;
    if (variante === 'video' && !f.livree_le && (!admin || url.searchParams.has('t'))) {
      // Avant la livraison, le client regarde la version légère si Kilian en a mis une (l'original reste alors fermé).
      // Sans version légère, l'original se lit dans la page, mais ne s'ouvre pas seul et ne se télécharge pas par son adresse.
      if (f.taille_lecture) cle = `g/${gid}/${fid}/lecture`;
      else if (['document', 'iframe'].includes(request.headers.get('sec-fetch-dest'))) throw new Erreur(403, 'Ce fichier n’est pas encore livré.');
    }
    if (variante === 'original' && url.searchParams.has('dl')) nomTelechargement = f.nom;
    if (variante === 'original' && !admin) {
      // Pour l'admin : le client a bien téléchargé (quand, et quels fichiers)
      const le = maintenant();
      ctx.waitUntil(env.DB.batch([
        env.DB.prepare("UPDATE fichiers SET telecharge_le = ? WHERE id = ? AND COALESCE(telecharge_le, '') = ''").bind(le, fid),
        env.DB.prepare("UPDATE galeries_clients SET telecharge_dernier = ?, telecharge_premier = CASE WHEN COALESCE(telecharge_premier, '') = '' THEN ? ELSE telecharge_premier END WHERE id = ?").bind(le, le, gid),
      ]).catch(() => {}));
    }
  }

  const obj = await env.GALERIES.get(cle, { range: request.headers, onlyIf: request.headers });
  if (!obj) throw new Erreur(404, 'Introuvable');
  const h = new Headers();
  obj.writeHttpMetadata(h);
  h.set('etag', obj.httpEtag);
  h.set('accept-ranges', 'bytes');
  h.set('cache-control', admin ? 'private, no-store' : variante === 'video' ? 'private, no-cache' : 'private, max-age=86400');
  h.set('x-robots-tag', 'noindex, noimageindex');
  h.set('cross-origin-resource-policy', 'same-origin');
  if (nomTelechargement) {
    h.set('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(nomTelechargement)}`);
  }
  if (!('body' in obj) || !obj.body) return new Response(null, { status: 304, headers: h });
  if (obj.range && request.headers.has('range')) {
    const debut = obj.range.offset ?? 0;
    const longueur = obj.range.length ?? obj.size - debut;
    h.set('content-range', `bytes ${debut}-${debut + longueur - 1}/${obj.size}`);
    h.set('content-length', String(longueur));
    return new Response(obj.body, { status: 206, headers: h });
  }
  h.set('content-length', String(obj.size));
  return new Response(obj.body, { headers: h });
}

// ─── Admin ───
// Le mot de passe fait partie de la session : le changer déconnecte tous les appareils
// « serie » change quand Kilian déconnecte tous ses appareils : les sessions d'avant ne valent plus rien
const sujetAdmin = async (env) => 'admin:' + env.ADMIN_MOT_DE_PASSE + (await lireCle(env, 'serie'));
// Session ouverte avec GitHub : liée à l'app GitHub en place (functions/_dashboard/github.js)
export const sujetGithub = async (env, app) => 'admin-github:' + app.client_id + (await lireCle(env, 'serie'));

// Petites valeurs privées (table « cles »)
export const lireCle = async (env, nom) => (await env.DB.prepare('SELECT valeur FROM cles WHERE nom = ?').bind(nom).first())?.valeur || '';
export const ecrireCle = (env, nom, valeur) => env.DB.prepare('INSERT INTO cles (nom, valeur) VALUES (?1, ?2) ON CONFLICT(nom) DO UPDATE SET valeur = ?2').bind(nom, valeur).run();
export const effacerCles = (env, noms) => env.DB.batch(noms.map((n) => env.DB.prepare('DELETE FROM cles WHERE nom = ?').bind(n)));

// Le mot de passe est refusé dès que la connexion GitHub a marché une fois, sauf si Kilian choisit de garder les deux.
// En secours (compte GitHub perdu, app supprimée) : ajouter la variable MOT_DE_PASSE_SECOURS = 1 dans Cloudflare.
export async function motDePasseAccepte(env) {
  if (env.MOT_DE_PASSE_SECOURS) return true;
  const { results } = await env.DB.prepare("SELECT nom FROM cles WHERE nom IN ('github_ok', 'mdp_aussi')").all();
  const noms = results.map((x) => x.nom);
  return !noms.includes('github_ok') || noms.includes('mdp_aussi');
}
// Après la connexion, on ne revient que vers un dashboard
export const retourSur = (v) => (/^\/g\/(admin|boutique|site)(#[\w/.-]*)?$/.test(v || '') ? v : '/g/site');

export async function estAdmin(request, env) {
  const v = cookies(request).ka_admin;
  if (!v || (await lireCle(env, sessionFinie(v)))) return false;
  if (await jetonValide(env, await sujetAdmin(env), v)) return motDePasseAccepte(env);
  const app = await lireCle(env, 'github');
  return !!app && jetonValide(env, await sujetGithub(env, JSON.parse(app)), v);
}
// Se déconnecter annule la session sur le serveur aussi : une copie du cookie ne sert plus à rien
const sessionFinie = (v) => 'fin:' + (String(v).split('.')[1] || '');
async function finirSession(env, v) {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM cles WHERE nom LIKE 'fin:%' AND CAST(valeur AS INTEGER) < ?").bind(sec()),
    env.DB.prepare('INSERT OR REPLACE INTO cles (nom, valeur) VALUES (?, ?)').bind(sessionFinie(v), String(parseInt(v, 10))),
  ]);
}

async function apiAdmin(request, env, chemin, url) {
  const m = request.method;
  const [a, b, c, d] = chemin;

  if (a === 'connexion' && m === 'POST') {
    if (!(await motDePasseAccepte(env))) throw new Erreur(403, 'Le mot de passe est désactivé : connecte-toi avec GitHub.');
    const { mot_de_passe } = await corps(request);
    const essais = await verifierEssais(env, request, 'admin');
    const attendu = await crypto.subtle.digest('SHA-256', enc.encode(String(env.ADMIN_MOT_DE_PASSE)));
    const donne = await crypto.subtle.digest('SHA-256', enc.encode(String(mot_de_passe || '')));
    if (!egal(b64url(attendu), b64url(donne))) {
      throw new Erreur(403, 'Mot de passe incorrect.');
    }
    await essais.reussite();
    return json({ ok: true }, 200, { 'set-cookie': cookie('ka_admin', await jeton(env, await sujetAdmin(env), DUREE_SESSION_ADMIN), DUREE_SESSION_ADMIN) });
  }
  if (a === 'deconnexion' && m === 'POST') {
    if (await estAdmin(request, env)) {
      if (b === 'partout') await ecrireCle(env, 'serie', ':' + aleatoire(16));
      else await finirSession(env, cookies(request).ka_admin);
    }
    return json({ ok: true }, 200, { 'set-cookie': cookie('ka_admin', '', 0) });
  }
  if (!(await estAdmin(request, env))) throw new Erreur(401, 'Connexion nécessaire');
  if (a === 'session') return json({ ok: true });
  if (a === 'stockage' && m === 'GET') {
    return json({ occupe: await stockageOccupe(env), limite: limiteStockage(env) });
  }

  // Liste des galeries
  if (a === 'galeries' && !b && m === 'GET') {
    try { await purgerExpirees(env); } catch (e) { console.error('purge', e); }
    const r = await env.DB.prepare(`SELECT g.*,
      (SELECT COUNT(*) FROM fichiers f WHERE f.galerie = g.id AND f.pret = 1 AND f.type = 'photo') AS nb_photos,
      (SELECT COUNT(*) FROM fichiers f WHERE f.galerie = g.id AND f.pret = 1 AND f.type = 'video') AS nb_videos,
      (SELECT COALESCE(SUM(f.taille * f.original + f.taille_apercu + COALESCE(f.taille_lecture, 0)), 0) FROM fichiers f WHERE f.galerie = g.id) AS octets,
      (SELECT COUNT(*) FROM choix c WHERE c.galerie = g.id AND c.statut = 'oui') AS nb_oui,
      (SELECT COUNT(*) FROM choix c WHERE c.galerie = g.id AND c.statut <> '') AS nb_choix,
      (SELECT MAX(v.envoyee_le) FROM versions v WHERE v.galerie = g.id) AS envoyee_le,
      (SELECT COUNT(*) FROM fichiers f WHERE f.galerie = g.id AND f.livre = 1 AND f.pret = 1) AS nb_livres,
      (SELECT COUNT(*) FROM fichiers f WHERE f.galerie = g.id AND f.livre = 1 AND f.pret = 1 AND COALESCE(f.telecharge_le, '') <> '') AS nb_telecharges,
      (SELECT f.id FROM fichiers f WHERE f.galerie = g.id AND f.pret = 1 ORDER BY f.nom LIMIT 1) AS premier
      FROM galeries_clients g ORDER BY g.cree_le DESC`).all();
    const galeries = await Promise.all(r.results.map(async (g) => ({
      ...sansSecret(g), jeton: await jetonMedia(env, g),
    })));
    return json({ galeries });
  }

  // Nouvelle galerie
  if (a === 'galeries' && !b && m === 'POST') {
    const x = await corps(request);
    const titre = texte(x.titre, 120) || 'Nouvelle galerie';
    const id = aleatoire(12);
    const slug = await slugLibre(env, (slugifier(x.slug || titre) || 'galerie') + '-' + aleatoire(6));
    const le = maintenant();
    await env.DB.batch([
      env.DB.prepare('INSERT INTO galeries_clients (id, slug, titre, client, jours_apres_livraison, filigrane, cree_le, maj_le) VALUES (?, ?, ?, ?, ?, 0, ?, ?)').bind(id, slug, titre, texte(x.client, 120), joursValides(x.jours_apres_livraison), le, le),
      env.DB.prepare('INSERT INTO versions (id, galerie, nom, ordre, numero, cree_le) VALUES (?, ?, ?, 1, 1, ?)').bind(aleatoire(12), id, 'Version 1', le),
    ]);
    return json({ id, slug });
  }

  // Une galerie
  if (a === 'galeries' && b) {
    const g = await galerieParId(env, b);
    if (!c && m === 'GET') {
      const [versions, fichiers, choix] = await Promise.all([
        env.DB.prepare('SELECT * FROM versions WHERE galerie = ? ORDER BY ordre').bind(g.id).all(),
        env.DB.prepare('SELECT * FROM fichiers WHERE galerie = ?').bind(g.id).all(),
        env.DB.prepare('SELECT * FROM choix WHERE galerie = ?').bind(g.id).all(),
      ]);
      return json({
        galerie: sansSecret(g), versions: versions.results, fichiers: fichiers.results,
        choix: choix.results, jeton: await jetonMedia(env, g),
      });
    }
    if (!c && m === 'PATCH') {
      const x = await corps(request);
      const champs = {};
      for (const k of ['titre', 'client', 'filigrane_texte', 'date_shooting']) if (x[k] !== undefined) champs[k] = texte(x[k], 160);
      if (x.titre !== undefined && !champs.titre) champs.titre = 'Sans titre';
      if (x.message !== undefined) champs.message = texte(x.message, 3000);
      for (const k of ['choix_actifs', 'commentaires', 'telechargement', 'filigrane', 'anti_capture']) if (x[k] !== undefined) champs[k] = x[k] ? 1 : 0;
      if (x.jours_apres_livraison !== undefined) champs.jours_apres_livraison = joursValides(x.jours_apres_livraison);
      if (x.objectif !== undefined) champs.objectif = Math.max(0, Math.min(100000, parseInt(x.objectif, 10) || 0));
      if (x.expire_le !== undefined) champs.expire_le = /^\d{4}-\d{2}-\d{2}$/.test(x.expire_le) ? x.expire_le : '';
      if (x.couverture !== undefined) champs.couverture = texte(x.couverture, 40);
      if (x.slug !== undefined) {
        const s = slugifier(x.slug);
        if (s.length < 3) throw new Erreur(400, 'Le lien doit faire au moins 3 caractères (lettres, chiffres, tirets).');
        if (RESERVES.has(s)) throw new Erreur(400, 'Ce mot est réservé, choisissez-en un autre.');
        if (s !== g.slug) {
          if (await galerieParSlug(env, s)) throw new Erreur(409, 'Ce lien est déjà pris par une autre galerie.');
          champs.slug = s;
        }
      }
      if (x.mot_de_passe !== undefined) {
        const mdp = String(x.mot_de_passe || '');
        if (mdp) {
          champs.mdp_sel = aleatoire(16);
          champs.mdp_hash = await hacherMdp(mdp, champs.mdp_sel);
        } else {
          champs.mdp_sel = '';
          champs.mdp_hash = '';
        }
      }
      champs.maj_le = maintenant();
      const cles = Object.keys(champs);
      await env.DB.prepare(`UPDATE galeries_clients SET ${cles.map((k) => k + ' = ?').join(', ')} WHERE id = ?`)
        .bind(...cles.map((k) => champs[k]), g.id).run();
      return json({ galerie: sansSecret(await galerieParId(env, g.id)) });
    }
    if (!c && m === 'DELETE') {
      await viderStockage(env, `g/${g.id}/`);
      await env.DB.batch([
        env.DB.prepare('DELETE FROM choix WHERE galerie = ?').bind(g.id),
        env.DB.prepare('DELETE FROM fichiers WHERE galerie = ?').bind(g.id),
        env.DB.prepare('DELETE FROM versions WHERE galerie = ?').bind(g.id),
        env.DB.prepare('DELETE FROM galeries_clients WHERE id = ?').bind(g.id),
      ]);
      return json({ ok: true });
    }
    if (c === 'livrer' && m === 'POST') {
      const x = await corps(request);
      const ids = [...new Set((x.fichiers || []).map(String))];
      if (!ids.length) throw new Erreur(400, 'Choisissez au moins un fichier à livrer.');
      const reqs = [env.DB.prepare('UPDATE fichiers SET livre = 0 WHERE galerie = ?').bind(g.id)];
      for (let i = 0; i < ids.length; i += 90) {
        const lot = ids.slice(i, i + 90);
        reqs.push(env.DB.prepare(`UPDATE fichiers SET livre = 1 WHERE galerie = ? AND id IN (${lot.map(() => '?').join(',')})`).bind(g.id, ...lot));
      }
      reqs.push(env.DB.prepare('UPDATE versions SET terminee = 1 WHERE galerie = ?').bind(g.id));
      const jours = joursValides(g.jours_apres_livraison);
      const fin = jours ? new Date(Date.now() + jours * 86400000).toISOString().slice(0, 10) : g.expire_le || '';
      reqs.push(env.DB.prepare('UPDATE galeries_clients SET livree_le = ?, maj_le = ?, expire_le = ? WHERE id = ?').bind(maintenant(), maintenant(), fin, g.id));
      await env.DB.batch(reqs);
      return json({ ok: true });
    }
    if (c === 'rouvrir' && m === 'POST') {
      // la date de fin posée par la livraison tombe ; une date choisie à la main (sans durée auto) reste
      await env.DB.prepare(`UPDATE galeries_clients SET livree_le = '', ${joursValides(g.jours_apres_livraison) ? "expire_le = ''," : ''} maj_le = ? WHERE id = ?`).bind(maintenant(), g.id).run();
      return json({ ok: true });
    }
    if (c === 'versions' && m === 'POST') {
      // type « version » : suite d'une partie (la version d'avant de cette partie passe en terminée)
      // type « partie » : nouvelle partie qui démarre en v1, le reste ne bouge pas
      const x = await corps(request);
      const partie = texte(x.partie, 60);
      if (x.type === 'partie' && !partie) throw new Erreur(400, 'Donnez un nom à l’album.');
      const max = await env.DB.prepare('SELECT COALESCE(MAX(ordre), 0) AS n FROM versions WHERE galerie = ?').bind(g.id).first();
      const dans = await env.DB.prepare('SELECT COALESCE(MAX(numero), 0) AS n, COUNT(*) AS nb FROM versions WHERE galerie = ? AND partie = ?').bind(g.id, partie).first();
      if (x.type === 'partie' && dans.nb) throw new Erreur(400, `L’album « ${partie} » existe déjà : ajoutez-lui plutôt une version.`);
      const numero = Math.max(dans.n, dans.nb) + 1;
      const id = aleatoire(12);
      const reqs = [env.DB.prepare('INSERT INTO versions (id, galerie, nom, ordre, partie, numero, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(id, g.id, nomVersion(partie, numero), max.n + 1, partie, numero, maintenant())];
      if (x.type !== 'partie') reqs.unshift(env.DB.prepare('UPDATE versions SET terminee = 1 WHERE galerie = ? AND partie = ?').bind(g.id, partie));
      await env.DB.batch(reqs);
      return json({ id });
    }
    if (c === 'fichiers' && m === 'POST') {
      const x = await corps(request);
      const v = await env.DB.prepare('SELECT id FROM versions WHERE id = ? AND galerie = ?').bind(String(x.version || ''), g.id).first();
      if (!v) throw new Erreur(404, 'Version introuvable');
      const type = x.type === 'video' ? 'video' : 'photo';
      const taille = parseInt(x.taille, 10) || 0;
      await verifierPlace(env, (type === 'video' || x.garder !== false ? taille : 0) + 3e6);
      const id = aleatoire(14);
      await env.DB.prepare(`INSERT INTO fichiers (id, galerie, version, nom, type, ext, mime, largeur, hauteur, duree, taille, cree_le)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
        id, g.id, v.id, texte(x.nom, 200) || 'fichier', type, texte(x.ext, 10).toLowerCase(), texte(x.mime, 80),
        parseInt(x.largeur, 10) || 0, parseInt(x.hauteur, 10) || 0, Number(x.duree) || 0, taille, maintenant(),
      ).run();
      return json({ id });
    }
  }

  if (a === 'versions' && b) {
    const v = await env.DB.prepare('SELECT * FROM versions WHERE id = ?').bind(b).first();
    if (!v) throw new Erreur(404, 'Version introuvable');
    if (m === 'PATCH') {
      const x = await corps(request);
      if (x.nom !== undefined) await env.DB.prepare('UPDATE versions SET nom = ? WHERE id = ?').bind(texte(x.nom, 80) || v.nom, v.id).run();
      if (x.partie !== undefined) {
        // Renomme toute la partie (toutes ses versions) : « Ambiance v1 », « Ambiance v2 »…
        const nouveau = texte(x.partie, 60);
        const groupe = await env.DB.prepare('SELECT id, numero FROM versions WHERE galerie = ? AND partie = ? ORDER BY ordre').bind(v.galerie, v.partie || '').all();
        const deja = nouveau === (v.partie || '') ? null : await env.DB.prepare('SELECT COUNT(*) AS n FROM versions WHERE galerie = ? AND partie = ?').bind(v.galerie, nouveau).first();
        if (deja && deja.n) throw new Erreur(400, `L’album « ${nouveau || 'sans nom'} » existe déjà.`);
        await env.DB.batch(groupe.results.map((r, k) => {
          const n = r.numero || k + 1;
          return env.DB.prepare('UPDATE versions SET partie = ?, numero = ?, nom = ? WHERE id = ?').bind(nouveau, n, nomVersion(nouveau, n), r.id);
        }));
      }
      if (x.visible !== undefined) await env.DB.prepare('UPDATE versions SET visible = ? WHERE id = ?').bind(x.visible ? 1 : 0, v.id).run();
      if (x.terminee !== undefined) await env.DB.prepare('UPDATE versions SET terminee = ? WHERE id = ?').bind(x.terminee ? 1 : 0, v.id).run();
      if (x.rouvrir) await env.DB.prepare("UPDATE versions SET envoyee_le = '' WHERE id = ?").bind(v.id).run();
      return json({ ok: true });
    }
    if (m === 'DELETE') {
      const reste = await env.DB.prepare('SELECT COUNT(*) AS n FROM versions WHERE galerie = ?').bind(v.galerie).first();
      if (reste.n <= 1) throw new Erreur(400, 'Une galerie garde au moins une version.');
      const fs = await env.DB.prepare('SELECT id FROM fichiers WHERE version = ?').bind(v.id).all();
      await supprimerObjets(env, fs.results.flatMap((f) => cles(v.galerie, f.id)));
      await env.DB.batch([
        env.DB.prepare('DELETE FROM choix WHERE fichier IN (SELECT id FROM fichiers WHERE version = ?)').bind(v.id),
        env.DB.prepare('DELETE FROM fichiers WHERE version = ?').bind(v.id),
        env.DB.prepare('DELETE FROM versions WHERE id = ?').bind(v.id),
      ]);
      return json({ ok: true });
    }
  }

  if (a === 'fichiers' && b) {
    const f = await env.DB.prepare('SELECT * FROM fichiers WHERE id = ?').bind(b).first();
    if (!f) throw new Erreur(404, 'Fichier introuvable');
    if (!c && m === 'DELETE') {
      await supprimerObjets(env, cles(f.galerie, f.id));
      await env.DB.batch([
        env.DB.prepare('DELETE FROM choix WHERE fichier = ?').bind(f.id),
        env.DB.prepare('DELETE FROM fichiers WHERE id = ?').bind(f.id),
      ]);
      return json({ ok: true });
    }
    if (c === 'pret' && m === 'POST') {
      const x = await corps(request);
      await env.DB.prepare('UPDATE fichiers SET pret = 1, original = ?, taille_apercu = ? WHERE id = ?')
        .bind(x.original ? 1 : 0, parseInt(x.taille_apercu, 10) || 0, f.id).run();
      return json({ ok: true });
    }
    // Version légère d'une vidéo : ce que le client regarde avant la livraison
    if (c === 'lecture' && f.type !== 'video') throw new Erreur(400, 'Une version légère, c’est seulement pour une vidéo.');
    if (c === 'lecture' && !d && m === 'POST') {
      const x = await corps(request);
      const taille = Math.max(0, parseInt(x.taille, 10) || 0);
      if (!x.prete) await verifierPlace(env, taille);
      else await env.DB.prepare('UPDATE fichiers SET taille_lecture = ? WHERE id = ?').bind(taille, f.id).run();
      return json({ ok: true });
    }
    if (c === 'lecture' && !d && m === 'DELETE') {
      await env.DB.prepare('UPDATE fichiers SET taille_lecture = 0 WHERE id = ?').bind(f.id).run();
      await env.GALERIES.delete(`g/${f.galerie}/${f.id}/lecture`);
      return json({ ok: true });
    }
    if (['mini', 'apercu', 'original', 'lecture'].includes(c)) {
      const cle = `g/${f.galerie}/${f.id}/${c}`;
      const type = request.headers.get('content-type') || 'application/octet-stream';
      // Envoi d'un coup (jusqu'à ~95 Mo)
      if (!d && m === 'PUT') {
        await env.GALERIES.put(cle, request.body, { httpMetadata: { contentType: type } });
        // Image d'une vidéo remplacée après coup : la taille change, l'adresse des vignettes aussi (pas d'ancienne image en cache)
        if (c === 'apercu' && f.pret) await env.DB.prepare('UPDATE fichiers SET taille_apercu = ? WHERE id = ?').bind(parseInt(request.headers.get('content-length'), 10) || f.taille_apercu, f.id).run();
        return json({ ok: true });
      }
      // Gros fichiers (vidéos) : envoi en morceaux
      if (d === 'morceaux') {
        const etape = url.searchParams.get('etape');
        if (etape === 'debut' && m === 'POST') {
          const mp = await env.GALERIES.createMultipartUpload(cle, { httpMetadata: { contentType: type } });
          return json({ uploadId: mp.uploadId });
        }
        const mp = env.GALERIES.resumeMultipartUpload(cle, url.searchParams.get('uploadId') || '');
        if (etape === 'morceau' && m === 'PUT') {
          const part = await mp.uploadPart(parseInt(url.searchParams.get('n'), 10), request.body);
          return json({ partNumber: part.partNumber, etag: part.etag });
        }
        if (etape === 'fin' && m === 'POST') {
          const x = await corps(request);
          await mp.complete(x.parts || []);
          return json({ ok: true });
        }
        if (etape === 'annuler' && m === 'POST') {
          await mp.abort();
          return json({ ok: true });
        }
      }
    }
  }

  throw new Erreur(404, 'Introuvable');
}

const limiteStockage = (env) => (Number(env.LIMITE_STOCKAGE_GO) || LIMITE_STOCKAGE_GO) * 1e9;
async function stockageOccupe(env) {
  const r = await env.DB.prepare('SELECT COALESCE(SUM(CASE WHEN pret = 1 THEN taille * original + taille_apercu + COALESCE(taille_lecture, 0) ELSE taille END), 0) AS n FROM fichiers').first();
  return r.n;
}

async function verifierPlace(env, prevu) {
  const limite = limiteStockage(env);
  const occupe = await stockageOccupe(env);
  if (occupe + prevu > limite) {
    throw new Erreur(507, `Stockage plein (${(occupe / 1e9).toFixed(1).replace('.', ',')} Go sur ${(limite / 1e9).toFixed(1).replace('.', ',')} Go) : supprimez une ancienne galerie pour rester gratuit.`);
  }
}

function sansSecret(g) {
  const { mdp_hash, mdp_sel, ...reste } = g;
  return { ...reste, protegee: mdp_hash ? 1 : 0 };
}

async function slugLibre(env, s) {
  let slug = s;
  while (await galerieParSlug(env, slug)) slug = s + '-' + aleatoire(3);
  return slug;
}

const cles = (gid, fid) => ['mini', 'apercu', 'original', 'lecture'].map((v) => `g/${gid}/${fid}/${v}`);

async function supprimerObjets(env, liste) {
  for (let i = 0; i < liste.length; i += 1000) await env.GALERIES.delete(liste.slice(i, i + 1000));
}

// Supprime les fichiers des galeries expirées (la galerie reste pour afficher « expirée » au client)
async function purgerExpirees(env) {
  const aujourdhui = maintenant().slice(0, 10);
  const r = await env.DB.prepare("SELECT id FROM galeries_clients WHERE expire_le <> '' AND expire_le < ? AND COALESCE(purgee, 0) = 0 LIMIT 3").bind(aujourdhui).all();
  for (const { id } of r.results) {
    await viderStockage(env, `g/${id}/`);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM choix WHERE galerie = ?').bind(id),
      env.DB.prepare('DELETE FROM fichiers WHERE galerie = ?').bind(id),
      env.DB.prepare('UPDATE galeries_clients SET purgee = 1 WHERE id = ?').bind(id),
    ]);
  }
}

async function viderStockage(env, prefixe) {
  let curseur;
  for (let tour = 0; tour < 20; tour++) {
    const l = await env.GALERIES.list({ prefix: prefixe, cursor: curseur, limit: 1000 });
    if (l.objects.length) await env.GALERIES.delete(l.objects.map((o) => o.key));
    if (!l.truncated) break;
    curseur = l.cursor;
  }
}
