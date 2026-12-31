// ─────────────────────────────────────────────────────────────
//  Lien entre les dashboards et GitHub (une « GitHub App » privée, créée depuis /g/site) :
//    - se connecter avec son compte GitHub à la place du mot de passe ;
//    - lire et écrire dans le dépôt du site, avec un droit limité au contenu de ce seul dépôt.
//  Les clés de l'app sont dans la base privée D1 (table « cles »), jamais dans le dépôt ni dans le navigateur.
// ─────────────────────────────────────────────────────────────
import { b64url, lireCle, ecrireCle } from '../g/[[chemin]].js';

export const DEPOT = (env) => env.DEPOT_SITE || 'MrKaaaa/kilian-aiello-ch';
export const BRANCHE = (env) => env.BRANCHE_SITE || 'beta';
export const ADRESSE_SITE = (env) => env.ADRESSE_SITE || 'https://beta.kilian-aiello.ch';
// Le seul compte GitHub accepté. C'est le numéro du compte qui compte : il ne change pas, même si le nom change.
export const COMPTE = { id: 62339200, nom: 'MrKaaaa' };
const API = (env) => env.GITHUB_API || 'https://api.github.com';
export const WEB = (env) => env.GITHUB_WEB || 'https://github.com';

export class Erreur extends Error {
  constructor(status, message, data) { super(message); this.status = status; this.data = data; }
}
export function reponseErreur(e) {
  const status = e.status || 500;
  if (status === 500) console.error(e);
  return json({ erreur: status === 500 ? 'Erreur du serveur, réessaie.' : e.message, ...(e.data || {}) }, status);
}
export const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });

export async function lireApp(env) {
  const v = await lireCle(env, 'github');
  return v ? JSON.parse(v) : null;
}

const entetes = (jeton, plus = {}) => ({ accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'dashboard-site', ...(jeton ? { authorization: 'Bearer ' + jeton } : {}), ...plus });

// Appel simple : réponse lue en JSON, erreurs traduites
export async function appel(env, jeton, chemin, { methode = 'GET', donnees } = {}) {
  const r = await fetch(API(env) + chemin, { method: methode, headers: entetes(jeton, donnees ? { 'content-type': 'application/json' } : {}), body: donnees ? JSON.stringify(donnees) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw erreurGithub(r, d);
  return d;
}
function erreurGithub(r, d) {
  const pause = Number(r.headers.get('retry-after')) || 0;
  if (r.status === 429 || (r.status === 403 && (pause || r.headers.get('x-ratelimit-remaining') === '0'))) return new Erreur(429, 'GitHub demande une petite pause.', { pause: Math.min(Math.max(pause, 20), 300) });
  const e = new Erreur(502, 'GitHub : ' + (d.message || 'réponse ' + r.status));
  e.github = r.status;
  return e;
}

// ─── Jeton de l'app sur le dépôt (1 h, gardé en base pour ne pas en redemander à chaque visite) ───
function octetsPem(pem) {
  const brut = Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  if (!pem.includes('RSA PRIVATE KEY')) return brut;
  // GitHub donne une clé « PKCS#1 », le navigateur du serveur veut du « PKCS#8 » : même clé, une enveloppe de plus
  const longueur = (n) => (n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255]);
  const corps = [0x02, 0x01, 0x00, 0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00, 0x04, ...longueur(brut.length)];
  const out = [0x30, ...longueur(corps.length + brut.length), ...corps];
  const total = new Uint8Array(out.length + brut.length);
  total.set(out); total.set(brut, out.length);
  return total;
}
async function jetonApp(app) {
  const cle = await crypto.subtle.importKey('pkcs8', octetsPem(app.pem), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const t = Math.floor(Date.now() / 1000), enc = new TextEncoder();
  const texte = [{ alg: 'RS256', typ: 'JWT' }, { iat: t - 60, exp: t + 540, iss: String(app.id) }].map((x) => b64url(enc.encode(JSON.stringify(x)))).join('.');
  return texte + '.' + b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cle, enc.encode(texte)));
}
export async function jetonDepot(env) {
  const garde = await lireCle(env, 'github_jeton');
  if (garde) { const g = JSON.parse(garde); if (g.fin > Date.now() + 5 * 60000) return g.jeton; }
  const app = await lireApp(env);
  if (!app) throw new Erreur(428, 'GitHub n’est pas encore relié.', { etape: 'relier' });
  const jwt = await jetonApp(app);
  let inst;
  try { inst = await appel(env, jwt, `/repos/${DEPOT(env)}/installation`); } catch (e) {
    if (e.github === 404) throw new Erreur(428, 'L’app GitHub n’a pas encore accès au dépôt du site.', { etape: 'installer' });
    if (e.github === 401) throw new Erreur(428, 'L’app GitHub n’existe plus. Relie GitHub à nouveau.', { etape: 'relier' });
    throw e;
  }
  const j = await appel(env, jwt, `/app/installations/${inst.id}/access_tokens`, { methode: 'POST', donnees: { repositories: [DEPOT(env).split('/')[1]], permissions: { contents: 'write' } } });
  await ecrireCle(env, 'github_jeton', JSON.stringify({ jeton: j.token, fin: Date.parse(j.expires_at) }));
  return j.token;
}

// Passe la réponse de GitHub telle quelle au navigateur, sans la lire ici
export async function relayer(env, chemin, { methode = 'GET', corps, accept, sortie = {} } = {}) {
  const r = await fetch(`${API(env)}/repos/${DEPOT(env)}${chemin}`, {
    method: methode, body: corps, headers: entetes(await jetonDepot(env), { ...(accept ? { accept } : {}), ...(corps ? { 'content-type': 'application/json' } : {}) }),
  });
  if (!r.ok) throw erreurGithub(r, await r.json().catch(() => ({})));
  return new Response(r.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff', ...sortie } });
}
export const depot = async (env, chemin, options) => appel(env, await jetonDepot(env), `/repos/${DEPOT(env)}${chemin}`, options);

// ─── Création de l'app, en un clic sur GitHub ───
const HOTES = ['https://beta.kilian-aiello.ch', 'https://galerie.kilian-aiello.ch', 'https://kilian-aiello.ch', 'https://www.kilian-aiello.ch'];
export const manifeste = (origine) => ({
  name: 'Dashboard kilian-aiello-ch', url: origine + '/g/site', public: false,
  description: 'Mes dashboards : connexion et mise à jour du site.',
  hook_attributes: { url: origine + '/g/github/rien', active: false },
  redirect_url: origine + '/g/github/creee', setup_url: origine + '/g/github/installee',
  callback_urls: [...new Set([origine, ...HOTES])].map((h) => h + '/g/github/retour'),
  default_permissions: { contents: 'write', metadata: 'read' }, default_events: [],
});
export const echangerManifeste = (env, code) => appel(env, null, `/app-manifests/${encodeURIComponent(code)}/conversions`, { methode: 'POST' });

// Qui vient de se connecter ? Le jeton obtenu ne sert qu'à cette question, puis il est oublié.
export async function identifier(env, app, code, verificateur, retour) {
  const r = await fetch(WEB(env) + '/login/oauth/access_token', {
    method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'dashboard-site' },
    body: JSON.stringify({ client_id: app.client_id, client_secret: app.client_secret, code, code_verifier: verificateur, redirect_uri: retour }),
  });
  const d = await r.json().catch(() => ({}));
  if (!d.access_token) throw new Erreur(502, 'GitHub n’a pas confirmé la connexion.');
  return appel(env, d.access_token, '/user');
}
