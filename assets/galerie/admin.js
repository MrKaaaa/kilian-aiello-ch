/* Galeries privées — outil admin (caché : /g/admin, protégé par le mot de passe ADMIN_MOT_DE_PASSE). */
(() => {
  'use strict';
  const API = '/g/api/admin';
  const app = document.getElementById('app');
  const TAILLE_APERCU = 2048; // ce que voit le client (pas la pleine qualité)
  const TAILLE_MINI = 640; // vignettes de la grille
  const MORCEAU = 50 * 1024 * 1024; // gros fichiers envoyés par morceaux de 50 Mo
  const LIMITE_DIRECT = 90 * 1024 * 1024;
  const ICO = {
    oui: '<path d="M5 12.6l4.3 4.3L19 7.2"/>',
    peut: '<path d="M8.3 8.6a3.8 3.8 0 1 1 5.6 3.35c-1.2.65-1.9 1.45-1.9 2.75v.35"/><path d="M12 19.2h.01"/>',
    non: '<path d="M6.8 6.8l10.4 10.4M17.2 6.8L6.8 17.2"/>',
  };
  ICO.image = '<rect x="4" y="5" width="16" height="14" rx="2.5"/><path d="M4.5 16l4.5-4.5 3.5 3.5 2.5-2.5 4.5 4.5"/><circle cx="15.5" cy="9.5" r="1.4"/>';
  ICO.bulle = '<path d="M7.5 4.5h9a2.5 2.5 0 0 1 2.5 2.5v5.5a2.5 2.5 0 0 1-2.5 2.5H11l-4 3.5V15h.5A2.5 2.5 0 0 1 5 12.5V7a2.5 2.5 0 0 1 2.5-2.5z"/>';
  ICO.cadenas = '<rect x="5.5" y="10.5" width="13" height="9" rx="2.2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>';
  const ico = (k) => (ICO[k] ? `<svg class="g-ico" viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>` : '');

  let E = { liste: null, g: null, onglet: 'fichiers', version: null, envois: 0, format: 'ligne' };

  // ─── Outils ───
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (sel, el = app) => el.querySelector(sel);
  const trier = (a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true, sensitivity: 'base' });
  const octets = (n) => n > 1e9 ? (n / 1e9).toFixed(1).replace('.', ',') + ' Go' : n > 1e6 ? Math.round(n / 1e6) + ' Mo' : Math.round(n / 1e3) + ' ko';
  const quand = (iso) => {
    if (!iso) return '';
    const s = (Date.now() - new Date(iso)) / 1000;
    if (s < 3600) return 'il y a ' + Math.max(1, Math.round(s / 60)) + ' min';
    if (s < 86400) return 'il y a ' + Math.round(s / 3600) + ' h';
    return 'le ' + new Date(iso).toLocaleDateString('fr-CH', { day: 'numeric', month: 'short' });
  };
  // Les versions d'une même partie restent côte à côte (Ambiance v1, v2 · Concert v1, v2)
  function ranger(versions) {
    const premier = new Map();
    versions.forEach((v) => { const p = v.partie || ''; if (!premier.has(p) || v.ordre < premier.get(p)) premier.set(p, v.ordre); });
    return versions.sort((a, b) => premier.get(a.partie || '') - premier.get(b.partie || '') || a.ordre - b.ordre);
  }
  const parties = () => [...new Set(E.g.versions.map((v) => v.partie || ''))];
  const lienClient = (g) => location.origin + '/g/' + g.slug;
  const media = (gid, fid, v) => `/g/m/${gid}/${fid}/${v}${v === 'mini' || v === 'apercu' ? '?v=' + (E.g?.fichiers?.find((x) => x.id === fid)?.taille_apercu || 0) : ''}`;

  function toast(texte) {
    document.querySelectorAll('.g-toast').forEach((x) => x.remove());
    const t = document.createElement('div');
    t.className = 'g-toast';
    t.textContent = texte;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2700);
  }

  async function api(chemin, options = {}) {
    const r = await fetch(API + chemin, {
      credentials: 'same-origin',
      headers: options.body !== undefined ? { 'content-type': 'application/json' } : {},
      ...options,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    let data = {};
    try { data = await r.json(); } catch { /* vide */ }
    if (r.status === 401 && chemin !== '/connexion') { connexion(); throw new Error('Connexion nécessaire'); }
    if (!r.ok) throw new Error(data.erreur || 'Erreur réseau');
    return data;
  }

  async function copier(texte, quoi = 'Copié') {
    try { await navigator.clipboard.writeText(texte); toast(quoi + ' ✓'); }
    catch { prompt('Copiez ce texte :', texte); }
  }

  // ─── Connexion ───
  function connexion() {
    app.className = '';
    app.innerHTML = `
      <main class="g-porte"><form>
        <p class="surtitre">Kilian Aiello</p>
        <h1>Galeries clients</h1>
        <label class="g-champ"><span>Mot de passe admin</span>
          <input class="g-input" type="password" name="mdp" autocomplete="current-password" required autofocus></label>
        <p class="g-erreur" role="alert"></p>
        <button class="g-btn plein" type="submit">Se connecter</button>
      </form></main>`;
    const form = $('form');
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        await api('/connexion', { method: 'POST', body: { mot_de_passe: form.mdp.value } });
        route();
      } catch (e) { $('.g-erreur').textContent = e.message; form.mdp.select(); }
    });
  }

  // ─── Navigation (#id de galerie dans l'adresse) ───
  async function route() {
    const [gid, onglet] = location.hash.slice(1).split('/');
    if (E.envois) return; // ne pas quitter pendant un envoi
    try {
      if (gid) { E.onglet = onglet || E.onglet || 'fichiers'; await ouvrirGalerie(gid); }
      else await liste();
    } catch (e) { if (e.message !== 'Connexion nécessaire') toast(e.message); }
  }
  addEventListener('hashchange', route);
  addEventListener('beforeunload', (ev) => { if (E.envois) { ev.preventDefault(); ev.returnValue = ''; } });

  // ─── Liste des galeries ───
  async function liste() {
    const { galeries } = await api('/galeries');
    E.liste = galeries;
    E.g = null;
    app.className = '';
    document.title = 'Galeries · Admin';
    app.innerHTML = `
      <header class="a-entete"><h1>Galeries</h1>
        <div class="g-actions"><a class="g-btn petit" href="/g/boutique">Boutique</a><button class="g-btn plein petit" data-a="nouvelle">+ Nouvelle galerie</button></div></header>
      <div class="a-page">
        <div id="jauge"></div>
        ${galeries.length ? `<div class="a-liste">${galeries.map(carte).join('')}</div>`
          : '<div class="a-carte" style="text-align:center;padding:60px 20px"><h2 style="justify-content:center">Aucune galerie pour le moment</h2><p style="color:var(--gris)">Créez-en une, glissez vos photos, envoyez le lien.</p><div><button class="g-btn plein" data-a="nouvelle">+ Nouvelle galerie</button></div></div>'}
        <p class="a-pied"><button class="a-lien-texte" data-a="deconnexion">Se déconnecter</button></p>
      </div>`;
    jauge();
    app.onclick = async (ev) => {
      const t = ev.target.closest('[data-a]');
      if (!t) return;
      if (t.dataset.a === 'nouvelle') nouvelle();
      if (t.dataset.a === 'deconnexion') { await api('/deconnexion', { method: 'POST' }); connexion(); }
      if (t.dataset.a === 'copier') { ev.preventDefault(); copier(t.dataset.lien, 'Lien copié'); }
    };
  }

  // Jauge de stockage : grise, puis orange dès 70 %, rouge dès 90 % avec une alerte bien visible
  async function jauge() {
    const el = document.getElementById('jauge');
    if (!el) return;
    let d;
    try { d = await api('/stockage'); } catch { return; }
    const p = d.occupe / d.limite;
    const reste = Math.max(0, d.limite - d.occupe);
    const niveau = p >= 0.9 ? 'rouge' : p >= 0.7 ? 'orange' : '';
    const photos = Math.floor(reste / 2.5e6);
    el.innerHTML = `<div class="a-jauge ${niveau}">
      <div class="ligne"><b>Stockage : ${octets(d.occupe)} / ${octets(d.limite)}</b><span>${Math.round(p * 100)} %</span></div>
      <div class="barre"><i style="width:${Math.min(100, p * 100)}%"></i></div>
      <small ${!niveau && el.classList.contains('compacte') ? 'hidden' : ''}>${niveau === 'rouge' ? `⚠ Presque plein : il reste ${octets(reste)} (≈ ${photos} photos). Supprimez une ancienne galerie, les envois s’arrêteront à ${octets(d.limite)}.`
        : niveau === 'orange' ? `Bientôt plein : il reste ${octets(reste)} (≈ ${photos} photos en pleine qualité). Pensez à supprimer les galeries déjà livrées.`
        : `Il reste ${octets(reste)} (≈ ${photos} photos en pleine qualité). Gratuit jusqu’au bout : les envois s’arrêtent tout seuls avant les 10 Go, jamais de frais.`}</small></div>`;
  }

  function carte(g) {
    const vignette = g.couverture || g.premier;
    // Une seule étiquette d'état, la plus avancée (Expirée > Téléchargée > Livrée > Sélection reçue > Vue)
    const etiquettes = [];
    const expiree = g.purgee || (g.expire_le && g.expire_le < new Date().toISOString().slice(0, 10));
    if (expiree) etiquettes.push(`<span class="a-etiquette">Expirée${g.purgee ? ' · fichiers supprimés' : ''}</span>`);
    else if (g.livree_le) {
      etiquettes.push(`<span class="a-etiquette vert">↓ Livrée · ${g.nb_livres} fichier${g.nb_livres > 1 ? 's' : ''}</span>`);
      etiquettes.push(g.telecharge_dernier
        ? `<span class="a-etiquette vert">✓ Téléchargée ${quand(g.telecharge_dernier)}${g.nb_telecharges < g.nb_livres ? ` · ${g.nb_telecharges}/${g.nb_livres}` : ''}</span>`
        : '<span class="a-etiquette orange">Pas encore téléchargée</span>');
    } else if (g.envoyee_le) etiquettes.push(`<span class="a-etiquette vert">✓ Sélection reçue ${quand(g.envoyee_le)}</span>`);
    else if (g.vue_le) etiquettes.push(`<span class="a-etiquette">Vue ${quand(g.vue_le)}</span>`);
    else etiquettes.push('<span class="a-etiquette">Pas encore ouverte</span>');
    if (g.protegee && !expiree) etiquettes.push('<span class="a-etiquette">🔒 Mot de passe</span>');
    const nb = [g.nb_photos && g.nb_photos + ' photo' + (g.nb_photos > 1 ? 's' : ''), g.nb_videos && g.nb_videos + ' vidéo' + (g.nb_videos > 1 ? 's' : '')].filter(Boolean).join(' · ') || 'Vide';
    return `<a class="a-galerie" href="#${g.id}">
      <div class="vignette">${vignette ? `<img loading="lazy" alt="" src="${media(g.id, vignette, 'mini')}">` : `<span>${g.purgee ? 'Fichiers supprimés' : 'Aucun fichier'}</span>`}</div>
      <div class="infos"><span class="titre">${esc(g.titre)}</span>
        <span class="meta">${esc(g.client || '—')} · ${nb} · ${octets(g.octets)}</span>
        ${g.nb_choix ? `<span class="meta">${g.nb_oui} validée${g.nb_oui > 1 ? 's' : ''}</span>` : ''}
        <div class="a-etiquettes">${etiquettes.join('')}</div>
        <div style="margin-top:10px"><button class="g-btn petit" data-a="copier" data-lien="${esc(lienClient(g))}">Copier le lien</button></div>
      </div></a>`;
  }

  // Combien de temps le lien reste ouvert après la livraison (0 = jamais supprimé automatiquement)
  const choixJours = (val = 0) => `<label class="g-champ"><span>Après la livraison, supprimer la galerie</span><select class="g-input" name="jours_apres_livraison">
    ${[[0, 'Jamais (je la supprime moi-même)'], [30, 'Après 30 jours'], [60, 'Après 60 jours'], [90, 'Après 90 jours'], [180, 'Après 6 mois'], [365, 'Après 1 an']].map(([n, t]) =>
      `<option value="${n}" ${Number(val) === n ? 'selected' : ''}>${t}</option>`).join('')}
    ${[0, 30, 60, 90, 180, 365].includes(Number(val)) ? '' : `<option value="${Number(val)}" selected>Après ${Number(val)} jours</option>`}
  </select><small>Le client est prévenu de la date sur sa page. Les fichiers sont alors effacés pour libérer de la place.</small></label>`;

  function nouvelle() {
    const m = modale(`<h3>Nouvelle galerie</h3>
      <label class="g-champ"><span>Titre (vu par le client)</span><input class="g-input" name="titre" placeholder="Mariage Léa & Tom" required></label>
      <label class="g-champ"><span>Client</span><input class="g-input" name="client" placeholder="Léa & Tom"></label>
      ${choixJours(0)}
      <p class="g-erreur"></p>
      <div class="boutons"><button class="g-btn" data-fermer>Annuler</button><button class="g-btn plein" data-ok>Créer</button></div>`);
    $('[name=titre]', m).focus();
    const ok = async () => {
      try {
        const r = await api('/galeries', { method: 'POST', body: { titre: $('[name=titre]', m).value, client: $('[name=client]', m).value, jours_apres_livraison: $('[name=jours_apres_livraison]', m).value } });
        m.remove();
        E.onglet = 'fichiers';
        location.hash = r.id;
      } catch (e) { $('.g-erreur', m).textContent = e.message; }
    };
    $('[data-ok]', m).addEventListener('click', ok);
    m.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ok(); });
  }

  function modale(html) {
    const m = document.createElement('div');
    m.className = 'g-modale';
    m.innerHTML = `<div class="boite" role="dialog" aria-modal="true">${html}</div>`;
    m.addEventListener('click', (ev) => { if (ev.target === m || ev.target.closest('[data-fermer]')) m.remove(); });
    document.body.appendChild(m);
    return m;
  }

  // ─── Une galerie ───
  async function ouvrirGalerie(gid) {
    const d = await api('/galeries/' + gid);
    d.fichiers.sort(trier);
    d.choix = new Map(d.choix.map((c) => [c.fichier, c]));
    ranger(d.versions);
    E.g = d;
    if (!d.versions.some((v) => v.id === E.version)) E.version = d.versions[d.versions.length - 1].id;
    document.title = d.galerie.titre + ' · Admin';
    rendreGalerie();
  }

  function rendreGalerie() {
    const { galerie: g, versions } = E.g;
    app.className = '';
    const livres = E.g.fichiers.filter((f) => f.livre && f.pret);
    const nbCom = E.g.fichiers.filter((f) => E.g.choix.get(f.id)?.commentaire).length;
    const jours = g.expire_le ? Math.round((new Date(g.expire_le + 'T12:00') - new Date(new Date().toISOString().slice(0, 10) + 'T12:00')) / 86400000) : null;
    app.innerHTML = `
      <header class="a-entete">
        <h1><a href="#" aria-label="Retour aux galeries">←</a><span>${esc(g.titre)}</span></h1>
        <a class="g-btn petit" href="${esc(lienClient(g))}" target="_blank" rel="noopener" title="Voir comme le client">Aperçu ↗</a>
      </header>
      <div class="a-page">
        <div class="a-carte a-tete">
          <div class="a-lien"><code>${esc(lienClient(g).replace(/^https?:\/\//, ''))}</code><button class="g-btn plein petit" data-a="copier-lien">Copier</button></div>
          <p class="a-infos">${[g.protegee ? '🔒 Mot de passe' : 'Sans mot de passe', g.filigrane && !g.livree_le ? 'Filigrane' : '', g.vue_le ? 'Vue ' + quand(g.vue_le) : 'Pas encore ouverte'].filter(Boolean).join(' · ')}${nbCom ? ` · <a href="#${g.id}/selection" class="a-lien-com">${ico('bulle')} ${nbCom} commentaire${nbCom > 1 ? 's' : ''}</a>` : ''}</p>
          ${g.livree_le
            ? `<div class="a-livraison faite"><div><b>✓ Livré ${quand(g.livree_le)} · ${livres.length} fichier${livres.length > 1 ? 's' : ''}</b>
                <small class="a-telecharge${g.telecharge_dernier ? ' ok' : ''}">${telechargement(g, livres)}</small>
                <small>${jours !== null ? (jours > 0 ? `Lien disponible encore ${jours} jour${jours > 1 ? 's' : ''} (jusqu’au ${new Date(g.expire_le).toLocaleDateString('fr-CH', { day: 'numeric', month: 'long' })}), puis suppression automatique.` : 'Expirée : fichiers supprimés.') : 'Lien disponible sans limite de temps.'}</small></div>
                <span class="a-formats"><button class="g-btn petit" data-a="livrer">Modifier</button><button class="g-btn petit" data-a="rouvrir">Rouvrir</button></span></div>`
            : `<div class="a-livraison"><div><b>Projet terminé ?</b><small>Le client télécharge seulement ce que vous livrez.</small></div>
                <button class="g-btn plein" data-a="livrer">✓ Terminer et livrer</button></div>`}
        </div>
        <nav class="a-onglets a-defile">
          ${[['fichiers', 'Fichiers'], ['selection', 'Sélection'], ['reglages', 'Réglages']].map(([k, n]) =>
            `<a class="g-onglet${E.onglet === k ? ' actif' : ''}" href="#${g.id}/${k}">${n}</a>`).join('')}
        </nav>
        ${E.onglet !== 'reglages' ? `<nav class="a-onglets a-defile a-versions" aria-label="Versions et albums">
          ${versions.map((v) => `<button class="g-onglet${v.id === E.version ? ' actif' : ''}" data-version="${v.id}">${esc(v.nom)}${v.terminee ? ' ✓' : ''}${v.visible ? '' : ' ◌'}</button>`).join('')}
          <button class="g-onglet a-plus" data-a="version-plus" title="Nouvelle version ou nouvel album">＋ Ajouter</button>
        </nav>` : ''}
        <div id="contenu"></div>
      </div>`;
    app.onclick = clicGalerie;
    app.onchange = null;
    if (E.onglet === 'fichiers') ongletFichiers();
    else if (E.onglet === 'selection') ongletSelection();
    else ongletReglages();
  }

  async function clicGalerie(ev) {
    const t = ev.target.closest('[data-a],[data-version]');
    if (!t) return;
    const g = E.g.galerie;
    if (t.dataset.version) { E.version = t.dataset.version; rendreGalerie(); return; }
    const a = t.dataset.a;
    try {
      if (a === 'copier-lien') copier(lienClient(g), 'Lien copié');
      if (a === 'version-plus') return fenetreAjout();
      if (a === 'version-renommer') {
        const v = E.g.versions.find((x) => x.id === E.version);
        const n = E.g.versions.filter((x) => (x.partie || '') === (v.partie || '')).length;
        const nom = prompt(`Nom de l’album (ex. Ambiance, Concert)${n > 1 ? ` : ses ${n} versions seront renommées` : ''}.\nLaissez vide pour « Version 1, 2… ».`, v.partie || '');
        if (nom !== null) { await api('/versions/' + v.id, { method: 'PATCH', body: { partie: nom.trim() } }); await ouvrirGalerie(g.id); }
      }
      if (a === 'version-menu') { const m = t.parentElement.querySelector('.a-menu'); m.hidden = !m.hidden; return; }
      if (a === 'livrer') return fenetreLivraison();
      if (a === 'rouvrir') {
        if (!confirm('Rouvrir la sélection ? Le client ne pourra plus télécharger tant que vous ne relivrez pas. Pensez à décocher « Terminée » sur la version où il doit choisir.')) return;
        await api(`/galeries/${g.id}/rouvrir`, { method: 'POST', body: {} });
        await ouvrirGalerie(g.id);
        toast('Sélection rouverte');
      }
      if (a === 'version-terminee') {
        const v = E.g.versions.find((x) => x.id === E.version);
        await api('/versions/' + v.id, { method: 'PATCH', body: { terminee: !v.terminee } });
        await ouvrirGalerie(g.id);
        toast(v.terminee ? 'Rouverte : le client peut de nouveau choisir' : 'Terminée : le client peut regarder, plus choisir');
      }
      if (a === 'version-visible') {
        const v = E.g.versions.find((x) => x.id === E.version);
        await api('/versions/' + v.id, { method: 'PATCH', body: { visible: !v.visible } });
        await ouvrirGalerie(g.id);
      }
      if (a === 'version-supprimer') {
        const v = E.g.versions.find((x) => x.id === E.version);
        if (!confirm(`Supprimer « ${v.nom} » et tous ses fichiers ? C'est définitif.`)) return;
        await api('/versions/' + v.id, { method: 'DELETE' });
        E.version = null;
        await ouvrirGalerie(g.id);
      }
      if (a === 'version-rouvrir') {
        await api('/versions/' + E.version, { method: 'PATCH', body: { rouvrir: true } });
        await ouvrirGalerie(g.id);
      }
      if (a === 'version-legere') return fenetreVersionLegere(E.g.fichiers.find((x) => x.id === t.dataset.id));
      if (a === 'image-video') return fenetreImageVideo(E.g.fichiers.find((x) => x.id === t.dataset.id));
      if (a === 'voir-com') {
        const f = E.g.fichiers.find((x) => x.id === t.dataset.id);
        const c = E.g.choix.get(t.dataset.id);
        const mm = modale(`<h3>Commentaire du client</h3><p style="font-weight:650">${esc(f?.nom || '')}</p>
          <img src="${media(g.id, f.id, 'mini')}" alt="" style="width:100%;max-height:240px;object-fit:contain;border-radius:10px;background:var(--fond-doux)">
          <p style="white-space:pre-wrap;font-size:16px;color:var(--encre)">${esc(c?.commentaire || '')}</p>
          <div class="boutons"><button class="g-btn plein" data-fermer>Fermer</button></div>`);
        void mm;
        return;
      }
      if (a === 'supprimer-fichier') {
        const f = E.g.fichiers.find((x) => x.id === t.dataset.id);
        if (!confirm(`Supprimer ${f.nom} ?`)) return;
        await api('/fichiers/' + f.id, { method: 'DELETE' });
        E.g.fichiers = E.g.fichiers.filter((x) => x.id !== f.id);
        ongletFichiers();
      }
      if (a === 'couverture') {
        await api('/galeries/' + g.id, { method: 'PATCH', body: { couverture: t.dataset.id } });
        g.couverture = t.dataset.id;
        ongletFichiers();
        toast('Photo de couverture choisie');
      }
      if (a === 'copier-export') copier($('#export-' + t.dataset.k).value, 'Liste copiée');
      if (a === 'format') { E.format = t.dataset.f; ongletSelection(); }
      if (a === 'csv') telechargerCsv();
      if (a === 'supprimer-galerie') {
        const mot = prompt(`Pour supprimer définitivement « ${g.titre} » et tous ses fichiers, tapez SUPPRIMER :`);
        if (mot !== 'SUPPRIMER') return;
        await api('/galeries/' + g.id, { method: 'DELETE' });
        toast('Galerie supprimée');
        location.hash = '';
      }
    } catch (e) { toast(e.message); }
  }

  // ─── Onglet fichiers + envoi ───
  function ongletFichiers() {
    const { galerie: g } = E.g;
    const v = E.g.versions.find((x) => x.id === E.version);
    const fs = E.g.fichiers.filter((f) => f.version === E.version);
    const prets = fs.filter((f) => f.pret);
    const garder = localStorage.getItem('ka-garder-originaux') !== '0';
    $('#contenu').innerHTML = `
      <div class="a-carte">
        <div class="a-barre-version">
          <span class="titre">${esc(v.nom)} <small>${prets.length} fichier${prets.length > 1 ? 's' : ''}${v.visible ? '' : ' · cachée'}</small></span>
          <label class="a-interrupteur petit" title="Visible par le client, mais il ne peut plus y valider ou refuser"><input type="checkbox" data-a="version-terminee" ${v.terminee ? 'checked' : ''}><b>Terminée</b></label>
          <span class="a-menu-zone"><button class="g-btn petit a-rond" data-a="version-menu" aria-label="Plus d’options">⋯</button>
            <span class="a-menu" hidden>
              <button data-a="version-renommer">Renommer l’album</button>
              <button data-a="version-visible">${v.visible ? 'Cacher au client' : 'Montrer au client'}</button>
              ${E.g.versions.length > 1 ? '<button data-a="version-supprimer" class="danger">Supprimer</button>' : ''}
            </span></span>
        </div>
        <label class="a-depot" id="depot">
          <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,image/avif,video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v" hidden>
          <b>＋ Ajouter des photos et vidéos</b>
          <small class="ordi">Glissez-les ici ou cliquez · JPEG, vidéos en MP4</small>
        </label>
        <label class="a-case"><input type="checkbox" id="garder" ${garder ? 'checked' : ''}> Garder la pleine qualité <small>(pour la livraison en HD)</small></label>
        <div class="a-file" id="file"></div>
        ${fs.length ? `<div class="a-grille">${fs.map((f) => {
          const c = E.g.choix.get(f.id);
          return `<div class="a-fichier${g.couverture === f.id ? ' couv' : ''}${f.pret ? '' : ' incomplet'}" title="${esc(f.nom)}">
            ${f.pret ? `<img loading="lazy" alt="" src="${media(g.id, f.id, 'mini')}">` : ''}
            ${c?.statut ? `<span class="etat ${c.statut}">${ico(c.statut)}</span>` : ''}
            ${c?.commentaire ? `<button class="a-bulle" data-a="voir-com" data-id="${f.id}" title="${esc(c.commentaire)}" aria-label="Lire le commentaire">${ico('bulle')}</button>` : ''}
            ${f.type === 'video' ? `<span class="video"${!f.pret || g.livree_le ? '' : f.taille_lecture ? ' title="Le client voit la version légère, l’original est bloqué"' : ' title="Pas de version légère : le client regarde l’original"'}>▶${!f.pret || g.livree_le ? '' : f.taille_lecture ? ' Légère' : ' ⚠ Original'}</span>` : ''}
            ${g.livree_le && f.livre ? '<span class="livre" title="Livré au client">↓</span>' : ''}
            ${f.pret ? '' : '<span class="nom">⚠ incomplet</span>'}
            <span class="outils">
              ${f.pret ? `<button data-a="couverture" data-id="${f.id}" title="Utiliser en couverture">★</button>` : ''}
              ${f.pret && f.type === 'video' && f.original && !g.livree_le ? `<button data-a="version-legere" data-id="${f.id}" title="Version légère pour la validation">${ico('cadenas')}</button>` : ''}
              ${f.pret && f.type === 'video' && f.original ? `<button data-a="image-video" data-id="${f.id}" title="Choisir l’image de la vidéo">${ico('image')}</button>` : ''}
              <button data-a="supprimer-fichier" data-id="${f.id}" title="Supprimer">✕</button></span>
          </div>`;
        }).join('')}</div>` : ''}
        <div id="jauge" class="compacte"></div>
      </div>`;
    const depot = $('#depot');
    const input = $('input[type=file]', depot);
    $('#garder').addEventListener('change', (ev) => localStorage.setItem('ka-garder-originaux', ev.target.checked ? '1' : '0'));
    input.addEventListener('change', () => { envoyer([...input.files]); input.value = ''; });
    ['dragenter', 'dragover'].forEach((t) => depot.addEventListener(t, (ev) => { ev.preventDefault(); depot.classList.add('survol'); }));
    ['dragleave', 'drop'].forEach((t) => depot.addEventListener(t, (ev) => { ev.preventDefault(); depot.classList.remove('survol'); }));
    depot.addEventListener('drop', (ev) => envoyer([...ev.dataTransfer.files]));
    jauge();
  }

  async function envoyer(fichiers) {
    fichiers = fichiers.filter((f) => /^(image|video)\//.test(f.type) || /\.(mov|mp4|m4v|heic)$/i.test(f.name));
    if (!fichiers.length) return;
    const g = E.g.galerie;
    const version = E.version;
    const garder = $('#garder')?.checked ?? true;
    const file = $('#file');
    const lignes = fichiers.map((f) => {
      const l = document.createElement('div');
      l.className = 'ligne';
      l.innerHTML = `<span class="nom">${esc(f.name)}</span><span class="g-barre-dl"><i></i></span><span class="pct">en attente</span>`;
      file.appendChild(l);
      return l;
    });
    E.envois++;
    let i = 0, ok = 0;
    const travailleur = async () => {
      while (i < fichiers.length) {
        const k = i++;
        const l = lignes[k];
        const maj = (p, texte) => { $('i', l).style.width = Math.round(p * 100) + '%'; $('.pct', l).textContent = texte ?? Math.round(p * 100) + ' %'; };
        try {
          await envoyerUn(g.id, version, fichiers[k], garder, maj);
          maj(1, '✓');
          ok++;
        } catch (e) {
          l.classList.add('erreur');
          $('.pct', l).textContent = '✕';
          $('.nom', l).textContent = fichiers[k].name + ' — ' + e.message;
        }
      }
    };
    await Promise.all([travailleur(), travailleur(), travailleur()]);
    E.envois--;
    toast(`${ok} / ${fichiers.length} fichier${fichiers.length > 1 ? 's' : ''} ajouté${ok > 1 ? 's' : ''}`);
    const erreurs = [...file.querySelectorAll('.ligne.erreur')];
    await ouvrirGalerie(g.id);
    if (erreurs.length) erreurs.forEach((l) => $('#file').appendChild(l));
  }

  async function envoyerUn(gid, version, fichier, garderOriginal, maj) {
    const video = fichier.type.startsWith('video/') || /\.(mov|mp4|m4v)$/i.test(fichier.name);
    maj(0, 'préparation');
    const prep = video ? await preparerVideo(fichier) : await preparerPhoto(fichier);
    const ext = (fichier.name.split('.').pop() || '').toLowerCase();
    const garder = video || garderOriginal;
    const { id } = await api(`/galeries/${gid}/fichiers`, {
      method: 'POST',
      body: { version, nom: fichier.name, type: video ? 'video' : 'photo', ext, mime: fichier.type, largeur: prep.largeur, hauteur: prep.hauteur, duree: prep.duree || 0, taille: fichier.size, garder },
    });
    const avecOriginal = video || garderOriginal;
    const total = prep.mini.size + prep.apercu.size + (avecOriginal ? fichier.size : 0);
    let fait = 0;
    const suivi = (n) => maj((fait + n) / total);
    await televerser(`/fichiers/${id}/mini`, prep.mini, 'image/jpeg', suivi); fait += prep.mini.size;
    await televerser(`/fichiers/${id}/apercu`, prep.apercu, 'image/jpeg', suivi); fait += prep.apercu.size;
    if (avecOriginal) {
      const type = fichier.type || (video ? 'video/mp4' : 'application/octet-stream');
      if (fichier.size > LIMITE_DIRECT) await televerserMorceaux(`/fichiers/${id}/original`, fichier, type, suivi);
      else await televerser(`/fichiers/${id}/original`, fichier, type, suivi);
    }
    await api(`/fichiers/${id}/pret`, { method: 'POST', body: { original: avecOriginal, taille_apercu: prep.mini.size + prep.apercu.size } });
  }

  function televerser(chemin, blob, type, suivi, essai = 0) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('PUT', API + chemin);
      x.setRequestHeader('content-type', type);
      x.upload.onprogress = (ev) => suivi(ev.loaded);
      x.onload = () => {
        let d = {};
        try { d = JSON.parse(x.responseText); } catch { /* vide */ }
        if (x.status >= 200 && x.status < 300) resolve(d);
        else if (x.status >= 500 && essai < 2) setTimeout(() => televerser(chemin, blob, type, suivi, essai + 1).then(resolve, reject), 1500);
        else reject(new Error(d.erreur || 'envoi refusé (' + x.status + ')'));
      };
      x.onerror = () => (essai < 2 ? setTimeout(() => televerser(chemin, blob, type, suivi, essai + 1).then(resolve, reject), 2000) : reject(new Error('connexion perdue')));
      x.send(blob);
    });
  }

  async function televerserMorceaux(chemin, fichier, type, suivi) {
    const { uploadId } = await fetch(API + chemin + '/morceaux?etape=debut', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': type } }).then((r) => r.json());
    if (!uploadId) throw new Error('envoi impossible');
    const parts = [];
    const q = (etape, n) => `${chemin}/morceaux?etape=${etape}&uploadId=${encodeURIComponent(uploadId)}${n ? '&n=' + n : ''}`;
    try {
      for (let n = 1, debut = 0; debut < fichier.size; n++, debut += MORCEAU) {
        const morceau = fichier.slice(debut, Math.min(fichier.size, debut + MORCEAU));
        const r = await televerser(q('morceau', n), morceau, 'application/octet-stream', (l) => suivi(debut + l));
        parts.push({ partNumber: r.partNumber, etag: r.etag });
      }
      await api(q('fin'), { method: 'POST', body: { parts } });
    } catch (e) {
      api(q('annuler'), { method: 'POST', body: {} }).catch(() => {});
      throw e;
    }
  }

  // Aperçu + vignette fabriqués dans le navigateur (aucun service payant, les données GPS ne partent pas)
  async function preparerPhoto(fichier) {
    let source;
    try {
      source = await createImageBitmap(fichier, { imageOrientation: 'from-image' });
    } catch {
      source = await new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = () => rej(new Error('format illisible ici (exportez en JPEG)'));
        img.src = URL.createObjectURL(fichier);
      });
    }
    const largeur = source.width || source.naturalWidth, hauteur = source.height || source.naturalHeight;
    const apercu = await reduire(source, largeur, hauteur, TAILLE_APERCU, 0.84);
    const mini = await reduire(source, largeur, hauteur, TAILLE_MINI, 0.78);
    source.close?.();
    return { largeur, hauteur, apercu, mini };
  }

  async function reduire(source, w, h, max, qualite) {
    let cw = w, ch = h, src = source;
    const cible = Math.min(1, max / Math.max(w, h));
    const tw = Math.round(w * cible), th = Math.round(h * cible);
    // Réduction par paliers (plus net qu'en une fois)
    while (cw / 2 > tw) {
      const c = document.createElement('canvas');
      c.width = Math.round(cw / 2); c.height = Math.round(ch / 2);
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
      x.drawImage(src, 0, 0, c.width, c.height);
      src = c; cw = c.width; ch = c.height;
    }
    const c = document.createElement('canvas');
    c.width = tw; c.height = th;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, tw, th);
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('compression impossible'))), 'image/jpeg', qualite));
  }

  function preparerVideo(fichier) {
    return new Promise((resolve) => {
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      const adresse = URL.createObjectURL(fichier);
      let fini = false;
      const secours = async () => {
        if (fini) return; fini = true;
        // Format non lisible par ce navigateur : image neutre, la vidéo est quand même envoyée
        const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
        const x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, 1280, 720);
        x.fillStyle = '#fff'; x.font = 'bold 48px Helvetica, Arial'; x.textAlign = 'center'; x.fillText('▶ ' + fichier.name, 640, 375);
        const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8));
        toast(`${fichier.name} : format peu compatible, préférez un MP4 (H.264)`);
        resolve({ largeur: 1920, hauteur: 1080, duree: 0, apercu: b, mini: b });
      };
      v.onerror = secours;
      setTimeout(secours, 20000);
      // On essaie plusieurs moments et on garde l'image la plus « vivante » (ni noire, ni grillée, contrastée)
      const moments = [0.12, 0.25, 0.4, 0.55, 0.7];
      let k = 0, meilleur = { note: -1, t: 0 };
      const petit = document.createElement('canvas'); petit.width = 48; petit.height = 27;
      const px = petit.getContext('2d', { willReadFrequently: true });
      const noter = () => {
        px.drawImage(v, 0, 0, 48, 27);
        const d = px.getImageData(0, 0, 48, 27).data;
        let somme = 0, carre = 0, sat = 0;
        for (let i = 0; i < d.length; i += 4) {
          const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          somme += l; carre += l * l; sat += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
        }
        const n = d.length / 4, moy = somme / n, ecart = Math.sqrt(Math.max(0, carre / n - moy * moy));
        return ecart + sat / n * 0.5 - Math.abs(moy - 120) * 0.35;
      };
      v.onloadedmetadata = () => {
        if (!v.videoWidth) return secours();
        if (!v.duration || !isFinite(v.duration) || v.duration < 2) { k = moments.length; v.currentTime = Math.min(0.5, (v.duration || 1) / 2); return; }
        v.currentTime = v.duration * moments[0];
      };
      v.onseeked = async () => {
        if (fini) return;
        if (k < moments.length) {
          const note = noter();
          if (note > meilleur.note) meilleur = { note, t: v.currentTime };
          k++;
          if (k < moments.length) { v.currentTime = v.duration * moments[k]; return; }
          if (Math.abs(v.currentTime - meilleur.t) > 0.01) { k = moments.length + 1; v.currentTime = meilleur.t; return; }
        }
        fini = true;
        const w = v.videoWidth, h = v.videoHeight;
        const apercu = await reduire(v, w, h, 1600, 0.82);
        const mini = await reduire(v, w, h, TAILLE_MINI, 0.78);
        URL.revokeObjectURL(adresse);
        resolve({ largeur: w, hauteur: h, duree: v.duration, apercu, mini });
      };
      v.src = adresse;
    });
  }

  // Choisir à la main l'image d'une vidéo (celle qu'on voit dans la grille et avant la lecture)
  // Avant la livraison, le client regarde cette version légère ; l'original reste bloqué.
  function fenetreVersionLegere(f) {
    const g = E.g.galerie;
    const m = modale(`<h3>Version légère de la vidéo</h3>
      <p>${f.taille_lecture ? `Le client regarde une version légère (${octets(f.taille_lecture)}). L’original reste bloqué jusqu’à la livraison.`
        : 'Pour l’instant, le client regarde le fichier original : quelqu’un de débrouillard peut l’enregistrer avant la livraison.'}</p>
      <p>Exportez la même vidéo en plus petit (MP4 H.264, 720p, avec un filigrane si vous voulez) et ajoutez-la ici. À la livraison, le client reçoit l’original.</p>
      <label class="g-champ"><span>${f.taille_lecture ? 'Remplacer par' : 'Fichier'}</span><input class="g-input" type="file" accept="video/mp4,.mp4,.m4v"></label>
      <p class="g-erreur" role="alert"></p>
      <div class="boutons">${f.taille_lecture ? '<button class="g-btn danger" data-retirer>Retirer</button>' : ''}<button class="g-btn" data-fermer>Annuler</button><button class="g-btn plein" data-ok>Ajouter</button></div>`);
    const ok = $('[data-ok]', m), erreur = $('.g-erreur', m);
    const finir = async (texte) => { m.remove(); await ouvrirGalerie(g.id); toast(texte); };
    $('[data-retirer]', m)?.addEventListener('click', async () => {
      if (!confirm('Retirer la version légère ? Le client regardera de nouveau l’original.')) return;
      try { await api(`/fichiers/${f.id}/lecture`, { method: 'DELETE' }); await finir('Version légère retirée'); } catch (e) { erreur.textContent = e.message; }
    });
    ok.addEventListener('click', async () => {
      const fichier = $('input[type=file]', m).files[0];
      if (!fichier) { erreur.textContent = 'Choisissez d’abord un fichier vidéo.'; return; }
      ok.disabled = true; erreur.textContent = '';
      E.envois++;
      let fait = false;
      try {
        const chemin = `/fichiers/${f.id}/lecture`;
        const suivi = (n) => { ok.textContent = Math.round(n / fichier.size * 100) + ' %'; };
        await api(chemin, { method: 'POST', body: { taille: fichier.size } });
        if (fichier.size > LIMITE_DIRECT) await televerserMorceaux(chemin, fichier, 'video/mp4', suivi);
        else await televerser(chemin, fichier, 'video/mp4', suivi);
        await api(chemin, { method: 'POST', body: { taille: fichier.size, prete: true } });
        fait = true;
      } catch (e) { erreur.textContent = e.message || 'Envoi impossible'; ok.disabled = false; ok.textContent = 'Ajouter'; }
      E.envois--;
      if (fait) await finir('Version légère ajoutée : l’original est bloqué');
    });
  }

  function fenetreImageVideo(f) {
    const g = E.g.galerie;
    const m = modale(`<h3>Image de la vidéo</h3>
      <p>Mettez la vidéo sur le bon moment (lecture, ou glissez la barre), puis « Utiliser cette image ».</p>
      <video src="${media(g.id, f.id, 'video')}" controls playsinline preload="auto" style="width:100%;max-height:50vh;border-radius:12px;background:#000"></video>
      <p class="g-erreur"></p>
      <div class="boutons"><button class="g-btn" data-fermer>Annuler</button><button class="g-btn plein" data-ok>Utiliser cette image</button></div>`);
    const v = $('video', m);
    $('[data-ok]', m).addEventListener('click', async (ev) => {
      const b = ev.currentTarget;
      if (!v.videoWidth) { $('.g-erreur', m).textContent = 'La vidéo n’est pas encore prête, patientez une seconde.'; return; }
      b.disabled = true; b.textContent = 'Envoi…';
      try {
        v.pause();
        const w = v.videoWidth, h = v.videoHeight;
        const apercu = await reduire(v, w, h, 1600, 0.82);
        const mini = await reduire(v, w, h, TAILLE_MINI, 0.78);
        await televerser(`/fichiers/${f.id}/apercu`, apercu, 'image/jpeg', () => {});
        await televerser(`/fichiers/${f.id}/mini`, mini, 'image/jpeg', () => {});
        m.remove();
        await ouvrirGalerie(g.id);
        toast('Nouvelle image enregistrée');
      } catch (e) { $('.g-erreur', m).textContent = e.message || 'Envoi impossible'; b.disabled = false; b.textContent = 'Utiliser cette image'; }
    });
  }

  // Le client a-t-il récupéré ses fichiers ? (enregistré à chaque téléchargement en pleine qualité)
  function telechargement(g, livres) {
    if (!g.telecharge_dernier) return '⏳ Le client n’a encore rien téléchargé.';
    const dt = (iso) => new Date(iso).toLocaleString('fr-CH', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    const n = livres.filter((f) => f.telecharge_le).length;
    const avecHD = livres.filter((f) => f.original).length;
    return `⬇ Téléchargé le ${dt(g.telecharge_premier || g.telecharge_dernier)}`
      + (g.telecharge_premier && new Date(g.telecharge_dernier) - new Date(g.telecharge_premier) > 3600000 ? ` (encore le ${dt(g.telecharge_dernier)})` : '')
      + ` · ${n === avecHD ? 'tous les fichiers' : `${n} fichier${n > 1 ? 's' : ''} sur ${avecHD}`}`;
  }

  // ─── Ajouter : une version (suite d'une partie) ou une partie (en parallèle) ───
  function fenetreAjout() {
    const g = E.g.galerie;
    const actuelle = E.g.versions.find((v) => v.id === E.version);
    const ps = parties();
    const suivante = (p) => {
      const vs = E.g.versions.filter((v) => (v.partie || '') === p);
      const n = Math.max(vs.length, ...vs.map((v) => v.numero || 0)) + 1;
      return { nom: p ? `${p} v${n}` : `Version ${n}`, avant: vs.filter((v) => !v.terminee).map((v) => v.nom) };
    };
    const m = modale(`<h3>Ajouter</h3>
      <div class="a-ajout">
        <b>Nouvelle version</b>
        <small>La suite d’un album : la version d’avant passe en « terminée » (le client la voit encore, mais ne peut plus y choisir).</small>
        ${ps.length > 1 ? `<label class="g-champ"><span>Dans l’album</span><select class="g-input" name="partie">${ps.map((p) =>
          `<option value="${esc(p)}" ${p === (actuelle.partie || '') ? 'selected' : ''}>${esc(p || 'Versions sans album')}</option>`).join('')}</select></label>` : ''}
        <p class="a-ajout-resume"></p>
        <button class="g-btn plein" data-creer="version">Créer la version</button>
      </div>
      <div class="a-ajout">
        <b>Nouvel album</b>
        <small>Un autre album en parallèle (ex. Ambiance, Concert), avec ses propres versions. Rien d’autre ne change.</small>
        <input class="g-input" name="nom" placeholder="Nom de l’album, ex. Concert" maxlength="60">
        <button class="g-btn" data-creer="partie">Créer l’album</button>
      </div>
      <p class="g-erreur"></p>
      <div class="boutons"><button class="g-btn" data-fermer>Annuler</button></div>`);
    const partieChoisie = () => ($('[name=partie]', m)?.value ?? (actuelle.partie || ''));
    const resume = () => {
      const s = suivante(partieChoisie());
      $('.a-ajout-resume', m).innerHTML = `Crée <b>« ${esc(s.nom)} »</b>${s.avant.length ? ` · ${s.avant.map((n) => '« ' + esc(n) + ' »').join(', ')} passe${s.avant.length > 1 ? 'nt' : ''} en terminée` : ''}`;
    };
    m.addEventListener('change', resume);
    resume();
    m.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-creer]');
      if (!b) return;
      const type = b.dataset.creer;
      const partie = type === 'partie' ? $('[name=nom]', m).value.trim() : partieChoisie();
      if (type === 'partie' && !partie) { $('.g-erreur', m).textContent = 'Donnez un nom à l’album.'; $('[name=nom]', m).focus(); return; }
      b.disabled = true;
      try {
        const r = await api(`/galeries/${g.id}/versions`, { method: 'POST', body: { type, partie } });
        m.remove();
        E.version = r.id;
        await ouvrirGalerie(g.id);
        toast(type === 'partie' ? `Album « ${partie} » créé : ajoutez-y les fichiers` : 'Nouvelle version créée : ajoutez-y les fichiers');
      } catch (e) { $('.g-erreur', m).textContent = e.message; b.disabled = false; }
    });
  }

  // ─── Livraison : le client télécharge seulement ce que Kilian a choisi ───
  function fenetreLivraison() {
    const g = E.g.galerie;
    const avecFichiers = E.g.versions.filter((v) => E.g.fichiers.some((f) => f.version === v.id && f.pret));
    const ouvertes = avecFichiers.filter((v) => !v.terminee);
    const defaut = (ouvertes[ouvertes.length - 1] || avecFichiers[avecFichiers.length - 1] || E.g.versions[0]).id;
    const deja = E.g.fichiers.some((f) => f.livre);
    const lignes = E.g.versions.map((v) => {
      const fs = E.g.fichiers.filter((f) => f.version === v.id && f.pret);
      const oui = fs.filter((f) => E.g.choix.get(f.id)?.statut === 'oui');
      const livres = fs.filter((f) => f.livre);
      let choix = 'rien';
      if (deja) choix = livres.length === fs.length && fs.length ? 'tout' : livres.length && livres.every((f) => E.g.choix.get(f.id)?.statut === 'oui') && livres.length === oui.length ? 'oui' : livres.length ? 'garder' : 'rien';
      else if (v.id === defaut) choix = oui.length ? 'oui' : 'tout';
      return `<label class="g-champ"><span>${esc(v.nom)}</span><select class="g-input" data-v="${v.id}">
        <option value="rien" ${choix === 'rien' ? 'selected' : ''}>Ne pas livrer</option>
        <option value="oui" ${choix === 'oui' ? 'selected' : ''} ${oui.length ? '' : 'disabled'}>Seulement les validées (${oui.length})</option>
        <option value="tout" ${choix === 'tout' ? 'selected' : ''}>Tout (${fs.length})</option>
        ${choix === 'garder' ? `<option value="garder" selected>Garder la livraison actuelle (${livres.length})</option>` : ''}
      </select></label>`;
    }).join('');
    const m = modale(`<h3>Terminer et livrer</h3>
      <p>Le client pourra télécharger ces fichiers en pleine qualité (un par un ou tout en .zip), sur le même lien. Le reste ne sera plus visible et les choix seront fermés.</p>
      ${lignes}
      <p class="resume" style="font-weight:650;color:var(--encre)"></p>
      ${g.jours_apres_livraison
        ? `<p class="a-avertissement">⏳ Le lien restera disponible <b>${g.jours_apres_livraison} jours</b>, jusqu’au <b>${new Date(Date.now() + g.jours_apres_livraison * 86400000).toLocaleDateString('fr-CH', { day: 'numeric', month: 'long', year: 'numeric' })}</b>. Ensuite, la galerie et ses fichiers sont supprimés automatiquement (modifiable dans Réglages).</p>`
        : '<p class="a-avertissement" style="background:var(--fond-doux);color:var(--gris)">Le lien reste disponible sans limite : pensez à supprimer la galerie vous-même pour libérer de la place (ou choisissez une durée dans Réglages).</p>'}
      <p class="g-erreur"></p>
      <div class="boutons"><button class="g-btn" data-fermer>Annuler</button><button class="g-btn plein" data-ok>Livrer</button></div>`);
    const selection = () => E.g.versions.flatMap((v) => {
      const val = $(`select[data-v="${v.id}"]`, m).value;
      const fs = E.g.fichiers.filter((f) => f.version === v.id && f.pret);
      if (val === 'tout') return fs;
      if (val === 'oui') return fs.filter((f) => E.g.choix.get(f.id)?.statut === 'oui');
      if (val === 'garder') return fs.filter((f) => f.livre);
      return [];
    });
    const resume = () => {
      const fs = selection();
      const sansHD = fs.filter((f) => !f.original).length;
      const taille = fs.reduce((t, f) => t + (f.original ? f.taille : 0), 0);
      $('.resume', m).innerHTML = `${fs.length} fichier${fs.length > 1 ? 's' : ''} à livrer${taille ? ' · ' + octets(taille) : ''}`
        + (sansHD ? `<br><span style="color:var(--non)">⚠ ${sansHD} sans pleine qualité stockée (envoyé${sansHD > 1 ? 's' : ''} en aperçu seulement) : ${sansHD > 1 ? 'ils seront visibles mais pas téléchargeables' : 'il sera visible mais pas téléchargeable'}.</span>` : '');
    };
    m.addEventListener('change', resume);
    resume();
    $('[data-ok]', m).addEventListener('click', async (ev) => {
      const fs = selection();
      if (!fs.length) { $('.g-erreur', m).textContent = 'Choisissez au moins une version à livrer.'; return; }
      ev.currentTarget.disabled = true;
      try {
        await api(`/galeries/${g.id}/livrer`, { method: 'POST', body: { fichiers: fs.map((f) => f.id) } });
        m.remove();
        await ouvrirGalerie(g.id);
        toast('Livré ! Le client peut télécharger sur le même lien');
      } catch (e) { $('.g-erreur', m).textContent = e.message; ev.currentTarget.disabled = false; }
    });
  }

  // ─── Onglet sélection : listes de noms de fichiers ───
  function listesVersion() {
    const fs = E.g.fichiers.filter((f) => f.version === E.version && f.pret);
    const l = { oui: [], peut: [], non: [], rien: [] };
    for (const f of fs) l[E.g.choix.get(f.id)?.statut || 'rien'].push(f);
    return { fs, l };
  }

  function formater(liste) {
    const noms = liste.map((f) => f.nom);
    if (E.format === 'lightroom') return noms.map((n) => n.replace(/\.[^.]+$/, '')).join(', ');
    if (E.format === 'virgules') return noms.join(', ');
    return noms.join('\n');
  }

  function ongletSelection() {
    const g = E.g.galerie;
    const v = E.g.versions.find((x) => x.id === E.version);
    const { fs, l } = listesVersion();
    // Tous les commentaires de la galerie (toutes versions), ceux de la version ouverte en premier
    const nomsV = new Map(E.g.versions.map((x) => [x.id, x.nom]));
    const commentaires = E.g.fichiers.filter((f) => f.pret && E.g.choix.get(f.id)?.commentaire)
      .sort((x, y) => (y.version === E.version) - (x.version === E.version));
    const bloc = (k, titre) => !l[k].length ? `<div class="a-export vide"><div class="tete"><span>${titre} (0)</span></div></div>` : `<div class="a-export">
      <div class="tete"><span>${titre} (${l[k].length})</span><button class="g-btn petit" data-a="copier-export" data-k="${k}">Copier</button></div>
      <textarea id="export-${k}" readonly rows="${Math.min(8, Math.max(2, E.format === 'ligne' ? l[k].length : 2))}">${esc(formater(l[k]))}</textarea></div>`;
    $('#contenu').innerHTML = `
      <div class="a-carte">
        <h2><span>${esc(v.nom)}</span>${v.envoyee_le ? '<button class="g-btn petit" data-a="version-rouvrir" title="Le client verra de nouveau « Envoyer ma sélection »">Remettre « non envoyée »</button>' : ''}</h2>
        ${v.envoyee_le ? `<div class="a-envoi">✓ Sélection envoyée ${quand(v.envoyee_le)}${v.envoi_nom ? ' par ' + esc(v.envoi_nom) : ''}${v.envoi_message ? '\n« ' + esc(v.envoi_message) + ' »' : ''}</div>`
          : '<div class="a-envoi attente">Le client n’a pas encore envoyé sa sélection (ses choix s’affichent quand même ici en direct).</div>'}
        <div class="a-chiffres">
          <div class="oui"><b>${l.oui.length}</b><span class="lib">${ico('oui')}Validées${g.objectif ? ' / ' + g.objectif : ''}</span></div>
          <div class="peut"><b>${l.peut.length}</b><span class="lib">${ico('peut')}Peut-être</span></div>
          <div class="non"><b>${l.non.length}</b><span class="lib">${ico('non')}Refusées</span></div>
          <div><b>${l.rien.length}</b>Sans avis</div>
        </div>
      </div>
      ${commentaires.length ? `<div class="a-carte" id="commentaires"><h2><span class="a-titre-com">${ico('bulle')} Commentaires du client (${commentaires.length})</span></h2><div class="a-commentaires">
        ${commentaires.map((f) => `<div><img src="${media(g.id, f.id, 'mini')}" alt="" loading="lazy"><b>${E.g.versions.length > 1 ? esc(nomsV.get(f.version)) + ' · ' : ''}${esc(f.nom)}${E.g.choix.get(f.id).statut ? ' · ' + { oui: 'validée', peut: 'peut-être', non: 'refusée' }[E.g.choix.get(f.id).statut] : ''}</b>${esc(E.g.choix.get(f.id).commentaire)}</div>`).join('')}
      </div></div>` : ''}
      <div class="a-carte">
        <h2><span>Noms de fichiers</span>
          <span class="a-formats">
            ${[['ligne', 'Un par ligne'], ['virgules', 'Avec virgules'], ['lightroom', 'Lightroom']].map(([k, n]) =>
              `<button class="g-onglet${E.format === k ? ' actif' : ''}" data-a="format" data-f="${k}">${n}</button>`).join('')}
            <button class="g-btn petit" data-a="csv">Tableau (.csv)</button>
          </span></h2>
        ${E.format === 'lightroom' ? '<p style="font-size:13px;color:var(--gris)">Dans Lightroom Classic (Bibliothèque) : filtre <b>Texte</b> › <b>Tout champ consultable</b> › <b>Contient</b>, puis collez. Les noms sont sans extension pour trouver aussi les RAW.</p>' : ''}
        ${bloc('oui', ico('oui') + 'Validées')}${bloc('peut', ico('peut') + 'Peut-être')}${bloc('non', ico('non') + 'Refusées')}${bloc('rien', 'Sans avis')}
      </div>
`;
  }

  function telechargerCsv() {
    const lignes = [['version', 'fichier', 'choix', 'commentaire']];
    const noms = { oui: 'validée', peut: 'peut-être', non: 'refusée' };
    for (const v of E.g.versions) {
      for (const f of E.g.fichiers.filter((x) => x.version === v.id && x.pret)) {
        const c = E.g.choix.get(f.id);
        lignes.push([v.nom, f.nom, noms[c?.statut] || 'sans avis', c?.commentaire || '']);
      }
    }
    const csv = '\ufeff' + lignes.map((l) => l.map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = (E.g.galerie.titre || 'selection').replace(/[\\/:*?"<>|]+/g, '-') + ' - sélection.csv';
    a.click();
  }

  // ─── Onglet réglages ───
  function ongletReglages() {
    const g = E.g.galerie;
    const inter = (k, titre, aide) => `<label class="a-interrupteur"><input type="checkbox" name="${k}" ${g[k] ? 'checked' : ''}><span><b>${titre}</b><small>${aide}</small></span></label>`;
    $('#contenu').innerHTML = `
      <form class="a-carte" id="reglages">
        <h2>Ce que voit le client</h2>
        <div class="a-reglages">
          <label class="g-champ"><span>Titre</span><input class="g-input" name="titre" value="${esc(g.titre)}" maxlength="160"></label>
          <label class="g-champ"><span>Client</span><input class="g-input" name="client" value="${esc(g.client)}" maxlength="160"><small>Affiché « Bonjour … » (prénom).</small></label>
          <label class="g-champ"><span>Date ou lieu (sous le titre)</span><input class="g-input" name="date_shooting" value="${esc(g.date_shooting)}" placeholder="12 juillet 2026 · Lausanne" maxlength="160"></label>
          <label class="g-champ" style="grid-column:1/-1"><span>Message d’accueil</span><textarea class="g-input" name="message" maxlength="3000" placeholder="Laissé vide : un texte par défaut explique comment choisir.">${esc(g.message)}</textarea></label>
        </div>
        <h2 style="margin-top:8px">Accès</h2>
        <div class="a-reglages">
          <label class="g-champ"><span>Lien personnalisé</span><input class="g-input" name="slug" value="${esc(g.slug)}" pattern="[a-z0-9-]{3,80}"><small>${esc(location.origin)}/g/<b>${esc(g.slug)}</b> · gardez une partie difficile à deviner si vous ne mettez pas de mot de passe.</small></label>
          <label class="g-champ"><span>Mot de passe ${g.protegee ? '(actif)' : '(aucun)'}</span><input class="g-input" name="mot_de_passe" type="text" autocomplete="off" placeholder="${g.protegee ? 'Laisser vide pour garder l’actuel' : 'Facultatif'}">
            <small>${g.protegee ? '<button type="button" class="g-lien" data-a2="retirer-mdp">Retirer le mot de passe</button>' : 'Le client le tape une fois, son navigateur s’en souvient 30 jours.'}</small></label>
          <label class="g-champ"><span>Expire le</span><input class="g-input" name="expire_le" type="date" value="${esc(g.expire_le)}"><small>Après cette date, le lien ne s’ouvre plus et les fichiers sont supprimés. Laissez vide pour ne jamais expirer.</small></label>
          ${choixJours(g.jours_apres_livraison)}
        </div>
        <h2 style="margin-top:8px">Sélection et protection</h2>
        <div class="a-reglages">
          ${inter('choix_actifs', 'Le client peut choisir', 'Boutons Valider / Peut-être / Refuser et « Envoyer ma sélection ». Décochez pour une simple livraison.')}
          <label class="g-champ"><span>Nombre de photos à choisir</span><input class="g-input" name="objectif" type="number" min="0" value="${g.objectif || ''}" placeholder="Pas de limite"><small>Ex. 60 pour un album. Le client voit « 34 / 60 validées ».</small></label>
          ${inter('commentaires', 'Commentaires', 'Le client peut laisser une remarque par photo (et un minutage sur les vidéos).')}
          ${inter('filigrane', 'Filigrane', 'Un texte discret répété sur les photos.')}
          <label class="g-champ"><span>Texte du filigrane</span><input class="g-input" name="filigrane_texte" value="${esc(g.filigrane_texte)}" placeholder="APERÇU · KILIAN AIELLO" maxlength="60"></label>
        </div>
        <div style="display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap;margin-top:8px">
          <button type="button" class="g-btn danger" data-a="supprimer-galerie">Supprimer la galerie</button>
          <button type="submit" class="g-btn plein">Enregistrer</button>
        </div>
      </form>`;
    const form = $('#reglages');
    form.addEventListener('click', async (ev) => {
      if (ev.target.dataset.a2 === 'retirer-mdp' && confirm('Retirer le mot de passe ? Le lien suffira pour entrer.')) {
        try { await api('/galeries/' + g.id, { method: 'PATCH', body: { mot_de_passe: '' } }); await ouvrirGalerie(g.id); toast('Mot de passe retiré'); } catch (e) { toast(e.message); }
      }
    });
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const f = form.elements;
      const corps = {
        titre: f.titre.value, client: f.client.value, date_shooting: f.date_shooting.value, message: f.message.value,
        slug: f.slug.value, expire_le: f.expire_le.value, jours_apres_livraison: f.jours_apres_livraison.value, objectif: f.objectif.value, filigrane_texte: f.filigrane_texte.value,
      };
      for (const k of ['choix_actifs', 'commentaires', 'filigrane']) corps[k] = f[k].checked;
      if (f.mot_de_passe.value) corps.mot_de_passe = f.mot_de_passe.value;
      try {
        await api('/galeries/' + g.id, { method: 'PATCH', body: corps });
        await ouvrirGalerie(g.id);
        toast('Enregistré');
      } catch (e) { toast(e.message); }
    });
  }

  // ─── Démarrage ───
  (async () => {
    try { await api('/session'); route(); } catch { /* connexion() déjà affichée */ }
  })();
})();
