/* Éditeur du site (/g/site) : projets, catégories, pages, publication. Tout est écrit dans le dépôt GitHub (guide : EDITEUR.md). */
(() => {
  'use strict';
  const app = document.getElementById('app');
  const $ = (s, el = app) => el.querySelector(s), $$ = (s, el = app) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const slug = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/gi, 'oe').replace(/æ/gi, 'ae').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '');
  const pluriel = (n, un, des = un + 's') => `${n} ${n > 1 ? des : un}`;
  const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
  const aujourdhui = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const jourLisible = (d) => { const x = new Date(String(d).slice(0, 10) + 'T12:00'); return Number.isNaN(+x) ? '' : x.toLocaleDateString('fr-CH', { day: 'numeric', month: 'long', year: 'numeric' }); };
  const pause = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const estDate = (v) => /^\d{4}-\d\d-\d\d/.test(v || '');

  const TRAITS = {
    plus: '<path d="M12 5v14M5 12h14"/>', croix: '<path d="M6 6l12 12M18 6 6 18"/>', retour: '<path d="M15 5l-7 7 7 7"/>', avance: '<path d="M9 5l7 7-7 7"/>',
    couverture: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M3.5 15.5l4.5-4 4 3.5 3-2.5 5.5 4"/>', poubelle: '<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7"/>',
    lien: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>', dehors: '<path d="M9 6H5.5v12.5H18V15M13 5h6v6M19 5l-8 8"/>', points: '<path d="M6 12h.01M12 12h.01M18 12h.01"/>', loupe: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
    fusee: '<path d="M12 19V6M6.5 11 12 5.5 17.5 11"/>', ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', epingle: '<path d="M9 4h6l-.7 6 3.2 3.5h-11L9.700 10zM12 13.500V20"/>', video: '<rect x="3.500" y="6" width="17" height="12" rx="2.500"/><path d="M10.500 9.500v5l4-2.500z"/>',
    oeil: '<path d="M3 12s3.300-6 9-6 9 6 9 6-3.300 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.500"/>', poignee: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>',
  };
  const ico = (n) => `<svg class="g-ico" viewBox="0 0 24 24" aria-hidden="true">${TRAITS[n]}</svg>`;

  const COULEURS = { '#FFFFFF': 'Blanc', '#FFD23F': 'Jaune', '#FF8FB8': 'Rose', '#8FD3FF': 'Bleu ciel', '#7BE495': 'Vert', '#111111': 'Noir' };
  const ONGLETS = { projets: 'Projets', categories: 'Catégories', accueil: 'Accueil', services: 'Services', contact: 'Contact et à propos', textes: 'Petits textes', reglages: 'Réglages' };
  const VIDEO_MAX = 25e6; // Cloudflare refuse tout fichier de plus de 25 Mo sur le site

  // Pages : mêmes champs que l'ancien CMS. Types : t texte, l texte long, r texte avec paragraphes, i image, v vidéo, o oui/non, n nombre, c couleur, liste d'objets, lignes
  const ital = '*Étoiles* autour des mots = italique.';
  const PAGES = {
    accueil: { fichier: '_data/accueil.yml', dossier: 'accueil', voir: '/', blocs: [
      ['Couverture', [['image_couverture', 'i', 'Photo de couverture', 'La grande photo derrière ton nom.'], ['image_couverture_telephone', 'i', 'Photo sur téléphone (facultatif)', 'Une photo verticale. Vide : la photo de couverture, recadrée au centre.'], ['video', 'v', 'Vidéo à la place de la photo (facultatif)', 'Un extrait muet qui tourne en boucle.'], ['video_sur_telephone', 'o', 'Lire aussi la vidéo sur téléphone'], ['couleur_titre', 'c', 'Couleur de ton nom']]],
      ['Sous la photo', [['intro', 'l', 'Phrase d’introduction', ital]]],
      ['Liste des travaux', [['titre_travaux', 't', 'Titre de la liste'], ['limite_projets', 'n', 'Nombre de projets avant « Voir plus »', '0 = tout afficher.'], ['liste_au_defilement', 'o', 'La photo change en faisant défiler la liste', 'Désactivé : sur ordi, la photo apparaît au passage de la souris.']]],
      ['En bas de page', [['apropos', 'l', 'Texte de fin', ital + ' **Deux étoiles** = gras.'], ['lien_contact', 't', 'Lien sous le texte (mène à Services)']]],
    ] },
    services: { fichier: '_data/services.yml', dossier: 'services', voir: '/services/', blocs: [
      ['En haut', [['titre', 't', 'Grand titre', ital], ['chapeau', 'l', 'Phrase d’introduction', ital]]],
      ['Tes services', [['liste', 'liste', '', '', 'Ajouter un service', [['titre', 't', 'Titre'], ['texte', 'l', 'Description'], ['image', 'i', 'Photo'], ['details', 'lignes', 'Ce qui est compris', 'Une ligne par élément.']]]]],
      ['Pour qui', [['pour_qui_titre', 't', 'Titre'], ['pour_qui', 'lignes', 'Types de clients', 'Une ligne par type de client.']]],
      ['Comment ça se passe', [['etapes_titre', 't', 'Titre'], ['etapes', 'liste', '', '', 'Ajouter une étape', [['titre', 't', 'Titre'], ['texte', 'l', 'Texte', ital]]]]],
      ['En bas de page', [['bouton', 't', 'Lien']]],
    ] },
    contact: { fichiers: { contact: '_data/contact.yml', apropos: '_data/apropos.yml' }, dossier: 'a-propos', voir: '/contact/', blocs: [
      ['Contact', [['contact.titre', 't', 'Grand titre', ital], ['contact.chapeau', 'l', 'Phrase d’introduction', ital], ['contact.email', 't', 'Email', 'Affiché ici et en bas de toutes les pages.'], ['contact.telephone', 't', 'Téléphone', 'Vide : pas affiché.'], ['contact.formulaire_titre', 't', 'Titre au-dessus du formulaire', ital]]],
      ['À propos', [['apropos.titre', 't', 'Titre', ital], ['apropos.photo', 'i', 'Ton portrait', 'Verticale de préférence.'], ['apropos.chapeau', 'l', 'Phrase d’accroche', ital], ['apropos.texte', 'r', 'Ton histoire'], ['apropos.reperes', 'liste', 'Repères', 'Par exemple « Langues » et « Français, anglais ».', 'Ajouter un repère', [['titre', 't', 'Titre'], ['texte', 't', 'Texte']]], ['apropos.bouton', 't', 'Lien en bas de page']]],
      ['Réseaux', [['contact.instagram', 't', 'Instagram (sans @)'], ['contact.instagram_titre', 't', 'Phrase au-dessus de ton Instagram', ital], ['contact.instagram_flux', 't', 'Lien Behold (tes derniers posts)', 'Vide : les couvertures de tes projets.'], ['contact.vimeo', 't', 'Lien Vimeo', 'Vide : pas affiché.'], ['contact.youtube', 't', 'Lien YouTube', 'Vide : pas affiché.']]],
    ] },
    textes: { fichier: '_data/textes.yml', dossier: '', voir: '/', blocs: [
      ['Partout', [['sous_titre', 't', 'Sous-titre sous ton nom'], ['bouton_contact', 't', 'Bouton de contact toujours visible'], ['objet_mail', 't', 'Objet des emails écrits depuis le site', 'Vide : pas d’objet.']]],
      ['Travaux et projets', [['voir_plus', 't', 'Bouton « Voir plus »'], ['bouton_categorie', 't', 'Lien de contact sous une catégorie'], ['fin_serie', 't', 'Mot à la fin d’un projet'], ['serie_suivante', 't', 'Lien vers le projet suivant'], ['meme_client', 't', 'Mot avant le nom du client', '« Avec » donne « Avec Ymyk » en bas de ses projets.']]],
    ] },
  };

  // ─── État ───
  const S = { etat: null, tete: '', arbre: new Map(), textes: new Map(), depot: new Map(), attente: [], attenteFichiers: new Set(), pasEnLigne: new Set(), enRoute: new Set(), publieLe: 0, ligne: 'ok' };
  let Ed = null;             // ce qui est ouvert dans l'éditeur
  const N = new Map();       // photos et vidéos envoyées mais pas encore enregistrées
  const cacheTextes = new Map();

  // ─── Serveur ───
  async function api(chemin, { methode = 'GET', corps, texte } = {}) {
    let r;
    try { r = await fetch('/g/site/api/' + chemin, { method: methode, credentials: 'same-origin', headers: corps ? { 'content-type': 'application/json' } : {}, body: corps ? JSON.stringify(corps) : undefined }); }
    catch { throw new Error('Pas de connexion internet'); }
    if (r.ok) return texte ? r.text() : r.json();
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) { garderBrouillon(); location.href = '/g/connexion?retour=' + encodeURIComponent('/g/site' + location.hash); throw new Error('Connexion nécessaire'); }
    throw Object.assign(new Error(d.erreur || 'Erreur réseau'), d, { status: r.status });
  }

  // Relit le dépôt. Les textes déjà connus ne sont pas redemandés.
  async function charger(tete) {
    tete ||= (await api('tete')).sha;
    if (tete === S.tete) return;
    const t = await api('arbre/' + tete);
    const arbre = new Map(t.tree.filter((x) => x.type === 'blob').map((x) => [x.path, { sha: x.sha, taille: x.size }]));
    const voulus = [...arbre].filter(([p]) => /^(_projets|_rubriques)\/[^/]+\.md$/.test(p) || /^_data\/[^/]+\.yml$/.test(p));
    const textes = new Map();
    await Promise.all(voulus.map(async ([p, x]) => {
      if (!cacheTextes.has(x.sha)) cacheTextes.set(x.sha, await api('blob/' + x.sha, { texte: true }));
      textes.set(p, cacheTextes.get(x.sha));
    }));
    Object.assign(S, { tete, arbre, depot: textes });
    poser();
  }

  // ─── Petits changements (ordre, épingle, visibilité) : visibles tout de suite, enregistrés en arrière-plan ───
  // S.depot = les textes du dépôt ; S.textes = les mêmes, avec ces changements déjà posés dessus.
  const differes = new Map(); // nom du changement → { textes(), message, dit }
  let minuteurDiffere = 0;
  function poser() {
    S.textes = new Map(S.depot);
    for (const d of differes.values()) for (const [c, t] of Object.entries(d.textes())) S.textes.set(c, t);
  }
  function differer(nom, textes, message, dit) {
    differes.set(nom, { textes, message, dit });
    poser(); entete();
    clearTimeout(minuteurDiffere); minuteurDiffere = setTimeout(envoyerDifferes, 1200); // plusieurs gestes de suite = un seul enregistrement
  }
  async function envoyerDifferes() {
    clearTimeout(minuteurDiffere);
    const lot = [...differes];
    if (!lot.length) return true;
    const finir = () => { for (const [nom, d] of lot) if (differes.get(nom) === d) differes.delete(nom); poser(); };
    try {
      await ecrire(() => ({ textes: Object.assign({}, ...lot.map(([, d]) => d.textes())) }), [...new Set(lot.map(([, d]) => d.message))].join(', '));
      finir(); entete();
      if (!differes.size) toast(lot.at(-1)[1].dit);
      return true;
    } catch (e) {
      finir(); entete();
      if (!Ed) { const o = location.hash.slice(1); if (o === 'categories') pageCategories(); else if (!o || o === 'projets') pageProjets(); }
      toast('Pas enregistré : ' + e.message);
      return false;
    }
  }
  const finirDifferes = async () => { while (differes.size) if (!(await envoyerDifferes())) return false; return true; };
  document.addEventListener('visibilitychange', () => { if (document.hidden) envoyerDifferes(); });

  // ─── Lire et écrire les fichiers du site ───
  function lireMd(chemin) {
    const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?([\s\S]*)$/.exec(S.textes.get(chemin) || '');
    return m ? { ...YAML_SITE.lire(m[1]), body: m[2].replace(/&amp;/g, '&').trim() } : { body: S.textes.get(chemin) || '' };
  }
  const ecrireMd = ({ body, ...infos }) => `---\n${YAML_SITE.ecrire(infos)}---\n${(body || '').trim()}\n`;
  const lireYml = (chemin) => YAML_SITE.lire(S.textes.get(chemin) || '{}') || {};
  const ecrireYml = (chemin, o) => (/^(?:#.*\n)+/.exec(S.textes.get(chemin) || '')?.[0] || '') + YAML_SITE.ecrire(o);
  const nomDe = (chemin) => chemin.split('/').pop().replace(/\.md$/, '');
  const surs = (lire) => (chemin) => { try { return lire(chemin); } catch { return { title: nomDe(chemin), illisible: true, body: '' }; } };
  const projets = () => [...S.textes.keys()].filter((p) => p.startsWith('_projets/')).map((chemin) => ({ chemin, slug: nomDe(chemin), ...surs(lireMd)(chemin) }));
  const rubriques = () => {
    const ordre = lireYml('_data/ordre_categories.yml').categories || [];
    const rang = (c) => { const i = ordre.indexOf(c); return i < 0 ? 999 : i; };
    return [...S.textes.keys()].filter((p) => p.startsWith('_rubriques/')).map((chemin) => ({ chemin, slug: nomDe(chemin), ...surs(lireMd)(chemin) }))
      .sort((a, b) => rang(a.chemin) - rang(b.chemin) || String(a.title).localeCompare(b.title, 'fr'));
  };
  // Même ordre que sur le site (_includes/projets-visibles.html)
  function projetsTries() {
    const o = lireYml('_data/ordre.yml'), liste = o.projets || [];
    const l = projets().sort((a, b) => String(b.date || '9999').localeCompare(String(a.date || '9999')));
    if (o.mode === 'choix' && liste.length) l.sort((a, b) => (liste.indexOf(a.chemin) + 1 || 0) - (liste.indexOf(b.chemin) + 1 || 0));
    const mis = o.epingles || [], rang = (p) => { const i = mis.indexOf(p.chemin); return i < 0 ? 999 : i; }; // un nouvel épinglé va après ceux déjà rangés
    return [...l.filter((p) => p.epingle).sort((a, b) => rang(a) - rang(b)), ...l.filter((p) => !p.epingle)];
  }

  // ─── Photos et vidéos ───
  const LEGER = (p) => 'assets/leger' + p;
  const urlBlob = (sha, nom) => `/g/site/api/blob/${sha}?t=${nom.split('.').pop()}`;
  // Adresse d'une image à montrer dans l'éditeur, enregistrée ou non
  function vue(ref, grand) {
    if (!ref) return '';
    if (typeof ref === 'object') { const n = N.get(ref.neuf); return n ? (n.apercu || (n.sha ? urlBlob((!grand && n.leger) || n.sha, 'x.' + n.ext) : '')) : ''; }
    const x = (!grand && S.arbre.get(LEGER(ref))) || S.arbre.get(ref.slice(1));
    return x ? urlBlob(x.sha, ref) : '';
  }
  const cle = (ref) => (typeof ref === 'object' ? 'n:' + ref.neuf : ref);
  const orientations = () => new Map([...(S.textes.get('_data/orientations.yml') || '').matchAll(/^"(.+)": ([hv])$/gm)].map((m) => [m[1], m[2]]));
  const verticale = (ref) => (typeof ref === 'object' ? N.get(ref.neuf)?.o === 'v' : S.orientations?.get(ref) === 'v');

  const couvertureDe = (p) => p.couverture || photosDe(p)[0];
  // Sans liste de photos, le site montre toutes les images du dossier du projet
  function photosDe(p) {
    if (p.photos?.length) return p.photos.map((x) => (typeof x === 'string' && x[0] !== '/' ? `/assets/medias/projets/${p.slug}/${x}` : x));
    if (p.photos) return [];
    return [...S.arbre.keys()].filter((c) => c.startsWith(`assets/medias/projets/${p.slug}/`) && /\.(jpe?g|png|webp|gif)$/i.test(c)).sort().map((c) => '/' + c);
  }

  // Réduction dans le navigateur : 2400 px et 1,2 Mo au plus (comme le site), plus une version de 1200 px pour les téléphones.
  // Repasser par une image dessinée enlève aussi toutes les métadonnées, dont le lieu de prise de vue.
  async function preparerPhoto(fichier) {
    let src;
    try { src = await createImageBitmap(fichier, { imageOrientation: 'from-image' }); } catch { throw new Error('format illisible, exporte-la en JPEG'); }
    const dessiner = (source, l, h) => { const c = document.createElement('canvas'); c.width = l; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, l, h); x.drawImage(source, 0, 0, l, h); return c; };
    const reduire = (source, max) => {
      const e = Math.min(1, max / Math.max(source.width, source.height)), l = Math.round(source.width * e), h = Math.round(source.height * e);
      while (source.width / 2 > l) source = dessiner(source, Math.round(source.width / 2), Math.round(source.height / 2)); // par paliers : plus net
      return dessiner(source, l, h);
    };
    const jpeg = (c, q) => new Promise((ok, non) => c.toBlob((b) => (b ? ok(b) : non(new Error('réduction impossible'))), 'image/jpeg', q));
    let grand = reduire(src, 2400), blob;
    src.close?.();
    for (const q of [0.86, 0.8, 0.74, 0.68, 0.6]) { blob = await jpeg(grand, q); if (blob.size <= 1.15e6) break; }
    while (blob.size > 1.15e6) { grand = reduire(grand, Math.max(grand.width, grand.height) * 0.88); blob = await jpeg(grand, 0.68); }
    const leger = Math.max(grand.width, grand.height) > 1200 * 1.15 ? await jpeg(reduire(grand, 1200), 0.78) : null;
    return { blob, leger, l: grand.width, h: grand.height };
  }
  const mesurerVideo = (fichier) => new Promise((ok) => {
    const v = document.createElement('video'), u = URL.createObjectURL(fichier);
    const fin = (r) => { URL.revokeObjectURL(u); ok(r); };
    v.onloadedmetadata = () => fin({ l: v.videoWidth || 16, h: v.videoHeight || 9, sur: !!v.videoWidth }); v.onerror = () => fin({ l: 16, h: 9 }); v.preload = 'metadata'; v.muted = true; v.src = u;
  });
  const enBase64 = (blob) => new Promise((ok, non) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => non(new Error('lecture impossible')); r.readAsDataURL(blob); });

  async function envoyerBlob(blob, suivi) {
    const corps = `{"encoding":"base64","content":"${await enBase64(blob)}"}`;
    for (let essai = 0; ; essai++) {
      const r = await new Promise((ok) => {
        const x = new XMLHttpRequest();
        x.open('POST', '/g/site/api/blob'); x.setRequestHeader('content-type', 'application/json');
        x.upload.onprogress = (e) => suivi(e.loaded / e.total);
        x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch { /* vide */ } ok({ status: x.status, d }); };
        x.onerror = () => ok({ status: 0, d: {} });
        x.send(corps);
      });
      if (r.d.sha && r.status < 300) return r.d.sha;
      if (r.status === 401) throw new Error('session expirée, reconnecte-toi');
      if (essai >= 4 || (r.status >= 400 && r.status < 500 && r.status !== 429)) throw new Error(r.d.erreur || 'envoi impossible');
      await attendre(r.d.pause ? r.d.pause * 1000 : 1500 * 2 ** essai);
    }
  }

  // File d'envoi : une photo réduite à la fois (mémoire), trois envois en même temps
  let reduction = Promise.resolve(), enCours = 0;
  const fileEnvoi = [];
  const place = () => new Promise((ok) => { if (enCours < 3) { enCours++; ok(); } else fileEnvoi.push(ok); });
  const liberer = () => { const s = fileEnvoi.shift(); if (s) s(); else enCours--; };
  let compteur = 0;
  function ajouterMedia(fichier) {
    const video = /^video\//.test(fichier.type) || /\.mp4$/i.test(fichier.name);
    const n = { id: `${Date.now().toString(36)}${compteur++}`, nom: fichier.name, video, ext: video ? 'mp4' : 'jpg', etat: 'attente', part: 0, o: 'h' };
    N.set(n.id, n);
    n.fichier = fichier;
    lancer(n);
    return { neuf: n.id };
  }
  function lancer(n) {
    n.etat = 'attente'; n.erreur = ''; n.part = 0;
    n.promesse = (async () => {
      try {
        let gros, leger;
        if (n.video) {
          if (!/\.mp4$/i.test(n.nom)) throw new Error('il faut un fichier .mp4');
          if (n.fichier.size > VIDEO_MAX) throw new Error('25 Mo au maximum. Pour une vidéo plus lourde, mets un lien YouTube ou Vimeo');
          const d = await mesurerVideo(n.fichier); n.o = d.h > d.l ? 'v' : 'h'; if (d.sur) n.r = Number((d.l / d.h).toFixed(4)); gros = n.fichier;
        } else {
          const tour = reduction; let suivant; reduction = new Promise((r) => { suivant = r; });
          await tour;
          try { const p = await preparerPhoto(n.fichier); gros = p.blob; leger = p.leger; n.o = p.h > p.l * 1.05 ? 'v' : 'h'; n.r = p.l / p.h; n.apercu = URL.createObjectURL(leger || gros); } finally { suivant(); }
        }
        surMedia(n);
        await place();
        try {
          n.etat = 'envoi';
          const total = gros.size + (leger?.size || 0), base = gros.size / total;
          n.sha = await envoyerBlob(gros, (x) => { n.part = x * base; surMedia(n); });
          if (leger) n.leger = await envoyerBlob(leger, (x) => { n.part = base + x * (1 - base); surMedia(n); });
        } finally { liberer(); }
        n.etat = 'pret'; n.part = 1; n.fichier = null;
      } catch (e) { n.etat = 'erreur'; n.erreur = e.message; }
      surMedia(n, true);
    })();
  }
  const refsNeuves = (o) => { const l = []; parcourir(o, (r) => { if (typeof r === 'object') l.push(r); }); return l; };
  const enChemin = (o) => refsNeuves(o).map((r) => N.get(r.neuf)).filter((n) => n && n.etat !== 'pret');
  // Visite toutes les références à un média (adresse, ou envoi pas encore enregistré)
  function parcourir(o, fn) {
    if (typeof o === 'string') { if (o.startsWith('/assets/medias/')) fn(o); }
    else if (o?.neuf) fn(o);
    else if (o && typeof o === 'object') for (const v of Object.values(o)) parcourir(v, fn);
  }
  const remplacer = (o, fn) => (o?.neuf ? fn(o) : Array.isArray(o) ? o.map((x) => remplacer(x, fn)) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, remplacer(v, fn)])) : o);

  let rafMedia = 0;
  function surMedia(n, fini) {
    cancelAnimationFrame(rafMedia);
    rafMedia = requestAnimationFrame(barre);
    for (const el of $$(`[data-neuf="${n.id}"]`)) {
      el.classList.toggle('envoi', n.etat !== 'pret' && n.etat !== 'erreur');
      el.classList.toggle('rate', n.etat === 'erreur');
      el.style.setProperty('--part', n.part);
      const img = $('img', el), v = vue({ neuf: n.id });
      if (img && v && img.getAttribute('src') !== v) img.src = v;
      if (n.r) el.style.setProperty('--r', n.r);
    }
    if (n.etat === 'erreur') toast(`${n.nom} : ${n.erreur}`);
    if (fini) { garderBrouillon(); Ed?.surMedia?.(n); }
  }

  // ─── Enregistrer : un seul commit, posé sur la dernière version ───
  // Trie comme le fait le script Python du site : morceau de chemin par morceau de chemin
  const ordrePython = (a, b) => { const x = a.split('/'), y = b.split('/'); for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return x.length - y.length; };
  let fileEcriture = Promise.resolve(); // un enregistrement à la fois
  function ecrire(preparer, message) {
    const r = fileEcriture.then(() => ecrireMaintenant(preparer, message));
    fileEcriture = r.catch(() => {});
    return r;
  }
  async function ecrireMaintenant(preparer, message) {
    for (let essai = 0; ; essai++) {
      await charger();
      const prevu = await preparer();
      if (!prevu) return false;
      const { textes = {}, medias = [], retires = [] } = prevu;
      const fichiers = Object.entries(textes).map(([chemin, texte]) => (texte === null ? { chemin, supprimer: true } : { chemin, texte }));
      const o = orientations(); let change = false;
      for (const m of medias) {
        fichiers.push({ chemin: m.chemin, sha: m.n.sha });
        if (m.n.leger) fichiers.push({ chemin: 'assets/leger/' + m.chemin, sha: m.n.leger });
        if (!m.n.video) { o.set('/' + m.chemin, m.n.o); change = true; }
      }
      // Une photo retirée n'est supprimée que si rien d'autre ne s'en sert
      for (const p of new Set(retires)) {
        const chemin = p.slice(1), ailleurs = [...S.textes].some(([c, t]) => c !== '_data/orientations.yml' && (textes[c] === undefined ? t : textes[c] || '').includes(p));
        if (ailleurs || !S.arbre.has(chemin)) continue;
        for (const c of [chemin, 'assets/leger/' + chemin, chemin.replace(/\.mp4$/i, '-apercu.mp4')]) if (S.arbre.has(c) && !fichiers.some((f) => f.chemin === c)) fichiers.push({ chemin: c, supprimer: true });
        if (o.delete(p)) change = true;
      }
      if (change) fichiers.push({ chemin: '_data/orientations.yml', texte: '# Fichier créé automatiquement (orientation des photos). Ne pas modifier.\n' + [...o].sort((a, b) => ordrePython(a[0], b[0])).map(([k, v]) => `"${k}": ${v}\n`).join('') });
      const utiles = fichiers.filter((f) => f.texte === undefined || f.texte !== S.depot.get(f.chemin)).filter((f) => !f.supprimer || S.arbre.has(f.chemin));
      if (!utiles.length) return true;
      try {
        const { sha } = await api('enregistrer', { methode: 'POST', corps: { vu: S.tete, message, fichiers: utiles } });
        await charger(sha);
        relireAttente();
        return true;
      } catch (e) {
        if (!e.bouge || essai >= 4) throw e;
        await attendre(700 * (essai + 1));
      }
    }
  }
  // Donne leur place définitive aux photos envoyées ; rend le modèle avec de vraies adresses
  function ranger(modele, dossier) {
    const pris = new Set(S.arbre.keys()), medias = [], places = new Map();
    const m = remplacer(modele, (r) => {
      if (places.has(r.neuf)) return places.get(r.neuf);
      const n = N.get(r.neuf), base = slug(n.nom.replace(/\.[^.]+$/, '')) || 'photo';
      let chemin = `assets/medias/${dossier}/${base}.${n.ext}`;
      for (let i = 2; pris.has(chemin); i++) chemin = `assets/medias/${dossier}/${base}-${i}.${n.ext}`;
      pris.add(chemin); medias.push({ chemin, n }); places.set(r.neuf, '/' + chemin);
      return '/' + chemin;
    });
    return { m, medias };
  }
  const adresses = (o) => { const l = []; parcourir(o, (r) => { if (typeof r === 'string') l.push(r); }); return l; };

  // ─── Ce qui attend d'être publié ───
  async function relireAttente() {
    try {
      let base = null;
      for (let page = 1; page <= 5 && !base; page++) {
        const l = await api(`commits/${S.tete}/${page}`);
        base = l.find((c) => !c.commit.message.startsWith('[CF-Pages-Skip]'));
        if (l.length < 60) break;
      }
      if (!base) { S.attente = []; S.attenteFichiers = new Set(); S.pasEnLigne = new Set(); return entete(); }
      S.publieLe = Date.parse(base.commit.committer.date) / 1000;
      const fichiers = base.sha === S.tete ? [] : (await api(`compare/${base.sha}/${S.tete}`)).files || [];
      S.attenteFichiers = new Set(fichiers.map((f) => f.filename));
      // Nouveau, ou brouillon jusqu'ici : sa page n'existe pas encore sur le site
      S.pasEnLigne = new Set(fichiers.filter((f) => f.status === 'added' || /^-published: false/m.test(f.patch || '')).map((f) => f.filename));
      S.attente = resumer(fichiers);
    } catch (e) { console.error(e); }
    entete(); marquerAttente(); suivreMiseEnLigne();
  }
  function resumer(fichiers) {
    const l = [], pages = { accueil: 'Accueil', apropos: 'À propos', services: 'Services', contact: 'Contact', textes: 'Petits textes', publication: 'Réglages', ordre: 'Ordre des projets', ordre_categories: 'Ordre des catégories' };
    const medias = fichiers.filter((f) => f.filename.startsWith('assets/medias/') && !/-apercu\.mp4$|\.gitkeep$/.test(f.filename));
    const compte = (filtre) => { const m = medias.filter(filtre), a = m.filter((f) => f.status === 'added').length, r = m.filter((f) => f.status === 'removed').length; medias.splice(0, medias.length, ...medias.filter((f) => !m.includes(f))); return [a && pluriel(a, 'fichier ajouté', 'fichiers ajoutés'), r && pluriel(r, 'fichier retiré', 'fichiers retirés')].filter(Boolean).join(', '); };
    for (const f of fichiers) {
      const p = /^(_projets|_rubriques)\/(.+)\.md$/.exec(f.filename), d = /^_data\/(\w+)\.yml$/.exec(f.filename);
      if (p) {
        const nom = S.textes.has(f.filename) ? surs(lireMd)(f.filename).title : p[2], etat = { added: 'nouveau', removed: 'supprimé' }[f.status] || 'modifié';
        l.push({ quoi: nom, etat: p[1] === '_rubriques' ? `catégorie ${etat === 'nouveau' ? 'nouvelle' : etat + 'e'}` : etat, plus: p[1] === '_projets' ? compte((x) => x.filename.startsWith(`assets/medias/projets/${p[2]}/`)) : '' });
      } else if (d && pages[d[1]]) l.push({ quoi: pages[d[1]], etat: 'modifié', plus: '' });
    }
    if (medias.length) l.push({ quoi: 'Photos et vidéos', etat: '', plus: compte(() => true) });
    if (!l.length && fichiers.length) l.push({ quoi: 'Rangement automatique', etat: '', plus: '' });
    return l;
  }
  let suivi = 0;
  async function suivreMiseEnLigne() {
    clearTimeout(suivi);
    const age = Date.now() / 1000 - S.publieLe;
    if (!S.publieLe || age > 20 * 60) { if (S.ligne !== 'ok') { S.ligne = 'ok'; entete(); } return; }
    const { le } = await api('construit').catch(() => ({ le: 0 }));
    const avant = S.ligne;
    S.ligne = le && le < S.publieLe ? 'cours' : 'ok';
    if (S.ligne !== avant) { entete(); if (avant === 'cours') { toast('Ton site est à jour'); fermerModale(); } }
    if (S.ligne === 'cours') suivi = setTimeout(suivreMiseEnLigne, 8000);
  }
  function fenetrePublier() {
    const m = modale(`<h3>${S.attente.length ? 'Publier' : 'Tout est en ligne'}</h3>
      ${S.attente.length ? `<ul class="e-attente">${S.attente.map((x) => `<li><b>${esc(x.quoi)}</b><span>${esc([x.etat, x.plus].filter(Boolean).join(', '))}</span></li>`).join('')}</ul>
        <p>Tout part en une fois. Compte environ 3 minutes avant de le voir sur le site.</p>` : '<p>Rien n’attend d’être publié.</p>'}
      <p class="g-erreur" role="alert"></p>
      <div class="boutons"><button class="g-btn" type="button" data-fermer>${S.attente.length ? 'Pas maintenant' : 'Fermer'}</button>${S.attente.length ? '<button class="g-btn plein" type="submit">Publier</button>' : ''}</div>`);
    $('form', m).addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const b = $('[type=submit]', m); b.disabled = true; b.textContent = 'Publication…';
      try { await publier(); m.remove(); } catch (e) { $('.g-erreur', m).textContent = e.message; b.disabled = false; b.textContent = 'Publier'; }
    });
  }
  async function publier() {
    for (let essai = 0; ; essai++) {
      await charger();
      const lourd = [...S.arbre].find(([p, x]) => p.startsWith('assets/medias/') && x.taille > 26214400);
      if (lourd) throw new Error(`« ${lourd[0].split('/').pop()} » dépasse 25 Mo : le site ne peut pas l’afficher. Si tu viens de l’envoyer, elle est en train d’être allégée, réessaie dans 3 minutes.`);
      try {
        const { sha } = await api('publier', { methode: 'POST', corps: { vu: S.tete } });
        await charger(sha);
        S.publieLe = Date.now() / 1000; S.enRoute = S.pasEnLigne; S.pasEnLigne = new Set(); S.attente = []; S.attenteFichiers = new Set(); S.ligne = 'cours';
        entete(); marquerAttente(); clearTimeout(suivi); suivi = setTimeout(suivreMiseEnLigne, 20000);
        toast('C’est parti, en ligne dans 3 minutes environ');
        return;
      } catch (e) { if (!e.bouge || essai >= 4) throw e; await attendre(700 * (essai + 1)); }
    }
  }

  // ─── Petites pièces d'interface ───
  function toast(t, action, fn) {
    document.querySelectorAll('.g-toast').forEach((x) => x.remove());
    const e = document.createElement('div'); e.className = 'g-toast' + (action ? ' e-toast' : ''); e.setAttribute('role', 'status'); e.textContent = t;
    if (action) { const b = document.createElement('button'); b.textContent = action; b.onclick = () => { e.remove(); fn(); }; e.append(b); }
    document.body.append(e); setTimeout(() => e.remove(), action ? 6000 : 2700);
  }
  const fermerModale = () => document.querySelectorAll('.g-modale').forEach((x) => x.remove());
  function modale(html, classe = '') {
    fermerModale(); document.querySelectorAll('.g-toast').forEach((x) => x.remove());
    const m = document.createElement('div');
    m.className = 'g-modale ' + classe;
    m.innerHTML = `<form class="boite" role="dialog" aria-modal="true">${html}</form>`;
    m.addEventListener('click', (ev) => { if (ev.target === m || ev.target.closest('[data-fermer]')) m.remove(); });
    document.body.append(m);
    ($('[autofocus]', m) || $('[type=submit]', m) || $('button', m))?.focus();
    return m;
  }
  function confirmer(titre, texte, oui, danger) {
    return new Promise((ok) => {
      const m = modale(`<h3>${titre}</h3><p>${texte}</p><div class="boutons"><button class="g-btn" type="button" data-fermer>Annuler</button><button class="g-btn ${danger ? 'danger' : 'plein'}" type="submit">${oui}</button></div>`);
      $('form', m).addEventListener('submit', (ev) => { ev.preventDefault(); ok(true); m.remove(); });
      new MutationObserver((_, o) => { if (!m.isConnected) { o.disconnect(); ok(false); } }).observe(document.body, { childList: true });
    });
  }
  const inter = (attrs, coche, titre, aide = '') => `<label class="a-interrupteur"><input type="checkbox" ${attrs}${coche ? ' checked' : ''}><span><b>${titre}</b>${aide ? `<small>${aide}</small>` : ''}</span></label>`;
  const segments = (nom, valeur, options) => `<div class="e-segments" role="group">${Object.entries(options).map(([k, t]) => `<button type="button" data-a="${nom}" data-v="${k}" aria-pressed="${k === valeur}">${t}</button>`).join('')}</div>`;

  // Glisser pour ranger : souris (dès que ça bouge) ou doigt (appui un peu long, pour pouvoir faire défiler la page)
  function rangeable(liste, sel, fini) {
    if (!liste) return;
    let actif = false;
    liste.addEventListener('touchmove', (e) => { if (actif) e.preventDefault(); }, { passive: false });
    liste.addEventListener('contextmenu', (e) => { if (actif) e.preventDefault(); });
    const glisser = (el, voisin, apres) => {
      const items = [...liste.querySelectorAll(sel)], avant = new Map(items.map((x) => [x, x.getBoundingClientRect()]));
      voisin[apres ? 'after' : 'before'](el);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      for (const x of items) { const a = avant.get(x), b = x.getBoundingClientRect(); if (a.left !== b.left || a.top !== b.top) x.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.7,.1,1)' }); }
    };
    const ordre = () => [...liste.querySelectorAll(sel)].map((x) => x.dataset.i);
    liste.addEventListener('pointerdown', (ev) => {
      const el = ev.target.closest(sel);
      if (!el || ev.button || ev.target.closest('button, input, select, textarea, [contenteditable]')) return;
      const doigt = ev.pointerType !== 'mouse', x0 = ev.clientX, y0 = ev.clientY, depart = ordre().join();
      const r = el.getBoundingClientRect(), vertical = r.width > liste.clientWidth * 0.8;
      let fantome, minuteur, defile = 0, dernier = 0, x = x0, y = y0;
      const commencer = () => {
        actif = true;
        fantome = el.cloneNode(true); fantome.classList.add('e-fantome');
        Object.assign(fantome.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
        document.body.append(fantome); el.classList.add('tire'); document.body.classList.add('e-glisse');
        if (doigt) navigator.vibrate?.(8);
        const pas = () => { if (!actif) return; const bord = 70, v = y < bord + 60 ? y - bord - 60 : y > innerHeight - bord ? y - innerHeight + bord : 0; if (v) { scrollBy(0, v / 5); viser(); } defile = requestAnimationFrame(pas); };
        pas();
      };
      const viser = () => {
        fantome.style.transform = `translate(${x - x0}px, ${y - y0}px) scale(1.03)`;
        if (performance.now() - dernier < 210) return;
        const cible = document.elementFromPoint(x, y)?.closest(sel);
        if (!cible || cible === el || !liste.contains(cible)) return;
        const c = cible.getBoundingClientRect(), apres = vertical ? y > c.top + c.height / 2 : x > c.left + c.width / 2;
        if ((apres ? cible.nextElementSibling : cible.previousElementSibling) === el) return;
        dernier = performance.now(); glisser(el, cible, apres);
      };
      const bouge = (e) => {
        x = e.clientX; y = e.clientY;
        const d = Math.hypot(x - x0, y - y0);
        if (!actif) { if (doigt) { if (d > 8) lache(); return; } if (d < 5) return; commencer(); }
        viser();
      };
      const lache = (e) => {
        clearTimeout(minuteur); cancelAnimationFrame(defile);
        for (const t of ['pointerup', 'pointercancel']) removeEventListener(t, lache);
        removeEventListener('pointermove', bouge);
        if (!actif) return;
        if (e?.type === 'pointerup') { liste.getAnimations({ subtree: true }).forEach((n) => n.finish()); dernier = -1e3; x = e.clientX; y = e.clientY; viser(); } // geste rapide : la place compte au moment de lâcher
        actif = false; fantome.remove(); el.classList.remove('tire'); document.body.classList.remove('e-glisse');
        const pasDeClic = (e) => { e.stopPropagation(); e.preventDefault(); }; // lâcher n'ouvre rien
        addEventListener('click', pasDeClic, true); setTimeout(() => removeEventListener('click', pasDeClic, true), 60);
        const o = ordre(); if (o.join() !== depart) setTimeout(() => fini(o), 80);
      };
      if (doigt) minuteur = setTimeout(commencer, 230); else ev.preventDefault();
      addEventListener('pointermove', bouge); addEventListener('pointerup', lache); addEventListener('pointercancel', lache);
    });
    // Au clavier : Alt + flèches
    liste.addEventListener('keydown', (e) => {
      const el = e.target.closest(sel), d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
      if (!el || e.target !== el || !d || !e.altKey) return;
      e.preventDefault();
      const l = [...liste.querySelectorAll(sel)], v = l[l.indexOf(el) + d];
      if (!v) return;
      glisser(el, v, d > 0); const o = ordre(), i = o.indexOf(el.dataset.i); fini(o); liste.querySelectorAll(sel)[i]?.focus();
    });
  }

  // ─── Cadre commun ───
  function entete() {
    const z = document.getElementById('publier');
    if (!z) return;
    const n = S.attente.length || (differes.size ? 1 : 0);
    z.innerHTML = S.ligne === 'cours' && !n ? `<button class="g-btn petit e-cours" type="button" data-publier><i></i>Mise en ligne…</button>`
      : n ? `<button class="g-btn petit plein" type="button" data-publier>${ico('fusee')} Publier <span class="n">${n}</span></button>`
        : `<button class="g-btn petit e-calme" type="button" data-publier>${ico('ok')} En ligne</button>`;
  }
  document.addEventListener('click', (ev) => {
    if (!ev.target.closest('[data-publier]')) return;
    if (differes.size) {
      const b = ev.target.closest('[data-publier]'); b.disabled = true; b.textContent = 'Un instant…';
      return finirDifferes().then((ok) => relireAttente().then(() => { if (ok) document.querySelector('#publier [data-publier]')?.click(); }));
    }
    if (S.ligne === 'cours' && !S.attente.length) return modale('<h3>Mise en ligne</h3><p>Ton site se met à jour, ça prend environ 3 minutes. Tu peux continuer à travailler ou fermer cette page.</p><div class="boutons"><button class="g-btn plein" type="button" data-fermer>Compris</button></div>');
    if (Ed?.modifie) return enregistrerEd().then((ok) => ok && relireAttente().then(fenetrePublier));
    fenetrePublier();
  });
  function cadre(onglet, contenu) {
    app.className = '';
    document.title = (ONGLETS[onglet] || 'Site') + ' · Dashboard';
    app.innerHTML = `<header class="a-entete e-entete"><nav class="d-nav" aria-label="Dashboards"><a class="actif" href="#projets">Site</a><a href="/g/admin">Galeries</a><a href="/g/boutique">Boutique</a></nav>
        <div class="g-actions"><a class="g-btn petit e-voir" href="${esc(S.etat.site + (PAGES[onglet]?.voir || '/'))}" target="_blank" rel="noopener" aria-label="Voir le site">${ico('dehors')}<span>Voir le site</span></a><span id="publier"></span></div></header>
      <div class="a-page">${onglet ? `<nav class="e-onglets" aria-label="Site">${Object.entries(ONGLETS).map(([k, t]) => `<a class="g-onglet${k === onglet ? ' actif' : ''}" href="#${k}"${k === onglet ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>` : ''}${contenu}</div>`;
    entete();
    const o = $('.g-onglet.actif'); if (o) o.parentElement.scrollLeft = o.offsetLeft - 60;
  }

  // ─── Navigation ───
  let dernierHash = null;
  async function route() {
    const h = location.hash.slice(1);
    if (h === dernierHash && Ed) return;
    garderBrouillon();
    if (Ed && enChemin(Ed.m).some((n) => n.etat !== 'erreur') && !(await confirmer('Envoi en cours', 'Des photos partent encore. Si tu quittes cette page, celles qui ne sont pas arrivées seront à remettre.', 'Quitter quand même'))) { history.replaceState(null, '', '#' + dernierHash); return; }
    dernierHash = h; Ed = null; fermerModale();
    const [onglet, id] = h.split('/');
    try {
      S.etat ||= await api('etat');
      if (S.etat.etape) return accueilGithub();
      const premier = !S.tete;
      if (premier) await charger();
      S.orientations = orientations();
      if (id && [...differes.keys()].some((k) => k.startsWith(`_projets/${id}.md`))) await finirDifferes(); // la page s'ouvre sur la bonne version
      if (dernierHash !== h) return;
      if (onglet === 'projets' && id) { if (id === 'nouveau') pageProjet(null); else if (S.textes.has(`_projets/${id}.md`)) pageProjet(`_projets/${id}.md`); else location.hash = 'projets'; }
      else if (onglet === 'categories' && id) { if (id === 'nouvelle') pageRubrique(null); else if (S.textes.has(`_rubriques/${id}.md`)) pageRubrique(`_rubriques/${id}.md`); else location.hash = 'categories'; }
      else if (onglet === 'categories') pageCategories();
      else if (PAGES[onglet]) pageSimple(onglet);
      else if (onglet === 'reglages') pageReglages();
      else pageProjets();
      scrollTo(0, 0);
      if (premier) relireAttente();
      else charger().then(relireAttente).catch(() => {}); // quelqu'un d'autre a pu écrire (tâches automatiques)
    } catch (e) {
      if (e.message === 'Connexion nécessaire') return;
      app.className = ''; app.innerHTML = `<main class="g-vide"><h1>Oups</h1><p>${esc(e.message)}</p><div><button class="g-btn plein" type="button">Réessayer</button></div></main>`; $('button', app).onclick = () => location.reload();
    }
  }
  addEventListener('hashchange', route);
  addEventListener('beforeunload', (ev) => { garderBrouillon(); if (differes.size) envoyerDifferes(); if (differes.size || Ed && (enCoursEd || enChemin(Ed.m).some((n) => n.etat !== 'erreur'))) { ev.preventDefault(); ev.returnValue = ''; } });

  // ─── Premier lancement : relier GitHub ───
  function accueilGithub() {
    const installer = S.etat.etape === 'installer';
    cadre('', `<section class="a-carte e-relier"><h1>${installer ? 'Encore une étape' : 'Relie ton compte GitHub'}</h1>
      <p>${installer ? 'GitHub est relié, il reste à lui donner accès au dépôt du site.' : 'À faire une seule fois. Ensuite, tu modifies ton site ici et tu te connectes à tous tes dashboards avec GitHub, sans mot de passe.'}</p>
      <ol>${installer ? '' : '<li>GitHub te propose de créer une app privée, déjà remplie. Clique sur <b>Create GitHub App</b>.</li>'}
        <li>Choisis <b>Only select repositories</b>, puis <b>${esc(S.etat.depot.split('/')[1])}</b>, et clique sur <b>Install</b>.</li><li>Clique sur <b>Authorize</b>. Tu reviens ici, connecté.</li></ol>
      <p class="petit">Cette app ne peut modifier que le contenu de ce dépôt. Seul le compte ${esc(S.etat.compte)} peut se connecter.</p>
      <div><a class="g-btn plein grand" href="/g/github/${installer ? 'installer' : 'creer'}">${installer ? 'Donner l’accès' : 'Relier GitHub'}</a></div></section>`);
    $('#publier').innerHTML = '';
  }

  // ─── Projets ───
  let filtre = '', cherche = '';
  const visibilite = (p) => (p.published === false ? 'brouillon' : p.cacher ? 'lien' : 'ligne');
  const programme = (p) => estDate(p.publier_le) && String(p.publier_le).slice(0, 10) > aujourdhui();
  function pageProjets() {
    const tous = projetsTries(), rubs = rubriques(), mode = lireYml('_data/ordre.yml').mode === 'choix' ? 'choix' : 'date';
    const brouillons = listeBrouillons(), epingles = tous.filter((p) => p.epingle), autres = tous.filter((p) => !p.epingle);
    const neuf = brouillons.find((b) => b.cle === 'nouveau');
    cadre('projets', `<div class="e-tete"><h1>Projets</h1><a class="g-btn plein" href="#projets/nouveau">${ico('plus')} Nouveau projet</a></div>
      <div class="e-outils"><label class="e-cherche">${ico('loupe')}<input class="g-input" type="search" placeholder="Chercher un projet, un client…" aria-label="Chercher" value="${esc(cherche)}"></label>
        <div class="e-puces">${[{ chemin: '', title: 'Tous' }, ...rubs].map((r) => `<button type="button" class="g-onglet${filtre === r.chemin ? ' actif' : ''}" data-filtre="${esc(r.chemin)}">${esc(r.title)}</button>`).join('')}</div>
        ${segments('mode', mode, { date: 'Par date', choix: 'Mon ordre' })}</div>
      ${epingles.length ? `<section class="e-groupe"><p class="e-aide"><b>Épinglés</b>${epingles.length > 1 ? ' Toujours en tête. Glisse-les pour choisir leur ordre.' : ' Toujours en tête.'}</p><div class="e-projets" id="epingles">${epingles.map((p) => carteProjet(p, brouillons)).join('')}</div></section>` : ''}
      ${mode === 'choix' ? '<p class="e-aide">Attrape un projet et glisse-le à sa place. Sur téléphone, garde le doigt appuyé un instant.</p>' : epingles.length ? '<p class="e-aide"><b>Les autres</b> Du plus récent au plus ancien.</p>' : ''}
      <div class="e-projets" id="liste">${neuf && !filtre && !cherche ? `<a class="e-projet e-reprendre" href="#projets/nouveau"><span class="vignette">${neuf.m.couverture || neuf.m.photos?.[0] ? '' : ico('couverture')}</span><b>${esc(neuf.m.title || 'Projet sans titre')}</b><small>Commencé, pas enregistré</small></a>` : ''}${autres.map((p) => carteProjet(p, brouillons)).join('')}</div>
      <p class="g-rien" id="rien" hidden>Aucun projet ne correspond.</p>
      <p class="a-pied"><button class="a-lien-texte" type="button" data-a="deconnexion">Se déconnecter</button></p>`);
    const filtrer = () => {
      const q = slug(cherche); let n = 0;
      for (const el of $$('.e-projet[data-i]')) { const p = tous.find((x) => x.chemin === el.dataset.i), ok = (!filtre || (p.rubriques || []).includes(filtre)) && (!q || slug([p.title, p.client, p.lieu].join(' ')).includes(q)); el.hidden = !ok; if (ok) n++; }
      $('#rien').hidden = n > 0;
      if (epingles.length) $('.e-groupe').hidden = !$('#epingles .e-projet:not([hidden])');
      $$('[data-filtre]').forEach((b) => b.classList.toggle('actif', b.dataset.filtre === filtre));
    };
    filtrer(); marquerAttente();
    $('.e-cherche input').oninput = (e) => { cherche = e.target.value; filtrer(); };
    if (!filtre && !cherche) {
      if (epingles.length > 1) rangeable($('#epingles'), '.e-projet[data-i]', (ordre) => enregistrerOrdre({ epingles: ordre }));
      // Un épinglé garde sa place dans « Mon ordre » : il la retrouve si tu le désépingles
      if (mode === 'choix') rangeable($('#liste'), '.e-projet[data-i]', (ordre) => {
        const liste = (lireYml('_data/ordre.yml').projets || []).filter((c) => tous.some((p) => p.chemin === c)), suite = [...ordre];
        const complet = [...tous.map((p) => p.chemin).filter((c) => !liste.includes(c)), ...liste];
        enregistrerOrdre({ mode: 'choix', projets: complet.map((c) => (ordre.includes(c) ? suite.shift() : c)) });
      });
    }
    app.onclick = async (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.filtre !== undefined) { filtre = b.dataset.filtre; if (mode === 'choix') pageProjets(); else filtrer(); }
      if (b.dataset.a === 'mode' && b.dataset.v !== mode) return enregistrerOrdre({ mode: b.dataset.v, projets: lireYml('_data/ordre.yml').projets?.length ? lireYml('_data/ordre.yml').projets : tous.map((p) => p.chemin) }), pageProjets();
      if (b.dataset.a === 'copier' || b.dataset.a === 'voir') { ev.preventDefault(); return lienProjet(b.closest('[data-i]').dataset.i, b.dataset.a); }
      if (b.dataset.a === 'menu') { ev.preventDefault(); menuProjet(b, tous.find((p) => p.chemin === b.closest('[data-i]').dataset.i)); }
      if (b.dataset.a === 'deconnexion') { await fetch('/g/api/admin/deconnexion', { method: 'POST' }); location.href = '/g/connexion?retour=/g/site'; }
    };
    accepterFichiers('Lâche tes photos pour commencer un projet', (f) => { depotInitial = f; location.hash = 'projets/nouveau'; });
  }
  let depotInitial = null;
  function carteProjet(p, brouillons) {
    const v = visibilite(p), c = vue(couvertureDe(p)), nb = photosDe(p).length, nv = (p.videos || []).length;
    const etiquettes = [v === 'brouillon' ? ['Brouillon', ''] : v === 'lien' ? ['Par lien', ''] : null, !p.illisible && !estDate(p.date) ? ['Sans date', 'orange'] : null, programme(p) ? ['Prévu le ' + jourLisible(p.publier_le), 'orange'] : null, brouillons.some((b) => b.cle === p.chemin) ? ['Pas enregistré', 'orange'] : null].filter(Boolean);
    return `<a class="e-projet ${v}" href="#projets/${esc(p.slug)}" data-i="${esc(p.chemin)}" draggable="false"><span class="vignette">${c ? `<img src="${esc(c)}" alt="" loading="lazy" draggable="false">` : ico('couverture')}
        <span class="etiquettes">${etiquettes.map(([t, k]) => `<span class="a-etiquette ${k}">${esc(t)}</span>`).join('')}</span>${p.epingle ? `<span class="epingle" title="Épinglé">${ico('epingle')}</span>` : ''}${v === 'lien' ? `<span class="liens"><button type="button" data-a="copier">${ico('lien')} Copier le lien</button><button type="button" data-a="voir" title="Voir le projet" aria-label="Voir le projet">${ico('dehors')}</button></span>` : ''}</span>
      <b>${esc(p.title)}</b><small>${[p.illisible ? 'Fichier illisible' : '', nb && pluriel(nb, 'photo'), nv && pluriel(nv, 'vidéo'), estDate(p.date) && String(p.date).slice(0, 4)].filter(Boolean).join(' · ')}</small>
      <button type="button" class="e-plus" data-a="menu" aria-label="Actions pour ${esc(p.title)}">${ico('points')}</button></a>`;
  }
  function marquerAttente() {
    for (const el of $$('.e-projet[data-i]')) {
      const c = el.dataset.i, d = `assets/medias/projets/${nomDe(c)}/`;
      el.classList.toggle('attend', S.attenteFichiers.has(c) || [...S.attenteFichiers].some((f) => f.startsWith(d)));
    }
  }
  let ordreVoulu = null; // plusieurs gestes de suite (mode, liste, épinglés) s'ajoutent
  const enregistrerOrdre = (plus) => {
    const o = ordreVoulu = { ...(differes.has('ordre') ? ordreVoulu : {}), ...plus };
    differer('ordre', () => ({ '_data/ordre.yml': ecrireYml('_data/ordre.yml', { ...lireYml('_data/ordre.yml'), ...o }) }), 'Ordre des projets', 'Ordre enregistré');
  };

  // Le lien d'un projet, à copier ou à ouvrir. Prévient s'il ne marche pas encore.
  function lienProjet(chemin, action) {
    const url = `${S.etat.site}/projets/${nomDe(chemin)}/`;
    const nouveau = differes.has(chemin + 'published,cacher') && /^published: false/m.test(S.depot.get(chemin) || '');
    const pas = nouveau || S.pasEnLigne.has(chemin) ? 'après la publication' : S.ligne === 'cours' && S.enRoute.has(chemin) ? 'dans 3 minutes environ' : '';
    if (action === 'voir') return pas ? toast(`Pas encore en ligne : visible ${pas}`) : open(url, '_blank', 'noopener');
    navigator.clipboard.writeText(url).then(() => toast(pas ? `Lien copié, il marchera ${pas}` : 'Lien copié'), () => toast(url));
  }
  function reclamerDate() {
    const i = $('[data-p=date]'); if (!i) return;
    i.scrollIntoView({ block: 'center' }); i.focus({ preventScroll: true });
    i.closest('.e-date').classList.add('manque');
  }
  function menuProjet(bouton, p) {
    document.querySelectorAll('.e-menu').forEach((x) => x.remove());
    const v = visibilite(p), m = document.createElement('div');
    m.className = 'a-menu e-menu';
    m.innerHTML = `${v === 'brouillon' ? '' : `<button data-m="voir">Voir le projet</button><button data-m="copier">Copier le lien</button>`}
      <button data-m="ligne"${v === 'ligne' ? ' hidden' : ''}>Afficher sur le site</button><button data-m="lien"${v === 'lien' ? ' hidden' : ''}>Accessible par lien seulement</button><button data-m="brouillon"${v === 'brouillon' ? ' hidden' : ''}>Mettre en brouillon</button>
      <button data-m="epingle">${p.epingle ? 'Désépingler' : 'Épingler en tête'}</button><button class="danger" data-m="supprimer">Supprimer</button>`;
    document.body.append(m);
    const r = bouton.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(r.right - m.offsetWidth, innerWidth - m.offsetWidth - 8)) + 'px';
    m.style.top = (r.bottom + m.offsetHeight + 12 > innerHeight ? r.top - m.offsetHeight - 6 : r.bottom + 6) + 'px';
    const fermer = (e) => { if (m.contains(e.target) || bouton.contains(e.target)) return; retirer(); };
    const y0 = scrollY, defile = () => { if (Math.abs(scrollY - y0) > 40) retirer(); };
    const retirer = () => { m.remove(); removeEventListener('pointerdown', fermer, true); removeEventListener('scroll', defile, true); };
    addEventListener('pointerdown', fermer, true); addEventListener('scroll', defile, true);
    m.onclick = async (e) => {
      const a = e.target.dataset.m; if (!a) return;
      retirer();
      if (a === 'voir' || a === 'copier') return lienProjet(p.chemin, a);
      if (a === 'supprimer') return supprimerProjet(p.chemin);
      if ((a === 'ligne' || a === 'lien') && !estDate(p.date)) { toast('Donne d’abord une date à ce projet'); location.hash = 'projets/' + p.slug; return; }
      // Le dernier épinglé se place après les autres ; un projet désépinglé sort de leur ordre
      if (a === 'epingle') { const l = projetsTries().filter((x) => x.epingle && x.chemin !== p.chemin).map((x) => x.chemin); enregistrerOrdre({ epingles: p.epingle ? l : [...l, p.chemin] }); }
      const change = a === 'epingle' ? { epingle: !p.epingle } : { published: a !== 'brouillon', cacher: a === 'lien' };
      differer(p.chemin + Object.keys(change), () => { if (!S.textes.has(p.chemin)) return {}; return { [p.chemin]: ecrireMd({ ...lireMd(p.chemin), ...change }) }; }, p.title, a === 'epingle' ? (change.epingle ? 'Épinglé' : 'Désépinglé') : 'Enregistré');
      if (!Ed) pageProjets();
    };
  }
  async function supprimerProjet(chemin) {
    const p = lireMd(chemin);
    if (!(await confirmer('Supprimer ?', `« ${esc(p.title)} » et ses photos quittent le site à la prochaine publication.`, 'Supprimer', true))) return;
    try {
      await ecrire(() => {
        const d = { slug: nomDe(chemin), ...lireMd(chemin) }, o = lireYml('_data/ordre.yml'), textes = { [chemin]: null };
        for (const k of ['projets', 'epingles']) if (o[k]?.includes(chemin)) { o[k] = o[k].filter((x) => x !== chemin); textes['_data/ordre.yml'] = ecrireYml('_data/ordre.yml', o); }
        return { textes, retires: [...adresses(d), ...photosDe(d).filter((x) => typeof x === 'string')] };
      }, 'Supprimer ' + p.title);
      oublierBrouillon(chemin); Ed = null; toast('Projet supprimé');
      if (location.hash === '#projets') pageProjets(); else location.hash = 'projets';
    } catch (e) { toast(e.message); }
  }

  // Dépôt de fichiers n'importe où dans la page
  let surFichiers = null;
  function accepterFichiers(texte, fn) { surFichiers = fn && { texte, fn }; }
  let voile = null;
  const aDesFichiers = (e) => surFichiers && [...(e.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragover', (e) => {
    if (!aDesFichiers(e)) return;
    e.preventDefault();
    if (!voile) { voile = document.createElement('div'); voile.className = 'e-voile'; document.body.append(voile); }
    voile.innerHTML = `<b>${surFichiers.texte}</b>`;
    const zone = e.target.closest?.('[data-depot]');
    voile.classList.toggle('discret', !!zone);
    $$('[data-depot]').forEach((z) => z.classList.toggle('survol', z === zone));
  });
  const finVoile = () => { voile?.remove(); voile = null; $$('.survol').forEach((z) => z.classList.remove('survol')); };
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) finVoile(); });
  addEventListener('drop', (e) => {
    if (!aDesFichiers(e)) return;
    e.preventDefault(); finVoile();
    const f = [...e.dataTransfer.files], zone = e.target.closest?.('[data-depot]');
    if (!f.length) return;
    if (zone && Ed) Ed.deposer(zone.dataset.depot, f); else surFichiers.fn(f);
  });
  // Nom de fichier : 2 avant 10
  const parNom = (l) => [...l].sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));

  // ─── Brouillons gardés dans ce navigateur, au cas où ───
  const CLE = 'ka-editeur:';
  const listeBrouillons = () => { const l = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(CLE)) l.push({ cle: k.slice(CLE.length), ...JSON.parse(localStorage.getItem(k)) }); } } catch { /* stockage indisponible */ } return l; };
  const oublierBrouillon = (c) => { try { localStorage.removeItem(CLE + c); } catch { /* idem */ } };
  function garderBrouillon() {
    if (!Ed?.modifie || enCoursEd) return;
    const neufs = refsNeuves(Ed.m).map((r) => N.get(r.neuf)).filter((n) => n?.etat === 'pret').map(({ id, nom, video, ext, etat, sha, leger, o, r }) => ({ id, nom, video, ext, etat, sha, leger, o, r, part: 1 }));
    try { localStorage.setItem(CLE + Ed.cle, JSON.stringify({ le: Date.now(), bases: Ed.bases, m: Ed.m, neufs })); } catch { /* plein ou privé */ }
  }
  const garderBientot = pause(garderBrouillon, 700);
  function reprendre(b) {
    for (const n of b.neufs) if (!N.has(n.id)) N.set(n.id, n);
    const vivant = (r) => typeof r !== 'object' || !r?.neuf || N.has(r.neuf);
    const nettoyer = (o) => (Array.isArray(o) ? o.filter(vivant).map(nettoyer) : o && typeof o === 'object' && !o.neuf ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, vivant(v) ? nettoyer(v) : ''])) : o);
    return nettoyer(b.m);
  }

  // ─── Éditeur : ce que projets, catégories et pages ont en commun ───
  let enCoursEd = false, puisEnregistrer = false;
  function ouvrir(ed) {
    // ed : { cle, bases, m, depart (modèle d'origine), dessiner, construire, message, surMedia, deposer }
    Ed = ed; puisEnregistrer = false; Ed.modifie = false;
    const b = listeBrouillons().find((x) => x.cle === ed.cle);
    if (b) { ed.m = reprendre(b); ed.bases = b.bases; Ed.modifie = true; ed.repris = b.le; }
    ed.dessiner();
    barre();
    if (b) toast('Tes changements d’avant sont toujours là');
  }
  // Version de chaque fichier au moment de l'ouverture, pour voir s'il a changé ailleurs entre-temps
  const basesDe = (l) => Object.fromEntries(l.filter((c) => c && S.arbre.has(c)).map((c) => [c, S.arbre.get(c).sha]));
  function touche() { if (!Ed) return; Ed.modifie = true; barre(); garderBientot(); }
  function barre() {
    let b = $('.e-barre');
    if (!Ed || !$('.a-page')) return;
    const l = enChemin(Ed.m), rates = l.filter((n) => n.etat === 'erreur').length, restent = l.length - rates;
    const montrer = Ed.modifie || restent || enCoursEd;
    if (!b) { b = document.createElement('div'); b.className = 'e-barre'; b.innerHTML = '<div class="infos" role="status"></div><div class="g-actions"><button class="g-btn" type="button" data-a="annuler">Annuler</button><button class="g-btn plein" type="button" data-a="enregistrer">Enregistrer</button></div><i class="avance"></i>'; $('.a-page').append(b); }
    b.classList.toggle('la', !!montrer);
    const tous = refsNeuves(Ed.m).map((r) => N.get(r.neuf)).filter(Boolean), part = tous.length ? tous.reduce((s, n) => s + (n.etat === 'erreur' ? 1 : n.part), 0) / tous.length : 1;
    $('.infos', b).innerHTML = enCoursEd ? '<b>Enregistrement…</b>' : restent ? `<b>Envoi ${tous.length - l.length + 1} sur ${tous.length}</b><small>${puisEnregistrer ? 'J’enregistre dès que tout est arrivé.' : 'Tu peux continuer à écrire.'}</small>`
      : rates ? `<b>${pluriel(rates, 'fichier n’est pas parti', 'fichiers ne sont pas partis')}</b><small>Réessaie ou retire-${rates > 1 ? 'les' : 'le'}.</small>` : '<b>Pas encore enregistré</b>';
    b.style.setProperty('--part', restent ? part : 0);
    const e = $('[data-a=enregistrer]', b);
    e.disabled = enCoursEd || (puisEnregistrer && restent > 0); e.textContent = puisEnregistrer && restent ? 'En attente…' : 'Enregistrer';
    $('[data-a=annuler]', b).disabled = enCoursEd;
    if (puisEnregistrer && !restent && !enCoursEd) { puisEnregistrer = false; if (rates) barre(); else enregistrerEd(); }
  }
  async function enregistrerEd() {
    if (!Ed || enCoursEd) return false;
    const ed = Ed, l = enChemin(ed.m);
    if (l.some((n) => n.etat === 'erreur')) { toast('Certains fichiers ne sont pas partis : réessaie ou retire-les'); return false; }
    const manque = ed.verifier?.(); if (manque) { toast(manque); return false; }
    if (l.length) { puisEnregistrer = true; barre(); return false; }
    enCoursEd = true; barre();
    let recharger = false;
    try {
      const ok = await ecrire(async () => {
        // Le même fichier a été changé ailleurs (Pages CMS, autre appareil) pendant que tu écrivais
        if (!ed.force && Object.entries(ed.bases).some(([c, x]) => S.arbre.get(c)?.sha !== x)) {
          if (!(await confirmer('Modifié ailleurs', 'Cette page a changé depuis que tu l’as ouverte, sur un autre appareil ou dans Pages CMS. Garder ta version remplace l’autre.', 'Garder ma version'))) return null;
          ed.force = true;
        }
        return ed.construire();
      }, ed.message());
      if (!ok) return false;
      oublierBrouillon(ed.cle); ed.modifie = false; recharger = true;
      toast('Enregistré, pas encore en ligne', 'Publier', () => relireAttente().then(fenetrePublier));
      return true;
    } catch (e) { toast(e.message); return false; } finally {
      enCoursEd = false;
      if (Ed === ed) {
        if (recharger) { const y = scrollY; Ed = null; S.orientations = orientations(); if (ed.apres) ed.apres(); scrollTo(0, y); } else barre();
      }
    }
  }
  addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (Ed?.modifie) enregistrerEd(); }
    if (e.key === 'Escape') { fermerModale(); document.querySelectorAll('.e-menu').forEach((x) => x.remove()); }
  });

  // Champs : chaque champ connaît son chemin dans le modèle (data-p="liste.0.titre")
  const lire = (o, p) => p.split('.').reduce((x, k) => x?.[k], o);
  const mettre = (o, p, v) => { const k = p.split('.'), f = k.pop(); const x = k.reduce((y, c) => (y[c] ??= {}), o); if (v === undefined) delete x[f]; else x[f] = v; };
  const zoneTexte = (p, v, lignes, outils = true) => `<div class="e-texte">${outils ? `<div class="outils"><button type="button" data-f="**" title="Gras (⌘B)"><b>G</b></button><button type="button" data-f="*" title="Italique (⌘I)"><i>I</i></button><button type="button" data-f="lien" title="Lien">Lien</button></div>` : ''}<textarea class="g-input" data-p="${p}" rows="${lignes}">${esc(v)}</textarea></div>`;
  function champ([nom, type, titre, aide, bouton, sous], pre) {
    const p = pre + nom, v = lire(Ed.m, p), petit = aide ? `<small>${esc(aide)}</small>` : '', tete = titre ? `<span>${esc(titre)}</span>` : '';
    if (type === 't') return `<label class="g-champ">${tete}<input class="g-input" data-p="${p}" value="${esc(v)}">${petit}</label>`;
    if (type === 'n') return `<label class="g-champ e-court">${tete}<input class="g-input" type="number" min="0" data-nombre data-p="${p}" value="${esc(v)}">${petit}</label>`;
    if (type === 'l') return `<label class="g-champ">${tete}${zoneTexte(p, v, 3, false)}${petit}</label>`;
    if (type === 'r') return `<div class="g-champ">${tete}${zoneTexte(p, v, 10)}${petit}</div>`;
    if (type === 'lignes') return `<label class="g-champ">${tete}<textarea class="g-input" data-lignes data-p="${p}" rows="4">${esc((v || []).join('\n'))}</textarea>${petit}</label>`;
    if (type === 'o') return inter(`data-p="${p}"`, v, esc(titre), esc(aide || ''));
    if (type === 'c') return `<div class="g-champ">${tete}${couleurs(p, pre)}${petit}</div>`;
    if (type === 'i' || type === 'v') return `<div class="g-champ">${tete}${casier(p, v, type === 'v')}${petit}</div>`;
    if (type === 'liste') return `<div class="g-champ">${tete}${petit}<div class="e-objets" data-objets="${p}">${(v || []).map((_, i) => `<div class="e-objet" data-i="${i}" tabindex="0"><span class="e-poignee" title="Glisser pour ranger">${ico('poignee')}</span><div class="champs">${sous.map((s) => champ(s, `${p}.${i}.`)).join('')}</div><button type="button" class="e-oter" data-a="oter" data-de="${p}" data-n="${i}" aria-label="Retirer">${ico('croix')}</button></div>`).join('')}</div>
      <div><button type="button" class="g-btn petit" data-a="ajouter" data-de="${p}">${ico('plus')} ${esc(bouton)}</button></div></div>`;
    return '';
  }
  const hexa = (v) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : '#FFFFFF');
  function couleurs(p, pre) {
    const v = lire(Ed.m, p) || '#FFFFFF', perso = lire(Ed.m, p + '_perso');
    return `<div class="e-couleurs" data-couleurs="${p}">${Object.entries(COULEURS).map(([c, n]) => `<button type="button" data-c="${c}" style="--c:${c}" title="${n}" aria-label="${n}" aria-pressed="${v.toUpperCase() === c}"></button>`).join('')}
      <label class="autre${v === 'autre' ? ' actif' : ''}" style="--c:${hexa(perso)}" title="Autre couleur"><input type="color" value="${hexa(perso)}" aria-label="Autre couleur"></label></div>`;
  }
  const couleurDe = (m) => (m.couleur_titre === 'autre' ? hexa(m.couleur_titre_perso) : m.couleur_titre || '#FFFFFF');
  // Un emplacement pour une image ou une vidéo
  function casier(p, ref, video) {
    const n = ref?.neuf && N.get(ref.neuf), nom = n ? n.nom : ref ? ref.split('/').pop() : '';
    const dedans = !ref ? `<span class="vide">${ico(video ? 'video' : 'couverture')}<b>${video ? 'Choisir une vidéo .mp4' : 'Choisir une image'}</b><small>ou glisse-la ici</small></span>`
      : video ? `<span class="vide plein">${ico('video')}<b>${esc(nom)}</b></span>` : `<img src="${esc(vue(ref))}" alt="">`;
    return `<div class="e-casier${ref ? ' plein' : ''}${n && n.etat !== 'pret' ? (n.etat === 'erreur' ? ' rate' : ' envoi') : ''}" data-depot="${p}"${n ? ` data-neuf="${n.id}"` : ''}><label>${dedans}<input type="file" accept="${video ? 'video/mp4,.mp4' : 'image/*'}" hidden data-casier="${p}"></label>
      ${ref ? `<div class="actes"><button type="button" class="g-btn petit" data-a="changer" data-p="${p}">Changer</button><button type="button" class="g-btn petit" data-a="vider" data-pv="${p}">Retirer</button></div>` : ''}</div>`;
  }

  function brancher() {
    app.oninput = (ev) => {
      const t = ev.target, p = t.dataset.p;
      if (t.type === 'color' && t.closest('[data-couleurs]')) { const c = t.closest('[data-couleurs]').dataset.couleurs; mettre(Ed.m, c, 'autre'); mettre(Ed.m, c + '_perso', t.value.toUpperCase()); t.parentElement.style.setProperty('--c', t.value); t.parentElement.classList.add('actif'); $$('button', t.closest('[data-couleurs]')).forEach((b) => b.setAttribute('aria-pressed', 'false')); Ed.surChamp?.(c); return touche(); }
      if (!p || t.type === 'file') return;
      mettre(Ed.m, p, t.type === 'checkbox' ? t.checked : t.dataset.nombre !== undefined ? Math.max(0, parseInt(t.value, 10) || 0) : t.dataset.lignes !== undefined ? t.value.split('\n').map((x) => x.trim()).filter(Boolean) : t.value);
      Ed.surChamp?.(p); touche();
    };
    app.onchange = (ev) => { const t = ev.target; if (t.type === 'file' && t.files.length) { const l = [...t.files]; t.value = ''; Ed.deposer(t.dataset.casier || 'photos', l); } };
    app.onclick = async (ev) => {
      const b = ev.target.closest('button, [data-a]'); if (!b || !Ed) return;
      const a = b.dataset.a;
      if (b.dataset.f) return mettreEnForme(b);
      if (b.dataset.c) { const p = b.parentElement.dataset.couleurs; mettre(Ed.m, p, b.dataset.c); $$('button', b.parentElement).forEach((x) => x.setAttribute('aria-pressed', x === b)); $('.autre', b.parentElement).classList.remove('actif'); Ed.surChamp?.(p); return touche(); }
      if (a === 'enregistrer') return enregistrerEd();
      if (a === 'annuler') {
        if (!(await confirmer('Annuler ?', 'Tout ce que tu as changé depuis le dernier enregistrement est perdu.', 'Annuler mes changements', true))) return;
        const ed = Ed; oublierBrouillon(ed.cle); Ed = null; if (ed.chemin) ed.apres(); else location.hash = ed.retour; return;
      }
      if (a === 'changer') return $(`[data-casier="${b.dataset.p}"]`).click();
      if (a === 'vider') { mettre(Ed.m, b.dataset.pv, ''); touche(); return redessiner(); }
      if (a === 'ajouter') { const l = lire(Ed.m, b.dataset.de) || []; l.push({}); mettre(Ed.m, b.dataset.de, l); touche(); redessiner(); $(`[data-objets="${b.dataset.de}"] .e-objet:last-child .g-input`)?.focus(); return; }
      if (a === 'oter') { const l = lire(Ed.m, b.dataset.de), i = Number(b.dataset.n), [x] = l.splice(i, 1), ed = Ed; touche(); redessiner(); toast('Retiré', 'Annuler', () => { if (Ed !== ed) return; l.splice(i, 0, x); touche(); redessiner(); }); return; }
      Ed.clic?.(a, b, ev);
    };
    app.onkeydown = (ev) => {
      if (ev.target.matches('.e-texte textarea') && (ev.metaKey || ev.ctrlKey) && 'bi'.includes(ev.key.toLowerCase())) { ev.preventDefault(); entourer(ev.target, ev.key.toLowerCase() === 'b' ? '**' : '*'); }
    };
    $$('[data-objets]').forEach((z) => rangeable(z, '.e-objet', (ordre) => { const l = lire(Ed.m, z.dataset.objets); mettre(Ed.m, z.dataset.objets, ordre.map((i) => l[i])); touche(); redessiner(); }));
    // Les zones de texte grandissent toutes seules
    $$('.e-texte textarea').forEach((t) => { const g = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 4 + 'px'; }; g(); t.addEventListener('input', g); });
  }
  const redessiner = () => { const y = scrollY; Ed.dessiner(); barre(); scrollTo(0, y); };
  function entourer(t, signe) {
    const { selectionStart: a, selectionEnd: b, value: v } = t, s = v.slice(a, b), k = signe.length;
    t.focus();
    if (v.slice(a - k, a) === signe && v.slice(b, b + k) === signe && (signe !== '*' || v[a - 2] !== '*')) { t.setRangeText(s, a - k, b + k, 'select'); } else { t.setRangeText(signe + s + signe, a, b, 'end'); t.setSelectionRange(a + k, a + k + s.length); }
    t.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function mettreEnForme(b) {
    const t = $('textarea', b.closest('.e-texte'));
    if (b.dataset.f !== 'lien') return entourer(t, b.dataset.f);
    const { selectionStart: x, selectionEnd: y, value } = t, s = value.slice(x, y);
    const m = modale(`<h3>Lien</h3><label class="g-champ"><span>Texte</span><input class="g-input" name="texte" required value="${esc(s)}"${s ? '' : ' autofocus'}></label><label class="g-champ"><span>Adresse</span><input class="g-input" name="url" required placeholder="https://…"${s ? ' autofocus' : ''}></label><div class="boutons"><button class="g-btn" type="button" data-fermer>Annuler</button><button class="g-btn plein" type="submit">Ajouter</button></div>`);
    $('form', m).onsubmit = (e) => { e.preventDefault(); const u = e.target.url.value.trim(); t.setRangeText(`[${e.target.texte.value}](${/^(https?:|mailto:|\/)/.test(u) ? u : 'https://' + u})`, x, y, 'end'); m.remove(); t.focus(); t.dispatchEvent(new Event('input', { bubbles: true })); };
  }

  // ─── Un projet ───
  // Lien de reel ou de post, avec ou sans le nom du compte. L'adresse est nettoyée : Instagram ajoute au lien copié un code qui identifie qui partage.
  const instaLien = (l) => { const x = /instagram\.com\/(?!share\/)(?:[\w.]+\/)?(reels?|p|tv)\/([\w-]{5,})/.exec(l || ''); return x && { reel: x[1] !== 'p', lien: `https://www.instagram.com/${x[1] === 'p' ? 'p' : 'reel'}/${x[2]}/` }; };
  const refusLien = (l) => /instagram\.com\/share\//.test(l) ? 'Ce lien de partage ne dit pas quel post c’est. Ouvre-le dans ton navigateur et copie l’adresse de la page' : /instagram\.com/.test(l) ? 'Colle le lien d’un reel ou d’un post précis, pas celui du profil' : 'Colle un lien YouTube, Vimeo ou Instagram';
  const videoLien = (l) => { const ig = instaLien(l); if (ig) return { type: 'Instagram', reel: ig.reel }; const y = /(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/.exec(l || ''), v = /vimeo\.com\/(?:.*\/)?(\d{6,})/.exec(l || ''); return y ? { type: 'YouTube', image: `https://i.ytimg.com/vi/${y[1]}/hqdefault.jpg` } : v ? { type: 'Vimeo' } : null; };
  function pageProjet(chemin) {
    const nouveau = !chemin, d = nouveau ? { title: '', date: '', rubriques: [], photos: [], videos: [], disposition: 'liste', couleur_titre: '#FFFFFF', published: true, body: '' } : lireMd(chemin);
    if (!nouveau) { d.photos = photosDe({ ...d, slug: nomDe(chemin) }); d.videos ||= []; }
    d.date = String(d.date || '').slice(0, 10); // jamais de date inventée : sans date, on la réclame
    d.rubriques = (d.rubriques || []).filter((r) => S.textes.has(r));
    const depart = structuredClone(d), autres = projets().filter((p) => p.chemin !== chemin);
    const suggestions = (id, k) => `<datalist id="${id}">${[...new Set(autres.map((p) => p[k]).filter(Boolean))].map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`;
    const slugDe = (m) => chemin ? nomDe(chemin) : (() => { const b = slug(m.title) || 'projet'; let s = b; for (let i = 2; S.textes.has(`_projets/${s}.md`) || S.textes.has(`_rubriques/${s}.md`); i++) s = `${b}-${i}`; return s; })();
    let fini = null;
    const ed = {
      cle: chemin || 'nouveau', chemin, bases: basesDe([chemin]), m: d, retour: 'projets',
      message: () => ed.m.title || 'Projet',
      verifier: () => (!ed.m.title.trim() ? ($('#titre')?.focus(), 'Donne un titre à ton projet') : !ed.m.couverture && !ed.m.photos.length ? (ed.m.videos.length ? 'Ajoute une photo, ou prends une image de ta vidéo : elle sert de couverture' : 'Ajoute au moins une photo : elle sert de couverture')
        : !estDate(ed.m.date) && ed.m.published !== false ? (reclamerDate(), 'Il manque la date du projet') : ''),
      construire() {
        const s = slugDe(ed.m), { m, medias } = ranger(ed.m, 'projets/' + s), cible = `_projets/${s}.md`;
        m.title = m.title.trim();
        m.couverture ||= m.photos[0];
        const films = m.videos.filter((v) => v.fichier || videoLien(v.lien)?.reel !== false); // un post Instagram /p/ compte comme de la photo
        m.categorie = films.length ? (m.photos.some((x) => x !== m.couverture) || films.length < m.videos.length ? 'mixte' : 'video') : 'photo';
        m.videos = m.videos.map((v) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '' && x != null))).filter((v) => v.lien || v.fichier);
        const ordre = ['title', 'date', 'rubriques', 'categorie', 'lieu', 'client', 'role', 'credits', 'couverture', 'photos', 'disposition', 'videos', 'video_banniere', 'masquer_titre', 'couleur_titre', 'couleur_titre_perso', 'published', 'cacher', 'epingle', 'publier_le'];
        const propre = {};
        // « photos » reste toujours écrit, même vide : sinon le site montrerait toutes les images du dossier
        for (const k of [...ordre, ...Object.keys(m)]) { const v = m[k]; if (k in propre || v === '' || v == null || v === false && k !== 'published' || Array.isArray(v) && !v.length && k !== 'photos') continue; propre[k] = v; }
        const garde = new Set(adresses(propre));
        fini = s;
        return { textes: { [cible]: ecrireMd(propre) }, medias, retires: [...adresses(depart)].filter((x) => !garde.has(x)) };
      },
      apres() { if (nouveau) { dernierHash = 'projets/' + fini; history.replaceState(null, '', '#projets/' + fini); } pageProjet(`_projets/${fini || nomDe(chemin)}.md`); },
      surChamp(p) { if (['title', 'couleur_titre', 'masquer_titre'].includes(p)) apercu(); if (p === 'title' && nouveau) $('#adresse').textContent = `/projets/${slugDe(ed.m)}/`; },
      surMedia(n) { if (n.video) { const v = ed.m.videos.find((x) => x.fichier?.neuf === n.id); if (v && n.etat === 'pret' && !v.vu) { v.format = n.o === 'v' ? 'verticale' : 'horizontale'; if (n.r) v.ratio = n.r; v.vu = undefined; videos(); } } apercu(); },
      deposer(ou, fichiers) {
        const estVideo = (f) => /^video\//.test(f.type) || /\.(mp4|mov|m4v)$/i.test(f.name);
        if (ou === 'couverture') { const f = fichiers.find((x) => !estVideo(x)); if (f) { ed.m.couverture = ajouterMedia(f); touche(); apercu(); } return; }
        if (ou === 'extraits') { for (const f of fichiers) ed.m.videos.push({ titre: '', fichier: ajouterMedia(f), boucle: true, format: 'horizontale', place: 'avant' }); touche(); videos(); return; }
        if (ou !== 'photos') { if (fichiers[0]) { mettre(ed.m, ou, ajouterMedia(fichiers[0])); touche(); redessiner(); } return; }
        const ph = parNom(fichiers.filter((x) => !estVideo(x))), vi = fichiers.filter(estVideo);
        for (const f of ph) ed.m.photos.push(ajouterMedia(f));
        for (const f of vi) ed.m.videos.push({ titre: '', fichier: ajouterMedia(f), format: 'horizontale', place: ed.m.photos.length ? 'apres' : 'avant' });
        touche(); photos(); if (vi.length) videos(); apercu();
      },
      clic(a, b, ev) {
        const i = Number(b.closest('[data-i]')?.dataset.i);
        if (a === 'choisir') return $('#fichiers').click();
        if (a === 'choisir-video') return $('#fichiers-video').click();
        if (a === 'disposition') { ed.m.disposition = b.dataset.v; touche(); photos(); }
        if (a === 'couv') { ed.m.couverture = ed.m.photos[i]; touche(); photos(); apercu(); toast('C’est la couverture'); }
        if (a === 'oter-photo') oter(i);
        if (a === 'reessayer') { const n = N.get(b.closest('[data-neuf]').dataset.neuf); if (n?.fichier) { lancer(n); photos(); barre(); } }
        if (a === 'voir-photo') visionneuse(i);
        if (a === 'rub') { const r = b.dataset.v, l = ed.m.rubriques; if (l.includes(r)) l.splice(l.indexOf(r), 1); else l.push(r); b.setAttribute('aria-pressed', l.includes(r)); touche(); }
        if (a === 'visi') { ed.m.published = b.dataset.v !== 'brouillon'; ed.m.cacher = b.dataset.v === 'lien'; touche(); $('#visi').innerHTML = visi(); }
        if (a === 'programmer') { ed.m.publier_le = new Date(Date.now() + 864e5).toISOString().slice(0, 10); touche(); $('#visi').innerHTML = visi(); }
        if (a === 'deprogrammer') { ed.m.publier_le = ''; touche(); $('#visi').innerHTML = visi(); }
        if (a === 'choisir-extrait') return $('#fichiers-extrait').click();
        if (a === 'lecture') { const v = ed.m.videos[i]; if (b.dataset.v === 'boucle') v.boucle = true; else delete v.boucle; touche(); videos(); }
        if (a === 'format' || a === 'place') { ed.m.videos[i][a] = b.dataset.v; touche(); videos(); }
        if (a === 'ajouter-lien') { const c = $('#lien'), l = c.value.trim(); const ig = instaLien(l); if (!videoLien(l)) return toast(refusLien(l)); ed.m.videos.push({ titre: '', lien: ig ? ig.lien : l, format: ig || /\/shorts\//.test(l) ? 'verticale' : 'horizontale', place: 'avant' }); touche(); videos(); }
        if (a === 'prendre') prendreImage(ed.m.videos[i]);
        if (a === 'supprimer') supprimerProjet(chemin);
        if (a === 'copier-lien') lienProjet(chemin, 'copier');
        if (a === 'voir-projet') lienProjet(chemin, 'voir');
      },
      dessiner,
    };
    const oter = (i) => { const [x] = ed.m.photos.splice(i, 1); touche(); photos(); apercu(); toast('Photo retirée', 'Annuler', () => { if (Ed !== ed) return; ed.m.photos.splice(i, 0, x); touche(); photos(); apercu(); }); };
    // ─── Prendre une image dans une vidéo ───
    // .mp4 : on lit l'image directement. Lien : les images données par la plateforme, ou une capture de l'onglet pendant la lecture
    // (le navigateur ne laisse pas lire la vidéo d'un autre site autrement). La capture n'existe que dans Chrome et Edge, sur ordinateur.
    function prendreImage(v) {
      if (!v) return;
      const l = videoLien(v.lien), lien = !v.fichier, insta = l?.type === 'Instagram', peutCapturer = 'CropTarget' in window && !!navigator.mediaDevices?.getDisplayMedia && matchMedia('(pointer: fine)').matches;
      const m = modale(`<h3>Prendre une image</h3><div class="e-lect" hidden></div>
        ${lien ? '<div class="e-proposees"></div>' : ''}<p class="e-dit" role="status">${lien ? 'Je cherche les images…' : 'Chargement de la vidéo…'}</p>
        <div class="boutons"><button class="g-btn" type="button" data-fermer>Fermer</button>
          ${lien ? '' : '<button class="g-btn" type="button" data-pas="-1" aria-label="Image d’avant">←</button><button class="g-btn" type="button" data-pas="1" aria-label="Image d’après">→</button>'}
          ${!lien || peutCapturer ? `<button class="g-btn plein" type="button" data-prise${lien ? '' : ' disabled'}>${lien ? 'Choisir un moment précis' : 'Prendre cette image'}</button>` : ''}</div>`, 'e-prise');
      const lect = $('.e-lect', m), prise = $('[data-prise]', m), dire = (t) => { $('.e-dit', m).textContent = t; };
      const finir = []; // à arrêter quand la fenêtre se ferme
      new MutationObserver((_, o) => { if (!m.isConnected) { o.disconnect(); finir.forEach((f) => f()); } }).observe(document.body, { childList: true });
      $('form', m).addEventListener('submit', (ev) => ev.preventDefault());
      let prises = 0, ratio = 0;
      const garder = (blob) => {
        if (Ed !== ed || !m.isConnected) return;
        const ref = ajouterMedia(new File([blob], `${slugDe(ed.m) || 'video'}-image.jpg`, { type: blob.type || 'image/jpeg' })), premiere = !ed.m.couverture && !ed.m.photos.length;
        ed.m.photos.push(ref); if (premiere) ed.m.couverture = ref;
        prises++; touche(); photos(); apercu();
        dire(premiere ? 'Ajoutée : c’est ta couverture. Tu peux en prendre d’autres.' : `${pluriel(prises, 'image ajoutée', 'images ajoutées')} à tes photos.`);
      };
      const enBlob = (c) => new Promise((ok, non) => c.toBlob((b) => (b ? ok(b) : non(new Error('Image illisible'))), 'image/jpeg', 0.95));
      const dessin = (src, x, y, w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); c.getContext('2d').drawImage(src, x, y, w, h, 0, 0, c.width, c.height); return c; };
      // Enlève les bandes noires, quand elles sont des deux côtés
      const sansBandes = (c) => {
        const { width: w, height: h } = c, d = c.getContext('2d').getImageData(0, 0, w, h).data;
        const noir = (x, y) => { const i = (y * w + x) * 4; return d[i] < 18 && d[i + 1] < 18 && d[i + 2] < 18; };
        const ligne = (y) => { for (let x = 0; x < w; x += 3) if (!noir(x, y)) return false; return true; }, colonne = (x) => { for (let y = 0; y < h; y += 3) if (!noir(x, y)) return false; return true; };
        const bande = (test, n) => { const max = Math.floor(n * 0.36); let a = 0, b = 0; while (a < max && test(a)) a++; while (b < max && test(n - 1 - b)) b++; const k = Math.min(a, b); return k >= max ? 0 : k > 2 ? k + 2 : 0; };
        const by = bande(ligne, h), bx = bande(colonne, w);
        return bx || by ? dessin(c, bx, by, w - 2 * bx, h - 2 * by) : c;
      };

      if (!lien) {
        const film = document.createElement('video'); film.controls = true; film.playsInline = true; film.muted = true; film.preload = 'auto';
        (async () => {
          const n = v.fichier.neuf && N.get(v.fichier.neuf);
          let b = n?.fichier;
          if (!b) { const r = await fetch(vue(v.fichier, true)); if (!r.ok) throw new Error(); b = await r.blob(); }
          const u = URL.createObjectURL(b); finir.push(() => { film.removeAttribute('src'); film.load(); URL.revokeObjectURL(u); });
          film.onloadeddata = () => { prise.disabled = false; dire('Mets la vidéo sur le bon moment. Les flèches avancent image par image.'); };
          film.onerror = () => dire('Ton navigateur ne sait pas lire cette vidéo.');
          film.src = u; lect.append(film); lect.hidden = false;
        })().catch(() => dire('La vidéo ne s’ouvre pas. Réessaie dans un instant.'));
        $$('[data-pas]', m).forEach((x) => x.addEventListener('click', () => { film.pause(); film.currentTime = Math.max(0, film.currentTime + Number(x.dataset.pas) / 25); }));
        prise.addEventListener('click', async () => { try { garder(await enBlob(dessin(film, 0, 0, film.videoWidth, film.videoHeight))); } catch { dire('Cette image n’a pas pu être prise.'); } });
        return;
      }

      // Les images données par la plateforme
      const aide = peutCapturer ? '« Choisir un moment précis » lance la vidéo et te laisse prendre l’image que tu veux.' : 'Pour choisir un moment précis, ouvre ton dashboard dans Chrome, sur ordinateur.';
      (async () => {
        const trouvees = await Promise.all([0, 1, 2, 3].slice(0, l.type === 'YouTube' ? 4 : 1).map(async (n) => {
          const r = await fetch(`/g/site/api/image-video?n=${n}&lien=${encodeURIComponent(v.lien)}`).catch(() => null);
          if (!r?.ok) return null;
          const im = await createImageBitmap(await r.blob()).catch(() => null);
          return im && im.width > 120 ? sansBandes(dessin(im, 0, 0, im.width, im.height)) : null;
        }));
        if (!m.isConnected) return;
        const ok = trouvees.filter(Boolean);
        if (insta && ok[0]) ratio = ok[0].width / ok[0].height;
        for (const c of ok) {
          const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', `Ajouter cette image, ${c.width} sur ${c.height} pixels`);
          const t = document.createElement('small'); t.textContent = `${c.width} × ${c.height}`;
          b.append(c, t); b.addEventListener('click', async () => { if (b.disabled) return; b.disabled = true; garder(await enBlob(c)); });
          $('.e-proposees', m).append(b);
        }
        if (lect.hidden) dire(`${ok.length ? `Clique sur une image ${insta ? 'd’' : 'de '}${l.type} pour l’ajouter.` : `${l.type} ne donne pas d’image pour cette vidéo.`} ${aide}`);
      })();
      if (!prise) return;

      // Un moment précis : la vidéo joue ici, et l'onglet est capturé
      let film = null, cadre = null;
      const ouvrir = () => {
        const yt = /(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/.exec(v.lien), vm = /vimeo\.com\/(?:[a-z][^?]*\/)?(\d{6,})(?:\/(\w+))?/.exec(v.lien);
        cadre = document.createElement('iframe'); cadre.title = 'Vidéo'; cadre.allow = 'autoplay; fullscreen'; cadre.referrerPolicy = 'strict-origin-when-cross-origin';
        cadre.src = insta ? instaLien(v.lien).lien.replace('/reel/', '/p/') + 'embed/' : yt ? `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0` : `https://player.vimeo.com/video/${vm[1]}?dnt=1${vm[2] ? '&h=' + vm[2] : ''}`;
        lect.className = 'e-lect lien ' + (insta ? 'insta' : v.format === 'verticale' ? 'verticale' : ''); lect.append(cadre); lect.hidden = false; $('.e-proposees', m).hidden = true;
      };
      prise.addEventListener('click', async () => {
        try {
          if (!film) {
            const flux = await navigator.mediaDevices.getDisplayMedia({ video: { width: { ideal: 3840 }, height: { ideal: 2160 }, frameRate: 30, cursor: 'never' }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include' });
            const arreter = () => flux.getTracks().forEach((t) => t.stop());
            if (!m.isConnected) return arreter();
            if (flux.getVideoTracks()[0].getSettings().displaySurface !== 'browser') { arreter(); return dire('Choisis « Cet onglet » dans la fenêtre de Chrome, puis réessaie.'); }
            finir.push(arreter);
            film = document.createElement('video'); film.muted = true; film.srcObject = flux; await film.play();
            flux.getVideoTracks()[0].onended = () => { film = null; prise.textContent = 'Reprendre la capture'; };
            if (!cadre) ouvrir();
            prise.textContent = 'Prendre cette image';
            return dire('Lance la vidéo et clique sur « Prendre cette image » au bon moment, pendant qu’elle joue : en pause, le lecteur affiche ses boutons.');
          }
          const r = cadre.getBoundingClientRect(), e = film.videoWidth / innerWidth;
          if (Math.abs(film.videoHeight / innerHeight / e - 1) > 0.03) { film.srcObject.getTracks().forEach((t) => t.stop()); film = null; prise.textContent = 'Choisir un moment précis'; return dire('Ce n’est pas le bon onglet. Réessaie et choisis « Cet onglet ».'); }
          let x = r.left, y = r.top, w = r.width, h = r.height;
          if (insta) { y += 54; h = w * 1.25; const k = ratio || 9 / 16, larg = Math.min(w, h * k), haut = Math.min(h, w / k); x += (w - larg) / 2; y += (h - haut) / 2; w = larg; h = haut; }
          if (x < 0 || y < 0 || x + w > innerWidth + 1 || y + h > innerHeight + 1) { cadre.scrollIntoView({ block: 'center' }); return dire('La vidéo dépassait de l’écran. Reclique pour prendre l’image.'); }
          const c = dessin(film, x * e, y * e, w * e, h * e);
          garder(await enBlob(insta ? c : sansBandes(c)));
        } catch (err) { dire(err?.name === 'NotAllowedError' ? 'Chrome a besoin de ton accord pour prendre l’image : clique à nouveau et choisis « Cet onglet ».' : 'L’image n’a pas pu être prise. Réessaie.'); }
      });
    }
    function apercu() {
      const z = $('#apercu'); if (!z || Ed !== ed) return;
      const c = ed.m.couverture || ed.m.photos[0], src = vue(c), n = c?.neuf && N.get(c.neuf);
      const titre = ed.m.masquer_titre ? '' : `<b style="color:${esc(couleurDe(ed.m))}">${esc(ed.m.title || 'Titre')}</b>`;
      const cadreVue = (k) => `<div class="${k}">${src ? `<img src="${esc(src)}" alt="">` : ''}${titre}</div>`;
      z.innerHTML = `<div class="e-couv${n && n.etat !== 'pret' ? ' envoi' : ''}" data-depot="couverture"${n ? ` data-neuf="${n.id}"` : ''}>${cadreVue('ordi')}${cadreVue('tel')}</div>`;
    }
    function photos() {
      const z = $('#photos'); if (!z) return;
      const l = ed.m.photos, cc = ed.m.couverture ? cle(ed.m.couverture) : l[0] && cle(l[0]);
      $('#nb').textContent = l.length || '';
      $('#disposition').innerHTML = l.length > 1 ? segments('disposition', ed.m.disposition || 'liste', { liste: 'Grandes, l’une sous l’autre', grille: 'Grille' }) : '';
      z.className = 'e-photos' + (l.length ? '' : ' vide');
      z.innerHTML = l.length ? l.map((ref, i) => {
        const n = ref.neuf && N.get(ref.neuf), couv = cle(ref) === cc;
        return `<figure data-i="${i}" tabindex="0" data-a="voir-photo"${n ? ` data-neuf="${n.id}"` : ''} class="${couv ? 'couv ' : ''}${n && n.etat !== 'pret' ? (n.etat === 'erreur' ? 'rate' : 'envoi') : ''}" style="--r:${n?.r || (verticale(ref) ? 0.667 : 1.5)};--part:${n ? n.part : 1}"><img src="${esc(vue(ref))}" alt="Photo ${i + 1}" draggable="false">
          <span class="num">${couv ? 'Couverture' : i + 1}</span><span class="outils">${n?.etat === 'erreur' ? '<button type="button" data-a="reessayer">Réessayer</button>' : couv ? '' : `<button type="button" data-a="couv" title="Mettre en couverture" aria-label="Mettre en couverture">${ico('couverture')}</button>`}<button type="button" data-a="oter-photo" title="Retirer" aria-label="Retirer la photo ${i + 1}">${ico('croix')}</button></span></figure>`;
      }).join('') + `<button type="button" class="ajout" data-a="choisir">${ico('plus')}<span>Ajouter</span></button>`
        : `<button type="button" class="e-grand-depot" data-a="choisir">${ico('couverture')}<b>Glisse tes photos ici</b><small>ou clique pour les choisir. Pas besoin de les réduire avant : je m’en occupe.</small></button>`;
      $$('img', z).forEach((im) => { const f = () => { if (im.naturalWidth) im.closest('figure').style.setProperty('--r', im.naturalWidth / im.naturalHeight); }; if (im.complete) f(); else im.onload = f; });
    }
    function videos() {
      const z = $('#videos'); if (!z) return;
      z.innerHTML = ed.m.videos.map((v, i) => {
        const l = videoLien(v.lien), f = v.fichier, n = f?.neuf && N.get(f.neuf), im = v.image ? vue(v.image) : l?.image;
        return `<div class="e-video${n && n.etat !== 'pret' ? (n.etat === 'erreur' ? ' rate' : ' envoi') : ''}" data-i="${i}" tabindex="0"${n ? ` data-neuf="${n.id}" style="--part:${n.part}"` : ''}><span class="e-poignee">${ico('poignee')}</span><span class="vignette">${im ? `<img src="${esc(im)}" alt="" draggable="false">` : ico('video')}</span>
          <div class="champs"><input class="g-input" data-p="videos.${i}.titre" value="${esc(v.titre)}" placeholder="Titre sous la vidéo (facultatif)" aria-label="Titre de la vidéo">
            ${f ? `<small>${esc(n ? n.nom : f.split('/').pop())}${n?.etat === 'erreur' ? ` : ${esc(n.erreur)}` : ''}</small>` : `<input class="g-input" data-p="videos.${i}.lien" value="${esc(v.lien)}" aria-label="Lien">`}
            ${f ? `<div class="e-rang">${segments('lecture', v.boucle ? 'boucle' : 'clic', { clic: 'Au clic, avec le son', boucle: 'En boucle, sans le son' })}</div>` : ''}
            <div class="e-rang">${(!f && l?.type === 'Instagram') || (f && v.boucle && v.ratio) ? '' : segments('format', v.format || 'horizontale', { horizontale: 'Horizontale', verticale: 'Verticale' })}${ed.m.photos.length ? segments('place', v.place || 'avant', { avant: 'Avant les photos', apres: 'Après' }) : ''}</div>
            ${f && v.boucle ? '' : `<details${v.image ? ' open' : ''}><summary>Image avant la lecture</summary>${casier(`videos.${i}.image`, v.image, false)}</details>`}
            ${(f && n?.etat !== 'erreur') || l ? `<div><button type="button" class="g-btn petit" data-a="prendre">${ico('couverture')}Prendre une image</button></div>` : ''}</div>
          <button type="button" class="e-oter" data-a="oter" data-de="videos" data-n="${i}" aria-label="Retirer la vidéo">${ico('croix')}</button></div>`;
      }).join('');
      $('#lien').value = '';
    }
    const visi = () => { const v = visibilite(ed.m), prog = estDate(ed.m.publier_le) && ed.m.publier_le.slice(0, 10) > aujourdhui(); return `${segments('visi', v, { ligne: 'Visible', lien: 'Par lien', brouillon: 'Brouillon' })}
      <small>${{ ligne: 'Dans la liste des travaux.', lien: 'Caché de la liste, mais ouvert à qui a le lien.', brouillon: 'Invisible partout, même avec le lien.' }[v]}</small>
      ${v === 'brouillon' ? '' : prog ? `<label class="g-champ"><span>Apparaît à partir du</span><input class="g-input" type="date" data-p="publier_le" min="${aujourdhui()}" value="${esc(ed.m.publier_le.slice(0, 10))}"><small>À la première publication à partir de ce jour. <button type="button" class="a-lien-texte" data-a="deprogrammer">Enlever la date</button></small></label>` : '<div><button type="button" class="a-lien-texte e-gauche" data-a="programmer">Choisir une date d’apparition</button></div>'}`; };
    function visionneuse(i) {
      const v = document.createElement('div'); v.className = 'e-vision'; v.tabIndex = -1;
      const montrer = () => { const l = ed.m.photos; if (!l.length) return fermer(); i = (i + l.length) % l.length; v.innerHTML = `<header><span>${i + 1} / ${l.length}</span><span class="g-actions"><button type="button" class="g-btn petit" data-v="couv">Couverture</button><button type="button" class="g-btn petit" data-v="tete">Mettre en premier</button><button type="button" class="g-btn petit" data-v="oter">Retirer</button><button type="button" class="rond" data-v="fermer" aria-label="Fermer">${ico('croix')}</button></span></header><img src="${esc(vue(l[i], true))}" alt=""><button type="button" class="rond prec" data-v="prec" aria-label="Précédente">${ico('retour')}</button><button type="button" class="rond suiv" data-v="suiv" aria-label="Suivante">${ico('avance')}</button>`; };
      const fermer = () => { v.remove(); removeEventListener('keydown', touches, true); document.documentElement.style.overflow = ''; };
      const agir = (a) => { const l = ed.m.photos;
        if (a === 'fermer') return fermer(); if (a === 'prec') i--; if (a === 'suiv') i++;
        if (a === 'couv') { ed.m.couverture = l[i]; touche(); photos(); apercu(); toast('C’est la couverture'); }
        if (a === 'tete') { l.unshift(...l.splice(i, 1)); i = 0; touche(); photos(); toast('En premier'); }
        if (a === 'oter') oter(i); montrer(); };
      const touches = (e) => { const a = { Escape: 'fermer', ArrowLeft: 'prec', ArrowRight: 'suiv' }[e.key]; if (a) { e.preventDefault(); e.stopPropagation(); agir(a); } };
      v.onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) agir(b.dataset.v); else if (e.target === v) fermer(); };
      let x0 = null; v.ontouchstart = (e) => { x0 = e.touches[0].clientX; }; v.ontouchend = (e) => { const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) agir(dx > 0 ? 'prec' : 'suiv'); };
      addEventListener('keydown', touches, true); document.documentElement.style.overflow = 'hidden'; document.body.append(v); montrer(); v.focus();
    }
    function dessiner() {
      const m = ed.m;
      cadre('projets', `<div class="e-fil"><a href="#projets">${ico('retour')} Projets</a>${nouveau ? '' : `<span class="g-actions">${visibilite(lireMd(chemin)) === 'brouillon' ? '' : `<button type="button" class="g-btn petit" data-a="copier-lien">${ico('lien')}<span>Copier le lien</span></button><button type="button" class="g-btn petit" data-a="voir-projet">${ico('dehors')}<span>Voir le projet</span></button>`}<button type="button" class="g-btn petit danger" data-a="supprimer">Supprimer</button></span>`}</div>
        <div class="e-titre"><textarea id="titre" data-p="title" rows="1" placeholder="Titre du projet" aria-label="Titre du projet"${nouveau ? ' autofocus' : ''}>${esc(m.title)}</textarea><small id="adresse">/projets/${esc(slugDe(m))}/</small></div>
        <div class="e-colonnes"><div class="e-principal">
          <section class="a-carte" data-depot="photos"><h2><span>Photos <span class="n" id="nb"></span></span><span id="disposition"></span></h2><div id="photos"></div><input type="file" id="fichiers" accept="image/*" multiple hidden></section>
          <section class="a-carte"><h2>Texte</h2>${zoneTexte('body', m.body, 5)}</section>
          <section class="a-carte"><h2>Crédits</h2><textarea class="g-input" id="credits" data-p="credits" rows="4" aria-label="Crédits" placeholder="Réalisation : Prénom Nom&#10;Maquillage : Prénom Nom">${esc(m.credits)}</textarea>
            <small class="e-aide">Une ligne par crédit, autant que tu veux. Plusieurs noms pour un rôle : un par ligne, juste en dessous. Une ligne vide sépare les groupes. Vide : rien ne s’affiche.</small></section>
          <section class="a-carte"><h2>Vidéos et Instagram</h2><div class="e-videos" id="videos"></div>
            <div class="e-ajout-video"><input class="g-input" id="lien" placeholder="Lien YouTube, Vimeo ou Instagram" aria-label="Lien d’une vidéo ou d’un post Instagram"><button type="button" class="g-btn" data-a="ajouter-lien">Ajouter</button></div>
            <button type="button" class="g-btn e-choisir-mp4" data-a="choisir-video">Importer une vidéo .mp4</button><input type="file" id="fichiers-video" accept="video/mp4,.mp4" multiple hidden>
            <button type="button" class="g-btn e-choisir-mp4" data-a="choisir-extrait">Ajouter un extrait en boucle</button><input type="file" id="fichiers-extrait" data-casier="extraits" accept="video/mp4,.mp4" multiple hidden>
            <small class="e-aide">Extrait en boucle : 5 à 20 secondes en .mp4, lu tout seul et sans le son. Plusieurs extraits se mettent côte à côte.</small>
            <small class="e-aide">.mp4 : 25 Mo au maximum, tu peux aussi le glisser dans la page. Instagram : le lien d’un reel ou d’un post public.</small></section></div>
          <div class="e-cote">
          <section class="a-carte"><h2>Couverture <label class="g-btn petit">Autre image<input type="file" accept="image/*" hidden data-casier="couverture"></label></h2><div id="apercu"></div>
            ${couleurs('couleur_titre', '')}${inter('data-p="masquer_titre"', m.masquer_titre, 'Cacher le titre', 'Quand il est déjà dans l’image.')}
            <details${m.video_banniere ? ' open' : ''}><summary>Extrait vidéo en boucle</summary><p class="e-aide">5 à 15 secondes muettes, à la place de la photo.</p>${casier('video_banniere', m.video_banniere, true)}</details></section>
          <section class="a-carte"><h2>Visibilité</h2><div id="visi" class="e-pile">${visi()}</div>${inter('data-p="epingle"', m.epingle, 'Épingler en tête de liste')}</section>
          <section class="a-carte"><h2>Infos</h2>
            <div class="g-champ"><span>Catégories</span><div class="e-chips">${rubriques().map((r) => `<button type="button" data-a="rub" data-v="${esc(r.chemin)}" aria-pressed="${m.rubriques.includes(r.chemin)}">${esc(r.title)}</button>`).join('')}</div></div>
            <label class="g-champ e-date"><span>Date</span><input class="g-input" type="date" data-p="date" required value="${esc(m.date)}"><small>À remplir : elle donne l’année affichée et la place dans la liste.</small></label>
            <label class="g-champ"><span>Client</span><input class="g-input" data-p="client" list="clients" autocomplete="off" value="${esc(m.client)}"><small>Le même nom sur plusieurs projets les relie en bas de page.</small></label>
            <label class="g-champ"><span>Lieu</span><input class="g-input" data-p="lieu" list="lieux" autocomplete="off" value="${esc(m.lieu)}"></label>
            <label class="g-champ"><span>Mon rôle</span><input class="g-input" data-p="role" list="roles" autocomplete="off" value="${esc(m.role)}"></label>
            ${suggestions('clients', 'client')}${suggestions('lieux', 'lieu')}${suggestions('roles', 'role')}</section></div></div>`);
      brancher(); photos(); videos(); apercu();
      const t = $('#titre'), g = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }; g(); t.addEventListener('input', g);
      const cr = $('#credits'), h = () => { cr.style.height = 'auto'; cr.style.height = Math.min(cr.scrollHeight + 4, innerHeight * 0.7) + 'px'; }; h(); cr.addEventListener('input', h); // grandit avec le générique
      t.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); t.blur(); } };
      if (nouveau && !m.title) t.focus();
      $('#lien').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('[data-a=ajouter-lien]').click(); } };
      $('#photos').onkeydown = (e) => { if (e.target.tagName !== 'FIGURE') return; const i = Number(e.target.dataset.i); if (e.key === 'Enter') visionneuse(i); if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); oter(i); } };
      rangeable($('#photos'), 'figure', (o) => { const premiere = !ed.m.couverture; const l = ed.m.photos; if (premiere) ed.m.couverture = l[0]; ed.m.photos = o.map((i) => l[i]); touche(); photos(); apercu(); });
      rangeable($('#videos'), '.e-video', (o) => { const l = ed.m.videos; ed.m.videos = o.map((i) => l[i]); touche(); videos(); });
      accepterFichiers('Lâche tes photos ici', (f) => ed.deposer('photos', f));
    }
    ouvrir(ed);
    if (nouveau && depotInitial) { const f = depotInitial; depotInitial = null; ed.deposer('photos', f); }
  }

  // ─── Catégories ───
  function pageCategories() {
    accepterFichiers('', null);
    const l = rubriques(), tous = projets();
    cadre('categories', `<div class="e-tete"><h1>Catégories</h1><a class="g-btn plein" href="#categories/nouvelle">${ico('plus')} Nouvelle catégorie</a></div>
      <p class="e-aide">C’est l’ordre des filtres sur ton site. Glisse une catégorie pour la déplacer.</p>
      <section class="a-carte e-serre"><div class="o-lignes" id="liste">${l.map((r) => { const n = tous.filter((p) => (p.rubriques || []).includes(r.chemin)).length; return `<a class="e-ligne" data-i="${esc(r.chemin)}" href="#categories/${esc(r.slug)}" draggable="false"><span class="e-poignee">${ico('poignee')}</span><span><b>${esc(r.title)}</b><small>${n ? pluriel(n, 'projet') : 'Aucun projet'}${r.cacher ? ' · Cachée des filtres' : ''}</small></span>${ico('avance')}</a>`; }).join('')}</div></section>`);
    app.onclick = null;
    rangeable($('#liste'), '.e-ligne', (ordre) => differer('categories', () => ({ '_data/ordre_categories.yml': ecrireYml('_data/ordre_categories.yml', { ...lireYml('_data/ordre_categories.yml'), categories: ordre }) }), 'Ordre des catégories', 'Ordre enregistré'));
  }
  function pageRubrique(chemin) {
    accepterFichiers('', null);
    const d = chemin ? lireMd(chemin) : { title: '', accroche: '', body: '' };
    let cible = chemin;
    const libre = (t) => { const b = slug(t) || 'categorie'; let s = b; const pris = new Set(['g', 'boutique', 'services', 'contact', 'a-propos', 'projets', 'assets', ...rubriques().map((r) => r.slug)]); for (let i = 2; pris.has(s); i++) s = `${b}-${i}`; return s; };
    const ed = {
      cle: chemin || 'nouvelle-categorie', chemin, bases: basesDe([chemin]), m: d, retour: 'categories',
      message: () => 'Catégorie ' + ed.m.title, verifier: () => (ed.m.title.trim() ? '' : 'Donne un nom à la catégorie'),
      construire() {
        cible = chemin || `_rubriques/${libre(ed.m.title)}.md`;
        const textes = { [cible]: ecrireMd({ ...ed.m, title: ed.m.title.trim() }) };
        if (!chemin) { const o = lireYml('_data/ordre_categories.yml'); textes['_data/ordre_categories.yml'] = ecrireYml('_data/ordre_categories.yml', { ...o, categories: [...(o.categories || []), cible] }); }
        return { textes };
      },
      apres() { if (!chemin) { dernierHash = 'categories/' + nomDe(cible); history.replaceState(null, '', '#' + dernierHash); } pageRubrique(cible); },
      surChamp: (p) => { if (p === 'title' && !chemin) $('#adresse').textContent = `/${libre(ed.m.title)}/`; },
      async clic(a) {
        if (a !== 'supprimer') return;
        const n = projets().filter((p) => (p.rubriques || []).includes(chemin)).length;
        if (!(await confirmer('Supprimer ?', `La page « ${esc(d.title)} » disparaît à la prochaine publication.${n ? ` ${pluriel(n, 'projet reste', 'projets restent')} sur le site, sans cette catégorie.` : ''}`, 'Supprimer', true))) return;
        try {
          await ecrire(() => {
            const textes = { [chemin]: null }, o = lireYml('_data/ordre_categories.yml');
            textes['_data/ordre_categories.yml'] = ecrireYml('_data/ordre_categories.yml', { ...o, categories: (o.categories || []).filter((x) => x !== chemin) });
            for (const c of [...S.textes.keys()].filter((x) => x.startsWith('_projets/'))) { const p = lireMd(c); if ((p.rubriques || []).includes(chemin)) textes[c] = ecrireMd({ ...p, rubriques: p.rubriques.filter((x) => x !== chemin) }); }
            return { textes };
          }, 'Supprimer la catégorie ' + d.title);
          oublierBrouillon(ed.cle); Ed = null; toast('Catégorie supprimée'); location.hash = 'categories';
        } catch (e) { toast(e.message); }
      },
      dessiner() {
        cadre('categories', `<div class="e-fil"><a href="#categories">${ico('retour')} Catégories</a>${chemin ? `<span class="g-actions"><a class="g-btn petit" href="${esc(S.etat.site)}/${esc(nomDe(chemin))}/" target="_blank" rel="noopener">Voir la page</a><button type="button" class="g-btn petit danger" data-a="supprimer">Supprimer</button></span>` : ''}</div>
          <div class="e-etroit"><section class="a-carte">${champ(['title', 't', 'Nom'], '')}<small class="e-aide">Adresse : <span id="adresse">/${esc(chemin ? nomDe(chemin) : libre(ed.m.title))}/</span></small>${champ(['accroche', 't', 'Phrase d’accroche'], '')}
          <div class="g-champ"><span>Texte de présentation</span>${zoneTexte('body', ed.m.body, 5)}</div>${champ(['cacher', 'o', 'Cacher des filtres', 'La page reste ouverte à qui a le lien, pour l’envoyer à un client précis.'], '')}</section></div>`);
        brancher();
      },
    };
    ouvrir(ed);
  }

  // ─── Pages ───
  // « Ton histoire » est gardé en HTML dans le fichier : on l'écrit ici comme les autres textes
  const simple = (h) => !/<(?!\/?(p|em|i|strong|b|br|a)\b)/i.test(h || '');
  const htmlEnTexte = (h) => String(h || '').replace(/\s*\n\s*/g, ' ').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*/gi, '\n\n').replace(/<p[^>]*>/gi, '').replace(/<\/?(em|i)>/gi, '*').replace(/<\/?(strong|b)>/gi, '**').replace(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gi, '[$2]($1)').replace(/&nbsp;/g, '\u00a0').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
  const texteEnHtml = (t) => t.trim().split(/\n{2,}/).filter(Boolean).map((p) => '<p>' + p.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, a, u) => `<a href="${u.replace(/"/g, '%22')}">${a}</a>`).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/\n/g, '<br>') + '</p>\n').join('');
  function pageSimple(nom) {
    const P = PAGES[nom], plusieurs = !!P.fichiers, fichiers = P.fichiers || { [nom]: P.fichier };
    const d = plusieurs ? Object.fromEntries(Object.entries(fichiers).map(([k, f]) => [k, lireYml(f)])) : lireYml(P.fichier), depart = structuredClone(d);
    const riche = plusieurs && d.apropos && simple(d.apropos.texte);
    if (riche) d.apropos.texte = htmlEnTexte(d.apropos.texte);
    // Un champ que le site n'utilise plus (absent du fichier) n'est pas montré
    const blocs = P.blocs.map(([t, c]) => [t, c.filter(([k]) => k !== 'apropos.bouton' || lire(d, k) !== undefined)]);
    const ed = {
      cle: nom, chemin: Object.values(fichiers)[0], bases: basesDe(Object.values(fichiers)), m: d, message: () => ONGLETS[nom],
      construire() {
        const { m, medias } = ranger(ed.m, P.dossier);
        if (riche) m.apropos.texte = texteEnHtml(m.apropos.texte || '');
        // Une ligne ajoutée puis laissée vide ne va pas sur le site
        for (const [k, type] of blocs.flatMap((b) => b[1])) { const l = type === 'liste' && lire(m, k); if (l) mettre(m, k, l.map((x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== '' && v != null))).filter((x) => Object.keys(x).length)); }
        const garde = new Set(adresses(m)), textes = {};
        for (const [k, f] of Object.entries(fichiers)) textes[f] = ecrireYml(f, plusieurs ? m[k] : m);
        return { textes, medias, retires: adresses(depart).filter((x) => !garde.has(x)) };
      },
      apres: () => pageSimple(nom),
      deposer(ou, f) { if (ou === 'photos') return; mettre(ed.m, ou, ajouterMedia(f[0])); touche(); redessiner(); },
      dessiner() {
        cadre(nom, `<div class="e-etroit">${blocs.map(([t, champs]) => `<section class="a-carte"><h2>${t}</h2>${champs.map((c) => champ(c, '')).join('')}</section>`).join('')}</div>`);
        brancher();
      },
    };
    accepterFichiers('Lâche l’image sur son emplacement', () => {});
    ouvrir(ed);
  }

  // ─── Réglages ───
  function pageReglages() {
    accepterFichiers('', null);
    const p = lireYml('_data/publication.yml'), e = S.etat;
    const poids = [...S.arbre].filter(([c]) => /^assets\/(medias|leger)\//.test(c)).reduce((s, [, x]) => s + (x.taille || 0), 0);
    cadre('reglages', `<div class="e-etroit"><section class="a-carte"><h2>Mise en ligne</h2>
        ${inter('data-r="en_construction"', p.en_construction, 'Site en construction', `Le public voit la page « Nouveau site en préparation ». Sur ${esc(e.site.replace('https://', ''))}, le site complet reste visible.`)}
        ${inter('data-r="mode_sombre"', p.mode_sombre, 'Version sombre automatique', 'Le site passe en noir quand l’appareil du visiteur est en mode sombre.')}</section>
      <section class="a-carte"><h2>Place</h2><div class="a-jauge" id="place"><div class="ligne"><b>Photos et vidéos du site</b><span>${(poids / 1e6).toFixed(0)} Mo</span></div></div>
        <small class="e-aide">Tout est sur GitHub, rien ne compte dans le stockage de tes galeries.</small></section>
      <section class="a-carte"><h2>Connexion</h2><p>Relié à GitHub avec le compte <b>${esc(e.compte)}</b>.</p>
        ${e.github_ok ? inter('data-r="mdp"', e.mdp_aussi, 'Garder aussi le mot de passe', 'Désactivé, on n’entre que par GitHub. C’est plus sûr.') : '<p class="a-avertissement">Tu es entré avec le mot de passe. <a href="/g/github/entrer?retour=/g/site">Connecte-toi avec GitHub</a> pour ne plus en avoir besoin.</p>'}
        <div><button type="button" class="a-lien-texte e-gauche" data-a="relier">Relier GitHub à nouveau</button> <button type="button" class="a-lien-texte" data-a="partout">Déconnecter tous mes appareils</button> <button type="button" class="a-lien-texte" data-a="deconnexion">Se déconnecter</button></div></section></div>`);
    api('depot').then(({ ko }) => {
      const go = ko / 1e6, z = $('#place'); if (!z || !ko) return;
      z.innerHTML = `<div class="ligne"><b>Dépôt GitHub</b><span>${go < 1 ? Math.round(ko / 1000) + ' Mo' : go.toFixed(1) + ' Go'} sur 10 Go conseillés</span></div><div class="barre"><i style="width:${Math.min(100, go * 10)}%"></i></div><small>Dont ${(poids / 1e6).toFixed(0)} Mo affichés sur le site. Le reste, ce sont les anciennes versions. Il reste de la place pour environ ${Math.max(0, Math.floor((10e6 - ko) / 1500 / 100) * 100)} photos.</small>`;
    }).catch(() => {});
    app.onchange = async (ev) => {
      const k = ev.target.dataset.r, v = ev.target.checked; if (!k) return;
      try {
        if (k === 'mdp') { await api('reglages', { methode: 'PUT', corps: { mdp_aussi: v } }); S.etat.mdp_aussi = v; return toast('Enregistré'); }
        if (k === 'en_construction' && !v && !(await confirmer('Ouvrir le site ?', 'À la prochaine publication, la page « en préparation » disparaît et le public voit ton site.', 'Ouvrir le site'))) { ev.target.checked = true; return; }
        await ecrire(() => ({ textes: { '_data/publication.yml': ecrireYml('_data/publication.yml', { ...lireYml('_data/publication.yml'), [k]: v }) } }), 'Réglages');
        toast('Enregistré, à publier');
      } catch (er) { ev.target.checked = !v; toast(er.message); }
    };
    app.onclick = async (ev) => {
      const a = ev.target.closest('[data-a]')?.dataset.a;
      if (a === 'deconnexion') { await fetch('/g/api/admin/deconnexion', { method: 'POST' }); location.href = '/g/connexion?retour=/g/site'; }
      if (a === 'partout' && await confirmer('Déconnecter tous tes appareils ?', 'Utile si tu as perdu un téléphone ou un ordinateur. Il faudra te reconnecter partout, ici aussi.', 'Déconnecter')) { await fetch('/g/api/admin/deconnexion/partout', { method: 'POST' }); location.href = '/g/connexion?retour=/g/site'; }
      if (a === 'relier' && await confirmer('Relier à nouveau ?', 'À faire seulement si la connexion à GitHub ne marche plus. Une nouvelle app sera créée.', 'Continuer')) location.href = '/g/github/creer';
    };
  }

  route();
})();
