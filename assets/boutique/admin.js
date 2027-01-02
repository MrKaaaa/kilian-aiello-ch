/* Dashboard de la boutique (/g/boutique) : commandes, produits, mise en avant, livraison, réglages. Même mot de passe que les galeries. */
(() => {
  'use strict';
  const app = document.getElementById('app');
  const $ = (s, el = app) => el.querySelector(s), $$ = (s, el = app) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const prix = (c) => (c % 100 ? (c / 100).toFixed(2) : c / 100) + ' CHF';
  const enCentimes = (v) => Math.round(Number(String(v).replace(',', '.')) * 100);
  const nomPays = (c) => { try { return new Intl.DisplayNames(['fr'], { type: 'region' }).of(c); } catch { return c; } };
  const jour = (iso) => new Date(iso).toLocaleDateString('fr-CH', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const PAYS = 'AD AE AG AL AM AO AR AT AU AW AZ BA BB BD BE BF BG BH BJ BM BN BO BR BS BT BW BZ CA CH CI CL CM CN CO CR CV CW CY CZ DE DJ DK DM DO DZ EC EE EG ES ET FI FJ FO FR GA GB GD GE GF GG GH GI GL GM GN GP GR GT GY HK HN HR HU ID IE IL IM IN IQ IS IT JE JM JO JP KE KG KH KR KW KY KZ LA LB LC LI LK LT LU LV MA MC MD ME MG MK MN MO MQ MT MU MV MW MX MY MZ NA NC NE NG NI NL NO NP NZ OM PA PE PF PH PK PL PT PY QA RE RO RS RW SA SC SE SG SI SK SM SN SR SV TG TH TN TR TT TW TZ UA UG US UY UZ VA VN XK ZA ZM'.split(' ');
  const TYPES = { zine: 'Zine, livre', tirage: 'Tirage photo', numerique: 'Fichier à télécharger (preset…)', autre: 'Autre' };
  const ONGLETS = { commandes: 'Commandes', produits: 'Produits', vente: 'Mise en avant', livraison: 'Livraison', export: 'Export', reglages: 'Réglages' };
  const ETATS = { a_envoyer: ['À envoyer', 'orange'], envoyee: ['Envoyée', 'vert'], terminee: ['Téléchargement livré', 'vert'], remboursee: ['Remboursée', ''] };
  let D = null;       // tout ce que renvoie le serveur
  let modifie = false; // formulaire touché mais pas enregistré

  function toast(t) {
    document.querySelectorAll('.g-toast').forEach((x) => x.remove());
    const e = document.createElement('div'); e.className = 'g-toast'; e.textContent = t; document.body.append(e); setTimeout(() => e.remove(), 2700);
  }
  async function api(chemin, methode = 'GET', corps, brut) {
    const r = await fetch((chemin.startsWith('/g/') ? '' : '/g/boutique/api/') + chemin, {
      method: methode, credentials: 'same-origin', headers: corps !== undefined && !brut ? { 'content-type': 'application/json' } : {}, body: corps === undefined ? undefined : brut ? corps : JSON.stringify(corps),
    });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) { connexion(); throw new Error('Connexion nécessaire'); }
    if (!r.ok) throw new Error(d.erreur || 'Erreur réseau');
    return d;
  }
  const charger = async () => { D = await api('tout'); };

  function connexion() { location.href = '/g/connexion?retour=' + encodeURIComponent('/g/boutique' + location.hash); } // page commune aux dashboards

  const exporter = () => window.ecranExport({ app, $, $$, esc, api, charger, toast, cadre, choix, inter, rangeable, modale, donnees: () => D });

  // ─── Navigation : #produits, #produits/<id>… ───
  async function route() {
    const [onglet, id] = location.hash.slice(1).split('/');
    try {
      await charger();
      modifie = false;
      const o = ONGLETS[onglet] ? onglet : 'commandes';
      const p = o === 'produits' && id && D.produits.find((x) => x.id === id);
      if (p) pageProduit(p); else await ({ commandes, produits, vente, livraison, export: exporter, reglages })[o]();
      scrollTo(0, 0);
    } catch (e) { if (e.message !== 'Connexion nécessaire') { toast(e.message); if (!D) app.innerHTML = `<main class="g-vide"><h1>Boutique</h1><p>${esc(e.message)}</p></main>`; } }
  }
  let retourArriere = false;
  addEventListener('hashchange', (ev) => {
    if (retourArriere) { retourArriere = false; return; }
    if (modifie && !confirm('Quitter sans enregistrer ?')) { retourArriere = true; history.back(); return; }
    route();
  });
  addEventListener('beforeunload', (ev) => { if (modifie) { ev.preventDefault(); ev.returnValue = ''; } });

  function cadre(onglet, contenu) {
    const n = D.commandes.filter((c) => c.etat === 'a_envoyer').length;
    app.className = '';
    app.onclick = app.onsubmit = app.oninput = app.onchange = null;
    app.innerHTML = `<header class="a-entete"><nav class="d-nav" aria-label="Dashboards"><a href="/g/site">Site</a><a href="/g/admin">Galeries</a><a class="actif" href="#commandes">Boutique</a></nav><div class="g-actions">
        <a class="g-btn petit" href="/boutique" target="_blank"><span>Voir<span class="d-large"> la boutique</span></span></a></div></header>
      <div class="a-page">
        <nav class="o-onglets" aria-label="Dashboard">${Object.entries(ONGLETS).map(([k, t]) => `<a class="g-onglet${k === onglet ? ' actif' : ''}" style="text-decoration:none" href="#${k}">${t}${k === 'commandes' && n ? ` <span class="n">${n}</span>` : ''}</a>`).join('')}</nav>
        <div class="o-etat"><span class="a-etiquette ${D.ouverte ? 'vert' : ''}">${D.ouverte ? 'Ouverte' : 'Fermée'}</span>
          ${D.en_vente && D.ouverte ? '<span class="a-etiquette vert">Vente en cours</span>' : ''}
          ${D.stripe.mode === 'reel' ? '' : `<span class="a-etiquette orange">Mode test : aucun vrai paiement</span>`}</div>
        ${contenu}</div>`;
    const o = $('.g-onglet.actif'); o.parentElement.scrollLeft = o.offsetLeft - 60; // visible aussi sur téléphone
    app.oninput = () => { modifie = true; };
  }
  const barre = (texte = 'Enregistrer', plus = '') => `<div class="o-bas"><p class="g-erreur" role="alert"></p>${plus}<button class="g-btn plein" type="submit">${texte}</button></div>`;
  const inter = (nom, coche, titre, aide = '') => `<label class="a-interrupteur"><input type="checkbox" name="${nom}"${coche ? ' checked' : ''}><span><b>${titre}</b>${aide ? `<small>${aide}</small>` : ''}</span></label>`;
  const choix = (nom, valeur, options) => `<select class="g-input" name="${nom}">${Object.entries(options).map(([k, t]) => `<option value="${esc(k)}"${k === valeur ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const suffixe = (attrs, valeur, unite) => `<span class="o-suffixe"><input class="g-input" inputmode="decimal" ${attrs} value="${esc(valeur)}"><i>${unite}</i></span>`;
  // Envoi d'un formulaire : bouton bloqué, erreur affichée dans la barre du bas
  function surEnvoi(fn, message = 'Enregistré') {
    app.onsubmit = async (ev) => {
      ev.preventDefault();
      const b = $('.o-bas button[type=submit]'), er = $('.o-bas .g-erreur');
      b.disabled = true; er.textContent = '';
      try { await fn(ev.target); modifie = false; await charger(); toast(message); b.disabled = false; return true; }
      catch (e) { er.textContent = e.message; b.disabled = false; }
    };
  }

  // Glisser pour ranger (souris et doigt)
  function rangeable(liste, poignee, fini) {
    liste.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('button, input') || !ev.target.closest(poignee)) return;
      const el = [...liste.children].find((x) => x.contains(ev.target));
      if (!el) return;
      ev.preventDefault();
      const depart = [...liste.children].indexOf(el);
      el.classList.add('tire');
      const bouge = (e) => {
        const cible = [...liste.children].find((x) => { const r = x.getBoundingClientRect(); return x !== el && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
        if (!cible) return;
        const ordre = [...liste.children];
        cible[ordre.indexOf(cible) > ordre.indexOf(el) ? 'after' : 'before'](el);
      };
      const lache = () => {
        removeEventListener('pointermove', bouge); removeEventListener('pointerup', lache); removeEventListener('pointercancel', lache);
        el.classList.remove('tire');
        if ([...liste.children].indexOf(el) !== depart) fini();
      };
      addEventListener('pointermove', bouge); addEventListener('pointerup', lache); addEventListener('pointercancel', lache);
    });
  }

  // ─── Commandes ───
  function commandes() {
    const adresse = (c) => { const a = c.adresse; return [c.nom, a.line1, a.line2, [a.postal_code, a.city].filter(Boolean).join(' '), a.state, c.pays_nom].filter(Boolean).join('\n'); };
    // Où en sont les emails de cette commande
    const courrier = (c) => (c.etat === 'attente' ? '' : c.email_erreur ? `<small class="o-alerte">Email pas parti : ${esc(c.email_erreur)}</small>` : c.email_confirme || c.email_envoi ? `<small>${[c.email_confirme && 'Confirmation envoyée le ' + jour(c.email_confirme), c.email_envoi && 'départ annoncé le ' + jour(c.email_envoi)].filter(Boolean).join(', ').replace(/^d/, 'D')}</small>` : '');
    const ligne = (c) => {
      const [etat, couleur] = ETATS[c.etat] || ['Paiement en cours', ''];
      return `<div class="o-ligne o-commande" data-c="${c.jeton}"><div class="infos">
        <div class="a-etiquettes" style="margin:0"><b>${c.numero}</b><span class="a-etiquette ${couleur}">${etat}</span>${c.mode === 'reel' ? '' : '<span class="a-etiquette">Test</span>'}</div>
        <span>${c.articles.map((a) => `${a.qte} × ${esc(a.titre)}${a.nom ? ' ' + esc(a.nom) : ''}`).join(', ')}</span>
        <small>${prix(c.total)}${c.pays ? `, dont ${prix(c.port)} de port` : ''}${c.payee_le ? ', le ' + jour(c.payee_le) : ''}${c.email ? ', ' + esc(c.email) : ''}</small>
        ${c.pays && c.nom ? `<span class="o-adresse">${esc(adresse(c))}</span>` : ''}${c.suivi ? `<small>Suivi : ${c.lien_suivi ? `<a href="${esc(c.lien_suivi)}" target="_blank" rel="noopener">${esc(c.suivi)}</a>` : esc(c.suivi)}</small>` : ''}${courrier(c)}</div>
        <div class="actes">${c.etat === 'a_envoyer' ? '<button class="g-btn plein petit" data-a="envoyer">Marquer envoyée</button><button class="g-btn petit" data-a="adresse">Copier l’adresse</button>' : ''}
          ${c.etat === 'attente' ? '' : `<a class="g-btn petit" href="/boutique/commande/${c.jeton}" target="_blank">Page du client</a>`}
          ${c.email && c.etat !== 'remboursee' ? '<button class="g-btn petit" data-a="ecrire">Écrire</button>' : ''}
          ${D.emails.actif && c.email && ['a_envoyer', 'envoyee', 'terminee'].includes(c.etat) ? `<button class="g-btn petit" data-a="email">${c.etat === 'envoyee' ? (c.email_envoi ? 'Renvoyer l’email de départ' : 'Annoncer le départ') : c.email_confirme ? 'Renvoyer la confirmation' : 'Envoyer la confirmation'}</button>` : ''}
          ${c.etat === 'envoyee' ? '<button class="g-btn petit" data-a="retour">Pas encore envoyée</button>' : ''}
          ${['a_envoyer', 'envoyee', 'terminee'].includes(c.etat) ? '<button class="g-btn petit" data-a="rembourser">Rembourser</button>' : ''}</div></div>`;
    };
    // Rétractations à traiter : rembourser la commande la fait disparaître d'ici
    const jeton = (x) => D.commandes.find((c) => c.jeton === x.commande), retraits = D.retractations.filter((x) => !x.traitee_le && jeton(x) && jeton(x).etat !== 'remboursee');
    const avant = (iso) => new Date(Date.parse(iso) + 14 * 864e5).toLocaleDateString('fr-CH', { day: 'numeric', month: 'long' });
    const retrait = (x) => { const c = jeton(x); return `<div class="o-ligne o-commande" data-c="${c.jeton}" data-r="${x.id}"><div class="infos">
        <div class="a-etiquettes" style="margin:0"><b>${c.numero}</b><span class="a-etiquette orange">À rembourser d’ici au ${avant(x.recue_le)}</span>${c.mode === 'reel' ? '' : '<span class="a-etiquette">Test</span>'}</div>
        <span>${esc(x.nom)}, reçue le ${jour(x.recue_le)}</span><span>${esc(x.articles || 'Toute la commande')}</span>${JSON.parse(c.accords || '{}').renonciation ? '<small>Sans le fichier à télécharger : le client a accepté de perdre ce droit.</small>' : ''}
        <small>Commandée le ${jour(c.payee_le)}${c.envoyee_le ? ', envoyée le ' + jour(c.envoyee_le) : ', pas encore envoyée'}, ${esc(nomPays(c.pays_client || c.pays) || 'pays inconnu')}</small>
        ${x.accuse_le ? `<small>Accusé de réception envoyé le ${jour(x.accuse_le)}</small>` : c.mode === 'reel' ? `<small class="o-alerte">Accusé de réception pas parti${x.accuse_erreur ? ' : ' + esc(x.accuse_erreur) : ''}. S’il ne part pas aujourd’hui, écris au client.</small>` : ''}</div>
        <div class="actes"><button class="g-btn plein petit" data-a="rembourser">Rembourser</button><button class="g-btn petit" data-a="ecrire">Écrire</button><button class="g-btn petit" data-a="classer">Classer sans rembourser</button></div></div>`; };
    const a = D.commandes.filter((c) => c.etat === 'a_envoyer'), reste = D.commandes.filter((c) => c.etat !== 'a_envoyer');
    cadre('commandes', `
      ${retraits.length ? `<section class="a-carte"><h2>Rétractations</h2><p class="a-avertissement">Un client européen peut changer d’avis pendant 14 jours. Rends tout ce qu’il a payé, livraison comprise. Tu peux attendre le retour de l’article.</p><div class="o-lignes">${retraits.map(retrait).join('')}</div></section>` : ''}
      <section class="a-carte"><h2>À envoyer</h2>${a.length ? `<div class="o-lignes">${a.map(ligne).join('')}</div>` : '<p style="color:var(--gris)">Rien à envoyer.</p>'}</section>
      ${reste.length ? `<section class="a-carte"><h2>Les autres</h2><div class="o-lignes">${reste.map(ligne).join('')}</div></section>` : ''}
      ${D.commandes.some((c) => c.mode !== 'reel' && c.etat !== 'attente') ? '<p class="a-pied"><button class="a-lien-texte" data-a="vider">Effacer les commandes de test et remettre leur stock</button></p>' : ''}`);
    const mail = (c, sujet, corps) => { location.href = `mailto:${encodeURIComponent(c.email).replace('%40', '@')}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`; };
    app.onclick = async (ev) => {
      const t = ev.target.closest('[data-a]'); if (!t) return;
      const c = D.commandes.find((x) => x.jeton === t.closest('[data-c]')?.dataset.c), lien = c && `${location.origin}/boutique/commande/${c.jeton}`;
      try {
        if (t.dataset.a === 'vider') { if (!confirm('Effacer toutes les commandes de test ? Leurs exemplaires reviennent en stock.')) return; await api('commandes/test', 'DELETE'); }
        if (t.dataset.a === 'adresse') { await navigator.clipboard.writeText(adresse(c)); toast('Adresse copiée'); return; }
        if (t.dataset.a === 'ecrire') { mail(c, `Votre commande ${c.numero}`, `Bonjour,\n\n\n\nLe lien de votre commande : ${lien}\n\nKilian Aiello`); return; }
        if (t.dataset.a === 'email') { t.disabled = true; try { await api(`commandes/${c.jeton}/email`, 'POST', { genre: c.etat === 'envoyee' ? 'envoi' : 'confirmation' }); toast('Email envoyé'); } finally { t.disabled = false; } }
        if (t.dataset.a === 'classer') { if (!confirm('Classer cette rétractation sans rembourser ? À faire seulement si le client n’y a pas droit, ou si c’est déjà réglé.')) return; await api('retractations/' + t.closest('[data-r]').dataset.r, 'PUT'); }
        if (t.dataset.a === 'retour') await api('commandes/' + c.jeton, 'PUT', { etat: 'a_envoyer', suivi: '' });
        if (t.dataset.a === 'rembourser') return rembourser(c);
        if (t.dataset.a === 'envoyer') return envoyer(c, lien, mail);
        await charger(); commandes();
      } catch (e) { toast(e.message); }
    };
  }
  function modale(html) {
    const m = document.createElement('div');
    m.className = 'g-modale';
    m.innerHTML = `<form class="boite" role="dialog" aria-modal="true">${html}</form>`;
    m.addEventListener('click', (ev) => { if (ev.target === m || ev.target.closest('[data-fermer]')) m.remove(); });
    document.body.append(m);
    return m;
  }
  function envoyer(c, lien, mail) {
    const m = modale(`<h3>${c.numero} est partie</h3>
      <label class="g-champ"><span>Numéro de suivi (facultatif)</span><input class="g-input" name="suivi" autocomplete="off" autofocus></label>
      <label class="a-interrupteur"><input type="checkbox" name="prevenir"${c.email && (c.mode === 'reel' || !D.emails.actif) ? ' checked' : ''}><span><b>Prévenir le client</b><small>${D.emails.actif ? `Un email part tout de suite à ${esc(c.email)}, avec le suivi.` : 'Ouvre un email déjà écrit, il ne reste qu’à l’envoyer.'}</small></span></label>
      <div class="boutons"><button class="g-btn" type="button" data-fermer>Annuler</button><button class="g-btn plein" type="submit">Marquer envoyée</button></div>`);
    $('form', m).addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const suivi = ev.target.suivi.value.trim(), prevenir = ev.target.prevenir.checked;
      const b = $('[type=submit]', m); b.disabled = true; // un seul email, même avec un double clic
      try {
        const r = await api('commandes/' + c.jeton, 'PUT', { etat: 'envoyee', suivi, prevenir: prevenir && D.emails.actif });
        m.remove();
        if (r.email) toast(r.email === 'ok' ? 'Envoyée, client prévenu' : 'Envoyée, mais l’email n’est pas parti');
        if (prevenir && !D.emails.actif) mail(c, `Votre commande ${c.numero} est partie`, `Bonjour,\n\nVotre commande ${c.numero} est partie aujourd'hui.${suivi ? `\nNuméro de suivi : ${suivi}` : ''}\n\nVous la retrouvez ici : ${lien}\n\nMerci et à bientôt,\nKilian Aiello`);
        await charger(); commandes();
      } catch (e) { toast(e.message); b.disabled = false; }
    });
  }
  function rembourser(c) {
    const base = 'https://dashboard.stripe.com/' + (c.mode === 'test' ? 'test/' : '');
    // Seulement les articles dont le stock est limité
    const limite = new Set(D.produits.flatMap((p) => p.variantes).filter((v) => v.stock !== null).map((v) => v.id)), aRendre = c.articles.filter((a) => limite.has(a.variante));
    const m = modale(`<h3>Rembourser ${c.numero}</h3>
      ${c.mode === 'demo' ? '<p>Commande de test : il n’y a rien à rembourser.</p>' : `<p>1. Rends l’argent dans Stripe. 2. Reviens ici et confirme. Le lien de téléchargement est alors coupé.</p><div><a class="g-btn" href="${base}payments/${encodeURIComponent(c.stripe_paiement)}" target="_blank" rel="noopener">Ouvrir dans Stripe</a></div>`}
      ${aRendre.length ? `<label class="a-interrupteur"><input type="checkbox" name="restock"${c.etat === 'a_envoyer' ? ' checked' : ''}><span><b>Remettre en stock</b><small>${aRendre.map((a) => `${a.qte} × ${esc(a.titre)}${a.nom ? ' ' + esc(a.nom) : ''}`).join(', ')}.${c.etat === 'envoyee' ? ' À cocher seulement si l’article te revient.' : ''}</small></span></label>` : ''}
      <div class="boutons"><button class="g-btn" type="button" data-fermer>Annuler</button><button class="g-btn plein" type="submit">C’est remboursé</button></div>`);
    $('form', m).addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try { await api('commandes/' + c.jeton, 'PUT', { etat: 'remboursee', suivi: c.suivi, restock: !!ev.target.restock?.checked }); const rendu = ev.target.restock?.checked; m.remove(); await charger(); commandes(); toast(rendu ? 'Remboursée, stock remis' : 'Remboursée'); } catch (e) { toast(e.message); }
    });
  }

  // ─── Produits ───
  const img = (i) => (i ? `<img src="/boutique/m/${i.id}/mini" alt="">` : '<span class="o-sans-image"></span>');
  function produits() {
    const stock = (v) => (v.stock === 0 ? 'épuisé' : `${v.edition ? `sur ${v.edition} ` : ''}en stock`);
    const plein = (v) => !!v.edition && v.stock >= v.edition; // jamais plus que l'édition limitée
    const ligneStock = (p, v) => `<small class="o-stock" data-v="${v.id}"><span>${v.nom ? esc(v.nom) + ' : ' : ''}${prix(v.prix)}${v.stock === null && p.type !== 'numerique' ? ', sans limite de stock' : ''}</span>${v.stock === null ? '' : `<span class="o-pas"><button type="button" data-pas="-1" aria-label="Retirer un exemplaire du stock"${v.stock ? '' : ' disabled'}>−</button><b data-n aria-live="polite">${v.stock}</b><button type="button" data-pas="1" aria-label="Ajouter un exemplaire au stock"${plein(v) ? ' disabled' : ''}>+</button></span><span data-texte>${stock(v)}</span>`}</small>`;
    cadre('produits', `<section class="a-carte"><h2>Produits <button class="g-btn plein petit" data-a="nouveau">+ Nouveau produit</button></h2>
      ${D.produits.length ? `<div class="o-lignes" id="liste">${D.produits.map((p) => `<div class="o-ligne o-produit" data-id="${p.id}"><span class="o-poignee" title="Glisser pour ranger">⋮⋮</span>${img(p.images[0])}
        <div class="o-infos"><a href="#produits/${p.id}"><b>${esc(p.titre)}</b></a>${p.variantes.map((v) => ligneStock(p, v)).join('')}${p.type === 'numerique' && !p.fichier_nom ? '<small>Fichier manquant : pas en vente</small>' : ''}</div>
        <label class="a-interrupteur petit"><input type="checkbox" data-visible${p.visible ? ' checked' : ''}><span>En vente</span></label></div>`).join('')}</div>` : '<p style="color:var(--gris)">Aucun produit pour le moment.</p>'}</section>`);
    app.oninput = null;
    const liste = $('#liste');
    if (liste) rangeable(liste, '.o-poignee', () => api('produits/ordre', 'PUT', { ids: [...liste.children].map((x) => x.dataset.id) }).then(() => toast('Ordre enregistré')).catch((e) => toast(e.message)));
    app.onchange = async (ev) => {
      if (!ev.target.matches('[data-visible]')) return;
      const p = D.produits.find((x) => x.id === ev.target.closest('[data-id]').dataset.id);
      try { await api('produits/' + p.id, 'PUT', { ...p, visible: ev.target.checked, variantes: p.variantes.map((v) => ({ ...v, stock_vu: v.stock })) }); toast(ev.target.checked ? 'En vente' : 'Retiré de la vente'); await charger(); }
      catch (e) { ev.target.checked = !ev.target.checked; toast(e.message); }
    };
    // Chaque clic part tout de suite ; l'affichage reprend le chiffre du serveur quand le dernier est arrivé
    const pas = async (b) => {
      const l = b.closest('[data-v]'), p = D.produits.find((x) => x.id === b.closest('[data-id]').dataset.id), v = p.variantes.find((x) => x.id === l.dataset.v), n = Number(b.dataset.pas);
      const montrer = () => { $('[data-n]', l).textContent = v.stock; $('[data-texte]', l).textContent = stock(v); $('[data-pas="-1"]', l).disabled = v.stock < 1; $('[data-pas="1"]', l).disabled = plein(v); };
      v.stock = Math.min(v.edition || Infinity, Math.max(0, v.stock + n)); montrer();
      l.envois = (l.envois || 0) + 1;
      try { l.recu = (await api(`produits/${p.id}/stock`, 'PUT', { variante: v.id, pas: n })).stock; }
      catch (e) { toast(e.message); await charger().catch(() => {}); if (l.isConnected) produits(); return; }
      if (--l.envois === 0) { v.stock = l.recu; montrer(); toast('Stock enregistré'); }
    };
    app.onclick = (ev) => {
      if (ev.target.closest('[data-pas]')) return pas(ev.target.closest('[data-pas]'));
      if (!ev.target.closest('[data-a=nouveau]')) return;
      const m = modale(`<h3>Nouveau produit</h3><label class="g-champ"><span>Titre</span><input class="g-input" name="titre" required maxlength="100" autofocus></label>
        <label class="g-champ"><span>Type</span>${choix('type', 'zine', TYPES)}</label><p class="g-erreur"></p>
        <div class="boutons"><button class="g-btn" type="button" data-fermer>Annuler</button><button class="g-btn plein" type="submit">Créer</button></div>`);
      $('form', m).addEventListener('submit', async (e) => {
        e.preventDefault();
        try { const { id } = await api('produits', 'POST', { titre: e.target.titre.value, type: e.target.type.value }); m.remove(); location.hash = 'produits/' + id; } catch (er) { $('.g-erreur', m).textContent = er.message; }
      });
    };
  }

  function pageProduit(p) {
    let images = [...p.images];
    const variante = (v) => `<div class="o-variante" data-v="${esc(v.id || '')}" data-vu="${v.stock ?? ''}">
        <label class="g-champ" data-multi><span>Format</span><input class="g-input" data-k="nom" value="${esc(v.nom)}" placeholder="30 × 45 cm"></label>
        <label class="g-champ"><span>Prix</span>${suffixe('data-k="prix"', v.prix / 100, 'CHF')}</label>
        <div class="g-champ" data-stock><span>En stock (vide = sans limite)</span><span class="o-pas grand"><button type="button" data-a="stock" data-pas="-1" aria-label="Un de moins">−</button><input class="g-input" inputmode="numeric" data-k="stock" aria-label="En stock" value="${v.stock ?? ''}"><button type="button" data-a="stock" data-pas="1" aria-label="Un de plus">+</button></span></div>
        <label class="g-champ" data-stock><span>Édition limitée à</span><input class="g-input" inputmode="numeric" data-k="edition" value="${v.edition || ''}" placeholder="non"></label>
        <label class="g-champ" data-au-poids><span>Poids emballé</span>${suffixe('data-k="poids"', v.poids || 200, 'g')}</label>
        <button class="g-btn petit" type="button" data-a="moins-variante" data-multi>Retirer ce format</button></div>`;
    const detail = (d) => `<div class="o-detail"><input class="g-input" data-k="nom" value="${esc(d.nom)}" placeholder="Papier"><input class="g-input" data-k="valeur" value="${esc(d.valeur)}" placeholder="Mat, 230 g"><button type="button" data-a="moins-detail" aria-label="Retirer">×</button></div>`;
    cadre('produits', `<form style="display:grid;gap:14px">
      <section class="a-carte"><h2><span><a href="#produits" style="color:var(--gris);text-decoration:none">Produits</a> / ${esc(p.titre)}</span>${p.visible ? `<a class="g-btn petit" href="/boutique/${esc(p.slug)}" target="_blank">Voir la page</a>` : ''}</h2>
        ${inter('visible', p.visible, 'En vente', 'Décoché : le produit est caché.')}
        <div class="o-deux"><label class="g-champ"><span>Titre</span><input class="g-input" name="titre" value="${esc(p.titre)}" required maxlength="100"></label>
          <label class="g-champ"><span>Type</span>${choix('type', p.type, TYPES)}</label></div>
        <label class="g-champ"><span>Texte</span><textarea class="g-input" name="texte" rows="6">${esc(p.texte)}</textarea><small>*Étoiles* autour des mots = italique. Une ligne vide = nouveau paragraphe.</small></label></section>
      <section class="a-carte"><h2>Photos</h2><div class="o-photos" id="photos"></div>
        <label class="a-depot"><b>Ajouter des photos</b><small>Glisse-les ici ou clique. La première est la couverture.</small><input type="file" accept="image/*" multiple hidden data-photos></label></section>
      <section class="a-carte"><h2>Prix et stock</h2><div id="variantes" style="display:grid;gap:10px">${p.variantes.map(variante).join('')}</div>
        <div><button class="g-btn petit" type="button" data-a="plus-variante">+ Ajouter un format</button></div>
        <label class="g-champ" data-physique><span>Maximum par commande (vide = 20)</span><input class="g-input" inputmode="numeric" name="max_commande" value="${p.max_commande || ''}" placeholder="20" style="max-width:160px"><small>Tous formats confondus. Pour limiter le total vendu, utilise le stock.</small></label></section>
      <section class="a-carte" data-physique><h2>Livraison</h2><label class="g-champ"><span>Prix de la livraison</span>${choix('envoi', p.envoi, { enveloppe: 'Au poids, à plat dans une enveloppe (2 cm d’épaisseur au maximum)', colis: 'Au poids, en colis ou dans un tube', fixe: 'Prix fixe, propre à ce produit' })}<small data-au-poids>Selon le poids emballé et les prix de l’onglet Livraison. Plusieurs exemplaires pèsent plus lourd, donc le prix monte par paliers.</small></label>
        <div class="o-fixes" data-fixe><div class="o-fixe"><span></span><small>Premier exemplaire</small><small>Chaque exemplaire en plus</small></div>
          ${D.reglages.zones.filter((z) => z.active).map((z) => `<div class="o-fixe" data-zone-port="${esc(z.id)}"><b>${esc(z.nom)}</b>${suffixe(`data-k="premier" aria-label="${esc(z.nom)}, premier exemplaire"`, p.port[z.id] ? p.port[z.id].premier / 100 : '', 'CHF')}${suffixe(`data-k="suivant" aria-label="${esc(z.nom)}, chaque exemplaire en plus"`, p.port[z.id] ? p.port[z.id].suivant / 100 : '', 'CHF')}</div>`).join('')}
          <small class="o-aide">Vide = pas livré dans cette zone. 0 = livraison offerte. Si le client prend plusieurs produits à prix fixe, le premier exemplaire le plus cher est compté une seule fois.</small></div>
        <div class="o-apercu" data-apercu aria-live="polite"></div></section>
      <section class="a-carte" data-numerique><h2>Fichier à télécharger</h2><p id="fichier">${p.fichier_nom ? `<b>${esc(p.fichier_nom)}</b>, ${Math.max(1, Math.round(p.fichier_taille / 1000))} ko` : 'Aucun fichier. Le produit ne peut pas être vendu.'}</p>
        <label class="a-depot"><b>${p.fichier_nom ? 'Remplacer le fichier' : 'Choisir le fichier'}</b><small>95 Mo au maximum. Plusieurs fichiers ? Mets-les dans un .zip.</small><input type="file" hidden data-fichier></label>
        ${D.stripe.mode === 'reel' ? '' : '<p class="a-avertissement">En mode test, tout le monde peut « acheter » sans payer. Mets le vrai fichier une fois les vrais paiements activés.</p>'}</section>
      <section class="a-carte"><h2>Détails</h2><div id="details" style="display:grid;gap:8px">${p.details.map(detail).join('')}</div>
        <div><button class="g-btn petit" type="button" data-a="plus-detail">+ Ajouter une ligne</button></div></section>
      ${barre('Enregistrer', '<button class="g-btn danger" type="button" data-a="supprimer">Supprimer</button>')}</form>`);
    const f = $('form');
    const dessiner = () => { $('#photos').innerHTML = images.map((i) => `<figure data-i="${i.id}">${img(i)}<button type="button" data-a="moins-photo" aria-label="Retirer la photo">×</button></figure>`).join(''); };
    const adapter = () => {
      const num = f.type.value === 'numerique', plusieurs = $$('.o-variante').length > 1;
      $$('[data-physique]').forEach((x) => { x.hidden = num; x.style.display = num ? 'none' : ''; });
      $$('[data-numerique]').forEach((x) => { x.style.display = num ? '' : 'none'; });
      $$('[data-multi]').forEach((x) => { x.style.display = plusieurs ? '' : 'none'; });
      const fixe = f.envoi.value === 'fixe';
      $$('[data-fixe]').forEach((x) => { x.style.display = fixe ? '' : 'none'; });
      $$('[data-au-poids]').forEach((x) => { x.style.display = fixe || num ? 'none' : ''; });
      apercu();
    };
    const montant = (x) => { const n = enCentimes(x); return x === '' || Number.isNaN(n) ? 'x' : n; }; // refusé par le serveur, avec un message
    const lirePort = () => {
      const port = { ...p.port }; // les prix des zones désactivées sont gardés
      $$('[data-zone-port]').forEach((x) => {
        const c = (k) => $(`[data-k=${k}]`, x).value.trim();
        if (c('premier') === '') delete port[x.dataset.zonePort]; else port[x.dataset.zonePort] = { premier: montant(c('premier')), suivant: montant(c('suivant')) };
      });
      return port;
    };
    // Tableau « ce que paiera le client », recalculé par le serveur pendant la saisie
    let attente, tour = 0;
    function apercu() {
      clearTimeout(attente);
      if (f.type.value === 'numerique') return;
      attente = setTimeout(async () => {
        if (!f.isConnected) return; // page quittée entre-temps
        const n = ++tour, v = $$('.o-variante'), zone = $('[data-apercu]');
        try {
          const d = await api('apercu-port', 'POST', { envoi: f.envoi.value, port: lirePort(), poids: Number($('[data-k=poids]', v[0]).value), max: Number(f.max_commande.value) || 0 });
          if (n !== tour || !zone.isConnected) return;
          zone.innerHTML = `<b>Ce que paiera le client${v.length > 1 && f.envoi.value !== 'fixe' ? ', pour le premier format' : ''}</b><div><table><thead><tr><th>Exemplaires</th>${d.quantites.map((q) => `<th>${q}</th>`).join('')}</tr></thead><tbody>${d.zones.map((z) => `<tr><th>${esc(z.nom)}</th>${z.prix.map((x) => `<td>${x === null ? '–' : x ? prix(x) : 'offerte'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${d.zones.some((z) => z.prix.includes(null)) ? '<small>– = pas livrable : trop lourd ou pas de prix.</small>' : ''}`;
        } catch (e) { if (n === tour && zone.isConnected) zone.textContent = e.message; }
      }, 350);
    }
    $('form').addEventListener('input', (e) => { if (e.target.closest('[data-physique], .o-variante')) apercu(); });
    dessiner(); adapter();
    rangeable($('#photos'), 'figure', () => { images = $$('#photos figure').map((x) => images.find((i) => i.id === x.dataset.i)); modifie = true; });
    const ajouterPhotos = async (fichiers) => {
      for (const x of fichiers) {
        toast('Envoi de ' + x.name + '…');
        try { images.push(await envoyerPhoto(x)); modifie = true; dessiner(); } catch (e) { toast(x.name + ' : ' + e.message); }
      }
    };
    const depot = $('[data-photos]').closest('.a-depot');
    depot.addEventListener('dragover', (e) => { e.preventDefault(); depot.classList.add('survol'); });
    depot.addEventListener('dragleave', () => depot.classList.remove('survol'));
    depot.addEventListener('drop', (e) => { e.preventDefault(); depot.classList.remove('survol'); ajouterPhotos([...e.dataTransfer.files].filter((x) => x.type.startsWith('image/'))); });
    app.onchange = async (ev) => {
      if (['type', 'envoi'].includes(ev.target.name)) adapter();
      if (ev.target.matches('[data-photos]')) { const l = [...ev.target.files]; ev.target.value = ''; ajouterPhotos(l); }
      if (ev.target.matches('[data-fichier]') && ev.target.files[0]) {
        const x = ev.target.files[0]; ev.target.value = '';
        if (x.size > 95e6) return toast('Fichier trop lourd : 95 Mo au maximum.');
        $('#fichier').textContent = 'Envoi en cours…';
        try { await api(`produits/${p.id}/fichier?nom=${encodeURIComponent(x.name)}`, 'PUT', x, true); $('#fichier').innerHTML = `<b>${esc(x.name)}</b> est en place.`; toast('Fichier enregistré'); }
        catch (e) { $('#fichier').textContent = e.message; }
      }
    };
    app.onclick = async (ev) => {
      const t = ev.target.closest('[data-a]'); if (!t) return;
      const a = t.dataset.a;
      if (a === 'stock') { const i = $('[data-k=stock]', t.parentElement), max = Number($('[data-k=edition]', t.closest('.o-variante')).value) || Infinity, n = Math.min(max, Number(i.value.trim() || 0) + Number(t.dataset.pas)); if (Number.isInteger(n) && n >= 0 && (i.value.trim() || n > 0)) i.value = n; }
      if (a === 'moins-photo') { const id = t.parentElement.dataset.i; images = images.filter((i) => i.id !== id); dessiner(); }
      if (a === 'plus-variante') { const d = $$('.o-variante').at(-1); $('#variantes').insertAdjacentHTML('beforeend', variante({ nom: '', prix: enCentimes($('[data-k=prix]', d).value) || 2000, stock: null, edition: 0, poids: Number($('[data-k=poids]', d).value) || 200 })); adapter(); }
      if (a === 'moins-variante') { t.closest('.o-variante').remove(); adapter(); }
      if (a === 'plus-detail') $('#details').insertAdjacentHTML('beforeend', detail({ nom: '', valeur: '' }));
      if (a === 'moins-detail') t.parentElement.remove();
      if (a === 'supprimer') { if (!confirm(`Supprimer « ${p.titre} » pour toujours ?`)) return; try { await api('produits/' + p.id, 'DELETE'); modifie = false; location.hash = 'produits'; } catch (e) { toast(e.message); } return; }
      modifie = true;
    };
    const ecrit = (x, k) => $(`[data-k=${k}]`, x).value.trim();
    surEnvoi(async () => {
      for (const x of $$('.o-variante')) { const s = Number(ecrit(x, 'stock')), e = Number(ecrit(x, 'edition')); if (e && s > e) throw new Error(`Le stock (${s}) dépasse l’édition limitée à ${e}.`); }
      await api('produits/' + p.id, 'PUT', {
        titre: f.titre.value, slug: p.slug, type: f.type.value, texte: f.texte.value, envoi: f.envoi.value, port: lirePort(), max_commande: Number(f.max_commande.value.trim() || 0), visible: f.visible.checked, images,
        details: $$('.o-detail').map((x) => ({ nom: ecrit(x, 'nom'), valeur: ecrit(x, 'valeur') })),
        variantes: $$('.o-variante').map((x) => ({ id: x.dataset.v, nom: $$('.o-variante').length > 1 ? ecrit(x, 'nom') : '', prix: enCentimes(ecrit(x, 'prix')), poids: Number(ecrit(x, 'poids')), edition: Number(ecrit(x, 'edition') || 0), stock: ecrit(x, 'stock') === '' ? null : Number(ecrit(x, 'stock')), stock_vu: x.dataset.vu === '' ? null : Number(x.dataset.vu) })),
      });
      modifie = false; setTimeout(route, 50);
    });
  }

  // Photo réduite dans le navigateur, en deux tailles
  async function envoyerPhoto(fichier) {
    const src = await createImageBitmap(fichier, { imageOrientation: 'from-image' }).catch(() => { throw new Error('format illisible, essaie en JPEG'); });
    const reduire = (max, q) => new Promise((ok, non) => {
      const e = Math.min(1, max / Math.max(src.width, src.height)), c = document.createElement('canvas');
      c.width = Math.round(src.width * e); c.height = Math.round(src.height * e);
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? ok({ b, l: c.width, h: c.height }) : non(new Error('réduction impossible'))), 'image/jpeg', q);
    });
    const grand = await reduire(1800, 0.84), mini = await reduire(900, 0.8);
    const { id } = await api('images/nouvelle/grand', 'PUT', grand.b, true);
    await api(`images/${id}/mini`, 'PUT', mini.b, true);
    return { id, l: grand.l, h: grand.h };
  }

  // ─── Mise en avant ───
  function vente() {
    const v = D.reglages.vente;
    const local = (iso) => { if (!iso) return ''; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
    cadre('vente', `<form style="display:grid;gap:14px">
      <section class="a-carte"><h2>Période de vente</h2>${inter('active', v.active, 'Mettre une vente en avant', 'Pendant ces dates, le site annonce la vente. Ensuite il redevient normal tout seul.')}
        <div class="o-deux"><label class="g-champ"><span>Début (vide = tout de suite)</span><input class="g-input" type="datetime-local" name="debut" value="${local(v.debut)}"></label>
          <label class="g-champ"><span>Fin (vide = jusqu’à ce que tu l’arrêtes)</span><input class="g-input" type="datetime-local" name="fin" value="${local(v.fin)}"></label>
          <label class="g-champ"><span>Produit mis en avant</span>${choix('produit', v.produit, { '': 'Toute la boutique', ...Object.fromEntries(D.produits.map((p) => [p.id, p.titre + (p.visible ? '' : ' (pas en vente)')])) })}</label></div></section>
      <section class="a-carte"><h2>Bandeau en haut du site</h2>${inter('bandeau', v.bandeau, 'Afficher le bandeau sur toutes les pages')}
        <label class="g-champ"><span>Texte (vide = nom du produit)</span><input class="g-input" name="texte_bandeau" maxlength="90" value="${esc(v.texte_bandeau)}"><small>Court : environ 40 signes tiennent sur un téléphone.</small></label></section>
      <section class="a-carte"><h2>Grand bloc sur l’accueil</h2>${inter('accueil', v.accueil, 'Afficher le bloc sur l’accueil, avant les travaux')}
        <div class="o-deux"><label class="g-champ"><span>Titre (vide = nom du produit)</span><input class="g-input" name="titre" maxlength="80" value="${esc(v.titre)}"></label>
          <label class="g-champ"><span>Bouton</span><input class="g-input" name="bouton" maxlength="40" value="${esc(v.bouton)}"></label></div>
        <label class="g-champ"><span>Phrase</span><textarea class="g-input" name="texte" maxlength="400">${esc(v.texte)}</textarea><small>*Étoiles* autour des mots = italique. La photo, le prix et le stock viennent du produit.</small></label></section>
      ${barre()}</form>`);
    surEnvoi(async (f) => {
      const d = (x) => (x ? new Date(x).toISOString() : '');
      await api('reglages', 'PUT', { vente: { active: f.active.checked, debut: d(f.debut.value), fin: d(f.fin.value), produit: f.produit.value, bandeau: f.bandeau.checked, texte_bandeau: f.texte_bandeau.value, accueil: f.accueil.checked, titre: f.titre.value, texte: f.texte.value, bouton: f.bouton.value } });
    }, 'Enregistré, visible sur le site dans la minute');
  }

  // ─── Livraison ───
  function livraison() {
    const zones = structuredClone(D.reglages.zones);
    const palier = (p) => `<div class="o-palier">${suffixe('data-k="jusqua" aria-label="Jusqu’à, en grammes"', p.jusqua, 'g')}${suffixe('data-k="prix" aria-label="Prix"', p.prix === '' ? '' : p.prix / 100, 'CHF')}<button type="button" data-a="moins-palier" aria-label="Retirer">×</button></div>`;
    const lire = () => $$('[data-zone]').forEach((el, i) => {
      const z = zones[i], grille = (n) => $$(`[data-grille=${n}] .o-palier`, el).map((x) => ({ jusqua: Number($('[data-k=jusqua]', x).value), prix: $('[data-k=prix]', x).value.trim() === '' ? NaN : enCentimes($('[data-k=prix]', x).value) }));
      Object.assign(z, { nom: $('[data-k=nom]', el).value, active: $('[data-k=active]', el).checked, delai: $('[data-k=delai]', el).value, enveloppe: grille('enveloppe'), colis: grille('colis') });
    });
    const dessiner = () => {
      const pris = new Set(zones.flatMap((z) => z.pays));
      const libres = PAYS.filter((c) => !pris.has(c)).map((c) => [c, nomPays(c)]).sort((a, b) => a[1].localeCompare(b[1], 'fr'));
      $('#zones').innerHTML = zones.map((z) => `<section class="a-carte" data-zone><h2>${esc(z.nom)}<button class="a-lien-texte" type="button" data-a="moins-zone">Supprimer la zone</button></h2>
        <label class="a-interrupteur"><input type="checkbox" data-k="active"${z.active ? ' checked' : ''}><span><b>Je livre dans cette zone</b></span></label>
        <div class="o-deux"><label class="g-champ"><span>Nom</span><input class="g-input" data-k="nom" value="${esc(z.nom)}"></label><label class="g-champ"><span>Délai affiché au client</span><input class="g-input" data-k="delai" value="${esc(z.delai)}"></label></div>
        <div class="o-deux">${[['enveloppe', 'Enveloppe'], ['colis', 'Colis ou tube']].map(([k, t]) => `<div class="o-grille" data-grille="${k}"><b>${t}</b><small style="color:var(--gris)">Jusqu’à ce poids, ce prix</small>${z[k].map(palier).join('')}<div><button class="g-btn petit" type="button" data-a="plus-palier">+ Palier</button></div></div>`).join('')}</div>
        <details class="o-details"${z.pays.length < 6 ? ' open' : ''}><summary>${z.pays.length} pays</summary><div><div class="o-pays">${z.pays.map((c) => `<button type="button" data-a="moins-pays" data-code="${c}" title="Retirer">${esc(nomPays(c))}</button>`).join('')}</div>
          <select class="g-input" data-plus-pays><option value="">Ajouter un pays…</option>${libres.map(([c, n]) => `<option value="${c}">${esc(n)}</option>`).join('')}</select></div></details></section>`).join('');
    };
    cadre('livraison', `<form style="display:grid;gap:14px"><section class="a-carte"><p>Ces prix servent aux produits livrés au poids : le poids des articles s’additionne, et tout part ensemble. Pour donner son propre prix de livraison à un produit, ouvre-le dans Produits. Les prix de départ sont ceux de La Poste, sans l’emballage : pèse un colis test et ajuste.</p></section>
      <div id="zones" style="display:grid;gap:14px"></div><div><button class="g-btn" type="button" data-a="plus-zone">+ Ajouter une zone</button></div>${barre()}</form>`);
    dessiner();
    const zoneDe = (el) => zones[$$('[data-zone]').indexOf(el.closest('[data-zone]'))];
    app.onchange = (ev) => { if (ev.target.matches('[data-plus-pays]') && ev.target.value) { lire(); zoneDe(ev.target).pays.push(ev.target.value); dessiner(); } };
    app.onclick = (ev) => {
      const t = ev.target.closest('[data-a]'); if (!t) return;
      const a = t.dataset.a, z = a !== 'plus-zone' && zoneDe(t);
      modifie = true;
      if (a === 'plus-palier') { t.parentElement.insertAdjacentHTML('beforebegin', palier({ jusqua: '', prix: '' })); return; }
      if (a === 'moins-palier') { t.parentElement.remove(); return; }
      lire();
      if (a === 'moins-pays') z.pays = z.pays.filter((c) => c !== t.dataset.code);
      if (a === 'moins-zone') { if (zones.length < 2 || !confirm(`Supprimer la zone « ${z.nom} » ?`)) return; zones.splice(zones.indexOf(z), 1); }
      if (a === 'plus-zone') zones.push({ nom: 'Nouvelle zone', active: true, pays: [], enveloppe: [], colis: [{ jusqua: 2000, prix: 3000 }], delai: '' });
      dessiner();
    };
    surEnvoi(async () => { lire(); await api('reglages', 'PUT', { zones }); });
  }

  // ─── Réglages ───
  // Ce que la loi demande et qui manque encore. Rien n'est bloqué : Kilian décide.
  function manques() {
    const r = D.reglages, v = r.vendeur, actifs = new Set(r.zones.filter((z) => z.active).flatMap((z) => z.pays)), ue = D.pays_ue.some((p) => actifs.has(p));
    const physique = D.produits.some((p) => p.visible && p.type !== 'numerique');
    return [
      !v.rue && 'Ton adresse complète, obligatoire en Suisse pour vendre en ligne. TWINT la demande aussi.',
      !D.emails.actif && 'Les emails aux clients : la confirmation de commande est obligatoire.',
      /à compléter/.test(r.conditions) && 'Les conditions de vente ont encore un passage à compléter.',
      ue && !/rétract/i.test(r.conditions) && 'Tes conditions de vente ne parlent pas du droit de rétractation européen. Reprends le modèle à jour.',
      ue && physique && !v.ue_nom && 'Un responsable des produits établi dans l’Union européenne, pour y vendre des zines et des tirages.',
      ue && 'TVA et emballages dans l’Union européenne : à voir avec une fiduciaire ou un juriste avant de vendre là-bas.',
      actifs.has('GB') && 'Royaume-Uni : une inscription à la TVA britannique peut être nécessaire dès la première vente.',
    ].filter(Boolean);
  }
  function reglages() {
    const r = D.reglages, s = D.stripe, v = r.vendeur, m = manques();
    const champ = (nom, titre, valeur, plus = '') => `<label class="g-champ"><span>${titre}</span><input class="g-input" name="${nom}" value="${esc(valeur)}" maxlength="200" ${plus}></label>`;
    cadre('reglages', `<form style="display:grid;gap:14px">
      ${m.length ? `<section class="a-carte"><h2>À régler avant de vendre pour de vrai</h2><ul class="a-avertissement o-manques">${m.map((x) => `<li>${x}</li>`).join('')}</ul><p class="a-infos">Pour ne vendre qu’en Suisse, décoche les autres zones dans Livraison.</p></section>` : ''}
      <section class="a-carte"><h2>Ouverture</h2><div class="o-deux">
        <label class="g-champ"><span>La boutique est</span>${choix('etat', r.etat, { ouverte: 'Ouverte', ventes: 'Ouverte seulement pendant une période de vente', fermee: 'Fermée' })}</label>
        <label class="g-champ"><span>« Boutique » dans la barre du haut</span>${choix('menu', r.menu, { toujours: 'Toujours, quand la boutique est ouverte', vente: 'Seulement pendant une période de vente', jamais: 'Jamais (accessible par lien)' })}</label></div></section>
      <section class="a-carte"><h2>Page de la boutique</h2><label class="g-champ"><span>Titre</span><input class="g-input" name="titre" maxlength="60" value="${esc(r.titre)}"></label>
        <label class="g-champ"><span>Phrase d’introduction (facultatif)</span><textarea class="g-input" name="intro">${esc(r.intro)}</textarea></label></section>
      <section class="a-carte"><h2>Qui vend</h2><p>Cette adresse est publique : conditions de vente, mentions légales et fiches des produits.</p>
        ${champ('rue', 'Rue et numéro', v.rue, 'autocomplete="off"')}
        <div class="o-deux">${champ('npa', 'Code postal', v.npa)}${champ('ville', 'Ville', v.ville)}</div>
        <details class="o-details"${v.ue_nom ? ' open' : ''}><summary>Responsable dans l’Union européenne</summary><div style="display:grid;gap:12px"><p>Une personne ou une entreprise établie dans l’UE, qui a accepté ce rôle. Son nom est affiché sur les zines et les tirages, et doit aussi figurer sur l’article ou son emballage.</p>
          ${champ('ue_nom', 'Nom', v.ue_nom)}${champ('ue_adresse', 'Adresse', v.ue_adresse)}${champ('ue_contact', 'Email ou site', v.ue_contact)}</div></details></section>
      <section class="a-carte"><h2>Paiement</h2>
        <p>${s.mode === 'demo' ? 'Stripe n’est pas encore relié. Les commandes passent par un faux paiement, pour tout essayer.' : s.mode === 'test' ? `Stripe est relié en <b>mode test</b> (${esc(s.apercu)}). Aucun vrai argent.` : `Stripe est relié, <b>les paiements sont réels</b> (${esc(s.apercu)}).`}</p>
        <label class="g-champ"><span>${s.mode === 'demo' ? 'Clé secrète Stripe' : 'Remplacer la clé'}</span><input class="g-input" type="password" data-cle autocomplete="off" placeholder="sk_test_… pour essayer, sk_live_… pour vendre"><small>Dans Stripe : Développeurs, Clés API. Elle reste sur le serveur et n’est plus jamais affichée.</small></label>
        <div class="g-actions" style="flex-wrap:wrap"><button class="g-btn" type="button" data-a="stripe">Relier Stripe</button>${s.mode === 'demo' ? '' : '<button class="g-btn danger" type="button" data-a="delier">Retirer la clé</button>'}</div></section>
      <section class="a-carte"><h2>Emails aux clients</h2>
        <p>${D.emails.actif ? `Chaque commande payée reçoit une confirmation, envoyée par <b>${esc(D.emails.de)}</b>. Quand tu marques un colis envoyé, le client est prévenu.` : 'Une confirmation avec les articles, le total, l’adresse et un bouton pour suivre la commande. Un deuxième email part avec le colis. Il faut un compte Resend gratuit (100 emails par jour).'}</p>
        <div class="o-deux"><label class="g-champ"><span>${D.emails.actif ? 'Remplacer la clé Resend' : 'Clé Resend'}</span><input class="g-input" type="password" data-email="cle" autocomplete="off" placeholder="re_…"></label>
          <label class="g-champ"><span>Envoyer depuis</span><input class="g-input" type="email" data-email="de" value="${esc(D.emails.de)}"></label>
          <label class="g-champ"><span>Recevoir les réponses sur</span><input class="g-input" type="email" data-email="reponse" value="${esc(D.emails.reponse)}"></label>
          <label class="g-champ"><span>M’envoyer l’essai à</span><input class="g-input" type="email" data-email="essai" value="${esc(D.emails.reponse)}"></label></div>
        <div class="g-actions" style="flex-wrap:wrap"><button class="g-btn" type="button" data-a="emails">${D.emails.actif ? 'Enregistrer et renvoyer un essai' : 'Relier et m’envoyer un essai'}</button>${D.emails.actif ? '<button class="g-btn danger" type="button" data-a="emails-stop">Arrêter les emails</button>' : ''}</div>
        <p class="g-erreur" role="alert" data-email-erreur></p></section>
      <section class="a-carte"><h2>Conditions de vente <a class="g-btn petit" href="/boutique/conditions" target="_blank">Voir la page</a></h2>
        <label class="g-champ"><span>Texte</span><textarea class="g-input" name="conditions" rows="16">${esc(r.conditions)}</textarea><small>Une ligne qui commence par ## est un titre. {adresse} est remplacé par ton adresse. C’est un modèle de départ, à relire.</small></label>
        ${r.conditions === D.modele.conditions ? '' : '<div><button class="g-btn petit" type="button" data-a="modele">Reprendre le modèle à jour</button></div>'}</section>
      <p class="a-infos">Stockage de la boutique : ${Math.round(D.stockage.occupe / 1e6)} Mo sur ${D.stockage.limite / 1e6} Mo.</p>
      ${barre()}</form>`);
    app.oninput = (ev) => { if (!ev.target.matches('[data-cle], [data-email]')) modifie = true; };
    app.onclick = async (ev) => {
      const t = ev.target.closest('[data-a]'); if (!t) return;
      if (t.dataset.a === 'modele') { if (!confirm('Remplacer ton texte par le modèle ? Rien n’est enregistré avant que tu cliques sur Enregistrer.')) return; $('[name=conditions]').value = D.modele.conditions; modifie = true; return; }
      if (modifie) return toast('Enregistre d’abord tes changements');
      try {
        if (t.dataset.a === 'emails') {
          const er = $('[data-email-erreur]'); er.textContent = ''; t.disabled = true;
          const d = Object.fromEntries($$('[data-email]').map((x) => [x.dataset.email, x.value.trim()]));
          try { await api('emails', 'PUT', d); } catch (e) { er.textContent = e.message + ' Rien n’a été changé.'; t.disabled = false; return; }
          await route(); return toast('Essai envoyé à ' + d.essai);
        }
        if (t.dataset.a === 'emails-stop') { if (!confirm('Arrêter les emails automatiques ? La clé est effacée.')) return; await api('emails', 'DELETE'); await route(); return; }
        if (t.dataset.a === 'stripe') {
          const cle = $('[data-cle]').value.trim();
          if (!cle) return $('[data-cle]').focus();
          if (/_live_/.test(cle) && !confirm('Avec cette clé, les paiements seront réels. Continuer ?')) return;
          t.disabled = true;
          const d = await api('stripe', 'PUT', { cle });
          toast('Stripe est relié'); if (d.alerte) alert(d.alerte);
        } else { if (!confirm('Retirer la clé ? La boutique repasse au faux paiement.')) return; await api('stripe', 'DELETE'); }
        await route();
      } catch (e) { toast(e.message); t.disabled = false; }
    };
    surEnvoi(async (f) => { await api('reglages', 'PUT', { etat: f.etat.value, menu: f.menu.value, titre: f.titre.value, intro: f.intro.value, conditions: f.conditions.value,
      vendeur: Object.fromEntries(['rue', 'npa', 'ville', 'ue_nom', 'ue_adresse', 'ue_contact'].map((k) => [k, f[k].value])) }); setTimeout(reglages, 60); }, 'Enregistré, visible sur le site dans la minute');
  }

  route();
})();
