// Page « Mentions légales » : le texte est dans mentions-legales.html, l'adresse dans les réglages de la boutique.
// Les prestataires d'email cités sont ceux qui servent vraiment : Web3Forms, puis Resend dès qu'il est relié.
import { esc, preparerBase, lireReglages } from '../_boutique/commun.js';
import { VENDEUR_DEPART, adresseVendeur } from '../_boutique/juridique.js';
import { lireEmails } from '../_boutique/emails.js';

export async function onRequestGet({ request, env, next }) {
  const r = await next();
  if (!r.ok || !(r.headers.get('content-type') || '').includes('html')) return r;
  let vendeur = VENDEUR_DEPART, resend = false;
  try {
    await preparerBase(env, new URL(request.url).origin);
    vendeur = (await lireReglages(env)).vendeur;
    resend = !!(await lireEmails(env)).cle;
  } catch (e) { console.error(e); } // la page doit s'afficher même si la base a un souci
  const valeurs = {
    ADRESSE: esc(adresseVendeur(vendeur)),
    EMAILS: resend ? '<li>Resend (États-Unis) : envoi des messages du formulaire et des emails de la boutique et des galeries</li>'
      : '<li>Web3Forms (Inde, États-Unis et Union européenne) : envoi des messages du formulaire et des notifications de la boutique et des galeries</li>',
    GARANTIES: resend ? 'Les contrats de Resend et de Behold contiennent des clauses de protection des données.' : 'Le contrat de Behold contient des clauses de protection des données.',
  };
  const html = (await r.text()).replace(/@@(ADRESSE|EMAILS|GARANTIES)@@/g, (_, k) => valeurs[k]);
  const h = new Headers(r.headers);
  ['etag', 'content-length', 'last-modified'].forEach((x) => h.delete(x)); // le contenu n'est plus celui du fichier
  h.set('cache-control', 'no-store');
  return new Response(html, { status: r.status, headers: h });
}
