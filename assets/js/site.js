// Kilian Aiello — DA « Zine ».
// Menu téléphone, titres animés, apparitions, parallaxe (ordi), transitions entre pages (ordi),
// liste des travaux (souris ou défilement), visionneuse, feuilleter une série, lecteur vidéo, curseur, formulaire.
(() => {
  const html = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Téléphone pliant, tablette qu'on tourne, fenêtre partagée : la taille de l'écran peut changer en cours de visite,
  // ces réglages sont donc relus à chaque changement (voir « L'écran change de forme » plus bas).
  const mqTel = matchMedia('(max-width: 760px)');
  // « pile » : la liste des travaux a sa photo en haut et les titres dessous (téléphone, tablette debout, pliant ouvert)
  const mqPile = matchMedia('(max-width: 760px), (max-width: 1180px) and (orientation: portrait)');
  const souris = matchMedia('(hover: hover) and (pointer: fine)').matches;
  let tel = mqTel.matches, pile = mqPile.matches;
  let effets = !calme && !tel; // effets lourds (parallaxe, transitions d'images) : seulement sur ordi
  const transition = (fn, classe) => {
    if (!effets || !document.startViewTransition) { const r = fn(); return r && r.then ? (r.then(() => {}), null) : null; }
    if (classe) html.classList.add(classe);
    const t = document.startViewTransition(fn);
    t.finished.finally(() => { if (classe) html.classList.remove(classe); });
    return t;
  };

  // ---------- Menu téléphone (rideau qui descend, liens qui arrivent un par un) ----------
  const bouton = $('.menu-bouton'), menu = $('#menu-tel');
  let fermerMenu = () => {};
  if (bouton && menu) {
    let minuterie;
    const basculer = ouvrir => {
      clearTimeout(minuterie);
      bouton.setAttribute('aria-expanded', ouvrir);
      bouton.textContent = ouvrir ? 'Fermer' : 'Menu';
      html.classList.toggle('menu-ouvert', ouvrir);
      if (ouvrir) { menu.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.add('ouvert'))); }
      else { menu.classList.remove('ouvert'); minuterie = setTimeout(() => { menu.hidden = true; }, calme ? 0 : 550); }
    };
    bouton.addEventListener('click', () => basculer(!menu.classList.contains('ouvert')));
    fermerMenu = () => { if (menu.classList.contains('ouvert')) basculer(false); };
    menu.addEventListener('click', e => { if (e.target.closest('a') || e.target === menu) basculer(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('ouvert')) basculer(false); });
  }

  // ---------- Titres : découpés en mots qui montent un par un ----------
  const decouper = el => {
    let k = 0;
    const parcourir = noeud => [...noeud.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const morceaux = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(m => {
          if (!m) return;
          if (/^\s+$/.test(m)) { morceaux.append(' '); return; }
          const mot = document.createElement('span'), dedans = document.createElement('span');
          mot.className = 'mot'; dedans.textContent = m; dedans.style.setProperty('--k', k++);
          mot.append(dedans); morceaux.append(mot);
        });
        n.replaceWith(morceaux);
      } else if (n.nodeType === 1 && n.tagName !== 'BR') parcourir(n);
    });
    if (!calme) parcourir(el);
    el.classList.add('decoupe');
  };
  $$('.couverture-titre, .titre-page').forEach(t => { decouper(t); t.classList.add('joue'); });
  $$('.fin-suivant strong').forEach(decouper);

  // ---------- Apparitions au défilement ----------
  const aVoir = $$('.planche');
  $$('.sommaire .etiquette, .sommaire .filtres, .serie, .rub-intro:not([hidden]), .colophon > *, .colophon-projet > *, .lecteur, .boucle, .service, .pour-qui, .etape, .grand-lien, .page > .chapeau, .page > .lien, .contact-mail, .insta-bloc, .formulaire, .contact-liste, .apropos, .credits > *, .meme-client h2, .meme-client li, .fin > *').forEach(el => {
    el.classList.add('apparait');
    const freres = [...el.parentElement.children];
    el.style.setProperty('--i', Math.min(freres.indexOf(el), 8));
    aVoir.push(el);
  });
  const vu = el => { el.classList.add('vu'); const s = el.querySelector('.decoupe:not(.joue)'); if (s) s.classList.add('joue'); };
  if ('IntersectionObserver' in window && !calme) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { vu(e.target); io.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px' });
    aVoir.forEach(el => io.observe(el));
  } else aVoir.forEach(vu);

  // ---------- Photo verticale seule pas encore connue du site (photo toute neuve) : mise en page adaptée ----------
  $$('.planche:not(.paire):not(.verticale) img').forEach(img => {
    const marquer = () => { if (img.naturalHeight > img.naturalWidth * 1.05) img.closest('.planche').classList.add('verticale'); };
    img.complete ? marquer() : img.addEventListener('load', marquer, { once: true });
  });

  // ---------- Grille : proportions exactes de chaque photo une fois chargée (carré, 4:5, panoramique…) ----------
  $$('.grille img').forEach(img => {
    const ajuster = () => { if (img.naturalWidth) img.closest('.photo').style.setProperty('--r', (img.naturalWidth / img.naturalHeight).toFixed(4)); };
    img.complete ? ajuster() : img.addEventListener('load', ajuster, { once: true });
  });

  // ---------- Défilement : en-tête, couverture, parallaxe, liste des travaux, feuilleter ----------
  const entete = $('.entete'), couv = $('.couverture');
  const auDefilementListe = [];
  let yAvant = scrollY, prevu = false;
  const auDefilement = () => {
    prevu = false;
    const y = scrollY, h = innerHeight;
    if (entete) {
      // en-tête : texte clair sur la photo de couverture, foncé sur fond blanc
      if (couv) entete.classList.toggle('sur-papier', couv.getBoundingClientRect().bottom < entete.offsetHeight);
      // ordi : il se cache en descendant, revient en remontant
      if (!tel && !html.classList.contains('menu-ouvert')) {
        const cacher = y > 140 && y > yAvant + 2 ? true : y < yAvant - 2 ? false : entete.classList.contains('cachee');
        entete.classList.toggle('cachee', cacher);
        html.classList.toggle('entete-cachee', cacher);
      }
    }
    yAvant = y;
    if (effets && couv && y < h * 1.2) {
      couv.style.setProperty('--fuite', (y * .32).toFixed(1) + 'px');
      couv.style.setProperty('--voile', Math.max(0, 1 - y / (h * .6)).toFixed(3));
    }
    auDefilementListe.forEach(f => f());
  };
  addEventListener('scroll', () => { if (!prevu) { prevu = true; requestAnimationFrame(auDefilement); } }, { passive: true });
  addEventListener('resize', () => requestAnimationFrame(auDefilement));

  // ---------- L'écran change de forme (pliant qu'on ouvre ou ferme, tablette qu'on tourne) ----------
  // On bascule entre mise en page téléphone et ordi sans recharger la page.
  const changeForme = () => {
    tel = mqTel.matches; pile = mqPile.matches; effets = !calme && !tel;
    if (!tel) fermerMenu(); // le menu plein écran du téléphone n'existe pas sur grand écran
    if (tel && entete) { entete.classList.remove('cachee'); html.classList.remove('entete-cachee'); }
    requestAnimationFrame(auDefilement);
  };
  mqTel.addEventListener('change', changeForme);
  mqPile.addEventListener('change', changeForme);

  // ---------- Bouton contact : il arrive en douceur une seule fois par visite ----------
  const btContact = $('.bc-bas');
  try { if (btContact && !sessionStorage.getItem('bouton-vu')) { btContact.classList.add('arrive'); sessionStorage.setItem('bouton-vu', '1'); } } catch (_) {}

  // ---------- Transitions (ordi) : la photo cliquée glisse jusqu'à la couverture de la page suivante ----------
  if (!calme) {
    addEventListener('click', e => {
      if (!effets) return;
      const a = e.target.closest('.serie a, .fin-suivant, .mc-projet');
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      let img = $('.serie-vignette, .fin-vignette, .mc-vignette', a);
      const li = a.closest('.serie');
      if (li && li.closest('.au-defilement')) img = $(`.apercu-item[data-n="${li.dataset.n}"] img`);
      if (!img || !img.complete) return;
      const r = img.getBoundingClientRect();
      const visible = parseFloat(getComputedStyle(img).opacity) > .5 && parseFloat(getComputedStyle(img.parentElement).opacity) > .5;
      if (!visible || r.bottom < 0 || r.top > innerHeight || !r.width) return;
      $$('[data-vt]').forEach(el => { el.style.viewTransitionName = ''; el.removeAttribute('data-vt'); });
      img.style.viewTransitionName = 'couv'; img.dataset.vt = '';
      try { sessionStorage.setItem('morph', '1'); } catch (_) {}
    });
    addEventListener('pageshow', e => { if (e.persisted) $$('[data-vt]').forEach(el => { el.style.viewTransitionName = ''; el.removeAttribute('data-vt'); }); });
  }

  // (Fond teinté selon le projet : retiré à la demande de Kilian, le fond reste blanc.)
  const teinter = () => {};

  // ---------- Liste des travaux ----------
  const corps = $('.travaux-corps'), liste = $('.liste-series');
  const series = $$('.serie');
  if (corps && !corps.classList.contains('au-defilement') && souris) {
    series.forEach(s => s.addEventListener('pointerenter', () => teinter(s.dataset.couleur)));
    liste.addEventListener('pointerleave', () => teinter());
  }
  // Mode souris (ordi) : la photo survolée suit doucement la souris
  if (corps && !corps.classList.contains('au-defilement') && souris) {
    let cible = innerHeight / 2, actuel = cible, anim = 0;
    const suivre = () => { actuel += (cible - actuel) * .12; liste.style.setProperty('--vy', actuel.toFixed(1) + 'px'); anim = Math.abs(cible - actuel) > .5 ? requestAnimationFrame(suivre) : 0; };
    liste.addEventListener('pointermove', e => { cible = e.clientY; if (calme) liste.style.setProperty('--vy', cible + 'px'); else if (!anim) anim = requestAnimationFrame(suivre); });
  }
  // Mode défilement : le projet qui passe au milieu de l'écran s'allume et montre sa photo
  let allumerSelonDefilement = () => {};
  let allumerSerie = () => {}, verrou = false; // verrou : garde le projet choisi après « Voir plus » jusqu'au prochain geste
  if (corps && corps.classList.contains('au-defilement')) {
    const apercu = $('.apercu', corps), items = $$('.apercu-item', corps), filtresEl = $('.filtres');
    let courant = null;
    const allumer = li => {
      if (li === courant) return;
      courant = li;
      teinter(li && li.dataset.couleur);
      series.forEach(s => s.classList.toggle('allume', s === li));
      items.forEach(it => {
        const on = li && it.dataset.n === li.dataset.n;
        it.classList.toggle('allume', on);
        const v = $('video', it);
        if (!v || tel || calme) return;
        if (on) {
          const img = $('img', it);
          const caler = () => Object.assign(v.style, { left: img.offsetLeft + 'px', top: img.offsetTop + 'px', width: img.offsetWidth + 'px', height: img.offsetHeight + 'px' });
          caler();
          if (!v.src) { v.src = v.dataset.src; v.addEventListener('canplay', () => { caler(); v.classList.add('prete'); }, { once: true }); }
          v.play().catch(() => {});
        } else v.pause();
      });
    };
    // Ordi : quand la souris est sur la liste, c'est le projet sous la souris qui s'allume
    // (en faisant défiler, il change tout seul puisque la liste glisse sous la souris).
    // Souris sortie de la liste : le projet reste allumé, puis au défilement c'est celui du milieu de l'écran.
    let mx = -1, my = -1;
    const sousSouris = () => {
      if (!souris || tel || mx < 0) return undefined;
      const el = document.elementFromPoint(mx, my);
      if (!el || !liste.contains(el)) return undefined;
      const li = el.closest('.serie');
      return li && !li.hidden ? li : courant;
    };
    if (souris) {
      addEventListener('pointermove', e => { if (tel) return; if (verrou && Math.hypot(e.clientX - mx, e.clientY - my) < 12) return; verrou = false; mx = e.clientX; my = e.clientY; const li = sousSouris(); if (li !== undefined) allumer(li); }, { passive: true });
      document.documentElement.addEventListener('pointerleave', () => { mx = -1; });
    }
    allumerSerie = allumer;
    const deverrouiller = () => { verrou = false; };
    ['wheel', 'touchstart', 'keydown'].forEach(ev => addEventListener(ev, deverrouiller, { passive: true }));
    allumerSelonDefilement = () => {
      if (verrou) return;
      const li = sousSouris();
      if (li !== undefined) return allumer(li);
      const visibles = series.filter(s => !s.hidden && !s.classList.contains('en-trop'));
      if (!visibles.length) return allumer(null);
      if (pile && filtresEl) corps.style.setProperty('--filtres-h', filtresEl.offsetHeight + 'px');
      const h = innerHeight, rc = corps.getBoundingClientRect();
      // liste sortie de l'écran : plus rien d'allumé, le fond redevient blanc
      if (rc.bottom < h * .25 || rc.top > h * .8) return allumer(null);
      if (pile) {
        // Téléphone / tablette debout : la ligne de lecture est fixe, juste sous la photo collée en haut. Le projet allumé
        // est celui qui passe sous cette ligne, au rythme exact du doigt (sans accélération en fin de liste).
        const ligne = ligneLecture(apercu);
        const dernier = visibles[visibles.length - 1];
        return allumer(visibles.find(s => s.getBoundingClientRect().bottom >= ligne) || dernier);
      }
      // Ordi (souris hors de la liste) : la sélection avance d'un projet à la fois, au rythme du défilement.
      // Le premier projet s'allume quand il passe au milieu de l'écran, le dernier au plus tard quand la page est
      // tout en bas : si la page ne peut pas descendre assez, le trajet restant est partagé régulièrement entre les projets.
      const centre = s => { const r = s.getBoundingClientRect(); return r.top + r.height / 2; };
      const cPremier = centre(visibles[0]), cDernier = centre(visibles[visibles.length - 1]);
      const a = cPremier - h / 2, b = Math.min(cDernier - h / 2, document.documentElement.scrollHeight - h - scrollY);
      const t = b > a ? Math.min(1, Math.max(0, -a / (b - a))) : (a <= 0 ? 1 : 0);
      const ligne = cPremier + t * (cDernier - cPremier);
      let meilleur = visibles[0], d = Infinity;
      visibles.forEach(s => { const r = s.getBoundingClientRect(); const dd = Math.abs(r.top + r.height / 2 - ligne); if (dd < d) { d = dd; meilleur = s; } });
      allumer(meilleur);
    };
    auDefilementListe.push(allumerSelonDefilement);
  }

  // Ligne de lecture sous la photo collée (téléphone, tablette debout) : juste sous le fondu qui prolonge la photo,
  // pour que le projet allumé soit toujours le premier titre bien lisible, pas celui à moitié effacé par le fondu.
  function ligneLecture(apercu) {
    const fondu = parseFloat(getComputedStyle(apercu, '::after').height) || 0;
    return (parseFloat(getComputedStyle(apercu).top) || 0) + apercu.offsetHeight + fondu + 4;
  }

  // ---------- « Voir plus » : on n'affiche que les premiers projets (nombre réglé dans le CMS) ----------
  const limite = corps ? parseInt(corps.dataset.limite, 10) || 0 : 0;
  const voirPlus = $('.voir-plus');
  let montres = limite;
  const limiter = () => {
    if (!limite || !voirPlus) return;
    const dispo = series.filter(s => !s.hidden);
    dispo.forEach((s, k) => s.classList.toggle('en-trop', k >= montres));
    voirPlus.hidden = dispo.length <= montres;
  };
  if (voirPlus) voirPlus.addEventListener('click', () => {
    const avant = series.filter(s => !s.hidden && !s.classList.contains('en-trop')).length;
    montres += limite; limiter();
    const nouveaux = series.filter(s => !s.hidden).slice(avant, montres);
    nouveaux.forEach((s, k) => { s.classList.add('debloque', 'vu'); s.style.animationDelay = (k * 45) + 'ms'; });
    // On allume le premier projet qui vient d'apparaître, et on le garde jusqu'au prochain geste.
    if (!nouveaux.length || !corps.classList.contains('au-defilement')) return;
    verrou = true; allumerSerie(nouveaux[0]);
    // Téléphone : on amène ce projet juste sous la photo, là où la sélection se fait en défilant
    if (pile) {
      const apercu = $('.apercu', corps);
      const ligne = ligneLecture(apercu);
      scrollBy({ top: nouveaux[0].getBoundingClientRect().top - ligne + 2, behavior: calme ? 'auto' : 'smooth' });
    }
  });
  limiter();
  // ---------- Catégories : tri sans recharger la page ----------
  const filtres = $('.filtres');
  if (filtres) {
    const vide = $('.vide'), intros = $$('.rub-intro');
    const nomSite = ($('.logo') || {}).textContent || '', titreDepart = document.title, depuisRubrique = intros.some(it => !it.hidden);
    const appliquer = slug => {
      let n = 0;
      intros.forEach(it => {
        const on = it.dataset.rubrique === slug;
        if (on && it.hidden) { it.classList.remove('entre'); void it.offsetWidth; it.classList.add('entre'); }
        it.hidden = !on;
      });
      const intro = intros.find(it => it.dataset.rubrique === slug);
      document.title = intro ? intro.dataset.titre + ' · ' + nomSite.trim() : (depuisRubrique ? nomSite.trim() : titreDepart);
      series.forEach(s => { const ok = !slug || s.dataset.rubriques.split(' ').includes(slug); s.hidden = !ok; if (ok) { n++; s.classList.add('vu'); } });
      if (vide) vide.hidden = n > 0;
      $$('.filtre', filtres).forEach(f => f.classList.toggle('actif', (f.dataset.rubrique || '') === slug));
      montres = limite; limiter();
      allumerSelonDefilement();
    };
    document.addEventListener('click', e => {
      const a = e.target.closest('a[data-rubrique], button[data-rubrique]');
      if (!a || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      if (a.classList.contains('actif')) return;
      series.forEach((x, k) => { x.style.viewTransitionName = 'serie-' + k; });
      const t = transition(() => appliquer(a.dataset.rubrique), 'tri');
      const nettoyer = () => series.forEach(x => { x.style.viewTransitionName = ''; });
      t ? t.finished.finally(nettoyer) : nettoyer();
      // on remonte en haut de la liste si on l'avait dépassé
      const haut = $('#travaux');
      if (haut && haut.getBoundingClientRect().top < -40) haut.scrollIntoView({ behavior: calme ? 'auto' : 'smooth' });
      // l'adresse suit la catégorie : on peut la copier et l'envoyer, elle ouvre la même chose
      history.replaceState(null, '', a.dataset.rubrique ? a.getAttribute('href') : '/#travaux');
    });
  }

  // ---------- Bouton « Travaux » (barre du haut, menu) : on arrive sur la liste avec le premier projet allumé ----------
  // Ordi : la page s'arrête pile quand le premier projet passe au milieu de l'écran (la ligne de sélection),
  // le titre « Travaux » reste visible au-dessus, et la sélection continue normalement en descendant.
  const surTravaux = (doux, e) => {
    const premier = series.find(s => !s.hidden && !s.classList.contains('en-trop'));
    if (!premier || !corps.classList.contains('au-defilement')) return;
    verrou = true; allumerSerie(premier); // gardé pendant la descente jusqu'au prochain geste
    if (pile) return; // téléphone, tablette debout : le saut normal en haut de la liste suffit
    if (e) e.preventDefault();
    const r = premier.getBoundingClientRect(), haut = $('#travaux').getBoundingClientRect().top + scrollY;
    const cible = Math.min(haut, scrollY + r.top + r.height / 2 - innerHeight / 2);
    scrollTo({ top: Math.max(0, cible), behavior: doux && !calme ? 'smooth' : 'instant' });
    if (e) history.replaceState(null, '', '/#travaux');
  };
  if (corps && $('#travaux')) {
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href$="#travaux"]');
      if (!a || a.dataset.rubrique !== undefined || e.metaKey || e.ctrlKey || e.shiftKey) return;
      surTravaux(true, e);
    });
    if (location.hash === '#travaux') requestAnimationFrame(() => surTravaux(false));
  }

  // ---------- Vidéo de couverture (si réglée dans le CMS) ----------
  $$('.couverture-video').forEach(v => {
    if (calme || (tel && !v.hasAttribute('data-telephone'))) return;
    v.src = v.dataset.src;
    v.addEventListener('canplay', () => { v.classList.add('prete'); v.play().catch(() => {}); }, { once: true });
  });

  // ---------- Lecteur vidéo : la vidéo ne se charge qu'au clic ----------
  // Instagram : la page du post annonce sa hauteur, le cadre la suit. Sans nouvelles (bloqueur, panne), un lien prend le relais.
  const fermerInsta = l => { l.style.height = ''; l.classList.remove('mesure'); const s = $('.insta-secours', l.parentNode); if (s) s.remove(); };
  addEventListener('message', e => {
    if (e.origin !== 'https://www.instagram.com') return;
    const l = $$('.lecteur.lance[data-insta]').find(x => { const f = $('iframe', x); return f && f.contentWindow === e.source; });
    if (!l) return;
    let d = e.data;
    try { if (typeof d === 'string') d = JSON.parse(d); } catch { return; }
    const h = d && d.type === 'MEASURE' && d.details && Number(d.details.height);
    if (h > 100 && h < 3000) { fermerInsta(l); l.classList.add('mesure'); l.style.height = Math.ceil(h) + 'px'; }
  });
  $$('.lecteur').forEach(l => {
    const lancer = () => {
      if (l.classList.contains('lance')) return;
      // Une seule vidéo à la fois : les autres s'arrêtent
      $$('.lecteur.lance').forEach(a => {
        const va = $('video', a), fa = $('iframe', a);
        if (va) va.pause();
        if (fa) { fa.remove(); a.classList.remove('lance'); if (a.dataset.insta) fermerInsta(a); }
      });
      l.classList.add('lance');
      if (l.matches(':hover')) html.classList.add('curseur-dehors');
      const v = $('video', l);
      if (v) { v.controls = true; if (v.currentTime) v.currentTime = 0; v.play().catch(() => {}); return; }
      if (l.dataset.embed) {
        const f = document.createElement('iframe');
        f.src = l.dataset.embed; f.allow = 'autoplay; fullscreen; picture-in-picture'; f.allowFullscreen = true; f.title = 'Vidéo';
        if (l.dataset.insta) {
          f.title = 'Instagram';
          setTimeout(() => {
            if (!f.isConnected || l.classList.contains('mesure') || $('.insta-secours', l.parentNode)) return;
            const p = document.createElement('p'), a = document.createElement('a');
            p.className = 'insta-secours'; a.href = l.dataset.embed.replace(/embed\/$/, ''); a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Ouvrir sur Instagram';
            p.append(a); l.after(p);
          }, 6000);
        }
        l.append(f);
      }
    };
    l.addEventListener('click', lancer);
    l.lancer = lancer;
    const v = $('video', l);
    if (v) v.addEventListener('play', () => $$('.lecteur video').forEach(a => { if (a !== v) a.pause(); }));
    // YouTube n'a pas toujours la grande vignette : il renvoie alors une image grise de 120 px, on prend la petite
    const a = $('.lecteur-affiche', l);
    if (a && a.src.includes('/maxresdefault.jpg')) {
      const petite = () => { a.src = a.src.replace('maxresdefault', 'hqdefault'); };
      const verifier = () => { if (a.naturalWidth && a.naturalWidth <= 120) petite(); };
      a.addEventListener('error', petite, { once: true });
      a.complete ? verifier() : a.addEventListener('load', verifier, { once: true });
    }
  });
  // Bouton « Regarder la vidéo » de la couverture : descend jusqu'au lecteur et lance la vidéo
  $$('[data-lancer]').forEach(b => b.addEventListener('click', e => {
    const l = $('.lecteur:not([data-insta=post])');
    if (!l) return;
    e.preventDefault();
    l.scrollIntoView({ behavior: calme ? 'auto' : 'smooth', block: 'center' });
    if (l.lancer) l.lancer();
  }));

  // ---------- Extraits en boucle : chargés un peu avant d'arriver à l'écran, lus seulement quand on les voit ----------
  // Un clic met en pause et relance. Si l'appareil refuse la lecture automatique (mouvements réduits, économie
  // de données, iPhone en mode économie d'énergie), la première image reste avec un bouton lecture.
  const econome = calme || !!(navigator.connection && navigator.connection.saveData);
  const boucles = $$('.boucle').map(b => {
    const v = $('video', b), bt = $('.boucle-bouton', b), im = $('img', b), fig = b.closest('.extrait');
    const o = { b, visible: false, arret: econome };
    const proportion = (l, h) => { if (l && h && !fig.style.getPropertyValue('--r')) fig.style.setProperty('--r', (l / h).toFixed(4)); };
    if (im) { const f = () => proportion(im.naturalWidth, im.naturalHeight); im.complete ? f() : im.addEventListener('load', f, { once: true }); }
    v.muted = true; // Safari ne lit pas toujours l'attribut à temps
    v.addEventListener('loadedmetadata', () => proportion(v.videoWidth, v.videoHeight), { once: true });
    v.addEventListener('playing', () => b.classList.add('prete'));
    o.charger = () => { if (v.src) return; v.preload = 'auto'; v.src = tel ? v.dataset.tel : v.dataset.src; };
    o.montrer = () => { b.classList.toggle('arret', o.arret); bt.setAttribute('aria-label', o.arret ? bt.dataset.lire : bt.dataset.pause); };
    o.suivre = () => {
      if (!o.visible || o.arret) { if (!v.paused) v.pause(); return; }
      o.charger();
      if (v.paused) v.play().catch(e => { if (e.name === 'NotAllowedError') { o.arret = true; o.montrer(); } });
    };
    bt.addEventListener('click', () => { o.arret = !o.arret; o.visible = true; o.montrer(); o.suivre(); });
    o.montrer();
    return o;
  });
  if (boucles.length) {
    const de = el => boucles.find(o => o.b === el);
    const proche = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { proche.unobserve(e.target); if (!econome) de(e.target).charger(); } }), { rootMargin: '100% 50%' });
    const visible = new IntersectionObserver(es => es.forEach(e => { const o = de(e.target); o.visible = e.isIntersecting; o.suivre(); }), { threshold: .15 });
    boucles.forEach(o => { proche.observe(o.b); visible.observe(o.b); });
    // Retour sur l'onglet ou sur la page : Safari laisse parfois la vidéo arrêtée
    const reprendre = () => { if (!document.hidden) boucles.forEach(o => o.suivre()); };
    document.addEventListener('visibilitychange', reprendre);
    addEventListener('pageshow', reprendre);
  }

  // ---------- Visionneuse : la photo s'agrandit depuis sa place (ordi), et y retourne ----------
  // Trois diapositives côte à côte (précédente, actuelle, suivante) sur une piste qui suit le doigt
  // et glisse jusqu'à la photo voisine. Les voisines sont chargées à l'avance : jamais de vide entre deux photos.
  const vis = $('.visionneuse');
  const imgsSerie = $$('.photo img');
  if (vis && imgsSerie.length) {
    const piste = $('.v-piste', vis), compteur = $('.v-compteur', vis);
    const n = imgsSerie.length;
    let diapos = $$('.v-diapo', vis); // ordre affiché : [précédente, actuelle, suivante]
    let i = 0, occupe = false;
    vis.classList.toggle('seule', n < 2);
    const mod = k => (k % n + n) % n;
    const vImg = () => $('img', diapos[1]);
    // Montre tout de suite la version déjà chargée sur la page, puis passe à la bonne définition quand elle est prête
    const remplir = (diapo, k) => {
      const img = $('img', diapo), src = imgsSerie[k];
      if (img.dataset.k === String(k)) return;
      img.dataset.k = k;
      img.srcset = '';
      img.src = src.currentSrc || src.src;
      const set = src.getAttribute('srcset');
      if (!set) return;
      const hd = new Image();
      hd.sizes = '100vw'; hd.srcset = set; hd.src = src.src;
      const poser = () => { if (img.dataset.k === String(k)) { img.sizes = '100vw'; img.srcset = set; } };
      hd.decode ? hd.decode().then(poser, poser) : (hd.onload = poser);
    };
    const placer = () => {
      remplir(diapos[1], i); remplir(diapos[0], mod(i - 1)); remplir(diapos[2], mod(i + 1));
      if (compteur) compteur.textContent = (i + 1) + ' / ' + n;
    };
    const decaler = (px, anime) => {
      piste.classList.toggle('anime', !!anime);
      piste.style.transform = 'translate3d(calc(-100% + ' + px + 'px), 0, 0)';
    };
    // Glisse d'une photo (d = 1 suivante, -1 précédente), puis remet la piste au centre sans que ça se voie
    const aller = d => {
      if (n < 2 || occupe) return;
      occupe = true;
      let secours;
      const fini = e => {
        if (e && e.target !== piste) return;
        piste.removeEventListener('transitionend', fini); clearTimeout(secours);
        if (d > 0) piste.appendChild(diapos[0]); else piste.prepend(diapos[2]);
        diapos = $$('.v-diapo', vis);
        i = mod(i + d); placer();
        decaler(0, false);
        occupe = false;
      };
      if (calme) return fini();
      secours = setTimeout(fini, 700);
      piste.addEventListener('transitionend', fini);
      decaler(-d * piste.clientWidth, true);
    };
    const ouvrir = k => {
      const src = imgsSerie[k];
      if (effets) src.style.viewTransitionName = 'zoom';
      transition(async () => {
        src.style.viewTransitionName = '';
        i = k; placer(); decaler(0, false);
        vis.hidden = false; html.classList.add('visionneuse-ouverte');
        try { await vImg().decode(); } catch (_) {}
        if (effets) vImg().style.viewTransitionName = 'zoom';
      });
    };
    const fermer = () => {
      if (vis.hidden) return;
      const cible = imgsSerie[i];
      const t = transition(() => {
        vImg().style.viewTransitionName = '';
        vis.hidden = true; html.classList.remove('visionneuse-ouverte');
        cible.closest('.planche').classList.add('vu');
        const r = cible.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) cible.scrollIntoView({ block: 'center', behavior: 'instant' });
        if (effets) cible.style.viewTransitionName = 'zoom';
      });
      const nettoyer = () => { cible.style.viewTransitionName = ''; };
      t ? t.finished.finally(nettoyer) : nettoyer();
    };
    imgsSerie.forEach((img, k) => img.closest('.photo').addEventListener('click', () => ouvrir(k)));
    $('.v-fermer', vis).addEventListener('click', fermer);
    $('.v-prec', vis).addEventListener('click', () => aller(-1));
    $('.v-suiv', vis).addEventListener('click', () => aller(1));
    document.addEventListener('keydown', e => {
      if (vis.hidden) return;
      if (e.key === 'Escape') fermer();
      if (e.key === 'ArrowLeft') aller(-1);
      if (e.key === 'ArrowRight') aller(1);
    });
    // Au doigt : la photo suit le doigt ; lâchée assez loin (ou d'un geste vif) elle part, sinon elle revient.
    // Glisser vers le bas ferme la visionneuse.
    let x0 = null, y0 = 0, t0 = 0, sens = null, dx = 0;
    vis.addEventListener('touchstart', e => {
      if (e.touches.length > 1 || occupe) { x0 = null; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); sens = null; dx = 0;
    }, { passive: true });
    vis.addEventListener('touchmove', e => {
      if (x0 === null) return;
      if (e.touches.length > 1) { if (sens === 'x') decaler(0, true); x0 = null; return; }
      const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
      if (!sens && Math.abs(mx) + Math.abs(my) > 8) sens = Math.abs(mx) > Math.abs(my) ? 'x' : 'y';
      if (sens === 'x' && n > 1) { dx = mx; decaler(dx, false); }
    }, { passive: true });
    vis.addEventListener('touchend', e => {
      if (x0 === null) return;
      const dy = e.changedTouches[0].clientY - y0, dt = Math.max(1, Date.now() - t0);
      x0 = null;
      if (sens === 'x' && n > 1) {
        const vif = Math.abs(dx) / dt > .45 && Math.abs(dx) > 30;
        if (Math.abs(dx) > piste.clientWidth * .2 || vif) aller(dx < 0 ? 1 : -1);
        else decaler(0, true);
      } else if (sens === 'y' && dy > 80) fermer();
    });
    vis.addEventListener('touchcancel', () => { if (x0 !== null && sens === 'x') decaler(0, true); x0 = null; });
  }

  // ---------- Crédits très longs : repliés, un bouton déroule tout ----------
  const pli = $('.credits-pli'), toutCredits = $('.credits-tout');
  if (pli && pli.scrollHeight > innerHeight * .8) {
    pli.style.maxHeight = Math.round(innerHeight * .45) + 'px';
    pli.classList.add('plie'); toutCredits.hidden = false;
    toutCredits.addEventListener('click', () => {
      pli.classList.add('bouge'); pli.classList.remove('plie');
      pli.style.maxHeight = pli.scrollHeight + 'px';
      toutCredits.setAttribute('aria-expanded', 'true'); toutCredits.hidden = true;
      setTimeout(() => { pli.style.maxHeight = ''; pli.classList.remove('bouge'); }, calme ? 0 : 850); // la hauteur redevient libre (rotation de l'écran)
    }, { once: true });
  }

  // ---------- Feuilleter la série : petit repère en bas (photo 3 / 14, précédente, suivante) ----------
  const feuil = $('.feuilleter');
  if (feuil && imgsSerie.length) {
    const figs = imgsSerie.map(img => img.closest('.photo'));
    const num = $('.f-num', feuil), prec = $('.f-prec', feuil), suiv = $('.f-suiv', feuil), fin = $('.videos-apres, .credits, .meme-client, .fin');
    let actuelle = 0;
    const centre = f => { const r = f.getBoundingClientRect(); return r.top + r.height / 2; };
    const maj = () => {
      const h = innerHeight;
      const premiere = figs[0].getBoundingClientRect().top, finTop = fin ? fin.getBoundingClientRect().top : Infinity;
      feuil.classList.toggle('visible', premiere < h * .7 && finTop > h * .55);
      let k = 0, d = Infinity;
      figs.forEach((f, j) => { const dd = Math.abs(centre(f) - h / 2); if (dd < d) { d = dd; k = j; } });
      actuelle = k; num.textContent = k + 1;
      prec.disabled = k === 0;
    };
    const aller = d => {
      const k = actuelle + d;
      if (k >= figs.length) { if (fin) fin.scrollIntoView({ behavior: calme ? 'auto' : 'smooth' }); return; }
      if (k < 0) return;
      const f = figs[k], r = f.getBoundingClientRect();
      scrollTo({ top: scrollY + r.top + r.height / 2 - innerHeight / 2, behavior: calme ? 'auto' : 'smooth' });
    };
    prec.addEventListener('click', () => aller(-1));
    suiv.addEventListener('click', () => aller(1));
    document.addEventListener('keydown', e => {
      if ((vis && !vis.hidden) || e.target.closest('input, textarea')) return;
      if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); aller(1); }
      if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); aller(-1); }
    });
    auDefilementListe.push(maj);
  }

  auDefilement();

  // ---------- Curseur personnalisé (ordi avec souris) : petit point en couleur inversée ----------
  // Il grossit un peu sur ce qui se clique, et devient une barre sur les champs de texte.
  // Sur une vidéo lancée il s'efface et laisse la souris normale : la page ne reçoit plus les mouvements
  // faits dans un lecteur YouTube ou Vimeo, le point resterait figé au bord.
  const curseur = $('.curseur');
  if (curseur && souris && !calme) {
    let actif = false;
    const surVideo = t => !!(t.closest && t.closest('.lecteur.lance, iframe'));
    addEventListener('pointerover', e => { if (surVideo(e.target)) html.classList.add('curseur-dehors'); }, { passive: true });
    addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      curseur.style.setProperty('--cx', e.clientX + 'px'); curseur.style.setProperty('--cy', e.clientY + 'px');
      if (!actif) { actif = true; html.classList.add('curseur-actif'); }
      const t = e.target.closest ? e.target : document.body;
      html.classList.toggle('curseur-dehors', surVideo(t));
      const champ = t.closest('input:not([type=checkbox]):not([type=radio]):not([type=submit]), textarea');
      const lien = !champ && t.closest('a, button, label, select, .photo, .lecteur, [role=button]');
      html.classList.toggle('curseur-texte', !!champ);
      html.classList.toggle('curseur-lien', !!lien);
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => html.classList.add('curseur-dehors'));
    addEventListener('blur', () => html.classList.add('curseur-dehors'));
    addEventListener('pointerdown', () => html.classList.add('curseur-presse'));
    addEventListener('pointerup', () => html.classList.remove('curseur-presse'));
  }

  // ---------- Instagram (page Contact) : tes derniers posts, si un flux Behold est réglé dans le CMS ----------
  $$('.insta-bloc[data-flux]').forEach(async bloc => {
    try {
      const r = await fetch(bloc.dataset.flux);
      if (!r.ok) return;
      const j = await r.json();
      const posts = (Array.isArray(j) ? j : j.posts || []).slice(0, 4);
      const imgs = $$('.insta-photos img', bloc);
      posts.forEach((p, k) => {
        const url = (p.sizes && (p.sizes.small || p.sizes.medium || {}).mediaUrl) || p.thumbnailUrl || (p.mediaType !== 'VIDEO' && p.mediaUrl);
        if (!url || !imgs[k]) return;
        imgs[k].removeAttribute('srcset'); imgs[k].src = url;
      });
    } catch (_) {}
  });

  // ---------- Photos et vidéos : pas de clic droit ni de glisser (simple dissuasion) ----------
  const protege = t => t.closest && (t.closest('img, video, figure, .couverture, .apercu, .visionneuse, .lecteur, .insta-photos') || (t.querySelector && t.querySelector(':scope > img')));
  document.addEventListener('contextmenu', e => { if (protege(e.target)) e.preventDefault(); });
  document.addEventListener('dragstart', e => { if (protege(e.target)) e.preventDefault(); });

  // ---------- Boutique : lien dans le menu, bandeau et bloc d'accueil pendant une vente (réglés dans /g/boutique) ----------
  const ital = (el, t) => t.split(/\*([^*]+)\*/).forEach((m, k) => { if (!m) return; if (k % 2) { const em = document.createElement('em'); em.textContent = m; el.append(em); } else el.append(m); });
  const vitrine = d => {
    const v = d && d.vente && !(d.vente.fin && Date.parse(d.vente.fin) < Date.now()) ? d.vente : null;
    html.classList.toggle('avec-boutique', !!(d && d.menu));
    html.classList.toggle('avec-bandeau', !!(v && v.bandeau));
    const b = $('[data-bandeau]');
    if (b && v && v.bandeau) { b.href = v.lien; $('span', b).textContent = v.bandeau; }
    const bloc = $('[data-vente]'), a = v && v.accueil;
    if (!bloc) return;
    bloc.hidden = !a;
    if (!a) return;
    const cree = (nom, classe, texte) => { const el = document.createElement(nom); if (classe) el.className = classe; if (texte) el.textContent = texte; return el; };
    const lien = cree('a', 'vente-lien'), texte = cree('div', 'vente-texte');
    lien.href = v.lien;
    if (a.image) {
      const cadre = cree('span', 'vente-photo' + (a.image.h > a.image.l ? ' haute' : '')), img = cree('img');
      img.width = a.image.l; img.height = a.image.h; img.alt = ''; img.loading = 'lazy'; img.src = a.image.src;
      cadre.append(img); lien.append(cadre);
    }
    texte.append(cree('h2', 'vente-titre', a.titre));
    if (a.texte) { const p = cree('p', 'vente-phrase'); ital(p, a.texte); texte.append(p); }
    const infos = [a.infos, v.fin && "jusqu'au " + new Date(v.fin).toLocaleDateString('fr-CH', { day: 'numeric', month: 'long', timeZone: 'Europe/Zurich' })].filter(Boolean).join(', ');
    if (infos) texte.append(cree('p', 'vente-infos', infos[0].toUpperCase() + infos.slice(1)));
    texte.append(cree('span', 'bouton-plein', a.bouton));
    lien.append(texte); bloc.replaceChildren(lien);
  };
  let connue = null;
  try { connue = localStorage.getItem('ka_vitrine'); if (connue) vitrine(JSON.parse(connue)); } catch (_) {}
  fetch('/boutique/api/vitrine').then(r => (r.ok ? r.text() : Promise.reject())).then(t => {
    if (t === connue) return;
    vitrine(JSON.parse(t));
    try { localStorage.setItem('ka_vitrine', t); } catch (_) {}
  }).catch(() => {}); // pas de boutique à cette adresse : le site reste comme avant

  // ---------- Formulaire de contact (Web3Forms) : envoi sans quitter la page ----------
  // Arrivée depuis une catégorie (/contact/?categorie=Street) : le message et l'objet sont préremplis
  const catDemande = new URLSearchParams(location.search).get('categorie');
  if (catDemande) $$('.formulaire[action]').forEach(f => {
    const m = $('textarea[name=message]', f), o = $('input[name=subject]', f);
    if (m && !m.value) m.value = 'Bonjour, je vous contacte pour un projet ' + catDemande + '. ';
    if (o) o.value = 'Demande : ' + catDemande;
  });
  $$('.formulaire[action]').forEach(f => {
    const etat = $('.formulaire-etat', f);
    f.addEventListener('submit', async e => {
      e.preventDefault();
      if (f.classList.contains('envoi')) return;
      f.classList.add('envoi'); etat.textContent = '…';
      try {
        const donnees = Object.fromEntries(new FormData(f));
        if (donnees.botcheck) { f.reset(); etat.textContent = f.dataset.ok; return; }
        const poster = async adresse => {
          const r = await fetch(adresse, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(donnees) });
          const j = await r.json().catch(() => ({}));
          if (!r.ok || String(j.success) === 'false') throw new Error(j.erreur || j.message || r.status);
          return j;
        };
        // Tant que Resend n'est pas relié, le serveur renvoie vers Web3Forms
        const { relais } = await poster(f.action);
        if (relais) await poster(relais);
        f.reset(); etat.textContent = f.dataset.ok;
      } catch (er) {
        const raison = String(er && er.message || '');
        etat.textContent = f.dataset.erreur + (raison ? ' (' + raison + ')' : '');
      } finally { f.classList.remove('envoi'); }
    });
  });
})();
