// Formulaire de contact : envoyé à Kilian par Resend, sans rien garder sur le serveur.
// Tant que Resend n'est pas relié (dashboard de la boutique, Réglages), la page passe par Web3Forms.
import { Erreur, json, reponseErreur, preparerBase, limiter } from '../_boutique/commun.js';
import { CONTACT } from '../_boutique/juridique.js';
import { lireEmails, prevenirKilian } from '../_boutique/emails.js';

const RELAIS = 'https://api.web3forms.com/submit';

export async function onRequestPost({ request, env }) {
  const url = new URL(request.url), js = (request.headers.get('content-type') || '').includes('json');
  try {
    await preparerBase(env, url.origin);
    // 307 : sans JavaScript, le navigateur renvoie lui-même le formulaire à Web3Forms
    if (!(await lireEmails(env)).cle) return js ? json({ relais: RELAIS }) : Response.redirect(RELAIS, 307);
    let b;
    try { b = js ? await request.json() : Object.fromEntries(await request.formData()); } catch { throw new Erreur(400, 'Message illisible'); }
    if (!b.botcheck) {
      await limiter(env, request, 'contact', 5);
      const t = (x, n) => String(x ?? '').trim().slice(0, n);
      const nom = t(b.name, 120).replace(/\s+/g, ' '), email = t(b.email, 200), message = t(b.message, 10000);
      if (!nom || !message || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email)) throw new Erreur(422, 'Il manque votre nom, un email valable ou votre message.');
      try { await prevenirKilian(env, `Message de ${nom}`, `${message}\n\n${nom}\n${email}`, { reponse: email }); }
      catch (e) { console.error('Contact', e.message); throw new Erreur(502, 'Le message n’est pas parti.'); }
    }
    return js ? json({ ok: true }) : page('Merci !', 'Votre message est bien parti, je vous réponds vite.');
  } catch (e) {
    return js ? reponseErreur(e) : page('Oups', `${e.status ? e.message : 'L’envoi n’a pas marché.'} Vous pouvez m’écrire directement à ${CONTACT}.`, e.status || 500);
  }
}

// Réponse pour un navigateur sans JavaScript
const page = (titre, texte, status = 200) => new Response(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${titre}</title><link rel="stylesheet" href="/assets/css/style.css"></head><body><section class="page perdu"><h1 class="titre-page">${titre}</h1><p class="chapeau">${texte}</p><a class="lien" href="/">Retour au site</a></section></body></html>`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
