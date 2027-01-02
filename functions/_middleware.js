// ─────────────────────────────────────────────────────────────
//  Une seule construction du site sert toutes les adresses. Ce fichier fait la différence entre elles :
//    - www.kilian-aiello.ch        → renvoie vers kilian-aiello.ch ;
//    - kilian-aiello.ch            → page d'attente tant que « Site en construction » est coché, puis le site ;
//    - beta., galerie., pages.dev  → toujours le site complet, caché des moteurs de recherche.
//  Les galeries et les dashboards (/g/...) marchent partout, même pendant la page d'attente.
//  Les fichiers de /assets/ ne passent pas ici (voir _routes.json), pour économiser le quota gratuit.
// ─────────────────────────────────────────────────────────────
export const DOMAINE = 'kilian-aiello.ch';

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  if (url.hostname === 'www.' + DOMAINE) {
    url.hostname = DOMAINE;
    return Response.redirect(url.href, 301);
  }
  if (/^\/g(\/|$)/.test(url.pathname)) return next();
  if (url.hostname === DOMAINE) return (await enConstruction(env, url)) ? pageAttente(env, url) : next();
  const r = await next();
  const visible = new Response(r.body, r);
  visible.headers.set('x-robots-tag', 'noindex, nofollow');
  return visible;
}

// Dans le doute (fichier absent ou illisible), la page d'attente reste : le site ne s'ouvre jamais par erreur.
async function enConstruction(env, url) {
  try {
    const r = await env.ASSETS.fetch(new Request(url.origin + '/etat-site.json'));
    return (await r.json()).en_construction !== false;
  } catch { return true; }
}

async function pageAttente(env, url) {
  const r = await env.ASSETS.fetch(new Request(url.origin + '/en-construction/'));
  return new Response(r.body, {
    status: r.ok ? (url.pathname === '/' ? 200 : 404) : 503,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}
