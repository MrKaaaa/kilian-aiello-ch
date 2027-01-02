// Page de connexion commune aux dashboards (site, galeries, boutique) : /g/connexion?retour=/g/boutique
import { estAdmin, preparerBase, motDePasseAccepte, retourSur, numeroUnique, regleScripts, VERSION_FRONT } from './[[chemin]].js';
import { lireApp, COMPTE } from '../_dashboard/github.js';

const ERREURS = {
  compte: `Ce compte GitHub n’a pas accès. Il faut le compte ${COMPTE.nom}.`,
  annulee: 'La connexion n’est pas allée au bout. Réessaie.',
  panne: 'GitHub ne répond pas comme prévu. Réessaie dans un instant.',
  reglage: 'Le lien avec GitHub n’a pas pu se faire. Réessaie depuis le dashboard.',
  session: 'Ta session a expiré. Reconnecte-toi pour continuer.',
  absente: 'GitHub n’est pas encore relié : entre avec le mot de passe.',
};
const LOGO = '<svg viewBox="0 0 16 16" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>';

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (url.hostname.endsWith('.pages.dev')) return new Response('Introuvable', { status: 404 });
  if (!env.DB || !env.ADMIN_MOT_DE_PASSE) return new Response('Le stockage, la base ou le mot de passe admin manque.', { status: 503 });
  await preparerBase(env);
  const retour = retourSur(url.searchParams.get('retour'));
  if (await estAdmin(request, env)) return Response.redirect(url.origin + retour, 302);
  const app = await lireApp(env), mdp = await motDePasseAccepte(env);
  const n = numeroUnique();
  const erreur = ERREURS[url.searchParams.get('erreur')] || '';
  const champs = `<label class="g-champ"><span>Mot de passe admin</span><input class="g-input" type="password" name="mdp" autocomplete="current-password" required${app ? '' : ' autofocus'}></label>
      <button class="g-btn${app ? '' : ' plein'}" type="submit">Se connecter</button>`;
  return new Response(`<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow"><meta name="color-scheme" content="light dark"><title>Connexion</title>
<link rel="icon" href="/assets/favicon-32.png" type="image/png"><link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="stylesheet" href="/assets/galerie/galerie.css?v=${VERSION_FRONT}">
<style>.g-porte form{text-align:left}.g-porte .g-btn{width:100%}.g-porte h1{margin-bottom:10px}details summary{cursor:pointer;color:var(--gris);font-size:14px;font-weight:650;text-align:center;padding:6px}details[open] summary{margin-bottom:12px}details>div{display:grid;gap:12px}</style>
</head><body class="g-admin"><main class="g-porte"><form>
  <p class="surtitre">Kilian Aiello</p><h1>Dashboard</h1>
  <p class="g-erreur" role="alert">${erreur}</p>
  ${app ? `<a class="g-btn plein" style="text-decoration:none" href="/g/github/entrer?retour=${encodeURIComponent(retour)}">${LOGO} Continuer avec GitHub</a>` : ''}
  ${mdp ? (app ? `<details><summary>Utiliser le mot de passe</summary><div>${champs}</div></details>` : champs) : ''}
</form></main>
<script nonce="${n}">
document.querySelector('form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.target, er = document.querySelector('.g-erreur');
  if (!f.mdp) return;
  const r = await fetch('/g/api/admin/connexion', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mot_de_passe: f.mdp.value }) }).catch(() => null);
  if (r && r.ok) return location.replace(${JSON.stringify(retour).replace(/</g, '\\u003c')});
  er.textContent = (r && (await r.json().catch(() => ({}))).erreur) || 'Erreur réseau';
  f.mdp.select();
});
</script></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'x-frame-options': 'DENY', 'content-security-policy': regleScripts(n), 'referrer-policy': 'same-origin' } });
}
