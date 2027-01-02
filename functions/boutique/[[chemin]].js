// ─────────────────────────────────────────────────────────────
//  Boutique publique (Cloudflare Pages Functions)
//    /boutique                        → tous les produits
//    /boutique/<produit>              → un produit
//    /boutique/panier                 → panier, pays et frais de port
//    /boutique/commande/<jeton>       → suivi d'une commande et téléchargements
//    /boutique/suivi                  → retrouver sa commande avec son numéro et son email
//    /boutique/paiement-test/<jeton>  → faux paiement, tant qu'aucune clé Stripe n'est enregistrée
//    /boutique/conditions             → conditions de vente
//    /boutique/retractation           → renoncer à un achat (droit de rétractation européen)
//    /boutique/api/...                → données ; /boutique/m/... → photos des produits
//  Le dashboard est à part : /g/boutique (functions/g/boutique).
//  L'habillage (menu, pied de page) vient de boutique-gabarit.html, généré avec le reste du site.
// ─────────────────────────────────────────────────────────────
import {
  maxParCommande, maxDuProduit, lireAdresse, PAYS_AVEC_REGION,
  VERSION_BOUTIQUE, TELECHARGEMENTS_MAX, Erreur, esc, prix, numero, json, corps, reponseErreur, preparerBase, lireReglages, venteEnCours, boutiqueOuverte,
  lireProduits, epuise, paysLivres, nomPays, chiffrer, cleStripe, modeDe, creerSession, creerCommande, commandeParJeton, articlesDe, payer, liberer,
  verifierPaiement, nettoyerAttentes, limiter, limiterEmail, lienSuivi, aleatoire, maintenant, peutSeRetracter,
} from '../_boutique/commun.js';
import { adresseVendeur, paragraphes, conditionsHtml, dateSuisse, CONTACT } from '../_boutique/juridique.js';
import { envoyerConfirmations, envoyerAccuses, lireEmails, prevenirKilian, texteRetractation } from '../_boutique/emails.js';
import { numeroUnique, regleScripts } from '../g/[[chemin]].js';

const HOTES_TECHNIQUES = /\.pages\.dev$/; // anciennes versions du site gardées par Cloudflare : pas de boutique
const TYPES = { zine: 'Zine', tirage: 'Tirage photo', numerique: 'À télécharger', autre: '' };

export async function onRequest(ctx) {
  const { request, env } = ctx;
  const url = new URL(request.url);
  if (HOTES_TECHNIQUES.test(url.hostname)) return new Response('Introuvable', { status: 404 });
  const [a, b, c] = url.pathname.replace(/^\/boutique\/?/, '').split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return ''; } });
  const lecture = request.method === 'GET' || request.method === 'HEAD';
  try {
    if (!env.DB || !env.GALERIES) throw new Erreur(503, 'La boutique n’est pas encore configurée.');
    const base = preparerBase(env, url.origin);
    ctx.waitUntil(base.catch(() => {})); // va au bout même si le visiteur quitte la page
    await base;
    if (a === 'm' && lecture) return await image(env, b, c);
    const emails = () => ctx.waitUntil(envoyerConfirmations(env, url.origin).then(() => envoyerAccuses(env)).catch((e) => console.error('Emails', e))); // après la réponse, sans faire attendre
    if (a === 'api') { const rep = await api(request, env, b, url); if (b === 'stripe' || b === 'retracter') emails(); return rep; }
    if (!lecture) throw new Erreur(405, 'Méthode refusée');
    if (a === 'telecharger') return await telecharger(request, env, b, c);
    const r = await lireReglages(env);
    if (a === 'commande' && b) { const rep = await pageCommande(env, url, r, b); emails(); return rep; }
    if (a === 'suivi') return await pageSuivi(env, url);
    if (a === 'retractation') return await pageRetractation(env, url, r); // ouverte même quand la boutique est fermée
    if (a === 'conditions') return await gabarit(env, url, 'Conditions de vente', `<section class="page b-page">${RETOUR}<h1 class="titre-page">Conditions de vente</h1><div class="b-conditions">${conditionsHtml(r)}</div></section>`);
    if (!boutiqueOuverte(r)) return await gabarit(env, url, r.titre, vide('La boutique est fermée', 'Elle rouvrira pour la prochaine sortie.', '/', 'Voir mes travaux').replace('</section>', SUIVRE + '</section>'));
    if (a === 'paiement-test' && b) return await pagePaiementTest(env, url, b);
    if (a === 'panier') return await pagePanier(env, url, r);
    if (!a) return await pageListe(env, url, r);
    if (!b) return await pageProduit(env, url, r, a);
    return await introuvable(env, url);
  } catch (e) {
    if (a === 'api' || a === 'm') return reponseErreur(e);
    if (!e.status) console.error(e);
    try { return await gabarit(env, url, 'Boutique', vide('Oups', e.status ? e.message : 'La boutique a un souci technique. Réessayez dans un instant.', '/boutique', 'Retour à la boutique'), { status: e.status || 500 }); }
    catch { return reponseErreur(e); }
  }
}

// ─── Habillage du site ───
async function gabarit(env, url, titre, contenu, { status = 200, description = 'Zines, tirages photo et presets de Kilian Aiello.', image = '', prive = false } = {}) {
  const r = await env.ASSETS.fetch(new Request(url.origin + '/boutique-gabarit/'));
  if (!r.ok) throw new Error('gabarit absent');
  const valeurs = { TITRE: esc(titre), DESCRIPTION: esc(description), CONTENU: contenu };
  const n = numeroUnique();
  let html = (await r.text())
    .replace(/<script(?=[\s>])/g, `<script nonce="${n}"`) // seulement ceux de l'habillage : le contenu arrive après
    .replace(/@@(TITRE|DESCRIPTION|CONTENU)@@/g, (_, k) => valeurs[k])
    .replaceAll('/boutique-gabarit/', esc(url.pathname))
    .replace('@@VERSION@@', VERSION_BOUTIQUE);
  if (image) html = html.replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${esc(url.origin + image)}">`).replace(/\s*<meta property="og:image:(width|height)"[^>]*>/g, '');
  const h = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'content-security-policy': regleScripts(n) };
  if (prive || status !== 200) h['x-robots-tag'] = 'noindex';
  if (prive) { h['referrer-policy'] = 'no-referrer'; }
  return new Response(html, { status, headers: h });
}
const RETOUR = '<a class="b-retour" href="/boutique"><span aria-hidden="true">←</span> Boutique</a>';
const vide = (titre, texte, lien, bouton) => `<section class="page perdu"><h1 class="titre-page">${esc(titre)}</h1><p class="chapeau">${esc(texte)}</p><a class="lien" href="${lien}">${esc(bouton)}</a></section>`;
const SUIVRE = '<a class="lien" href="/boutique/suivi">Suivre ma commande</a>';
const introuvable = (env, url) => gabarit(env, url, 'Article introuvable', vide('Article introuvable', 'Il n’est plus en vente, ou l’adresse a changé.', '/boutique', 'Retour à la boutique'), { status: 404 });

const photo = (i, alt, sizes, premier) => `<img src="/boutique/m/${i.id}/grand" srcset="/boutique/m/${i.id}/mini ${mini(i)}w, /boutique/m/${i.id}/grand ${i.l}w" sizes="${sizes}" width="${i.l}" height="${i.h}" alt="${esc(alt)}"${premier ? ' fetchpriority="high"' : ' loading="lazy"'}>`;
const mini = (i) => Math.round(i.l * Math.min(1, 900 / Math.max(i.l, i.h)));

function aPartirDe(p) {
  const l = p.variantes.map((v) => v.prix), min = Math.min(...l);
  return (Math.max(...l) > min ? 'Dès ' : '') + prix(min);
}
// Zines et tirages : la livraison s'ajoute, et dépend de l'adresse
const plusPort = (p) => (p.type === 'numerique' ? '' : ' + frais de livraison');
// « Édition de 50 exemplaires, il en reste 12 »
function dispo(v) {
  if (v.stock === 0) return 'Épuisé';
  const reste = v.stock === null || v.stock === v.edition ? '' : v.stock === 1 ? 'dernier exemplaire' : `il en reste ${v.stock}`;
  if (!v.edition) return v.stock !== null && v.stock <= 5 ? reste[0].toUpperCase() + reste.slice(1) : '';
  return `Édition de ${v.edition} exemplaires${reste ? ', ' + reste : ''}`;
}

async function pageListe(env, url, r) {
  const produits = await lireProduits(env);
  const liste = produits.map((p, i) => {
    const fini = epuise(p), v = p.variantes.length === 1 ? dispo(p.variantes[0]) : '';
    return `<li class="b-article planche"><a href="/boutique/${esc(p.slug)}">
      ${p.images[0] ? `<span class="b-photo${p.images[0].h > p.images[0].l ? ' haute' : ''}">${photo(p.images[0], p.titre, '(max-width: 760px) 92vw, 45vw', i === 0)}</span>` : ''}
      <span class="b-legende"><strong>${esc(p.titre)}</strong><span>${TYPES[p.type] ? `${TYPES[p.type]}, ${(fini ? 'Épuisé' : aPartirDe(p) + plusPort(p)).replace(/^[DÉ]/, (x) => x.toLowerCase())}` : fini ? 'Épuisé' : aPartirDe(p) + plusPort(p)}</span>${v && !fini ? `<span class="b-gris">${v}</span>` : ''}</span></a></li>`;
  }).join('');
  return gabarit(env, url, r.titre, `<section class="b-liste-page">
    <h1 class="titre-travaux">${esc(r.titre)}</h1>
    ${r.intro ? `<div class="chapeau b-intro">${paragraphes(r.intro)}</div>` : ''}
    ${produits.length ? `<ul class="b-liste">${liste}</ul>` : '<p class="chapeau">Rien en vente pour le moment.</p>'}
    <p class="b-bas">${SUIVRE}<a class="lien" href="/boutique/conditions">Conditions de vente</a></p></section>`, { image: produits[0]?.images[0] ? `/boutique/m/${produits[0].images[0].id}/grand` : '' });
}

async function pageProduit(env, url, r, slug) {
  const p = (await lireProduits(env)).find((x) => x.slug === slug);
  if (!p) return introuvable(env, url);
  const premiere = p.variantes.find((v) => v.stock !== 0) || p.variantes[0];
  const fini = epuise(p);
  const choix = p.variantes.length > 1 ? `<fieldset class="b-choix"><legend>Format</legend>${p.variantes.map((v) => `
      <label><input type="radio" name="variante" value="${v.id}" data-prix="${prix(v.prix)}" data-dispo="${esc(dispo(v))}" data-max="${maxParCommande(p, v)}"${v === premiere ? ' checked' : ''}${v.stock === 0 ? ' disabled' : ''}><span>${esc(v.nom)}</span></label>`).join('')}</fieldset>`
    : `<input type="hidden" name="variante" value="${premiere.id}" data-max="${maxParCommande(p, premiere)}">`;
  // Le règlement européen sur la sécurité des produits demande ces deux adresses sur la fiche
  const v = r.vendeur, ue = [v.ue_nom, v.ue_adresse, v.ue_contact].filter(Boolean).join(', ');
  const fiche = [...p.details, ...(p.type === 'numerique' || !v.rue ? [] : [{ nom: 'Fabriqué et vendu par', valeur: `Kilian Aiello, ${adresseVendeur(v)}, ${CONTACT}` }]), ...(p.type === 'numerique' || !v.ue_nom ? [] : [{ nom: 'Responsable dans l’UE', valeur: ue }])];
  const jsonld = { '@context': 'https://schema.org', '@type': 'Product', name: p.titre, description: p.texte.replace(/\*/g, ''), image: p.images.map((i) => `${url.origin}/boutique/m/${i.id}/grand`),
    offers: p.variantes.map((v) => ({ '@type': 'Offer', price: (v.prix / 100).toFixed(2), priceCurrency: 'CHF', availability: 'https://schema.org/' + (v.stock === 0 ? 'SoldOut' : 'InStock'), url: url.origin + '/boutique/' + p.slug })) };
  return gabarit(env, url, p.titre, `<article class="b-produit${p.images.length ? '' : ' sans-photo'}">
    ${RETOUR}
    ${p.images.length ? `<div class="b-photos">${p.images.map((i, k) => `<figure class="planche b-photo${i.h > i.l ? ' haute' : ''}">${photo(i, `${p.titre}, image ${k + 1}`, '(max-width: 760px) 92vw, 56vw', k === 0)}</figure>`).join('')}</div>` : ''}
    <div class="b-infos"><div class="b-colle">
      <p class="b-type">${esc(TYPES[p.type] || '')}</p>
      <h1 class="titre-page b-titre">${esc(p.titre)}</h1>
      <p class="b-prix"><span data-prix>${prix(premiere.prix)}</span>${plusPort(p) ? `<small>${plusPort(p)}</small>` : ''}</p>
      <div class="b-texte">${paragraphes(p.texte)}</div>
      <form class="b-achat" data-achat data-limite="${maxDuProduit(p)}">
        ${choix}
        <p class="b-dispo" data-dispo aria-live="polite">${dispo(premiere)}</p>
        <div class="b-ajout">
        ${fini || p.type === 'numerique' ? '' : '<div class="b-qte" role="group" aria-label="Quantité"><button type="button" data-pas="-1" aria-label="Un de moins" disabled>−</button><span data-nombre aria-live="polite">1</span><button type="button" data-pas="1" aria-label="Un de plus">+</button></div>'}
        <button class="bouton-plein" type="submit"${fini ? ' disabled' : ''}>${fini ? 'Épuisé' : 'Ajouter au panier <span aria-hidden="true">→</span>'}</button></div>
        ${p.max_commande && p.type !== 'numerique' ? `<p class="b-note">${p.max_commande} exemplaire${p.max_commande > 1 ? 's' : ''} au maximum par commande.</p>` : ''}
        <p class="b-plein" data-plein role="status" hidden>Vous avez déjà le maximum dans votre panier.</p>
        <a class="lien b-vers-panier" href="/boutique/panier" hidden>Voir le panier</a>
      </form>
      ${fiche.length ? `<dl class="fiche">${fiche.map((d) => `<div><dt>${esc(d.nom)}</dt><dd>${esc(d.valeur)}</dd></div>`).join('')}</dl>` : ''}
      <p class="b-note">${p.type === 'numerique' ? 'Téléchargement immédiat après le paiement.' : 'Les frais de livraison sont calculés dans le panier, selon votre adresse.'}</p>
    </div></div></article>
    <script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>`,
  { description: p.texte.replace(/\*/g, '').replace(/\s+/g, ' ').slice(0, 160), image: p.images[0] ? `/boutique/m/${p.images[0].id}/grand` : '' });
}

async function pagePanier(env, url, r) {
  const mode = modeDe(await cleStripe(env));
  return gabarit(env, url, 'Panier', `<section class="page b-page" data-panier>${RETOUR}
    <h1 class="titre-page">Panier</h1>
    ${mode === 'reel' ? '' : `<p class="b-essai">Boutique en test : aucun vrai paiement, rien ne sera envoyé.${mode === 'test' ? ' Carte de test : 4242 4242 4242 4242, une date future et trois chiffres au choix.' : ''}</p>`}
    <div data-contenu class="b-panier"><p class="chapeau">Un instant…</p></div>
    <form class="b-caisse" data-caisse hidden>
      <fieldset class="b-livraison" data-livraison data-regions="${PAYS_AVEC_REGION.join(' ')}"><legend data-legende>Adresse de livraison</legend><div class="champs">
        <label class="champ champ-large"><span>Pays</span><select name="pays" autocomplete="shipping country" required><option value="">Choisir…</option>${paysLivres(r).map((p) => `<option value="${p.code}">${esc(p.nom)}</option>`).join('')}<option value="XX">Mon pays n’est pas dans la liste</option></select></label>
        <label class="champ champ-large"><span>Prénom et nom</span><input name="nom" autocomplete="shipping name" maxlength="120" required></label>
        <label class="champ champ-large"><span>Rue et numéro</span><input name="rue" autocomplete="shipping address-line1" maxlength="120" required></label>
        <label class="champ champ-large"><span>Complément (facultatif)</span><input name="complement" autocomplete="shipping address-line2" maxlength="120"></label>
        <label class="champ"><span>Code postal</span><input name="npa" autocomplete="shipping postal-code" maxlength="16" required></label>
        <label class="champ"><span>Ville</span><input name="ville" autocomplete="shipping address-level2" maxlength="80" required></label>
        <label class="champ champ-large" data-region hidden><span>Région ou État</span><input name="region" autocomplete="shipping address-level1" maxlength="80" disabled required></label></div></fieldset>
      <div class="b-recap" data-recap></div></form>
    <noscript><p class="chapeau">Le panier a besoin de JavaScript.</p></noscript></section>`, { prive: true });
}

const lignesCommande = (articles, c, liens) => `<ul class="b-lignes">${articles.map((x) => `<li><span><strong>${esc(x.titre)}</strong>${x.nom ? `, ${esc(x.nom)}` : ''}${x.qte > 1 ? ` × ${x.qte}` : ''}</span><span>${prix(x.prix * x.qte)}</span>
  ${liens && x.type === 'numerique' ? `<div class="b-telecharger"><a class="bouton-plein" href="/boutique/telecharger/${c.jeton}/${x.id}" download>Télécharger <span aria-hidden="true">↓</span></a></div>` : ''}</li>`).join('')}
  ${c.pays ? `<li><span>Livraison : ${esc(nomPays(c.pays))}</span><span>${prix(c.port)}</span></li>` : ''}
  <li class="b-total"><strong>Total</strong><strong>${prix(c.total)}</strong></li></ul>`;

const adresseEnLigne = (c) => {
  const a = JSON.parse(c.adresse || '{}');
  return [c.nom, a.line1, a.line2, [a.postal_code, a.city].filter(Boolean).join(' '), a.state, nomPays(c.pays)].filter(Boolean).join(', ');
};

async function pagePaiementTest(env, url, jeton) {
  const c = await commandeParJeton(env, jeton);
  if (!c || c.mode !== 'demo') return introuvable(env, url);
  if (c.etat !== 'attente') return Response.redirect(`${url.origin}/boutique/commande/${c.jeton}`, 303);
  return gabarit(env, url, 'Paiement de test', `<section class="page b-page">
    <h1 class="titre-page">Paiement de test</h1>
    <p class="chapeau">Aucun argent ne circule ici. Une fois Stripe relié, cette page est remplacée par sa page de paiement (carte, TWINT).</p>
    ${lignesCommande(await articlesDe(env, c.jeton), c)}
    ${c.pays ? `<p class="b-note">Livraison : ${esc(adresseEnLigne(c))}</p>` : ''}
    <form class="formulaire b-test" data-paiement-test="${c.jeton}"><div class="champs">
      ${c.pays ? '' : '<label class="champ"><span>Nom</span><input name="nom" value="Camille Exemple" required></label>'}
      <label class="champ"><span>Email</span><input name="email" type="email" autocomplete="email" placeholder="Votre adresse" required></label></div>
      <button class="bouton-plein" type="submit">Simuler le paiement de ${prix(c.total)}</button>
      <a class="lien" href="/boutique/panier?annule=${c.jeton}">Simuler un abandon</a>
      <p class="formulaire-etat" role="status"></p></form></section>`, { prive: true });
}

async function pageSuivi(env, url) {
  return gabarit(env, url, 'Suivre ma commande', `<section class="page b-page">${RETOUR}
    <h1 class="titre-page">Suivre ma commande</h1>
    <p class="chapeau">Entrez le numéro de votre commande et l’email donné au moment du paiement.</p>
    <form class="formulaire b-test" data-suivi><div class="champs">
      <label class="champ"><span>Numéro de commande</span><input name="numero" placeholder="KA-1234" autocomplete="off" autocapitalize="characters" maxlength="20" required value="${esc((url.searchParams.get('numero') || '').slice(0, 20))}"></label>
      <label class="champ"><span>Email</span><input name="email" type="email" autocomplete="email" maxlength="200" required></label></div>
      <button class="bouton-plein" type="submit">Voir ma commande <span aria-hidden="true">→</span></button>
      <p class="formulaire-etat" role="status"></p></form>
    <p class="b-note">Vous ne retrouvez pas votre numéro ? <a href="/contact/">Écrivez-moi</a>.</p>
    <noscript><p class="chapeau">Cette page a besoin de JavaScript.</p></noscript></section>`, { prive: true });
}

async function pageRetractation(env, url, r) {
  const accuse = (await lireEmails(env)).cle ? 'Vous recevrez un accusé de réception par email. ' : '';
  return gabarit(env, url, 'Renoncer au contrat', `<section class="page b-page">${RETOUR}
    <h1 class="titre-page">Renoncer au contrat</h1>
    <p class="chapeau">Si vous habitez dans l’Union européenne, en Islande, au Liechtenstein, en Norvège ou au Royaume-Uni, vous pouvez changer d’avis pendant 14 jours, sans donner de raison.</p>
    <form class="formulaire b-test" data-retractation><div data-etape="1"><div class="champs">
      <label class="champ"><span>Votre nom</span><input name="nom" autocomplete="name" maxlength="120" required></label>
      <label class="champ"><span>Numéro de commande</span><input name="numero" placeholder="KA-1234" autocomplete="off" autocapitalize="characters" maxlength="20" required value="${esc((url.searchParams.get('numero') || '').slice(0, 20))}"></label>
      <label class="champ champ-large"><span>Email donné au moment du paiement</span><input name="email" type="email" autocomplete="email" maxlength="200" required></label>
      <label class="champ champ-large"><span>Seulement certains articles ? Lesquels (facultatif)</span><input name="articles" maxlength="300"></label></div>
      <button class="bouton-plein" type="submit">Continuer <span aria-hidden="true">→</span></button></div>
      <div data-etape="2" hidden><p class="b-numero" tabindex="-1">Vérifiez, puis confirmez</p><ul class="b-lignes" data-resume></ul>
      <button class="bouton-plein" type="submit">Confirmer la rétractation</button><button class="lien b-modifier" type="button" data-modifier>Modifier</button></div>
      <p class="formulaire-etat" role="status"></p></form>
    <div data-recu hidden></div>
    <p class="b-note">${accuse}Le délai, le remboursement et les exceptions sont expliqués dans les <a href="/boutique/conditions">conditions de vente</a>. Vous pouvez aussi m’écrire à <a href="mailto:${CONTACT}">${CONTACT}</a>, ou par courrier : Kilian Aiello, ${esc(adresseVendeur(r.vendeur))}.</p>
    <noscript><p class="chapeau">Cette page a besoin de JavaScript. Écrivez-moi à ${CONTACT}.</p></noscript></section>`, { prive: true });
}

async function pageCommande(env, url, r, jeton) {
  let c = await commandeParJeton(env, jeton);
  if (!c) return introuvable(env, url);
  c = await verifierPaiement(env, c);
  if (c.etat === 'abandonnee') return gabarit(env, url, 'Commande abandonnée', vide('Commande abandonnée', 'Le paiement n’a pas été fait. Rien n’a été débité.', '/boutique/panier', 'Retour au panier'), { prive: true });
  if (c.etat === 'attente') return gabarit(env, url, 'Paiement en cours', `<section class="page perdu" data-attente><h1 class="titre-page">Paiement en cours</h1><p class="chapeau">J’attends la confirmation du paiement. Cette page se met à jour toute seule.</p></section>`, { prive: true });
  const articles = await articlesDe(env, c.jeton);
  const recues = (await env.DB.prepare('SELECT recue_le FROM boutique_retractations WHERE commande = ? ORDER BY recue_le').bind(c.jeton).all()).results;
  const etats = { a_envoyer: 'Votre paiement est confirmé. Je prépare votre colis.', envoyee: 'Votre colis est parti.', terminee: 'Votre paiement est confirmé. Votre fichier est prêt.', remboursee: 'Cette commande a été remboursée.' };
  return gabarit(env, url, 'Commande ' + numero(c), `<section class="page b-page" data-commande="${c.jeton}">
    <h1 class="titre-page">${c.etat === 'remboursee' ? 'Remboursée' : 'Merci !'}</h1>
    <p class="chapeau">${etats[c.etat]}</p>
    ${c.mode === 'reel' ? '' : '<p class="b-essai">Commande de test : rien n’a été débité, rien ne sera envoyé.</p>'}
    <p class="b-numero">Commande ${numero(c)}</p>
    ${lignesCommande(articles, c, c.etat !== 'remboursee')}
    ${c.pays ? `<p class="b-note">Livraison : ${esc(adresseEnLigne(c))}</p>` : ''}
    ${c.suivi ? `<p class="b-note">Numéro de suivi : ${esc(c.suivi)}</p>` : ''}
    ${lienSuivi(c.suivi) ? `<p class="b-actions"><a class="bouton-plein" href="${esc(lienSuivi(c.suivi))}" target="_blank" rel="noopener noreferrer">Suivre le colis <span aria-hidden="true">→</span></a></p>` : ''}
    ${recues.map((x) => `<p class="b-note">Votre rétractation a été reçue le ${esc(dateSuisse(x.recue_le))}.</p>`).join('')}
    ${peutSeRetracter(c, articles) ? `<p class="b-note">Vous changez d’avis ? Vous avez 14 jours : <a href="/boutique/retractation?numero=${numero(c)}">Renoncer au contrat ici</a>.</p>` : ''}
    <p class="b-note b-retrouver">Cette page vous permet de suivre la commande${articles.some((x) => x.type === 'numerique') ? ' et de retélécharger votre fichier' : ''}. Pour la retrouver, gardez son lien, ou passez par <a href="/boutique/suivi?numero=${numero(c)}">Suivre ma commande</a> avec votre numéro et votre email.</p>
    <p class="b-actions"><button class="bouton-plein" type="button" data-copier-lien>Copier le lien</button><a class="lien" href="/contact/">Une question ? M’écrire</a></p></section>`, { prive: true });
}

// ─── Fichiers ───
async function image(env, id, taille) {
  if (!/^[a-z0-9]{12}$/.test(id || '') || !['grand', 'mini'].includes(taille)) throw new Erreur(404, 'Introuvable');
  const o = await env.GALERIES.get(`boutique/images/${id}/${taille}`);
  if (!o) throw new Erreur(404, 'Introuvable');
  return new Response(o.body, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', etag: o.httpEtag } });
}

async function telecharger(request, env, jeton, articleId) {
  if (/prefetch/.test(request.headers.get('sec-purpose') || '')) return new Response(null, { status: 503 }); // pas compté comme un téléchargement
  const a = await env.DB.prepare(`SELECT a.*, c.etat, c.mode FROM boutique_articles a JOIN boutique_commandes c ON c.jeton = a.commande
    WHERE a.id = ? AND a.commande = ? AND a.type = 'numerique'`).bind(articleId || '', jeton || '').first();
  if (!a || !['a_envoyer', 'envoyee', 'terminee'].includes(a.etat)) throw new Erreur(404, 'Ce téléchargement n’existe pas ou n’est pas encore payé.');
  // Commande de test (faux paiement ou carte de test) : un fichier témoin, jamais le vrai
  if (a.mode !== 'reel') return new Response(`Commande de test : le téléchargement marche.\nLe vrai fichier (${a.titre}) n'est donné qu'après un vrai paiement.\n`, { headers: {
    'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff', 'content-disposition': 'attachment; filename="TEST.txt"', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer',
  } });
  const o = await env.GALERIES.get('boutique/fichiers/' + a.produit);
  if (!o) throw new Erreur(404, 'Le fichier n’est plus là. Écrivez-moi et je vous le renvoie.');
  if (request.method === 'GET') {
    const ok = await env.DB.prepare('UPDATE boutique_articles SET telechargements = telechargements + 1 WHERE id = ? AND telechargements < ?').bind(a.id, TELECHARGEMENTS_MAX).run();
    if (!ok.meta.changes) throw new Erreur(403, 'Ce lien a déjà servi de nombreuses fois. Écrivez-moi si vous avez encore besoin du fichier.');
  }
  const p = await env.DB.prepare('SELECT fichier_nom FROM boutique_produits WHERE id = ?').bind(a.produit).first();
  const nom = p?.fichier_nom || decodeURIComponent(o.customMetadata?.nom || 'fichier');
  return new Response(o.body, { headers: {
    'content-type': 'application/octet-stream', 'content-length': String(o.size), 'x-content-type-options': 'nosniff',
    'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(nom)}`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer',
  } });
}

// ─── Données ───
async function api(request, env, action, url) {
  const m = request.method;
  if (action === 'vitrine' && m === 'GET') return json(await vitrine(env), 200, { 'cache-control': 'public, max-age=60' });
  if (m !== 'POST') throw new Erreur(404, 'Introuvable');

  // Stripe prévient d'un paiement. On ne croit pas le message : on redemande l'état du paiement à Stripe.
  if (action === 'stripe') {
    const evt = await corps(request);
    const session = String(evt.data?.object?.id || '');
    const c = session.startsWith('cs_') && await env.DB.prepare('SELECT * FROM boutique_commandes WHERE stripe_session = ?').bind(session).first();
    if (c) {
      const apres = await verifierPaiement(env, c);
      if (apres.etat === 'attente') return json({ erreur: 'à réessayer' }, 503); // Stripe rappellera
    }
    return json({ ok: true });
  }

  const b = await corps(request);
  if (action === 'annuler') {
    const c = await commandeParJeton(env, b.commande);
    if (c) await verifierPaiement(env, c, { abandon: true });
    return json({ ok: true });
  }
  // Première ouverture de la page « Merci » : Kilian est prévenu par email
  if (action === 'annoncer') {
    const r = await env.DB.prepare("UPDATE boutique_commandes SET annoncee = 1 WHERE jeton = ? AND annoncee = 0 AND payee_le <> '' RETURNING *").bind(String(b.commande)).first();
    if (!r) return json({ premiere: false });
    const articles = await articlesDe(env, r.jeton);
    const sujet = `${r.mode === 'reel' ? '' : '[TEST] '}Nouvelle commande ${numero(r)}`;
    const message = `${articles.map((x) => `${x.qte} × ${x.titre}${x.nom ? ' ' + x.nom : ''}`).join(', ')}\nTotal : ${prix(r.total)}\n\nLe détail et l'adresse : ${url.origin}/g/boutique`;
    return json({ premiere: true, ...(await avertir(env, sujet, message)) });
  }

  // Suivre ma commande : les numéros se suivent et se devinent, donc il faut aussi l'email. Même réponse quelle que soit l'erreur.
  if (action === 'suivi') {
    await limiter(env, request, 'suivi', 10);
    const reussi = await limiterEmail(env, emailDe(b)); // et par email, d'où que viennent les demandes
    const c = await commandeDe(env, b);
    if (!c) throw new Erreur(404, 'Aucune commande avec ce numéro et cet email. Vérifiez les deux, puis réessayez.');
    await reussi();
    return json({ url: '/boutique/commande/' + c.jeton });
  }

  // Rétractation, deuxième étape : le client a confirmé. Mêmes contrôles et même limite que « Suivre ma commande ».
  if (action === 'retracter') {
    await limiter(env, request, 'suivi', 10);
    const t = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
    const nom = t(b.nom, 120);
    if (!nom) throw new Erreur(422, 'Il manque votre nom.');
    const reussi = await limiterEmail(env, emailDe(b)), c = await commandeDe(env, b);
    if (!c) throw new Erreur(404, `Aucune commande avec ce numéro et cet email. Vérifiez les deux, ou écrivez-moi à ${CONTACT} : votre message compte aussi.`);
    await reussi();
    const x = { id: aleatoire(16), commande: c.jeton, nom, email: c.email, articles: t(b.articles, 300), recue_le: maintenant() };
    const ok = await env.DB.prepare(`INSERT INTO boutique_retractations (id, commande, nom, email, articles, recue_le)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM boutique_retractations WHERE commande = ?2) < 5`).bind(...Object.values(x)).run();
    if (!ok.meta.changes) throw new Erreur(409, `Votre rétractation est déjà enregistrée. Pour la compléter, écrivez-moi à ${CONTACT}.`);
    const lignes = texteRetractation(x, c);
    return json({ lignes, email: c.mode === 'reel' && !!(await lireEmails(env)).cle, ...(await avertir(env, `${c.mode === 'reel' ? '' : '[TEST] '}Rétractation, commande ${numero(c)}`, `${lignes.join('\n')}\n\nÀ rembourser dans les 14 jours. Tu peux attendre le retour de l'article.\n${url.origin}/g/boutique`)) });
  }

  const r = await lireReglages(env);
  if (!boutiqueOuverte(r)) throw new Erreur(403, 'La boutique est fermée.');
  if (action === 'devis') {
    await nettoyerAttentes(env);
    return json(await chiffrer(env, b, r));
  }
  if (action === 'commander') {
    await limiter(env, request, 'commander', 12);
    await nettoyerAttentes(env);
    const d = await chiffrer(env, b, r);
    if (!d.lignes.length) throw new Erreur(409, 'Votre panier est vide.', { devis: d });
    if (d.sansPays) throw new Erreur(422, 'Choisissez votre pays.', { champ: 'pays' });
    if (d.erreurPort) throw new Erreur(409, d.erreurPort, { devis: d });
    if (d.messages.length || d.total !== b.total) throw new Erreur(409, d.messages[0] || 'Un prix a changé. Vérifiez le nouveau total.', { devis: d });
    const livraison = d.physique ? lireAdresse(b.adresse, d.pays) : null;
    if (b.accepte !== true) throw new Erreur(422, 'Il faut accepter les conditions de vente.', { champ: 'accepte' });
    if (d.renonciation && b.renonce !== true) throw new Erreur(422, 'Cochez cette case pour recevoir votre fichier tout de suite.', { champ: 'renonce' });
    const cle = await cleStripe(env), mode = modeDe(cle);
    const c = await creerCommande(env, mode, d, livraison, { conditions: maintenant(), renonciation: d.renonciation });
    if (mode === 'demo') return json({ url: '/boutique/paiement-test/' + c.jeton });
    try { return json({ url: await creerSession(env, cle, url.origin, c, d) }); }
    catch (e) {
      await liberer(env, c);
      console.error(e.message);
      throw new Erreur(502, 'Le paiement ne répond pas. Réessayez dans un instant.');
    }
  }
  if (action === 'payer-test') {
    const c = await commandeParJeton(env, b.commande);
    if (!c || c.mode !== 'demo') throw new Erreur(404, 'Introuvable');
    if (await cleStripe(env)) throw new Erreur(403, 'Le paiement de test n’est plus disponible.');
    const t = (x) => String(x || '').trim().slice(0, 200);
    await payer(env, c, { nom: t(b.nom), email: t(b.email) });
    return json({ url: '/boutique/commande/' + c.jeton });
  }
  throw new Erreur(404, 'Introuvable');
}

const emailDe = (b) => String(b.email || '').trim().slice(0, 200);
async function commandeDe(env, b) {
  const n = String(b.numero || '').match(/^\s*(?:KA)?[\s-]*(\d{4,9})\s*$/i), email = emailDe(b);
  return n && email && env.DB.prepare("SELECT * FROM boutique_commandes WHERE id = ? AND email <> '' AND lower(email) = lower(?) AND etat NOT IN ('attente', 'abandonnee')").bind(Number(n[1]) - 1000, email).first();
}
// Email à Kilian. Resend pas encore relié : c'est le navigateur qui l'envoie par Web3Forms. Un échec ne bloque rien, tout est dans le dashboard.
async function avertir(env, sujet, message) {
  try { return (await prevenirKilian(env, sujet, message, { de: 'Boutique' })) ? {} : { relais: { sujet, message } }; }
  catch (e) { console.error('Emails', e.message); return {}; }
}

// Ce que le reste du site a besoin de savoir : afficher « Boutique » dans le menu, et la vente à mettre en avant
async function vitrine(env) {
  const r = await lireReglages(env);
  const ouverte = boutiqueOuverte(r), enVente = ouverte && venteEnCours(r);
  const out = { menu: ouverte && (r.menu === 'toujours' || (r.menu === 'vente' && enVente)), vente: null };
  if (!enVente) return out;
  const v = r.vente;
  const p = v.produit ? (await lireProduits(env)).find((x) => x.id === v.produit) : null;
  const lien = p ? '/boutique/' + p.slug : '/boutique';
  out.vente = {
    fin: v.fin || '', lien, bandeau: v.bandeau ? (v.texte_bandeau || p?.titre || r.titre) : '',
    accueil: !v.accueil ? null : {
      titre: v.titre || p?.titre || r.titre, texte: v.texte, bouton: v.bouton || 'Découvrir',
      infos: p ? [epuise(p) ? 'Épuisé' : aPartirDe(p) + plusPort(p), p.variantes.length === 1 && !epuise(p) ? dispo(p.variantes[0]).toLowerCase() : ''].filter(Boolean).join(', ') : '',
      image: p?.images[0] ? { src: `/boutique/m/${p.images[0].id}/grand`, l: p.images[0].l, h: p.images[0].h } : null,
    },
  };
  return out;
}
