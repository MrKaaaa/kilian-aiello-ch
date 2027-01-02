/* Galerie privée — côté client (aucun compte, juste le lien et éventuellement un mot de passe). */
(() => {
  'use strict';
  const CONF = window.GALERIE || {};
  const API = '/g/api/c/' + encodeURIComponent(CONF.slug || '');
  const app = document.getElementById('app');
  const tactile = matchMedia('(hover: none)').matches;
  const LIBELLES = { oui: 'Validée', peut: 'Peut-être', non: 'Refusée' };
  const ICO = {
    oui: '<path d="M5 12.6l4.3 4.3L19 7.2"/>',
    peut: '<path d="M8.3 8.6a3.8 3.8 0 1 1 5.6 3.35c-1.2.65-1.9 1.45-1.9 2.75v.35"/><path d="M12 19.2h.01"/>',
    gauche: '<path d="M19 12H5.5M11 5.8L4.8 12l6.2 6.2"/>',
    droite: '<path d="M5 12h13.5M13 5.8l6.2 6.2-6.2 6.2"/>',
    note: '<path d="M5 19.2h4L19 9.2a2.83 2.83 0 0 0-4-4L5 15.2z"/><path d="M13.5 6.7l4 4"/>',
    telecharger: '<path d="M12 4.5v11M6.8 10.6l5.2 5.2 5.2-5.2M5 19.5h14"/>',
    loupe: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l4.6 4.6M10.5 8v5M8 10.5h5"/>',
    bulle: '<path d="M7.5 4.5h9a2.5 2.5 0 0 1 2.5 2.5v5.5a2.5 2.5 0 0 1-2.5 2.5H11l-4 3.5V15h.5A2.5 2.5 0 0 1 5 12.5V7a2.5 2.5 0 0 1 2.5-2.5z"/>',
    fermer: '<path d="M6.8 6.8l10.4 10.4M17.2 6.8L6.8 17.2"/>',
    non: '<path d="M6.8 6.8l10.4 10.4M17.2 6.8L6.8 17.2"/>',
  };
  const ico = (k) => (ICO[k] ? `<svg class="g-ico" viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>` : '');

  const E = {
    data: null, choix: new Map(), version: null, filtre: 'tout',
    vision: null, avance: localStorage.getItem('ka-avance') !== '0',
  };

  // ─── Outils ───
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (sel, el = document) => el.querySelector(sel);
  const trier = (a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true, sensitivity: 'base' });
  const url = (f, v) => `/g/m/${E.data.galerie.id}/${f.id}/${v}?t=${E.data.jeton}${v === 'mini' || v === 'apercu' ? '&v=' + (f.v || 0) : ''}`;
  const duree = (s) => { s = Math.round(s || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const dateCourte = (iso) => new Date(iso).toLocaleDateString('fr-CH', { day: 'numeric', month: 'long' });
  const statut = (f) => E.choix.get(f.id)?.statut || '';
  const pluriel = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : '');

  function toast(texte) {
    document.querySelectorAll('.g-toast').forEach((x) => x.remove());
    const t = document.createElement('div');
    t.className = 'g-toast';
    t.textContent = texte;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2700);
  }

  async function requete(chemin, options = {}) {
    const r = await fetch(API + chemin, {
      credentials: 'same-origin',
      headers: options.body ? { 'content-type': 'application/json' } : {},
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    let data = {};
    try { data = await r.json(); } catch { /* vide */ }
    if (!r.ok) { const e = new Error(data.erreur || 'Erreur réseau'); e.status = r.status; e.data = data; throw e; }
    return data;
  }

  // ─── Démarrage ───
  async function charger() {
    try {
      E.data = await requete('');
    } catch (e) {
      app.classList.remove('g-chargement');
      if (e.status === 401) return porte(e.data?.titre);
      if (e.status === 410) {
        const date = e.data?.expire_le ? new Date(e.data.expire_le + 'T12:00').toLocaleDateString('fr-CH', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
        return vide('Galerie expirée', `Cette galerie était disponible${date ? ' jusqu’au ' + date : ''}. Les photos ne sont plus en ligne : écrivez-moi si vous avez besoin de quelque chose.`, e.data?.contact);
      }
      return vide('Galerie introuvable', 'Ce lien ne mène à aucune galerie, ou elle a été retirée. Vérifiez le lien que je vous ai envoyé, ou écrivez-moi.', 'contact@kilian-aiello.ch');
    }
    app.classList.remove('g-chargement');
    E.data.fichiers.sort(trier);
    // Projet livré : une seule liste, les fichiers livrés, téléchargeables, sans filigrane ni choix
    E.livree = !!E.data.galerie.livree_le;
    if (E.livree) {
      // Les parties livrées restent séparées (onglets + un dossier par partie dans le zip)
      if (!E.data.versions.length) E.data.versions = [{ id: 'livraison', nom: 'Livraison' }];
      const noms = new Map(E.data.versions.map((v) => [v.id, v.nom]));
      E.data.fichiers.forEach((f) => { if (!noms.has(f.version)) f.version = E.data.versions[0].id; });
      E.data.versions.forEach((v) => { v.terminee = 1; });
      // Une seule version livrée d'une partie : l'onglet dit juste « Ambiance », pas « Ambiance v2 »
      E.data.versions.forEach((v) => { if (v.partie && E.data.versions.filter((x) => x.partie === v.partie).length === 1) v.nom = v.partie; });
      Object.assign(E.data.galerie, { choix_actifs: 0, commentaires: 0, filigrane: 0, telechargement: 1 });
    }
    E.choix = new Map(E.data.choix.map((c) => [c.fichier, c]));
    // Les versions d'une même partie restent côte à côte (Ambiance v1, v2 · Concert v1, v2)
    const premier = new Map();
    E.data.versions.forEach((v) => { const p = v.partie || ''; if (!premier.has(p) || v.ordre < premier.get(p)) premier.set(p, v.ordre); });
    E.data.versions.sort((a, b) => (premier.get(a.partie || '') ?? 0) - (premier.get(b.partie || '') ?? 0) || a.ordre - b.ordre);
    const versions = E.data.versions;
    const memo = sessionStorage.getItem('ka-v-' + E.data.galerie.id);
    const pleine = (v) => E.data.fichiers.some((f) => f.version === v.id);
    const ouv = versions.filter((v) => !v.terminee && pleine(v));
    E.version = versions.find((v) => v.id === memo)?.id || (ouv[ouv.length - 1] || versions.filter(pleine).pop() || versions[versions.length - 1])?.id;
    document.title = E.data.galerie.titre + ' · Kilian Aiello';
    if (!E.livree) protection();
    if (E.data.galerie.filigrane) filigrane(E.data.galerie.filigrane_texte || 'APERÇU · KILIAN AIELLO');
    rendre();
  }

  function vide(titre, texte, contact) {
    app.innerHTML = `<main class="g-vide"><h1>${esc(titre)}</h1><p>${esc(texte)}</p>${contact ? `<p><a class="g-btn plein" href="mailto:${esc(contact)}?subject=${encodeURIComponent(titre)}">M’écrire</a></p>` : ''}</main><p class="g-signature">Kilian Aiello</p>`;
  }

  function porte(titre) {
    app.innerHTML = `
      <main class="g-porte"><form>
        <p class="surtitre">Galerie privée</p>
        <h1>${esc(titre || 'Vos photos')}</h1>
        <label class="g-champ"><span>Mot de passe</span>
          <input class="g-input" type="password" name="mdp" autocomplete="current-password" required autofocus></label>
        <p class="g-erreur" role="alert"></p>
        <button class="g-btn plein" type="submit">Entrer</button>
      </form></main><p class="g-signature">Kilian Aiello</p>`;
    const form = $('form', app);
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const btn = $('button', form);
      btn.disabled = true;
      try {
        await requete('/entrer', { method: 'POST', body: { mot_de_passe: form.mdp.value } });
        app.classList.add('g-chargement');
        app.innerHTML = '';
        charger();
      } catch (e) {
        $('.g-erreur', form).textContent = e.message;
        form.mdp.select();
        btn.disabled = false;
      }
    });
  }

  // ─── Galerie ───
  // Une version cochée « terminée » par Kilian reste consultable, mais en lecture seule.
  const versionActuelle = () => E.data.versions.find((v) => v.id === E.version);
  const ouvertes = () => E.data.versions.filter((v) => !v.terminee);
  const peutChoisir = () => !!E.data.galerie.choix_actifs && !!versionActuelle() && !versionActuelle().terminee;
  const fichiersVersion = () => E.data.fichiers.filter((f) => f.version === E.version);
  function listeFiltree() {
    const fs = fichiersVersion();
    if (E.filtre === 'tout') return fs;
    if (E.filtre === 'rien') return fs.filter((f) => !statut(f));
    return fs.filter((f) => statut(f) === E.filtre);
  }
  function compter() {
    const c = { tout: 0, oui: 0, peut: 0, non: 0, rien: 0 };
    for (const f of fichiersVersion()) { c.tout++; c[statut(f) || 'rien']++; }
    return c;
  }

  function rendre() {
    const g = E.data.galerie;
    const fs = fichiersVersion();
    const couv = E.data.fichiers.find((f) => f.id === g.couverture) || fs.find((f) => f.type === 'photo') || E.data.fichiers.find((f) => f.type === 'photo') || E.data.fichiers[0];
    const versions = E.data.versions;
    const sousTitre = [g.client, g.date_shooting].filter(Boolean).join(' · ');
    const telechargeable = g.telechargement && fs.some((f) => f.original);
    const actif = peutChoisir();
    const ancienne = g.choix_actifs && !actif;
    const tousLivres = E.livree ? E.data.fichiers.filter((f) => f.original) : [];
    const tailleTotale = tousLivres.reduce((t, f) => t + (f.taille || 0), 0);
    const finLe = E.livree && g.expire_le ? new Date(g.expire_le + 'T12:00').toLocaleDateString('fr-CH', { day: 'numeric', month: 'long' }) : '';
    const texteIntro = E.livree ? `En pleine qualité, validées de mon côté. Téléchargez tout d’un coup, ou une par une en les ouvrant.${finLe ? ` Ce lien reste disponible jusqu’au ${finLe} : pensez à tout télécharger avant.` : ''}` : g.message || (g.choix_actifs
      ? 'Voici vos photos. Validez celles que vous aimez, refusez les autres, puis envoyez-moi votre sélection : je m’occupe du reste.'
      : 'Voici vos photos. Bonne découverte !');

    app.innerHTML = `
      <header class="g-couverture">
        ${couv ? `<img class="g-media-fond" alt="" src="${url(couv, 'apercu')}" draggable="false">` : ''}
        <div class="g-couv-texte"><h1>${esc(g.titre)}</h1>${sousTitre ? `<p>${esc(sousTitre)}</p>` : ''}</div>
        <div class="g-couv-bas"><span>Kilian Aiello</span><button type="button" data-action="descendre">Voir les photos ↓</button></div>
      </header>
      <div class="g-barre" id="photos">
        <div class="g-barre-in">
          <span class="g-nom">${esc(g.titre)}</span>
          <nav class="g-onglets" aria-label="Filtrer" ${E.livree ? 'hidden' : ''}></nav>
          <div class="g-actions">
            <span class="g-progression"></span>
            ${telechargeable ? '<button class="g-btn petit g-dl-haut" data-action="telecharger">Télécharger</button>' : ''}
            ${actif ? '<button class="g-btn petit plein g-envoyer" data-action="envoyer">Envoyer ma sélection</button>' : ''}
          </div>
        </div>
        ${versions.length > 1 ? `<div class="g-versions" aria-label="Versions">${versions.map((v) =>
          `<button class="g-onglet${v.id === E.version ? ' actif' : ''}" data-version="${v.id}">${esc(v.nom)}${v.terminee && g.choix_actifs ? ' <span class="n">✓ terminée</span>' : ''}</button>`).join('')}</div>` : ''}
      </div>
      ${ancienne ? (() => {
        const meme = ouvertes().filter((v) => (v.partie || '') === (versionActuelle().partie || ''));
        const cible = (meme.length ? meme : ouvertes()).slice(-1)[0];
        return `<div class="g-ancienne"><span><b>${esc(versionActuelle().nom)} : terminée.</b> ${cible ? `Vous pouvez encore la regarder, mais vos choix se font maintenant dans « ${esc(cible.nom)} ».` : 'Vous pouvez encore la regarder, mais plus la modifier.'}</span>${cible ? `<button class="g-btn petit plein" data-version="${cible.id}">Aller à « ${esc(cible.nom)} »</button>` : ''}</div>`;
      })() : ''}
      <section class="g-intro">
        <h2>${E.livree ? 'Vos photos sont prêtes' : g.client ? 'Bonjour ' + esc(g.client) : 'Vos photos'}</h2>
        <p class="texte">${esc(texteIntro)}</p>
        ${E.livree && tousLivres.length ? `<p class="g-livraison"><button class="g-btn plein grand" data-action="telecharger">↓ Tout télécharger · ${pluriel(tousLivres.length, 'fichier')}${tailleTotale ? ' · ' + (tailleTotale > 1e9 ? (tailleTotale / 1e9).toFixed(1).replace('.', ',') + ' Go' : Math.round(tailleTotale / 1e6) + ' Mo') : ''}</button></p>` : ''}
        ${actif ? `<p class="g-aide"><span class="g-legende"><span style="color:var(--oui)">${ico('oui')}</span>Valider <span style="color:var(--peut)">${ico('peut')}</span>Peut-être <span style="color:var(--non)">${ico('non')}</span>Refuser</span>
          <span>${tactile ? 'Touchez une photo pour l’ouvrir, glissez pour passer à la suivante.' : 'Survolez une photo pour choisir vite, cliquez pour l’agrandir.'}</span>
          <span class="clavier">Clavier : <kbd>←</kbd> <kbd>→</kbd> naviguer · <kbd>V</kbd> valider · <kbd>P</kbd> peut-être · <kbd>X</kbd> refuser</span></p>` : ''}
      </section>
      <main class="g-grille"></main>
      ${actif || telechargeable ? `<div class="g-envoi-bas"><span class="g-progression"></span><span class="g-actions">
        ${telechargeable ? '<button class="g-btn" data-action="telecharger" aria-label="Télécharger">↓</button>' : ''}
        ${actif ? '<button class="g-btn plein" data-action="envoyer">Envoyer ma sélection</button>' : ''}</span></div>` : ''}`;

    if (!couv) $('.g-couverture', app).remove();
    rendreOnglets();
    rendreGrille();
    if (!E.ecoute) { app.addEventListener('click', clicGalerie); E.ecoute = true; }
  }

  function rendreOnglets() {
    const g = E.data.galerie;
    const c = compter();
    const nav = $('.g-onglets', app);
    nav.hidden = !!E.livree;
    const items = g.choix_actifs
      ? [['tout', 'Toutes'], ['oui', 'Validées', 'var(--oui)'], ['peut', 'Peut-être', 'var(--peut)'], ['non', 'Refusées', 'var(--non)'], ['rien', 'Sans avis']]
      : [['tout', 'Toutes']];
    nav.innerHTML = items.map(([k, nom, couleur]) =>
      `<button class="g-onglet${E.filtre === k ? ' actif' : ''}" data-filtre="${k}">${couleur ? `<span class="g-ico-filtre" style="color:${couleur}">${ico(k)}</span>` : ''}${nom} <span class="n">${c[k]}</span></button>`).join('');
    const v = E.data.versions.find((x) => x.id === E.version);
    let prog = '';
    if (g.choix_actifs && !peutChoisir()) {
      prog = 'Lecture seule · ' + pluriel(c.oui, 'validée');
    } else if (g.choix_actifs) {
      prog = g.objectif ? `${c.oui} / ${g.objectif} validées` : pluriel(c.oui, 'validée');
      if (v?.envoyee_le) prog += (innerWidth > 760 ? ' · envoyée le ' : ', envoyée le ') + dateCourte(v.envoyee_le);
    } else {
      prog = pluriel(c.tout, 'fichier');
    }
    app.querySelectorAll('.g-progression').forEach((el) => {
      el.textContent = prog;
      el.classList.toggle('depasse', !!(g.objectif && c.oui > g.objectif));
    });
  }

  function rendreGrille() {
    const grille = $('.g-grille', app);
    const liste = listeFiltree();
    grille.textContent = '';
    if (!liste.length) {
      grille.innerHTML = `<p class="g-rien">${E.filtre === 'tout' ? 'Vos photos arrivent bientôt.' : 'Aucune photo ici pour le moment.'}</p>`;
      return;
    }
    const frag = document.createDocumentFragment();
    const g = E.data.galerie;
    liste.forEach((f, i) => {
      const r = f.largeur && f.hauteur ? f.largeur / f.hauteur : 1.5;
      const el = document.createElement('div');
      el.className = 'g-case ' + statut(f);
      el.style.setProperty('--r', r.toFixed(4));
      el.dataset.id = f.id;
      el.dataset.i = i;
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', f.nom);
      el.innerHTML = `<img alt="" loading="lazy" decoding="async" draggable="false" src="${url(f, 'mini')}">
        ${g.filigrane ? '<i class="g-filigrane"></i>' : ''}
        ${f.type === 'video' ? `<span class="g-duree">▶ ${duree(f.duree)}</span>` : ''}
        ${E.choix.get(f.id)?.commentaire ? `<span class="g-note" title="Commentaire">${ico('bulle')}</span>` : ''}
        <span class="g-badge">${ico(statut(f))}</span>
        ${peutChoisir() ? `<span class="g-rapide">
          <button type="button" class="non${statut(f) === 'non' ? ' actif' : ''}" data-choix="non" title="Refuser (X)" aria-label="Refuser">${ico('non')}</button>
          <button type="button" class="peut${statut(f) === 'peut' ? ' actif' : ''}" data-choix="peut" title="Peut-être (P)" aria-label="Peut-être">${ico('peut')}</button>
          <button type="button" class="oui${statut(f) === 'oui' ? ' actif' : ''}" data-choix="oui" title="Valider (V)" aria-label="Valider">${ico('oui')}</button></span>` : ''}`;
      const img = el.firstElementChild;
      img.onload = () => img.classList.add('ok');
      frag.appendChild(el);
    });
    grille.appendChild(frag);
  }

  function majCase(f) {
    const el = app.querySelector(`.g-case[data-id="${f.id}"]`);
    if (!el) return;
    const s = statut(f);
    el.className = 'g-case ' + s;
    $('.g-badge', el).innerHTML = ico(s);
    el.querySelectorAll('.g-rapide button').forEach((b) => b.classList.toggle('actif', b.dataset.choix === s));
    const note = $('.g-note', el);
    const com = E.choix.get(f.id)?.commentaire;
    if (com && !note) $('.g-badge', el).insertAdjacentHTML('beforebegin', `<span class="g-note" title="Commentaire">${ico('bulle')}</span>`);
    if (!com && note) note.remove();
  }

  function clicGalerie(ev) {
    const t = ev.target.closest('[data-action],[data-filtre],[data-version],[data-choix],.g-case');
    if (!t || !app.contains(t)) return;
    if (t.dataset.action === 'descendre') return $('#photos').scrollIntoView({ behavior: 'smooth' });
    if (t.dataset.action === 'envoyer') return fenetreEnvoi();
    if (t.dataset.action === 'telecharger') return fenetreTelechargement();
    if (t.dataset.filtre) { E.filtre = t.dataset.filtre; rendreOnglets(); rendreGrille(); return; }
    if (t.dataset.version) {
      E.version = t.dataset.version;
      sessionStorage.setItem('ka-v-' + E.data.galerie.id, E.version);
      rendre();
      $('#photos').scrollIntoView();
      return;
    }
    if (t.dataset.choix) {
      ev.stopPropagation();
      const f = E.data.fichiers.find((x) => x.id === t.closest('.g-case').dataset.id);
      const nouveau = statut(f) === t.dataset.choix ? '' : t.dataset.choix;
      choisir(f, nouveau);
      return;
    }
    if (t.classList.contains('g-case')) ouvrir(Number(t.dataset.i));
  }

  app.addEventListener('keydown', (ev) => {
    const c = ev.target.closest?.('.g-case');
    if (c && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); ouvrir(Number(c.dataset.i)); }
  });

  // Choix (enregistré tout de suite, annulé si le serveur refuse)
  async function choisir(f, nouveau, champ = 'statut') {
    const avant = { ...(E.choix.get(f.id) || { fichier: f.id, statut: '', commentaire: '' }) };
    const apres = { ...avant, [champ]: nouveau };
    E.choix.set(f.id, apres);
    majCase(f);
    rendreOnglets();
    try {
      await requete('/choix', { method: 'PUT', body: { fichier: f.id, [champ]: nouveau } });
    } catch (e) {
      E.choix.set(f.id, avant);
      majCase(f);
      rendreOnglets();
      toast(e.message || 'Pas enregistré, vérifiez votre connexion.');
      throw e;
    }
  }

  // ─── Visionneuse ───
  function ouvrir(i) {
    const liste = listeFiltree();
    if (!liste[i]) return;
    E.vision = { liste, i };
    const g = E.data.galerie;
    const v = document.createElement('div');
    v.className = 'g-vision';
    v.setAttribute('role', 'dialog');
    v.setAttribute('aria-label', 'Visionneuse');
    v.innerHTML = `
      <div class="g-v-haut">
        <span class="compteur"></span><span class="nom"></span>
        ${g.commentaires && peutChoisir() ? `<button class="g-v-btn" data-v="commenter" title="Commentaire (C)">${ico('note')} <span class="lib">Commenter</span></button>` : ''}
        ${g.telechargement ? `<a class="g-v-btn" data-v="dl" title="Télécharger en pleine qualité" aria-label="Télécharger">${ico('telecharger')}</a>` : ''}
        <button class="g-v-btn" data-v="zoom" title="Zoomer (Z) · ou double-tap, pincer, molette" aria-label="Zoomer">${ico('loupe')}</button>
        <button class="g-v-btn" data-v="fermer" title="Fermer (Échap)" aria-label="Fermer">${ico('fermer')}</button>
      </div>
      <div class="g-v-scene">
        <div class="g-v-cadre"></div>
        <button class="g-v-bulle" data-v="bulle" hidden></button>
        <button class="g-v-fleche prec" data-v="prec" aria-label="Précédente">${ico('gauche')}</button>
        <button class="g-v-fleche suiv" data-v="suiv" aria-label="Suivante">${ico('droite')}</button>
      </div>
      ${peutChoisir() ? `<div class="g-v-bas">
        <div class="g-v-bande" aria-label="Toutes les photos">${E.vision.liste.map((x, k) => `<button class="g-v-vignette ${statut(x)}" data-v="aller" data-i="${k}" aria-label="${esc(x.nom)}"><img alt="" loading="lazy" draggable="false" src="${url(x, 'mini')}">${x.type === 'video' ? '<span class="lecture"></span>' : ''}</button>`).join('')}</div>
        <div class="g-choix">
          <button class="non" data-c="non">${ico('non')} Refuser <kbd>X</kbd></button>
          <button class="peut" data-c="peut">${ico('peut')} Peut-être <kbd>P</kbd></button>
          <button class="oui" data-c="oui">${ico('oui')} Valider <kbd>V</kbd></button>
        </div>
        <div class="g-v-options"><label><input type="checkbox" data-v="avance" ${E.avance ? 'checked' : ''}> Passer à la suivante après un choix</label></div>
      </div>` : `<div class="g-v-bas"><div class="g-v-bande" aria-label="Toutes les photos">${E.vision.liste.map((x, k) => `<button class="g-v-vignette ${statut(x)}" data-v="aller" data-i="${k}" aria-label="${esc(x.nom)}"><img alt="" loading="lazy" draggable="false" src="${url(x, 'mini')}">${x.type === 'video' ? '<span class="lecture"></span>' : ''}</button>`).join('')}</div></div>`}`;
    document.body.appendChild(v);
    document.documentElement.style.overflow = 'hidden';
    E.vision.el = v;
    history.pushState({ vision: 1 }, '');
    v.addEventListener('click', clicVision);
    v.addEventListener('change', (ev) => {
      if (ev.target.dataset.v === 'avance') { E.avance = ev.target.checked; localStorage.setItem('ka-avance', E.avance ? '1' : '0'); }
    });
    gestes(v);
    afficher();
  }

  function fermer(depuisHistorique) {
    if (!E.vision) return;
    const { el, liste, i } = E.vision;
    const id = liste[i]?.id;
    el.remove();
    E.vision = null;
    document.documentElement.style.overflow = '';
    if (!depuisHistorique && history.state?.vision) history.back();
    rendreGrille();
    const c = id && app.querySelector(`.g-case[data-id="${id}"]`);
    if (c) { c.scrollIntoView({ block: 'nearest' }); c.focus({ preventScroll: true }); }
  }
  addEventListener('popstate', () => { if (E.vision) fermer(true); });

  function afficher() {
    const { el, liste, i } = E.vision;
    E.vision.z = { s: 1, x: 0, y: 0 };
    el.classList.remove('zoome');
    $('[data-v="zoom"]', el)?.classList.remove('actif');
    const f = liste[i];
    const g = E.data.galerie;
    $('.compteur', el).textContent = `${i + 1} / ${liste.length}`;
    $('.nom', el).textContent = f.nom;
    const cadre = $('.g-v-cadre', el);
    cadre.style.transform = '';
    const zb = $('[data-v="zoom"]', el);
    if (zb) zb.hidden = f.type !== 'photo';
    const fil = g.filigrane ? '<i class="g-filigrane"></i>' : '';
    if (f.type === 'video') {
      cadre.innerHTML = `<video controls playsinline preload="metadata" controlslist="nodownload noplaybackrate noremoteplayback" disablepictureinpicture disableremoteplayback poster="${url(f, 'apercu')}" src="${url(f, 'video')}"></video>${fil}`;
      $('video', cadre).addEventListener('loadedmetadata', reperes);
      reperes();
    } else {
      cadre.innerHTML = `<img alt="" draggable="false" class="flou" src="${url(f, 'mini')}"><i class="g-v-bouclier"></i>${fil}`;
      const img = $('img', cadre);
      const hd = new Image();
      hd.onload = () => { if (E.vision?.liste[E.vision.i] === f) { img.src = hd.src; img.classList.remove('flou'); } };
      hd.src = url(f, 'apercu');
    }
    // Précharge les voisines pour une navigation instantanée
    [i + 1, i - 1, i + 2].forEach((j) => { const v = liste[j]; if (v && v.type === 'photo') new Image().src = url(v, 'apercu'); });
    el.querySelectorAll('[data-c]').forEach((b) => b.classList.toggle('actif', b.dataset.c === statut(f)));
    const dl = $('[data-v="dl"]', el);
    if (dl) {
      dl.hidden = !f.original;
      dl.href = url(f, 'original') + '&dl=1';
    }
    // Bande de vignettes : la photo en cours est entourée et ramenée au centre
    el.querySelectorAll('.g-v-vignette').forEach((b, k) => {
      b.classList.toggle('actif', k === i);
      b.className = b.className.replace(/\b(oui|peut|non)\b/g, '').trim() + (statut(liste[k]) ? ' ' + statut(liste[k]) : '');
    });
    const cur = el.querySelector('.g-v-vignette.actif'), bd = $('.g-v-bande', el);
    if (cur && bd) bd.scrollTo({ left: cur.offsetLeft - bd.clientWidth / 2 + cur.offsetWidth / 2, behavior: E.vision.vu ? 'smooth' : 'instant' });
    E.vision.vu = true;
    $('.g-v-fleche.prec', el).style.visibility = i > 0 ? '' : 'hidden';
    $('.g-v-fleche.suiv', el).style.visibility = i < liste.length - 1 ? '' : 'hidden';
    const com = $('.g-v-com', el);
    if (com) com.remove();
    const btnCom = $('[data-v="commenter"]', el);
    if (btnCom) btnCom.classList.toggle('actif', !!E.choix.get(f.id)?.commentaire);
    majBulle();
  }

  function aller(delta) {
    if (!E.vision) return;
    const j = E.vision.i + delta;
    if (j < 0 || j >= E.vision.liste.length) return;
    $('video', E.vision.el)?.pause();
    E.vision.i = j;
    afficher();
  }

  async function choixVision(s) {
    const f = E.vision.liste[E.vision.i];
    const nouveau = statut(f) === s ? '' : s;
    E.vision.el.querySelectorAll('[data-c]').forEach((b) => b.classList.toggle('actif', b.dataset.c === nouveau));
    const vig = E.vision.el.querySelector(`.g-v-vignette[data-i="${E.vision.i}"]`);
    if (vig) { vig.classList.remove('oui', 'peut', 'non'); if (nouveau) vig.classList.add(nouveau); }
    if (nouveau) {
      const flash = document.createElement('div');
      flash.className = 'g-flash';
      flash.innerHTML = `<span style="background:var(--${nouveau})">${ico(nouveau)}</span>`;
      $('.g-v-scene', E.vision.el).appendChild(flash);
      setTimeout(() => flash.remove(), 600);
    }
    const ici = E.vision.i;
    try { await choisir(f, nouveau); } catch { if (E.vision) afficher(); return; }
    if (nouveau && E.avance && E.vision && E.vision.i === ici) {
      setTimeout(() => {
        if (!E.vision || E.vision.i !== ici) return;
        if (ici < E.vision.liste.length - 1) aller(1);
        else toast('Dernière photo : pensez à envoyer votre sélection.');
      }, 280);
    }
  }

  // Petite bulle sur la photo quand elle a un commentaire (on la voit en faisant défiler)
  function majBulle() {
    if (!E.vision) return;
    const b = $('.g-v-bulle', E.vision.el);
    const com = E.choix.get(E.vision.liste[E.vision.i]?.id)?.commentaire || '';
    b.hidden = !com || !!$('.g-v-com', E.vision.el);
    b.classList.toggle('haut', E.vision.liste[E.vision.i]?.type === 'video'); // ne cache pas les commandes de la vidéo
    b.innerHTML = com ? `${ico('bulle')}<span>${esc(com)}</span>` : '';
    b.title = peutChoisir() && E.data.galerie.commentaires ? 'Modifier le commentaire' : 'Commentaire';
  }

  // ─── Remarques minutées sur les vidéos : « [0:12] texte », une par ligne dans le commentaire ───
  const RE_TEMPS = /^\[(\d+):(\d{2})\]\s*(.*)$/;
  function lireRemarques(texte) {
    const items = [], libre = [];
    String(texte || '').split('\n').forEach((l) => {
      const m = l.match(RE_TEMPS);
      if (m) items.push({ t: Number(m[1]) * 60 + Number(m[2]), txt: m[3] });
      else if (l.trim()) libre.push(l);
    });
    return { libre: libre.join('\n'), items: items.sort((a, b) => a.t - b.t) };
  }
  const ecrireRemarques = (r) => [r.libre, ...r.items.map((x) => `[${duree(x.t)}] ${x.txt}`)].filter(Boolean).join('\n');

  // Repères sous la vidéo : un trait par remarque, cliquable pour y revenir
  function reperes() {
    if (!E.vision) return;
    const f = E.vision.liste[E.vision.i];
    const video = $('.g-v-cadre video', E.vision.el);
    if (!video || f.type !== 'video') return;
    let bande = $('.g-v-reperes', E.vision.el);
    const { items } = lireRemarques(E.choix.get(f.id)?.commentaire);
    const d = video.duration || f.duree || 0;
    if (!items.length || !d) { bande?.remove(); return; }
    if (!bande) { bande = document.createElement('div'); bande.className = 'g-v-reperes'; $('.g-v-cadre', E.vision.el).appendChild(bande); }
    bande.innerHTML = items.map((x) => `<button data-r="aller" data-t="${x.t}" style="left:${Math.min(100, (x.t / d) * 100)}%" title="${duree(x.t)} · ${esc(x.txt)}"><span>${duree(x.t)}</span></button>`).join('');
  }

  function commenterVideo(f) {
    const { el } = E.vision;
    const video = $('.g-v-cadre video', el);
    const box = document.createElement('div');
    box.className = 'g-v-com g-v-com-video';
    box.innerHTML = `<div class="tete"><b>Remarques sur la vidéo</b><button class="g-v-btn" data-v="ok-com">OK</button></div>
      <ol class="remarques"></ol>
      <div class="ajout"><button class="g-v-temps" data-r="caler" title="Prendre le moment actuel de la vidéo">0:00</button><input type="text" maxlength="400" placeholder="Votre remarque…" enterkeyhint="send"><button class="g-v-btn plein" data-r="ajouter">Ajouter</button></div>
      <small>Mettez la vidéo au bon moment, écrivez, puis « Ajouter ». La vidéo se met en pause pendant que vous écrivez.</small>`;
    $('.g-v-scene', el).appendChild(box);
    majBulle();
    const input = $('input', box), chip = $('.g-v-temps', box), ol = $('.remarques', box);
    let fige = null;
    const t = () => (fige !== null ? fige : Math.floor(video?.currentTime || 0));
    const majChip = () => { chip.textContent = duree(t()); };
    const dessiner = () => {
      const r = lireRemarques(E.choix.get(f.id)?.commentaire);
      ol.innerHTML = (r.libre ? `<li class="libre"><span>${esc(r.libre)}</span></li>` : '')
        + r.items.map((x, k) => `<li><button class="g-v-temps" data-r="aller" data-t="${x.t}">${duree(x.t)}</button><span>${esc(x.txt)}</span><button class="suppr" data-r="suppr" data-k="${k}" aria-label="Supprimer">${ico('fermer')}</button></li>`).join('')
        || '<li class="vide">Aucune remarque pour l’instant.</li>';
      reperes();
    };
    const enregistrer = async (r) => {
      try { await choisir(f, ecrireRemarques(r), 'commentaire'); } catch { /* toast déjà affiché */ }
      dessiner(); majBulle();
      $('[data-v="commenter"]', el)?.classList.toggle('actif', !!E.choix.get(f.id)?.commentaire);
    };
    const ajouter = async () => {
      const txt = input.value.trim().replace(/\s*\n\s*/g, ' ');
      if (!txt) { input.focus(); return; }
      const r = lireRemarques(E.choix.get(f.id)?.commentaire);
      r.items.push({ t: t(), txt });
      r.items.sort((a, b) => a.t - b.t);
      input.value = ''; fige = null; majChip();
      await enregistrer(r);
    };
    video?.addEventListener('timeupdate', majChip);
    input.addEventListener('focus', () => { if (video && !video.paused) video.pause(); fige = Math.floor(video?.currentTime || 0); majChip(); });
    input.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); ajouter(); } if (ev.key === 'Escape') { box.remove(); majBulle(); } });
    box.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-r]');
      if (!b) return;
      ev.stopPropagation();
      if (b.dataset.r === 'ajouter') return ajouter();
      if (b.dataset.r === 'caler') { fige = Math.floor(video?.currentTime || 0); majChip(); input.focus(); return; }
      if (b.dataset.r === 'aller' && video) { video.currentTime = Number(b.dataset.t); video.pause(); fige = null; majChip(); return; }
      if (b.dataset.r === 'suppr') {
        const r = lireRemarques(E.choix.get(f.id)?.commentaire);
        r.items.splice(Number(b.dataset.k), 1);
        await enregistrer(r);
      }
    });
    majChip(); dessiner();
    if (window.matchMedia('(hover: hover)').matches) input.focus({ preventScroll: true });
  }

  function commenter() {
    const { el, liste, i } = E.vision;
    const f = liste[i];
    const deja = $('.g-v-com', el);
    if (deja) { deja.remove(); majBulle(); return; }
    if (f.type === 'video') return commenterVideo(f);
    const box = document.createElement('div');
    box.className = 'g-v-com';
    box.innerHTML = `<textarea placeholder="Une remarque sur cette ${f.type === 'video' ? 'vidéo' : 'photo'} ? (recadrage, retouche…)" maxlength="2000"></textarea>
      <div class="ligne"><span class="etat">${f.type === 'video' ? '<button class="g-v-btn" data-v="temps">⏱ Ajouter le minutage</button>' : ''}</span><button class="g-v-btn" data-v="ok-com">OK</button></div>`;
    $('.g-v-scene', el).appendChild(box);
    majBulle();
    const ta = $('textarea', box);
    ta.value = E.choix.get(f.id)?.commentaire || '';
    ta.focus();
    let minuteur;
    const enregistrer = async () => {
      clearTimeout(minuteur);
      if ((E.choix.get(f.id)?.commentaire || '') === ta.value.trim()) return;
      try {
        await choisir(f, ta.value.trim(), 'commentaire');
        const etat = $('.etat', box);
        if (etat && f.type !== 'video') etat.textContent = 'Enregistré';
        $('[data-v="commenter"]', el)?.classList.toggle('actif', !!ta.value.trim());
      } catch { /* toast déjà affiché */ }
    };
    ta.addEventListener('input', () => { clearTimeout(minuteur); minuteur = setTimeout(enregistrer, 800); });
    ta.addEventListener('blur', enregistrer);
    ta.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') { enregistrer(); box.remove(); majBulle(); } });
  }

  function clicVision(ev) {
    const r = ev.target.closest('.g-v-reperes [data-r="aller"]');
    if (r) { const video = $('.g-v-cadre video', E.vision.el); if (video) { video.currentTime = Number(r.dataset.t); video.pause(); } return; }
    const t = ev.target.closest('[data-v],[data-c]');
    if (!t) return;
    const v = t.dataset.v;
    if (t.dataset.c) return choixVision(t.dataset.c);
    if (v === 'fermer') return fermer();
    if (v === 'zoom') return zoomBascule();
    if (v === 'prec') return aller(-1);
    if (v === 'suiv') return aller(1);
    if (v === 'aller') return aller(Number(t.dataset.i) - E.vision.i);
    if (v === 'commenter') return commenter();
    if (v === 'ok-com') { $('textarea', E.vision.el)?.blur(); t.closest('.g-v-com').remove(); setTimeout(majBulle, 50); return; }
    if (v === 'bulle') { if (E.data.galerie.commentaires && peutChoisir()) commenter(); else t.classList.toggle('ouverte'); return; }
    if (v === 'temps') {
      const video = $('video', E.vision.el);
      const ta = $('.g-v-com textarea', E.vision.el);
      if (video && ta) {
        const s = Math.floor(video.currentTime);
        ta.setRangeText(`[${duree(s)}] `, ta.selectionStart, ta.selectionEnd, 'end');
        ta.focus();
        ta.dispatchEvent(new Event('input'));
      }
    }
  }

  document.addEventListener('keydown', (ev) => {
    if (!E.vision || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.target.matches?.('textarea, input:not([type=checkbox])')) return;
    const k = ev.key.toLowerCase();
    if (k === 'arrowright' && !(E.vision.z?.s > 1.01)) aller(1);
    else if (k === 'arrowleft' && !(E.vision.z?.s > 1.01)) aller(-1);
    else if (k === 'escape') { if (E.vision.z?.s > 1.01) zoomer(1); else fermer(); }
    else if (k === 'z' || k === '+' || k === '=') { if (k === 'z') zoomBascule(); else zoomer(E.vision.z.s * 1.5); }
    else if (k === '-') zoomer(E.vision.z.s / 1.5);
    else if (!peutChoisir()) return;
    else if (k === 'v') choixVision('oui');
    else if (k === 'p') choixVision('peut');
    else if (k === 'x') choixVision('non');
    else if (k === 'c' && E.data.galerie.commentaires && peutChoisir()) { ev.preventDefault(); commenter(); }
  });

  // Glisser à gauche / droite pour naviguer, vers le bas pour fermer (téléphone)
  // ─── Zoom (photo seulement) : pincer / double-tap sur téléphone, clic / molette sur ordi ───
  const ZOOM_MAX = 4, ZOOM_CLIC = 2.5;
  const zoomPossible = () => E.vision && E.vision.liste[E.vision.i]?.type === 'photo';
  function appliquerZoom(anime = true) {
    const z = E.vision.z, cadre = $('.g-v-cadre', E.vision.el);
    if (!cadre) return;
    // Bornes : l'image ne peut pas glisser au-delà de ses bords
    const w = cadre.offsetWidth, h = cadre.offsetHeight;
    const mx = Math.max(0, (z.s - 1) * w / 2), my = Math.max(0, (z.s - 1) * h / 2);
    z.x = Math.max(-mx, Math.min(mx, z.x)); z.y = Math.max(-my, Math.min(my, z.y));
    cadre.classList.toggle('geste', !anime);
    cadre.style.transform = z.s > 1 ? `translate(${z.x}px, ${z.y}px) scale(${z.s})` : '';
    E.vision.el.classList.toggle('zoome', z.s > 1.01);
    $('[data-v="zoom"]', E.vision.el)?.classList.toggle('actif', z.s > 1.01);
  }
  // Zoome à l'échelle s en gardant le point (px, py) de l'écran immobile
  function zoomer(s, px, py, anime = true) {
    if (!zoomPossible()) return;
    const z = E.vision.z, cadre = $('.g-v-cadre', E.vision.el);
    const r = cadre.parentElement.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (px === undefined) { px = cx; py = cy; }
    s = Math.max(1, Math.min(ZOOM_MAX, s));
    const k = s / z.s;
    z.x = px - cx - k * (px - cx - z.x); z.y = py - cy - k * (py - cy - z.y); z.s = s;
    if (s <= 1) { z.x = 0; z.y = 0; }
    appliquerZoom(anime);
  }
  const zoomBascule = (px, py) => zoomer(E.vision.z.s > 1.01 ? 1 : ZOOM_CLIC, px, py);

  function gestes(el) {
    const scene = $('.g-v-scene', el);
    const doigts = new Map();
    let depart = null, pince = null, dernierTap = 0, aBouge = false;
    el.addEventListener('gesturestart', (ev) => ev.preventDefault()); // Safari : pas de zoom de la page
    scene.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('video, .g-v-com, button')) return;
      try { scene.setPointerCapture(ev.pointerId); } catch { /* pointeur synthétique */ }
      doigts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (doigts.size === 1) { depart = { x: ev.clientX, y: ev.clientY, t: Date.now(), zx: E.vision.z.x, zy: E.vision.z.y }; aBouge = false; pince = null; }
      if (doigts.size === 2 && zoomPossible()) {
        const [a, b] = [...doigts.values()];
        pince = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: E.vision.z.s };
        depart = null;
      }
    });
    scene.addEventListener('pointermove', (ev) => {
      if (!doigts.has(ev.pointerId)) return;
      doigts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pince && doigts.size >= 2) {
        const [a, b] = [...doigts.values()];
        zoomer(pince.s * Math.hypot(a.x - b.x, a.y - b.y) / pince.d, (a.x + b.x) / 2, (a.y + b.y) / 2, false);
        return;
      }
      if (!depart) return;
      const dx = ev.clientX - depart.x, dy = ev.clientY - depart.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) aBouge = true;
      if (E.vision.z.s > 1.01 && aBouge) { // glisser = se déplacer dans la photo zoomée
        E.vision.z.x = depart.zx + dx; E.vision.z.y = depart.zy + dy;
        appliquerZoom(false);
      }
    });
    const fin = (ev) => {
      if (!doigts.has(ev.pointerId)) return;
      doigts.delete(ev.pointerId);
      if (pince) { if (!doigts.size) { pince = null; if (E.vision.z.s < 1.05) zoomer(1); else appliquerZoom(); } return; }
      if (!depart || ev.type === 'pointercancel') { depart = null; return; }
      const dx = ev.clientX - depart.x, dy = ev.clientY - depart.y, dt = Date.now() - depart.t;
      const d = depart; depart = null;
      if (E.vision.z.s > 1.01) { // zoomé : on ne change pas de photo, un tap/clic dézoome
        if (!aBouge && (ev.pointerType === 'mouse' || Date.now() - dernierTap < 300)) zoomBascule(ev.clientX, ev.clientY);
        dernierTap = aBouge ? 0 : Date.now();
        appliquerZoom();
        return;
      }
      if (!aBouge && dt < 300) {
        if (ev.pointerType === 'mouse') return zoomBascule(ev.clientX, ev.clientY);
        if (Date.now() - dernierTap < 300) { dernierTap = 0; return zoomBascule(ev.clientX, ev.clientY); }
        dernierTap = Date.now();
        return;
      }
      if (dt > 800) return;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) aller(dx < 0 ? 1 : -1);
      else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) fermer();
      void d;
    };
    scene.addEventListener('pointerup', fin);
    scene.addEventListener('pointercancel', fin);
    scene.addEventListener('wheel', (ev) => {
      if (!zoomPossible()) return;
      ev.preventDefault();
      zoomer(E.vision.z.s * Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0025)), ev.clientX, ev.clientY, false);
    }, { passive: false });
  }

  // ─── Envoi de la sélection ───
  function modale(html) {
    const m = document.createElement('div');
    m.className = 'g-modale';
    m.innerHTML = `<div class="boite" role="dialog" aria-modal="true">${html}</div>`;
    m.addEventListener('click', (ev) => { if (ev.target === m || ev.target.closest('[data-fermer]')) m.remove(); });
    document.body.appendChild(m);
    return m;
  }

  function fenetreEnvoi() {
    const g = E.data.galerie;
    const c = compter();
    const v = E.data.versions.find((x) => x.id === E.version);
    const m = modale(`
      <h3>${v?.envoyee_le ? 'Renvoyer ma sélection' : 'Envoyer ma sélection'}</h3>
      <div class="g-resume">
        <div><b>${c.oui}</b>Validées</div><div><b>${c.peut}</b>Peut-être</div><div><b>${c.non}</b>Refusées</div><div><b>${c.rien}</b>Sans avis</div>
      </div>
      ${g.objectif && c.oui !== g.objectif ? `<p>Je vous proposais d’en choisir <b>${g.objectif}</b>${c.oui > g.objectif ? ' : vous en avez validé ' + (c.oui - g.objectif) + ' de plus.' : '.'}</p>` : ''}
      ${c.rien ? `<p>${pluriel(c.rien, 'photo')} sans avis : je ne ${c.rien > 1 ? 'les retiendrai' : 'la retiendrai'} pas.</p>` : ''}
      <label class="g-champ"><span>Votre prénom</span><input class="g-input" name="nom" autocomplete="given-name" value="${esc(localStorage.getItem('ka-nom') || '')}"></label>
      <label class="g-champ"><span>Un petit mot pour moi (facultatif)</span><textarea class="g-input" name="message" maxlength="3000"></textarea></label>
      <p class="g-erreur" role="alert"></p>
      <div class="boutons"><button class="g-btn" data-fermer>Pas encore</button><button class="g-btn plein" data-ok>Envoyer</button></div>
      <p style="font-size:13px">Vous pourrez encore modifier vos choix après l’envoi.</p>`);
    $('[data-ok]', m).addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      const nom = $('[name=nom]', m).value.trim();
      const message = $('[name=message]', m).value.trim();
      localStorage.setItem('ka-nom', nom);
      btn.disabled = true;
      try {
        const r = await requete('/envoyer', { method: 'POST', body: { version: E.version, nom, message } });
        if (v) v.envoyee_le = r.envoyee_le;
        if (!r.prevenu) prevenir(nom, message, c, v);
        rendreOnglets();
        m.querySelector('.boite').innerHTML = `<h3>Merci${nom ? ' ' + esc(nom) : ''} !</h3><p>J’ai bien reçu votre sélection (${pluriel(c.oui, 'photo validée')}). Je reviens vers vous très vite.</p><div class="boutons"><button class="g-btn plein" data-fermer>Fermer</button></div>`;
      } catch (e) {
        $('.g-erreur', m).textContent = e.message;
        btn.disabled = false;
      }
    });
  }

  // Petit email à Kilian par Web3Forms, tant que le serveur ne peut pas l'envoyer lui-même (Resend). Si ça échoue, la sélection reste enregistrée.
  function prevenir(nom, message, c, v) {
    if (!CONF.web3forms) return;
    const g = E.data.galerie;
    const lignes = [
      `Galerie : ${g.titre}${g.client ? ' (' + g.client + ')' : ''}`,
      v && E.data.versions.length > 1 ? `Version : ${v.nom}` : '',
      `Validées : ${c.oui} · Peut-être : ${c.peut} · Refusées : ${c.non} · Sans avis : ${c.rien}`,
      nom ? `Envoyée par : ${nom}` : '',
      message ? `\nMessage :\n${message}` : '',
      `\nVoir le détail et copier les noms de fichiers : ${location.origin}/g/admin#${g.id}`,
    ].filter(Boolean);
    fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        access_key: CONF.web3forms,
        subject: `Sélection reçue : ${g.titre}`,
        from_name: 'Galeries kilian-aiello.ch',
        name: nom || g.client || 'Client',
        message: lignes.join('\n'),
      }),
    }).catch(() => {});
  }

  // ─── Téléchargement pleine qualité (si Kilian l'a activé) ───
  function fenetreTelechargement() {
    const fs = fichiersVersion().filter((f) => f.original);
    if (E.livree) {
      const tous = E.data.fichiers.filter((f) => f.original);
      const parties = new Set(tous.map((f) => f.version)).size;
      const m = modale(`<h3>Télécharger</h3><p>${pluriel(tous.length, 'fichier')} en pleine qualité, réunis dans un dossier .zip${parties > 1 ? `, rangés en ${parties} dossiers` : ''}.</p>
        <div class="g-barre-dl" hidden><i></i></div><p class="etat" hidden></p>
        <div class="boutons"><button class="g-btn petit" data-fermer>Fermer</button></div>`);
      telechargerLot(tous, m);
      return;
    }
    const oui = fs.filter((f) => statut(f) === 'oui');
    const g = E.data.galerie;
    const m = modale(`
      <h3>Télécharger</h3>
      <p>Les fichiers en pleine qualité, réunis dans un dossier .zip.</p>
      <div class="boutons" style="justify-content:stretch;display:grid;gap:10px">
        ${g.choix_actifs && oui.length ? `<button class="g-btn plein" data-lot="oui">Mes validées (${oui.length})</button>` : ''}
        <button class="g-btn ${g.choix_actifs && oui.length ? '' : 'plein'}" data-lot="tout">Tout (${fs.length})</button>
      </div>
      <div class="g-barre-dl" hidden><i></i></div><p class="etat" hidden></p>
      <div class="boutons"><button class="g-btn petit" data-fermer>Fermer</button></div>`);
    m.querySelectorAll('[data-lot]').forEach((b) => b.addEventListener('click', () => {
      m.querySelectorAll('[data-lot]').forEach((x) => { x.disabled = true; });
      telechargerLot(b.dataset.lot === 'oui' ? oui : fs, m);
    }));
  }

  async function telechargerLot(liste, m) {
    const barre = $('.g-barre-dl', m), etat = $('.etat', m);
    barre.hidden = false; etat.hidden = false;
    const total = liste.reduce((s, f) => s + (f.taille || 0), 0);
    const nomZip = (E.data.galerie.titre || 'photos').replace(/[\\/:*?"<>|]+/g, '-') + '.zip';
    // Au-delà de ~1,8 Go, un zip en mémoire devient risqué : fichiers un par un.
    if (total > 1.8e9) {
      etat.textContent = 'Beaucoup de fichiers : ils arrivent un par un dans vos téléchargements.';
      for (let k = 0; k < liste.length; k++) {
        const a = document.createElement('a');
        a.href = url(liste[k], 'original') + '&dl=1';
        a.download = liste[k].nom;
        document.body.appendChild(a); a.click(); a.remove();
        $('i', barre).style.width = ((k + 1) / liste.length * 100) + '%';
        await new Promise((r) => setTimeout(r, 900));
      }
      etat.textContent = 'Terminé.';
      return;
    }
    // Un dossier par partie (Ambiance, Concert…), ou par version si une partie en a plusieurs livrées
    const livreesParPartie = new Map();
    E.data.versions.forEach((v) => { if (v.partie && liste.some((f) => f.version === v.id)) livreesParPartie.set(v.partie, (livreesParPartie.get(v.partie) || 0) + 1); });
    const nomsV = new Map(E.data.versions.map((v) => [v.id, v.partie && livreesParPartie.get(v.partie) === 1 ? v.partie : v.nom]));
    const dossier = (f) => (nomsV.get(f.version) || 'Photos').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Photos';
    const dossiers = new Set(liste.map((f) => f.version)).size > 1;
    try {
      const zip = new Zip();
      let fait = 0;
      for (const f of liste) {
        etat.textContent = `${f.nom} (${liste.indexOf(f) + 1} / ${liste.length})`;
        const r = await fetch(url(f, 'original'), { credentials: 'same-origin' });
        if (!r.ok) throw new Error('Téléchargement refusé');
        const lecteur = r.body.getReader();
        const morceaux = [];
        while (true) {
          const { done, value } = await lecteur.read();
          if (done) break;
          morceaux.push(value);
          fait += value.length;
          $('i', barre).style.width = Math.min(100, fait / (total || 1) * 100) + '%';
        }
        zip.ajouter(dossiers ? `${dossier(f)}/${f.nom}` : f.nom, morceaux);
      }
      etat.textContent = 'Préparation du dossier…';
      const blob = zip.fin();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = nomZip;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      etat.textContent = 'C’est prêt ! Le dossier est dans vos téléchargements.';
    } catch (e) {
      etat.textContent = 'Le téléchargement a échoué : ' + e.message;
    }
  }

  // Zip minimal « sans compression » (les photos et vidéos sont déjà compressées)
  const TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  class Zip {
    constructor() { this.parts = []; this.central = []; this.pos = 0; this.noms = new Set(); }
    ajouter(nom, morceaux) {
      let n = nom, k = 2;
      while (this.noms.has(n)) n = nom.replace(/(\.[^.]*)?$/, ` (${k++})$1`);
      this.noms.add(n);
      let crc = 0xFFFFFFFF, taille = 0;
      for (const m of morceaux) { taille += m.length; for (let i = 0; i < m.length; i++) crc = TABLE[(crc ^ m[i]) & 255] ^ (crc >>> 8); }
      crc = (crc ^ 0xFFFFFFFF) >>> 0;
      const nb = new TextEncoder().encode(n);
      const d = new Date();
      const heure = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
      const jour = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
      const loc = new DataView(new ArrayBuffer(30));
      loc.setUint32(0, 0x04034b50, true); loc.setUint16(4, 20, true); loc.setUint16(6, 0x0800, true); loc.setUint16(8, 0, true);
      loc.setUint16(10, heure, true); loc.setUint16(12, jour, true); loc.setUint32(14, crc, true);
      loc.setUint32(18, taille, true); loc.setUint32(22, taille, true); loc.setUint16(26, nb.length, true); loc.setUint16(28, 0, true);
      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
      cen.setUint16(10, 0, true); cen.setUint16(12, heure, true); cen.setUint16(14, jour, true); cen.setUint32(16, crc, true);
      cen.setUint32(20, taille, true); cen.setUint32(24, taille, true); cen.setUint16(28, nb.length, true);
      cen.setUint32(42, this.pos, true);
      this.parts.push(loc, nb, new Blob(morceaux));
      this.central.push(cen, nb);
      this.pos += 30 + nb.length + taille;
    }
    fin() {
      const tailleCentral = this.central.reduce((s, p) => s + (p.byteLength ?? p.length), 0);
      const fin = new DataView(new ArrayBuffer(22));
      fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, this.noms.size, true); fin.setUint16(10, this.noms.size, true);
      fin.setUint32(12, tailleCentral, true); fin.setUint32(16, this.pos, true);
      return new Blob([...this.parts, ...this.central, fin], { type: 'application/zip' });
    }
  }

  // ─── Protection : pas de clic droit, pas d'enregistrement, captures découragées ───
  // Protection simple : pas de clic droit, pas de glisser, pas d'enregistrement ni d'impression (les aperçus restent réduits)
  function protection() {
    document.body.classList.add('g-protege');
    document.addEventListener('contextmenu', (ev) => { if (!ev.target.closest('input, textarea')) ev.preventDefault(); });
    document.addEventListener('dragstart', (ev) => { if (ev.target.tagName === 'IMG' || ev.target.tagName === 'VIDEO') ev.preventDefault(); });
    document.addEventListener('keydown', (ev) => {
      const k = ev.key.toLowerCase();
      if ((ev.metaKey || ev.ctrlKey) && (k === 's' || k === 'p')) ev.preventDefault();
    }, true);
  }


  function filigrane(texte) {
    const t = esc(texte.toUpperCase()).slice(0, 60);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="340" height="220"><g transform="rotate(-28 170 110)" font-family="Helvetica, Arial, sans-serif" font-size="15" font-weight="700" letter-spacing="2" text-anchor="middle"><text x="170" y="116" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="3">${t}</text><text x="170" y="116" fill="rgba(255,255,255,.7)">${t}</text></g></svg>`;
    document.documentElement.style.setProperty('--filigrane', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
  }

  charger();
})();
