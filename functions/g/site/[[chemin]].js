// ─────────────────────────────────────────────────────────────
//  Éditeur du site : /g/site (remplace Pages CMS, guide : EDITEUR.md)
//    /g/site/api/...  → lit et écrit dans le dépôt GitHub, réservé à l'admin
//  Les photos et vidéos vont dans le dépôt GitHub, jamais dans R2.
//  Enregistrer = un commit « [CF-Pages-Skip] » (rien ne bouge en ligne) ; publier = un commit sans ce préfixe.
// ─────────────────────────────────────────────────────────────
import { estAdmin, preparerBase, lireCle, ecrireCle, effacerCles, regleScripts, VERSION_FRONT } from '../[[chemin]].js';
import { DEPOT, BRANCHE, ADRESSE_SITE, COMPTE, Erreur, json, reponseErreur, lireApp, jetonDepot, relayer, depot } from '../../_dashboard/github.js';

export const VERSION_EDITEUR = '10';
const ATTENTE = '[CF-Pages-Skip] ';
const AUTEUR = { name: 'Kilian Aiello', email: `${COMPTE.id}+${COMPTE.nom}@users.noreply.github.com` };
// Les seuls fichiers que l'éditeur peut toucher : jamais le code du site, ni les tâches GitHub
const TEXTES = /^(_projets\/[a-z0-9][a-z0-9-]*\.md|_rubriques\/[a-z0-9][a-z0-9-]*\.md|_data\/(accueil|apropos|services|contact|textes|publication|ordre|ordre_categories|orientations)\.yml)$/;
const MEDIAS = /^(assets\/leger\/)?assets\/medias\/(?!.*\.\.)[^\0\\]+\.(jpe?g|png|webp|gif|mp4)$/i;
// Les lecteurs que l'éditeur peut ouvrir, pour prendre une image dans une vidéo
const LECTEURS = '; frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://www.instagram.com';
const SHA = /^[0-9a-f]{40}$/;
const MIMES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4' };

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  if (url.hostname.endsWith('.pages.dev')) return new Response('Introuvable', { status: 404 });
  const chemin = url.pathname.replace(/^\/g\/site\/?/, '').split('/').filter(Boolean);
  try {
    if (!env.DB || !env.ADMIN_MOT_DE_PASSE) throw new Erreur(503, 'La base ou le mot de passe admin manque (voir GALERIES-CLIENTS.md).');
    if (chemin[0] !== 'api') return page();
    await preparerBase(env);
    if (!(await estAdmin(request, env))) throw new Erreur(401, 'Connexion nécessaire');
    // Une écriture ne peut venir que du dashboard lui-même
    const origine = request.headers.get('origin');
    if (request.method !== 'GET' && origine && origine !== url.origin) throw new Erreur(403, 'Requête refusée');
    return await api(request, env, chemin.slice(1), url);
  } catch (e) { return reponseErreur(e); }
}

function page() {
  return new Response(`<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow"><meta name="referrer" content="same-origin"><meta name="color-scheme" content="light dark">
<title>Site · Dashboard</title>
<link rel="icon" href="/assets/cms/icone-32.png" type="image/png" sizes="32x32"><link rel="icon" href="/assets/cms/icone-192.png" type="image/png" sizes="192x192"><link rel="apple-touch-icon" href="/assets/cms/icone-telephone.png">
<link rel="stylesheet" href="/assets/galerie/galerie.css?v=${VERSION_FRONT}"><link rel="stylesheet" href="/assets/editeur/editeur.css?v=${VERSION_EDITEUR}">
</head><body class="g-admin"><div id="app" class="g-chargement"></div>
<script src="/assets/editeur/yaml.js?v=${VERSION_EDITEUR}" defer></script><script src="/assets/editeur/editeur.js?v=${VERSION_EDITEUR}" defer></script></body></html>`,
  { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'x-frame-options': 'DENY', 'content-security-policy': regleScripts() + LECTEURS } });
}

const sha = (v) => { if (!SHA.test(v || '')) throw new Erreur(400, 'Version inconnue'); return v; };
async function lireCorps(request) {
  const d = await request.json().catch(() => null);
  if (!d || typeof d !== 'object') throw new Erreur(400, 'Requête illisible');
  return d;
}

async function api(request, env, [a, b, c], url) {
  const m = request.method;

  if (a === 'etat' && m === 'GET') {
    const app = await lireApp(env);
    const r = { compte: COMPTE.nom, site: ADRESSE_SITE(env), depot: DEPOT(env), branche: BRANCHE(env), app: app?.slug || '', etape: app ? '' : 'relier', github_ok: !!(await lireCle(env, 'github_ok')), mdp_aussi: !!(await lireCle(env, 'mdp_aussi')) };
    if (app) try { await jetonDepot(env); } catch (e) { if (!e.data?.etape) throw e; r.etape = e.data.etape; r.message = e.message; }
    return json(r);
  }
  if (a === 'reglages' && m === 'PUT') {
    const d = await lireCorps(request);
    if (d.mdp_aussi) await ecrireCle(env, 'mdp_aussi', '1'); else await effacerCles(env, ['mdp_aussi']);
    return json({ ok: true });
  }

  // ─── Lecture ───
  if (a === 'tete' && m === 'GET') return json({ sha: await tete(env) });
  if (a === 'arbre' && m === 'GET') return relayer(env, `/git/trees/${sha(b)}?recursive=1`);
  if (a === 'commits' && m === 'GET') return relayer(env, `/commits?sha=${sha(b)}&per_page=60&page=${Math.min(10, parseInt(c, 10) || 1)}`);
  if (a === 'compare' && m === 'GET') return relayer(env, `/compare/${sha(b)}...${sha(c)}?per_page=1`);
  if (a === 'depot' && m === 'GET') { const d = await depot(env, ''); return json({ ko: d.size }); }
  if (a === 'blob' && m === 'GET') {
    // Un « blob » ne change jamais : le navigateur peut le garder
    const ext = (url.searchParams.get('t') || '').toLowerCase();
    return relayer(env, `/git/blobs/${sha(b)}`, { accept: 'application/vnd.github.raw+json', sortie: { 'content-type': MIMES[ext] || 'text/plain; charset=utf-8', 'cache-control': 'private, max-age=31536000, immutable', 'content-security-policy': "default-src 'none'; sandbox" } });
  }
  // Quand la version du site en ligne a-t-elle été construite ? (version-site.txt, écrit par Jekyll)
  if (a === 'construit' && m === 'GET') {
    const r = await env.ASSETS.fetch(new Request(url.origin + '/version-site.txt')).catch(() => null);
    return json({ le: r?.ok ? Number((await r.text()).trim()) || 0 : 0 });
  }

  if (a === 'image-video' && m === 'GET') return imageVideo(url.searchParams.get('lien') || '', Number(url.searchParams.get('n')) || 0);

  // ─── Écriture ───
  // Une photo ou une vidéo : déjà encodée par le navigateur, elle file vers GitHub sans être gardée ici.
  // Elle n'apparaît dans le dépôt qu'au moment d'enregistrer.
  if (a === 'blob' && m === 'POST') {
    if (Number(request.headers.get('content-length')) > 40e6) throw new Erreur(413, 'Fichier trop lourd');
    return relayer(env, '/git/blobs', { methode: 'POST', corps: request.body });
  }
  if (a === 'enregistrer' && m === 'POST') {
    const d = await lireCorps(request);
    if (!Array.isArray(d.fichiers) || !d.fichiers.length || d.fichiers.length > 600) throw new Erreur(400, 'Rien à enregistrer');
    const arbre = d.fichiers.map((f) => {
      const chemin = String(f.chemin || ''), base = { path: chemin, mode: '100644', type: 'blob' };
      const texte = TEXTES.test(chemin);
      if (!texte && !MEDIAS.test(chemin)) throw new Erreur(400, 'Fichier refusé : ' + chemin);
      if (f.supprimer) return { ...base, sha: null };
      if (texte && typeof f.texte === 'string' && f.texte.length < 300000) return { ...base, content: f.texte };
      if (!texte) return { ...base, sha: sha(f.sha) };
      throw new Erreur(400, 'Fichier refusé : ' + chemin);
    });
    const resume = String(d.message || 'Modifications').replace(/[\r\n]+/g, ' ').replace(/\[[^\]]*skip[^\]]*\]/gi, '').trim().slice(0, 100);
    return json({ sha: await ajouter(env, d.vu, `${ATTENTE}${resume} (dashboard)`, arbre) });
  }
  if (a === 'publier' && m === 'POST') {
    const d = await lireCorps(request);
    return json({ sha: await ajouter(env, d.vu, 'Publication du site (dashboard)', null) });
  }
  throw new Erreur(404, 'Introuvable');
}

// L'image que YouTube, Vimeo ou Instagram montre pour une vidéo (n = 1 à 3 : d'autres moments, YouTube seulement).
// Les adresses sont construites ici à partir du seul numéro de la vidéo : jamais d'adresse libre venue du navigateur.
const HOTES_IMAGES = /^(i\.ytimg\.com|i\.vimeocdn\.com|([\w-]+\.)*(cdninstagram\.com|fbcdn\.net))$/;
async function imageVideo(lien, n) {
  const yt = /(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/.exec(lien), vm = /vimeo\.com\/(?:[a-z][^?]*\/)?(\d{6,})(?:\/(\w+))?/.exec(lien), ig = /instagram\.com\/(?:[\w.]+\/)?(?:reels?|p|tv)\/([\w-]{5,})/.exec(lien);
  let adresses = [];
  if (ig) { if (!n) adresses = [`https://www.instagram.com/p/${ig[1]}/media/?size=l`]; }
  else if (yt) {
    const base = `https://i.ytimg.com/vi/${yt[1]}/`;
    adresses = (n ? [`maxres${n}`, `hq${n}`] : ['maxresdefault', 'hq720', 'hqdefault']).map((x) => base + x + '.jpg');
    if (/\/shorts\//.test(lien)) adresses.unshift(base + (n ? `oar${n}` : 'oardefault') + '.jpg');
  } else if (vm && !n) {
    const r = await fetch('https://vimeo.com/api/oembed.json?width=1920&url=' + encodeURIComponent(`https://vimeo.com/${vm[1]}${vm[2] ? '/' + vm[2] : ''}`), { headers: { referer: 'https://kilian-aiello.ch/' } }).catch(() => null);
    const v = r?.ok ? (await r.json().catch(() => ({}))).thumbnail_url : '';
    if (v) adresses = [v.replace(/-d_[^?]*/, '-d_1920'), v];
  }
  for (const depart of adresses) {
    try {
      let u = new URL(depart), r;
      for (let sauts = 0; sauts < 4; sauts++) {
        if (u.protocol !== 'https:' || !(HOTES_IMAGES.test(u.hostname) || (ig && u.hostname === 'www.instagram.com'))) { r = null; break; }
        r = await fetch(u, { redirect: 'manual' });
        if (r.status < 300 || r.status > 399) break;
        u = new URL(r.headers.get('location'), u); r = null;
      }
      const type = r?.headers.get('content-type') || '';
      if (!r?.ok || !/^image\/(jpeg|png|webp)/.test(type) || Number(r.headers.get('content-length')) > 15e6) continue;
      return new Response(r.body, { headers: { 'content-type': type, 'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff' } });
    } catch { /* adresse suivante */ }
  }
  throw new Erreur(404, 'Pas d’image');
}

const tete = async (env) => (await depot(env, `/git/ref/heads/${BRANCHE(env)}`)).object.sha;

// Un seul commit pour tout, posé sur la dernière version. Si quelqu'un d'autre a écrit entre-temps : 409, l'éditeur relit et recommence.
async function ajouter(env, vu, message, arbre) {
  const bouge = () => new Erreur(409, 'Le site a changé entre-temps.', { bouge: true });
  const parent = await tete(env);
  if (parent !== sha(vu)) throw bouge();
  let racine = (await depot(env, `/git/commits/${parent}`)).tree.sha;
  if (arbre) racine = (await depot(env, '/git/trees', { methode: 'POST', donnees: { base_tree: racine, tree: arbre } })).sha;
  const date = new Date().toISOString();
  const commit = await depot(env, '/git/commits', { methode: 'POST', donnees: { message, tree: racine, parents: [parent], author: { ...AUTEUR, date } } });
  try { await depot(env, `/git/refs/heads/${BRANCHE(env)}`, { methode: 'PATCH', donnees: { sha: commit.sha, force: false } }); } catch (e) { if (e.github === 422) throw bouge(); throw e; }
  return commit.sha;
}
