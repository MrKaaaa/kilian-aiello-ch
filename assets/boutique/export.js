/* Onglet « Export » du dashboard de la boutique : choisir quoi, filtrer, ranger les colonnes, puis télécharger un CSV.
   Tout le calcul se fait dans le navigateur ; le serveur ne donne que les commandes payées (/g/boutique/api/export). */
(() => {
  'use strict';
  const QUOI = {
    commandes: ['Commandes', 'Une ligne par commande'], articles: ['Articles vendus', 'Une ligne par article de chaque commande'], clients: ['Clients', 'Une ligne par personne'],
    produits: ['Produits et stock', 'Une ligne par format'], bilan: ['Chiffres de vente', 'Totaux par mois, pays, produit…'],
  };
  const PAR = { jour: 'Jour', mois: 'Mois', annee: 'Année', pays: 'Pays', produit: 'Produit', format: 'Produit et format' };
  const PERIODES = { tout: 'Depuis le début', mois: 'Ce mois', mois1: 'Le mois dernier', jours30: 'Les 30 derniers jours', annee: 'Cette année', annee1: 'L’année dernière', dates: 'Choisir les dates' };
  const ETATS = { a_envoyer: 'À envoyer', envoyee: 'Envoyée', terminee: 'Téléchargement livré', remboursee: 'Remboursée' };
  const TYPES = { zine: 'Zine, livre', tirage: 'Tirage photo', numerique: 'Fichier', autre: 'Autre' };
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const DEPART = { quoi: 'commandes', par: 'mois', periode: 'tout', du: '', au: '', etats: Object.keys(ETATS), mode: 'reel', pays: '', produit: '', ordre: 'recent', colonnes: null, sep: ';', decimale: '.', date: 'jma', heure: false, entetes: true, total: false, zeros: false };
  const MODELES = {
    'Comptabilité de l’année': { quoi: 'commandes', periode: 'annee', ordre: 'ancien', total: true, colonnes: ['numero', 'date', 'etat', 'nom', 'pays', 'sous_total', 'port', 'total', 'rembourse', 'net', 'remboursee_le', 'paiement'] },
    'Adresses à envoyer': { quoi: 'commandes', etats: ['a_envoyer'], ordre: 'ancien', colonnes: ['numero', 'nom', 'rue', 'complement', 'npa', 'ville', 'region', 'pays', 'articles'] },
    'Ventes par mois': { quoi: 'bilan', par: 'mois', total: true },
    'Inventaire': { quoi: 'produits', total: true, colonnes: ['titre', 'format', 'prix', 'stock', 'edition', 'vendus', 'valeur'] },
  };

  // ─── Colonnes : [nom, titre, genre, lecture, options]. Options : c = cochée au départ, t = additionnée dans la ligne de total ───
  const somme = (l, f) => l.reduce((n, x) => n + f(x), 0);
  const nb = (l) => somme(l, (a) => a.qte), montant = (l) => somme(l, (a) => a.qte * a.prix);
  const rendue = (c) => c.etat === 'remboursee';
  const nomArticle = (a) => a.titre + (a.nom ? ` (${a.nom})` : '');
  const ADRESSE = (c, coche) => [
    ['rue', 'Rue', 'texte', (r) => c(r).adresse.line1, coche], ['complement', 'Complément', 'texte', (r) => c(r).adresse.line2, coche], ['npa', 'Code postal', 'code', (r) => c(r).adresse.postal_code, coche],
    ['ville', 'Ville', 'texte', (r) => c(r).adresse.city, coche], ['region', 'Région', 'texte', (r) => c(r).adresse.state], ['pays', 'Pays', 'texte', (r) => c(r).pays_nom, 'c'], ['code_pays', 'Code du pays', 'texte', (r) => c(r).pays],
  ];
  const ARGENT = (v) => [['total', 'Encaissé CHF', 'argent', v.total, 'ct'], ['rembourse', 'Remboursé CHF', 'argent', v.rembourse, 'ct'], ['net', 'Net CHF', 'argent', (r) => v.total(r) - v.rembourse(r), 'ct']];
  const COLONNES = {
    commandes: [
      ['numero', 'Commande', 'texte', (c) => c.numero, 'c'], ['date', 'Payée le', 'date', (c) => c.payee_le, 'c'], ['etat', 'État', 'texte', (c) => ETATS[c.etat], 'c'],
      ['nom', 'Nom', 'texte', (c) => c.nom, 'c'], ['email', 'Email', 'texte', (c) => c.email, 'c'], ...ADRESSE((c) => c, 'c'),
      ['articles', 'Articles', 'texte', (c) => c.articles.map((a) => `${a.qte} × ${nomArticle(a)}`).join(', '), 'c'], ['exemplaires', 'Exemplaires', 'nombre', (c) => nb(c.articles), 'ct'],
      ['sous_total', 'Articles CHF', 'argent', (c) => c.sous_total, 'ct'], ['port', 'Livraison CHF', 'argent', (c) => c.port, 'ct'],
      ...ARGENT({ total: (c) => c.total, rembourse: (c) => (rendue(c) ? c.total : 0) }),
      ['envoyee_le', 'Envoyée le', 'date', (c) => c.envoyee_le, 'c'], ['suivi', 'Suivi', 'texte', (c) => c.suivi, 'c'], ['remboursee_le', 'Remboursée le', 'date', (c) => c.remboursee_le], ['rendu', 'Stock remis', 'texte', (c) => (c.stock_rendu ? 'oui' : 'non')],
      ['paiement', 'Référence Stripe', 'texte', (c) => c.stripe_paiement], ['mode', 'Réelle ou test', 'texte', (c) => (c.mode === 'reel' ? 'Réelle' : 'Test')],
    ],
    articles: [
      ['numero', 'Commande', 'texte', (r) => r.c.numero, 'c'], ['date', 'Payée le', 'date', (r) => r.c.payee_le, 'c'], ['etat', 'État', 'texte', (r) => ETATS[r.c.etat], 'c'],
      ['titre', 'Produit', 'texte', (r) => r.a.titre, 'c'], ['format', 'Format', 'texte', (r) => r.a.nom, 'c'], ['type', 'Type', 'texte', (r) => TYPES[r.a.type]],
      ['qte', 'Quantité', 'nombre', (r) => r.a.qte, 'ct'], ['prix', 'Prix unitaire CHF', 'argent', (r) => r.a.prix, 'c'], ...ARGENT({ total: (r) => r.a.qte * r.a.prix, rembourse: (r) => (rendue(r.c) ? r.a.qte * r.a.prix : 0) }),
      ['nom', 'Nom', 'texte', (r) => r.c.nom, 'c'], ['email', 'Email', 'texte', (r) => r.c.email], ...ADRESSE((r) => r.c), ['telechargements', 'Téléchargements', 'nombre', (r) => (r.a.type === 'numerique' ? r.a.telechargements : null)],
      ['mode', 'Réelle ou test', 'texte', (r) => (r.c.mode === 'reel' ? 'Réelle' : 'Test')],
    ],
    clients: [
      ['nom', 'Nom', 'texte', (r) => r.c.nom, 'c'], ['email', 'Email', 'texte', (r) => r.c.email, 'c'], ...ADRESSE((r) => r.c, 'c'),
      ['commandes', 'Commandes', 'nombre', (r) => r.l.length, 'ct'], ['exemplaires', 'Exemplaires', 'nombre', (r) => somme(r.l, (c) => nb(c.articles)), 'ct'],
      ...ARGENT({ total: (r) => somme(r.l, (c) => c.total), rembourse: (r) => somme(r.l, (c) => (rendue(c) ? c.total : 0)) }),
      ['premiere', 'Première commande', 'date', (r) => r.l[0].payee_le], ['derniere', 'Dernière commande', 'date', (r) => r.l.at(-1).payee_le, 'c'],
      ['achats', 'Produits achetés', 'texte', (r) => [...new Set(r.l.flatMap((c) => c.articles.map(nomArticle)))].join(', ')],
    ],
    produits: [
      ['titre', 'Produit', 'texte', (r) => r.p.titre, 'c'], ['format', 'Format', 'texte', (r) => r.v.nom, 'c'], ['type', 'Type', 'texte', (r) => TYPES[r.p.type], 'c'], ['en_vente', 'En vente', 'texte', (r) => (r.p.visible ? 'oui' : 'non'), 'c'],
      ['prix', 'Prix CHF', 'argent', (r) => r.v.prix, 'c'], ['stock', 'En stock', 'nombre', (r) => r.v.stock, 'ct'], ['edition', 'Édition limitée à', 'nombre', (r) => r.v.edition || null, 'c'],
      ['vendus', 'Vendus', 'nombre', (r) => nb(r.ventes), 'ct'], ['ventes', 'Ventes CHF', 'argent', (r) => montant(r.ventes), 'ct'], ['valeur', 'Valeur du stock CHF', 'argent', (r) => (r.v.stock === null ? null : r.v.stock * r.v.prix), 't'],
      ['poids', 'Poids emballé g', 'nombre', (r) => r.v.poids || null], ['max', 'Maximum par commande', 'nombre', (r) => r.p.max_commande || null], ['lien', 'Lien', 'texte', (r) => `${location.origin}/boutique/${r.p.slug}`],
    ],
    bilan: [
      ['groupe', '', 'texte', (r) => r.nom, 'c'], ['commandes', 'Commandes', 'nombre', (r) => r.l.length, 'ct'], ['exemplaires', 'Exemplaires', 'nombre', (r) => somme(r.l, (x) => nb(x.articles)), 'ct'],
      ['sous_total', 'Articles CHF', 'argent', (r) => somme(r.l, (x) => montant(x.articles)), 'ct'], ['port', 'Livraison CHF', 'argent', (r) => somme(r.l, (x) => x.port), 'ct'],
      ...ARGENT({ total: (r) => somme(r.l, (x) => x.montant), rembourse: (r) => somme(r.l, (x) => (rendue(x.c) ? x.montant : 0)) }),
      ['moyenne', 'Moyenne par commande CHF', 'argent', (r) => Math.round(somme(r.l, (x) => x.montant) / r.l.length)],
    ],
  };
  // Le port concerne toute la commande : on ne peut pas l'attribuer à un seul produit
  const parArticle = (x) => x.quoi === 'bilan' && (x.par === 'produit' || x.par === 'format' || !!x.produit);
  const colonnesDe = (x) => COLONNES[x.quoi].filter(([k]) => !(parArticle(x) && ['sous_total', 'port'].includes(k))
    // « Commandes » ne s'additionne pas par produit : une commande peut en contenir plusieurs
  ).map(([k, titre, genre, lire, o = '']) => ({ k, titre: k === 'groupe' ? PAR[x.par] : titre, genre, lire, coche: o.includes('c'), total: o.includes('t') && !(k === 'commandes' && parArticle(x)) }));
  const choisies = (x) => { const l = colonnesDe(x); return x.colonnes ? x.colonnes.map((k) => l.find((c) => c.k === k)).filter(Boolean) : l.filter((c) => c.coche); };

  // ─── Dates : toujours à l'heure suisse ───
  const horloge = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const local = (d) => horloge.format(new Date(d)); // 2027-01-02 13:05
  function bornes(x) {
    const auj = local(Date.now()).slice(0, 10), a = +auj.slice(0, 4), m = +auj.slice(5, 7), deux = (n) => String(n).padStart(2, '0');
    if (x.periode === 'mois') return [auj.slice(0, 8) + '01', auj.slice(0, 8) + '31'];
    if (x.periode === 'mois1') { const p = m === 1 ? `${a - 1}-12-` : `${a}-${deux(m - 1)}-`; return [p + '01', p + '31']; }
    if (x.periode === 'jours30') return [new Date(Date.parse(auj) - 29 * 864e5).toISOString().slice(0, 10), auj];
    if (x.periode === 'annee') return [a + '-01-01', a + '-12-31'];
    if (x.periode === 'annee1') return [a - 1 + '-01-01', a - 1 + '-12-31'];
    return x.periode === 'dates' ? [x.du, x.au] : ['', ''];
  }

  // ─── Lignes ───
  function lignes(x, commandes, produits) {
    const [du, au] = bornes(x);
    const garde = commandes.filter((c) => (x.mode === 'tous' || (c.mode === 'reel') === (x.mode === 'reel')) && (x.quoi === 'produits' ? !rendue(c) : x.etats.includes(c.etat))
      && (!du || c.jour.slice(0, 10) >= du) && (!au || c.jour.slice(0, 10) <= au) && (x.quoi === 'produits' || !x.pays || c.pays === (x.pays === '-' ? '' : x.pays)) && (!x.produit || c.articles.some((a) => a.produit === x.produit)))
      .sort((a, b) => (a.jour < b.jour ? -1 : a.jour > b.jour ? 1 : a.id - b.id));
    const voulu = (a) => !x.produit || a.produit === x.produit;
    const sens = (l) => (x.ordre === 'recent' ? l.reverse() : l);
    if (x.quoi === 'commandes') return sens(garde);
    if (x.quoi === 'articles') return sens(garde.map((c) => c.articles.filter(voulu).map((a) => ({ c, a })))).flat();
    if (x.quoi === 'clients') {
      const g = Map.groupBy(garde, (c) => c.email.trim().toLowerCase() || c.nom.trim().toLowerCase() || c.numero);
      // Adresse la plus récente : un achat de fichier n'en a pas
      return sens([...g.values()].map((l) => { const c = l.findLast((y) => y.adresse.line1) || l.at(-1); return { l, c: { ...c, nom: c.nom || l.findLast((y) => y.nom)?.nom || '' } }; }).sort((a, b) => (a.l.at(-1).jour < b.l.at(-1).jour ? -1 : 1)));
    }
    if (x.quoi === 'produits') {
      const ventes = Map.groupBy(garde.flatMap((c) => c.articles), (a) => a.variante);
      return produits.filter((p) => !x.produit || p.id === x.produit).flatMap((p) => p.variantes.map((v) => ({ p, v, ventes: ventes.get(v.id) || [] })));
    }
    const groupes = new Map(), detail = parArticle(x);
    const ajoute = (cle, nom, c, articles) => {
      if (!groupes.has(cle)) groupes.set(cle, { cle, nom, l: [] });
      groupes.get(cle).l.push({ c, articles, port: c.port, montant: detail ? montant(articles) : c.total, etat: c.etat });
    };
    for (const c of garde) {
      const a = c.articles.filter(voulu), j = c.jour;
      if (x.par === 'produit' || x.par === 'format') { for (const [cle, l] of Map.groupBy(a, (y) => (x.par === 'produit' ? y.produit : y.variante))) ajoute(cle, x.par === 'produit' ? l.at(-1).titre : nomArticle(l.at(-1)), c, l); }
      else if (x.par === 'pays') ajoute(c.pays, c.pays_nom || 'Sans livraison', c, a);
      else if (x.par === 'annee') ajoute(j.slice(0, 4), j.slice(0, 4), c, a);
      else if (x.par === 'mois') ajoute(j.slice(0, 7), x.date === 'iso' ? j.slice(0, 7) : `${MOIS[j.slice(5, 7) - 1]} ${j.slice(0, 4)}`, c, a);
      else ajoute(j.slice(0, 10), ecrireDate(j, { ...x, heure: false }), c, a);
    }
    const l = [...groupes.values()], total = (r) => somme(r.l, (y) => y.montant);
    return ['jour', 'mois', 'annee'].includes(x.par) ? sens(l) : l.sort((a, b) => total(b) - total(a));
  }

  // ─── Écriture ───
  const ecrireDate = (j, x) => (x.date === 'iso' ? j.slice(0, 10) : `${j.slice(8, 10)}.${j.slice(5, 7)}.${j.slice(0, 4)}`) + (x.heure ? ' ' + j.slice(11, 16) : '');
  function cellule(v, genre, x) {
    if (v === null || v === undefined || v === '') return '';
    if (genre === 'argent') return (v / 100).toFixed(2).replace('.', x.decimale);
    if (genre === 'nombre') return String(v);
    if (genre === 'date') return ecrireDate(local(v), x);
    const t = String(v).replace(/\s+/g, ' ').trim();
    if (genre === 'code' && x.zeros && /^0\d+$/.test(t)) return `="${t}"`;
    return /^[=+\-@]/.test(t) ? "'" + t : t; // un nom saisi par un client ne doit jamais devenir une formule dans Excel
  }
  function tableau(x, commandes, produits) {
    const cols = choisies(x), l = lignes(x, commandes, produits);
    const corps = l.map((r) => cols.map((c) => cellule(c.lire(r), c.genre, x)));
    const pied = x.total && l.length ? cols.map((c, i) => (c.total ? cellule(somme(l, (r) => c.lire(r) || 0), c.genre, x) : i ? '' : 'Total')) : null;
    return { cols, n: l.length, titres: cols.map((c) => c.titre), corps, pied };
  }
  function texteCsv(t, x, sep = x.sep) {
    const champ = (v) => (v.includes(sep) || v.includes('"') ? `"${v.replace(/"/g, '""')}"` : v);
    return [...(x.entetes ? [t.titres] : []), ...t.corps, ...(t.pied ? [t.pied] : [])].map((l) => l.map(champ).join(sep)).join('\r\n') + '\r\n';
  }
  const BOM = '\ufeff'; // sans lui, Excel abîme les accents

  // Petit zip sans compression
  function zip(fichiers) {
    const table = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
    const crc = (d) => { let c = -1; for (const o of d) c = table[(c ^ o) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
    const enc = new TextEncoder(), morceaux = [], index = [], j = local(Date.now());
    const jour = ((+j.slice(0, 4) - 1980) << 9) | (+j.slice(5, 7) << 5) | +j.slice(8, 10), heure = (+j.slice(11, 13) << 11) | (+j.slice(14, 16) << 5);
    let pos = 0;
    const bloc = (...champs) => { const b = new DataView(new ArrayBuffer(somme(champs, ([, t]) => t))); let p = 0; for (const [v, t] of champs) { t === 4 ? b.setUint32(p, v, true) : b.setUint16(p, v, true); p += t; } return new Uint8Array(b.buffer); };
    for (const [nom, contenu] of fichiers) {
      const n = enc.encode(nom), d = enc.encode(contenu), commun = [[20, 2], [0x800, 2], [0, 2], [heure, 2], [jour, 2], [crc(d), 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
      const tete = bloc([0x04034b50, 4], ...commun);
      index.push(bloc([0x02014b50, 4], [20, 2], ...commun, [0, 2], [0, 2], [0, 2], [0, 4], [pos, 4]), n);
      morceaux.push(tete, n, d); pos += tete.length + n.length + d.length;
    }
    const taille = somme(index, (b) => b.length);
    return new Blob([...morceaux, ...index, bloc([0x06054b50, 4], [0, 2], [0, 2], [fichiers.length, 2], [fichiers.length, 2], [taille, 4], [pos, 4], [0, 2])], { type: 'application/zip' });
  }
  function telecharger(nom, blob) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }

  // ─── Écran ───
  let X = null; // réglages en cours, gardés quand on change d'onglet
  window.ecranExport = async ({ app, $, $$, esc, api, charger, toast, cadre, choix, inter, rangeable, modale, donnees }) => {
    const ici = () => location.hash === '#export';
    cadre('export', '<p class="a-infos">Chargement des ventes…</p>');
    app.oninput = null;
    const commandes = [];
    for (let apres = 0, suite = true; suite;) { const d = await api('export/' + apres); commandes.push(...d.commandes); apres = d.apres; suite = d.suite; }
    if (!ici()) return;
    for (const c of commandes) c.jour = local(c.payee_le);
    let D = donnees();
    const modeDepart = commandes.some((c) => c.mode === 'reel') || !commandes.length ? 'reel' : 'test';
    const pays = Object.fromEntries(commandes.filter((c) => c.pays).map((c) => [c.pays, c.pays_nom]).sort((a, b) => a[1].localeCompare(b[1], 'fr')));
    const titres = { ...Object.fromEntries(commandes.flatMap((c) => c.articles.map((a) => [a.produit, a.titre + ' (supprimé)']))), ...Object.fromEntries(D.produits.map((p) => [p.id, p.titre])) };
    // Un modèle peut être ancien : on ne garde que ce qui existe encore
    const propre = (m) => {
      const x = { ...DEPART, mode: modeDepart, ...m };
      if (!QUOI[x.quoi]) x.quoi = 'commandes';
      if (!PAR[x.par]) x.par = 'mois';
      if (!titres[x.produit]) x.produit = '';
      if (x.pays !== '-' && !pays[x.pays]) x.pays = '';
      return structuredClone(x);
    };
    X = propre(X || {});

    function dessiner() {
      const x = X, puce = (attrs, coche, t) => `<label class="o-puce"><input type="checkbox" ${attrs}${coche ? ' checked' : ''}><span>${t}</span></label>`;
      const modeles = D.reglages.exports;
      cadre('export', `<form class="o-export">
        <section class="a-carte"><h2>Modèles <button class="g-btn petit" type="button" data-a="garder">Garder mes réglages</button></h2>
          <div class="o-puces">${Object.keys(MODELES).map((n) => `<button class="o-modele" type="button" data-pret="${esc(n)}">${esc(n)}</button>`).join('')}${modeles.map((m, i) => `<span class="o-modele"><button type="button" data-mien="${i}">${esc(m.nom)}</button><button type="button" data-oter="${i}" aria-label="Supprimer le modèle ${esc(m.nom)}">×</button></span>`).join('')}</div></section>
        <section class="a-carte"><h2>Quoi</h2><div class="o-quoi">${Object.entries(QUOI).map(([k, [t, s]]) => `<label><input type="radio" name="quoi" value="${k}"${x.quoi === k ? ' checked' : ''}><span><b>${t}</b><small>${s}</small></span></label>`).join('')}</div>
          <label class="g-champ" data-pour="bilan"><span>Un total par</span>${choix('par', x.par, PAR)}</label></section>
        <section class="a-carte"><h2>Lesquelles</h2><div class="o-deux">
            <label class="g-champ"><span data-periode>Période</span>${choix('periode', x.periode, PERIODES)}</label>
            <label class="g-champ" data-dates><span>Du</span><input class="g-input" type="date" name="du" value="${esc(x.du)}"></label><label class="g-champ" data-dates><span>Au</span><input class="g-input" type="date" name="au" value="${esc(x.au)}"></label>
            <label class="g-champ"><span>Produit</span>${choix('produit', x.produit, { '': 'Tous', ...titres })}</label>
            <label class="g-champ" data-pour="commandes articles clients bilan"><span>Pays de livraison</span>${choix('pays', x.pays, { '': 'Tous', ...pays, '-': 'Sans livraison (fichiers)' })}</label>
            <label class="g-champ"><span>Ventes</span>${choix('mode', x.mode, { reel: 'Réelles', test: 'De test', tous: 'Réelles et de test' })}</label>
            <label class="g-champ" data-pour="commandes articles clients bilan"><span>Ordre</span>${choix('ordre', x.ordre, { recent: 'Les plus récentes d’abord', ancien: 'Les plus anciennes d’abord' })}</label></div>
          <div class="g-champ" data-pour="commandes articles clients bilan"><span>État</span><div class="o-puces">${Object.entries(ETATS).map(([k, t]) => puce(`data-etat="${k}"`, x.etats.includes(k), t)).join('')}</div></div></section>
        <section class="a-carte"><h2>Colonnes <span class="g-actions"><button class="g-btn petit" type="button" data-a="toutes">Toutes</button><button class="g-btn petit" type="button" data-a="depart">Au départ</button></span></h2>
          <div class="o-puces" id="cols"></div><p class="o-aide">Glisse ⋮⋮ pour changer l’ordre.</p></section>
        <section class="a-carte"><details class="o-details"><summary>Réglages du fichier</summary><div><div class="o-deux">
            <label class="g-champ"><span>Séparateur</span>${choix('sep', x.sep, { ';': 'Point-virgule (Excel, Numbers)', ',': 'Virgule (Google Sheets, logiciels)', '\t': 'Tabulation' })}</label>
            <label class="g-champ"><span>Montants</span>${choix('decimale', x.decimale, { '.': '12.50', ',': '12,50' })}<small>Si Excel prend 12.50 pour du texte ou une date, choisis l’autre.</small></label>
            <label class="g-champ"><span>Dates</span>${choix('date', x.date, { jma: '31.12.2027', iso: '2027-12-31' })}</label></div>
          ${inter('entetes', x.entetes, 'Titres des colonnes sur la première ligne')}${inter('total', x.total, 'Ligne de total à la fin')}${inter('heure', x.heure, 'Ajouter l’heure aux dates')}${inter('zeros', x.zeros, 'Garder le 0 des codes postaux dans Excel', 'Utile pour 01000 en France. À laisser éteint pour un autre logiciel.')}</div></details></section>
        <section class="a-carte"><h2>Aperçu</h2><div id="apercu"></div></section>
        <p class="a-pied"><button class="a-lien-texte" type="button" data-a="tout">Tout télécharger dans un zip (sans filtre, toutes les colonnes)</button></p>
        <div class="o-bas"><p class="o-compte" aria-live="polite"></p><button class="g-btn" type="button" data-a="copier">Copier</button><button class="g-btn plein" type="submit">Télécharger le CSV</button></div></form>`);
      app.oninput = null;
      colonnes(); maj();
      // Toute la mise en page est refaite quand on choisit un modèle ; sinon seulement ce qui change
      app.onchange = (ev) => {
        const t = ev.target, avant = X.quoi;
        if (t.name) X[t.name] = t.type === 'checkbox' ? t.checked : t.value;
        if (t.dataset.etat) X.etats = $$('[data-etat]:checked').map((e) => e.dataset.etat);
        if (t.dataset.col) lireColonnes();
        if (X.quoi !== avant) X.colonnes = null;
        if (['quoi', 'par', 'produit'].includes(t.name)) colonnes();
        maj();
      };
      app.onsubmit = (ev) => {
        ev.preventDefault();
        const t = tableau(X, commandes, D.produits);
        if (!t.n || !t.cols.length) return toast(t.n ? 'Coche au moins une colonne' : 'Aucune ligne avec ces réglages');
        const [du, au] = bornes(X);
        telecharger(`boutique-${X.quoi}-${du || au ? [du, au].filter(Boolean).join('_') : local(Date.now()).slice(0, 10)}.csv`, new Blob([BOM + texteCsv(t, X)], { type: 'text/csv;charset=utf-8' }));
        toast(`${t.n} ligne${t.n > 1 ? 's' : ''} exportée${t.n > 1 ? 's' : ''}`);
      };
      app.onclick = async (ev) => {
        const t = ev.target.closest('button'); if (!t) return;
        const d = t.dataset;
        try {
          if (d.pret) { X = propre(MODELES[d.pret]); dessiner(); toast(d.pret); }
          if (d.mien) { X = propre(modeles[d.mien].x); dessiner(); toast(modeles[d.mien].nom); }
          if (d.oter && confirm(`Supprimer le modèle « ${modeles[d.oter].nom} » ?`)) await ranger((l) => l.filter((m) => m.nom !== modeles[d.oter].nom), 'Modèle supprimé');
          if (d.a === 'toutes') { X.colonnes = null; colonnes(true); lireColonnes(); maj(); }
          if (d.a === 'depart') { X.colonnes = null; colonnes(); maj(); }
          if (d.a === 'garder') garder();
          if (d.a === 'copier') { const r = tableau(X, commandes, D.produits); if (!r.n) return toast('Aucune ligne avec ces réglages'); await navigator.clipboard.writeText(texteCsv(r, X, '\t')); toast('Copié, à coller dans ton tableur'); }
          if (d.a === 'tout') {
            const fichiers = Object.keys(QUOI).map((quoi) => { const y = { ...X, quoi, par: 'mois', periode: 'tout', produit: '', pays: '', etats: Object.keys(ETATS), colonnes: null, mode: 'tous' }; y.colonnes = colonnesDe(y).map((c) => c.k); return [`${quoi}.csv`, BOM + texteCsv(tableau(y, commandes, D.produits), y)]; });
            telecharger(`boutique-${local(Date.now()).slice(0, 10)}.zip`, zip(fichiers)); toast('Zip prêt');
          }
        } catch (e) { toast(e.message); }
      };
    }
    function colonnes(toutes) {
      const l = colonnesDe(X), prises = choisies(X).map((c) => c.k);
      const ordre = X.colonnes ? [...prises.map((k) => l.find((c) => c.k === k)), ...l.filter((c) => !prises.includes(c.k))] : l;
      const d = document.createElement('div'); d.className = 'o-puces'; d.id = 'cols';
      d.innerHTML = ordre.map((c) => `<span class="o-col"><span class="o-poignee" title="Glisser pour ranger">⋮⋮</span><label class="o-puce"><input type="checkbox" data-col="${c.k}"${toutes || prises.includes(c.k) ? ' checked' : ''}><span>${esc(c.titre)}</span></label></span>`).join('');
      $('#cols').replaceWith(d);
      rangeable(d, '.o-poignee', () => { lireColonnes(); maj(); });
    }
    const lireColonnes = () => { X.colonnes = $$('[data-col]:checked').map((e) => e.dataset.col); };
    function maj() {
      $$('[data-pour]').forEach((e) => { e.hidden = !e.dataset.pour.split(' ').includes(X.quoi); });
      $$('[data-dates]').forEach((e) => { e.hidden = X.periode !== 'dates'; });
      $('[data-periode]').textContent = X.quoi === 'produits' ? 'Compter les ventes de la période' : 'Période (date de paiement)';
      const t = tableau(X, commandes, D.produits), MAX = 8, droite = (i) => (['argent', 'nombre'].includes(t.cols[i].genre) ? ' class="d"' : '');
      const rang = (l, b) => `<tr>${l.map((v, i) => `<${b}${droite(i)}>${esc(v)}</${b}>`).join('')}</tr>`;
      $('#apercu').innerHTML = !t.cols.length ? '<p class="o-aide">Coche au moins une colonne.</p>' : !t.n ? `<p class="o-aide">Aucune ligne avec ces réglages.${X.mode === 'reel' && commandes.some((c) => c.mode !== 'reel') ? ' Tu as des commandes de test : change « Ventes » pour les voir.' : ''}</p>`
        : `<div class="o-table" tabindex="0"><table>${X.entetes ? `<thead>${rang(t.titres, 'th')}</thead>` : ''}<tbody>${t.corps.slice(0, MAX).map((l) => rang(l, 'td')).join('')}</tbody>${t.pied ? `<tfoot>${rang(t.pied, 'td')}</tfoot>` : ''}</table></div>${t.n > MAX ? `<p class="o-aide">Et ${t.n - MAX} ligne${t.n - MAX > 1 ? 's' : ''} de plus dans le fichier.</p>` : ''}`;
      $('.o-compte').textContent = `${t.n} ligne${t.n > 1 ? 's' : ''}, ${t.cols.length} colonne${t.cols.length > 1 ? 's' : ''}`;
    }
    async function ranger(fn, message) {
      await charger(); // un autre appareil a pu en ajouter
      await api('reglages', 'PUT', { exports: fn(donnees().reglages.exports) });
      await charger(); D = donnees(); dessiner(); toast(message);
    }
    function garder() {
      const m = modale(`<h3>Garder ces réglages</h3><label class="g-champ"><span>Nom du modèle</span><input class="g-input" name="nom" maxlength="40" required autocomplete="off" autofocus><small>Un modèle du même nom est remplacé.</small></label>
        <div class="boutons"><button class="g-btn" type="button" data-fermer>Annuler</button><button class="g-btn plein" type="submit">Garder</button></div>`);
      $('[name=nom]', m).focus();
      $('form', m).addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const nom = ev.target.nom.value.trim(); if (!nom) return;
        try { await ranger((l) => [...l.filter((y) => y.nom !== nom), { nom, x: X }], 'Modèle gardé'); m.remove(); } catch (e) { toast(e.message); }
      });
    }
    dessiner();
  };
})();
