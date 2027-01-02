// ─────────────────────────────────────────────────────────────
//  /g/github/... : relier les dashboards à GitHub, puis s'y connecter
//    entrer     → part vers GitHub pour se connecter
//    retour     → GitHub renvoie ici : si c'est le bon compte, la session s'ouvre
//    creer      → (déjà connecté) crée l'app GitHub, avec tout prérempli
//    creee      → GitHub renvoie ici les clés de l'app
//    installee  → l'app a reçu l'accès au dépôt
// ─────────────────────────────────────────────────────────────
import { estAdmin, preparerBase, b64url, egal, cookies, cookie, jeton, ecrireCle, effacerCles, lireCle, sujetGithub, retourSur, DUREE_SESSION_ADMIN } from '../[[chemin]].js';
import { COMPTE, WEB, Erreur, lireApp, manifeste, echangerManifeste, identifier } from '../../_dashboard/github.js';

const hasard = () => b64url(crypto.getRandomValues(new Uint8Array(32)));
const aller = (adresse, ...biscuits) => {
  const h = new Headers({ location: adresse, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
  for (const b of biscuits) h.append('set-cookie', b);
  return new Response(null, { status: 302, headers: h });
};
const porte = (erreur, retour = '') => aller(`/g/connexion?erreur=${erreur}${retour ? '&retour=' + encodeURIComponent(retour) : ''}`, cookie('ka_gh', '', 0));

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  if (url.hostname.endsWith('.pages.dev') || request.method !== 'GET') return new Response('Introuvable', { status: 404 });
  const etape = url.pathname.replace(/^\/g\/github\/?/, '');
  // Ce que ce navigateur a demandé avant de partir chez GitHub : état.vérificateur.page de retour
  const [etat, verificateur, ...page] = decodeURIComponent(cookies(request).ka_gh || '').split('|');
  const memeEtat = !!etat && egal(etat, url.searchParams.get('state') || '');
  try {
    await preparerBase(env);
    const app = await lireApp(env);

    if (etape === 'entrer') {
      if (!app) return porte('absente');
      return partir(env, url, app, retourSur(url.searchParams.get('retour')));
    }
    if (etape === 'retour') {
      const retour = retourSur(page.join('|'));
      if (!app || !memeEtat || !url.searchParams.get('code')) return porte('annulee', retour);
      const u = await identifier(env, app, url.searchParams.get('code'), verificateur, url.origin + '/g/github/retour');
      if (u.id !== COMPTE.id) return porte('compte', retour);
      await ecrireCle(env, 'github_ok', '1'); // à partir de là, le mot de passe n'est plus accepté (sauf réglage contraire)
      return aller(retour, cookie('ka_gh', '', 0), cookie('ka_admin', await jeton(env, await sujetGithub(env, app), DUREE_SESSION_ADMIN), DUREE_SESSION_ADMIN));
    }

    // La suite change les clés : il faut déjà être connecté
    if (!(await estAdmin(request, env))) return porte('session', '/g/site');
    if (etape === 'creer') {
      const e = hasard();
      const m = JSON.stringify(manifeste(url.origin)).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
      return new Response(`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="robots" content="noindex"><title>GitHub…</title>
<form action="${WEB(env)}/settings/apps/new?state=${e}" method="post"><input type="hidden" name="manifest" value="${m}"><noscript><button>Continuer vers GitHub</button></noscript></form>
<script>document.forms[0].submit()</script></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': cookie('ka_gh', e + '%7C%7C', 3600) } });
    }
    if (etape === 'creee') {
      if (!memeEtat || !/^[\w-]+$/.test(url.searchParams.get('code') || '')) return aller('/g/site#reglages');
      const a = await echangerManifeste(env, url.searchParams.get('code'));
      await effacerCles(env, ['github_jeton', 'github_ok']); // l'ancienne app ne compte plus ; le mot de passe marche tant que la nouvelle n'est pas essayée
      await ecrireCle(env, 'github', JSON.stringify({ id: a.id, slug: a.slug, client_id: a.client_id, client_secret: a.client_secret, pem: a.pem }));
      // La clé de session dépend de l'app : on garde ce navigateur connecté
      return aller(`${WEB(env)}/apps/${encodeURIComponent(a.slug)}/installations/new`, cookie('ka_gh', '', 0), cookie('ka_admin', await jeton(env, await sujetGithub(env, a), 3600), 3600));
    }
    if (etape === 'installer' && app) return aller(`${WEB(env)}/apps/${encodeURIComponent(app.slug)}/installations/new`);
    if (etape === 'installee' && app) {
      return (await lireCle(env, 'github_ok')) ? aller('/g/site') : partir(env, url, app, '/g/site');
    }
    throw new Erreur(404, 'Introuvable');
  } catch (e) {
    if (!e.status || e.status >= 500) console.error(e);
    return porte(etape === 'retour' || etape === 'entrer' ? 'panne' : 'reglage', '/g/site');
  }
}

async function partir(env, url, app, retour) {
  const e = hasard(), v = hasard();
  const defi = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  const p = new URLSearchParams({ client_id: app.client_id, redirect_uri: url.origin + '/g/github/retour', state: e, code_challenge: defi, code_challenge_method: 'S256', allow_signup: 'false', login: COMPTE.nom });
  return aller(`${WEB(env)}/login/oauth/authorize?${p}`, cookie('ka_gh', encodeURIComponent([e, v, retour].join('|')), 900));
}
