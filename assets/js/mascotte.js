// ═════════ Trait « fait main » : le contour tremble et le corps ondule comme un fluide ═════════
(() => {
  if (!document.documentElement.classList.contains('anim')) return;
  const bruits = [...document.querySelectorAll('.m-bruit')];
  const blobs = [...document.querySelectorAll('.m-blob')];
  if (!blobs.length) return;
  // Le trait « bouillonne » comme dans un dessin animé (8 images par seconde)
  let graine = 1;
  setInterval(() => { graine = graine % 5 + 1; bruits.forEach(b => b.setAttribute('seed', graine)); }, 125);
  // Le corps : une forme ronde mais molle, qui respire
  const N = 9, phases = Array.from({ length: N }, () => Math.random() * Math.PI * 2), vitesses = Array.from({ length: N }, () => 0.6 + Math.random() * 0.8);
  const forme = t => {
    const pts = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 - Math.PI / 2;
      const r = 45 + Math.sin(t * vitesses[i] + phases[i]) * 2.2;
      pts.push([50 + Math.cos(a) * r, 50 + Math.sin(a) * r]);
    }
    // Courbe lisse qui passe par tous les points (Catmull-Rom)
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < N; i++) {
      const p0 = pts[(i - 1 + N) % N], p1 = pts[i], p2 = pts[(i + 1) % N], p3 = pts[(i + 2) % N];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return d + 'Z';
  };
  const anime = ms => { const d = forme(ms / 1000); blobs.forEach(b => b.setAttribute('d', d)); requestAnimationFrame(anime); };
  requestAnimationFrame(anime);
})();

// ═════════ Le bonhomme orange ═════════
// Ordinateur : il remplace la souris et réagit à tout ce qu'on survole.
// Téléphone : il est posé en bas à droite et réagit au toucher et au défilement.
(() => {
  const html = document.documentElement;
  const m = document.querySelector('.mascotte');
  if (!m) return;
  // « Réduire les animations » activé : il reste là, mais calme (pas de rebonds, saltos ni tournis)
  const calme = !html.classList.contains('anim');
  if (calme) html.classList.add('calme');
  const corps = m.querySelector('.m-corps');
  const bulle = m.querySelector('.m-bulle');
  const pupilles = [...m.querySelectorAll('.m-pupille')];
  const souris = matchMedia('(hover: hover) and (pointer: fine)').matches;
  html.classList.add('a-mascotte', souris ? 'souris' : 'tactile');

  const SEL = {
    regarde: '.carte a, .projet-suivant',
    zoom: '.galerie-item',
    contact: '.pied-mail, .contact-mail, .chantier-mail, .bouton, a[href^="mailto:"]',
    fleche: '.indice-scroll',
    tele: '.video',
    // Il se fond dans l'élément survolé, qui s'allume à sa place
    fond: '.logo, .hero h1, .lien-insta, .lien-insta-contact, a[href*="instagram.com"], .bascule-mode, .menu-bouton, .nav a, .filtre, .pied-liens a, .lien-rubrique, .chantier-liens a, .hero-une, .vide a, .projet-texte a, .rubrique-texte a, .badge-beta',
  };
  const TAILLES = { regarde: 84, zoom: 70, contact: 64, tele: 58 };
  const hasard = l => l[Math.floor(Math.random() * l.length)];
  // Ses phrases viennent du CMS (🧩 Textes communs → 🧡 Phrases du bonhomme) ; une au hasard s'il y en a plusieurs
  const PHRASES = window.BONHOMME || {};
  const phrase = (cle, defaut) => { const v = PHRASES[cle]; const l = (Array.isArray(v) ? v : [v]).filter(x => x && String(x).trim()); return l.length ? String(hasard(l)) : defaut; };
  // Une info sur le projet (rôle, client ou année), écrite sur la vignette
  const infoProjet = el => { const a = el && (el.matches('a') ? el : el.querySelector('a')); return (a && a.dataset.info) || ''; };
  // Clin d'œil
  const clin = () => { m.classList.remove('clin'); void m.offsetWidth; m.classList.add('clin'); clearTimeout(clin.t); clin.t = setTimeout(() => m.classList.remove('clin'), 900); };

  let mode = '', cible = null;
  const dire = (texte, duree) => {
    if (!texte) { m.classList.remove('parle'); return; }
    bulle.textContent = texte; m.classList.add('parle');
    clearTimeout(dire.t);
    if (duree) dire.t = setTimeout(() => m.classList.remove('parle'), duree);
  };
  const humeur = h => { if (h) m.dataset.humeur = h; else delete m.dataset.humeur; };
  const changerMode = (nouveau, el) => {
    if (nouveau === mode && el === cible) return;
    if (cible) cible.classList.remove('m-hote', 'm-hote-point');
    mode = nouveau; cible = el;
    if (el && nouveau === 'fond') el.classList.add('m-hote');
    if (nouveau) m.dataset.mode = nouveau; else delete m.dataset.mode;
    const t = TAILLES[nouveau] || (souris ? 40 : 54);
    m.style.setProperty('--t-bulle', (t / 2) + 'px');
    humeur(nouveau === 'regarde' || nouveau === 'zoom' || nouveau === 'tele' ? 'oh' : nouveau === 'contact' ? 'bisou' : '');
    if (nouveau === 'regarde') dire(infoProjet(el));
    else if (nouveau === 'zoom') dire(phrase('photo', 'Zoom'));
    else if (nouveau === 'contact') dire(phrase('contact', 'Écris-moi !'));
    else if (nouveau === 'tele') dire(phrase('video', 'Popcorn ?'));
    else if (nouveau === 'fleche') dire(phrase('fleche', 'Par là ↓'));
    else dire('');
  };

  // Cligne des yeux de temps en temps
  const cligner = () => { m.classList.add('cligne'); setTimeout(() => m.classList.remove('cligne'), 140); setTimeout(cligner, 2500 + Math.random() * 3500); };
  setTimeout(cligner, 2000);

  // Regard : les pupilles se tournent vers un point de l'écran
  let regardX = 0, regardY = 0;
  const regarder = (dx, dy, force = 3.2) => {
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / 120) * force;
    regardX = dx / d * k; regardY = dy / d * k;
    pupilles.forEach(p => { p.style.transform = `translate(${regardX}px, ${regardY}px)`; });
  };

  // S'endort si rien ne bouge
  let minuterieDodo;
  const reveil = () => {
    if (mode === 'dort') { changerMode(''); dire(phrase('reveil', 'Hein ?'), 900); }
    clearTimeout(minuterieDodo);
    minuterieDodo = setTimeout(() => { if (!mode) changerMode('dort'); }, souris ? 9000 : 12000);
  };

  if (souris) {
    // ── Ordinateur : il suit la souris avec un peu de ressort ──
    let px = -200, py = -200, x = -200, y = -200, vx = 0, vy = 0, vu = false;
    try { const p = JSON.parse(sessionStorage.getItem('mascotte-pos')); if (p) { px = x = p.x; py = y = p.y; vu = true; } } catch (e) {}
    if (!vu) m.classList.add('cache');
    addEventListener('pagehide', () => { try { sessionStorage.setItem('mascotte-pos', JSON.stringify({ x: px, y: py })); } catch (e) {} });

    const boucle = t => {
      let tx = px, ty = py;
      if (mode === 'fond') {
        // Sur un lien, il devient un mini point rouge pile sous la souris : on sait toujours où on pointe
      } else if (mode === 'point' && cible) {
        // Aimanté par le point final (le <em>.</em>) : plus la souris s'en approche, plus il s'y colle,
        // et il suit de nouveau la souris dès qu'on s'en éloigne
        const em = cible.querySelector('em');
        if (em) {
          const r = em.getBoundingClientRect(), fs = parseFloat(getComputedStyle(em).fontSize) || 20;
          const dx = r.left + r.width / 2, dy = r.top + r.height * 0.74;
          const rayon = Math.max(60, fs * 0.8);
          const f = Math.min(1, Math.max(0, 1 - (Math.hypot(px - dx, py - dy) - rayon * 0.25) / rayon));
          const e = f * f * (3 - 2 * f);
          tx = px + (dx - px) * e; ty = py + (dy - py) * e;
          m.style.setProperty('--tp', (40 + (Math.max(16, fs * 0.3) - 40) * e).toFixed(1) + 'px');
          cible.classList.toggle('m-hote-point', e > 0.9);
        }
      }
      const raideur = mode === 'point' ? 0.16 : mode === 'fond' ? 0.6 : 0.28, amorti = mode === 'point' ? 0.6 : mode === 'fond' ? 0.2 : 0.45;
      const ax = (tx - x) * raideur, ay = (ty - y) * raideur;
      vx = vx * amorti + ax; vy = vy * amorti + ay;
      x += vx; y += vy;
      m.style.setProperty('--px', x.toFixed(1) + 'px');
      m.style.setProperty('--py', y.toFixed(1) + 'px');
      // S'étire dans le sens de la vitesse
      const v = Math.min(Math.hypot(vx, vy), 40);
      if (mode === 'point' || calme) {
        m.style.setProperty('--sx', 1); m.style.setProperty('--sy', 1); m.style.setProperty('--rot', '0deg');
      } else {
        const etire = v / 160;
        const horiz = Math.abs(vx) > Math.abs(vy);
        m.style.setProperty('--sx', (1 + (horiz ? etire : -etire * .6)).toFixed(3));
        m.style.setProperty('--sy', (1 + (horiz ? -etire * .6 : etire)).toFixed(3));
        m.style.setProperty('--rot', Math.max(-18, Math.min(18, vx * 0.7)).toFixed(1) + 'deg');
      }
      // Regard
      if ((mode === 'regarde' || mode === 'zoom' || mode === 'tele') && cible) {
        const r = cible.getBoundingClientRect();
        regarder(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
      } else if (mode === 'fleche') regarder(0, 100);
      else if (!mode) {
        // Regarde le projet le plus proche, sinon la direction du mouvement
        let proche = null, dmin = 170;
        for (const c of cartesVisibles) {
          const r = c.getBoundingClientRect();
          const dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom);
          const d = Math.hypot(dx, dy);
          if (d < dmin) { dmin = d; proche = r; }
        }
        if (proche) regarder(proche.left + proche.width / 2 - x, proche.top + proche.height / 2 - y, 3.6);
        else if (v > 1.5) regarder(vx, vy);
      }
      requestAnimationFrame(boucle);
    };
    let cartesVisibles = [];
    const majCartes = () => { cartesVisibles = [...document.querySelectorAll('.carte:not([hidden]) .carte-image, .projet-suivant')]; };
    majCartes(); setInterval(majCartes, 1500);
    requestAnimationFrame(boucle);

    // Souris secouée très vite : il a le tournis (tête qui tourne, yeux qui roulent) et sort une phrase drôle
    let traces = [], tours = [], capPrec = null, dernierVertige = -1e9, dernierePhraseV = '';
    const vertige = () => {
      if (document.body.classList.contains('page-perdu')) return;
      const t = performance.now();
      if (calme || t - dernierVertige < 3500 || (mode && mode !== 'dort')) return;
      dernierVertige = t;
      let p, essais = 0;
      do { p = phrase('vertige', 'Wouah, doucement !'); } while (p === dernierePhraseV && ++essais < 6);
      dernierePhraseV = p;
      m.classList.remove('etourdi'); void m.offsetWidth; m.classList.add('etourdi');
      dire(p, 1100);
      clearTimeout(vertige.t); vertige.t = setTimeout(() => m.classList.remove('etourdi'), 1000);
    };
    addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const t = e.timeStamp;
      if (traces.length) { const d = traces[traces.length - 1]; traces.push({ t, l: d.l + Math.hypot(e.clientX - px, e.clientY - py) }); } else traces.push({ t, l: 0 });
      while (traces.length && t - traces[0].t > 450) traces.shift();
      if (traces.length > 4 && traces[traces.length - 1].l - traces[0].l > 2000) { traces = []; tours = []; vertige(); }
      // Tourner en rond : on additionne les virages de la souris, environ deux tours complets en 1,6 s suffisent
      const seg = Math.hypot(e.clientX - px, e.clientY - py);
      if (seg > 3) {
        const cap = Math.atan2(e.clientY - py, e.clientX - px);
        if (capPrec !== null) {
          let da = cap - capPrec;
          if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
          tours.push({ t, da });
        }
        capPrec = cap;
      }
      while (tours.length && t - tours[0].t > 1600) tours.shift();
      if (Math.abs(tours.reduce((a, b) => a + b.da, 0)) > Math.PI * 3.6) { tours = []; traces = []; vertige(); }
      px = e.clientX; py = e.clientY;
      if (m.classList.contains('cache')) { m.classList.remove('cache'); if (!vu) { x = px; y = py; vu = true; } }
      reveil();
    }, { passive: true });
    // Une vidéo lancée est un cadre à part (YouTube / Vimeo) : la page ne voit plus la souris dedans.
    // En y entrant, il devient le petit point puis s'efface, la souris normale prend le relais ; il revient en sortant.
    const dansVideo = () => [...document.querySelectorAll('.video.en-lecture')].some(v => { const r = v.getBoundingClientRect(); return px >= r.left - 2 && px <= r.right + 2 && py >= r.top - 2 && py <= r.bottom + 2; });
    document.documentElement.addEventListener('mouseleave', e => {
      // Chrome envoie aussi ce signal en sortant d'une vidéo : on ne l'écoute que si la souris quitte vraiment la fenêtre
      if (e.relatedTarget || dansVideo()) return;
      m.classList.add('cache');
    });
    document.documentElement.addEventListener('mouseenter', () => m.classList.remove('cache'));

    // Les liens côte à côte (menu, catégories, bas de page) forment un groupe : dans les espaces entre eux,
    // il reste un point au lieu de redevenir bonhomme une fraction de seconde
    const GROUPES = '.nav, .filtres, .pied-liens, .entete-droite, .chantier-liens';
    // Page introuvable : le vrai bonhomme est dessiné sur la page, celui-ci reste un petit point
    const perdu = document.body.classList.contains('page-perdu');
    if (perdu) changerMode('fond', null);
    document.addEventListener('pointerover', e => {
      const el = e.target;
      if (perdu) { changerMode('fond', e.target.closest && e.target.closest(SEL.fond + ', .bouton')); return; }
      if (html.classList.contains('visionneuse-ouverte')) { changerMode('fond', null); return; }
      if (el.closest && el.closest('.video.en-lecture')) { changerMode('fond', null); m.classList.add('cache'); return; }
      if (mode === 'fond' && cible && el.closest && !el.closest(SEL.fond)) {
        const g = el.closest(GROUPES);
        if (g && g === cible.closest(GROUPES)) return;
      }
      for (const [nom, sel] of Object.entries(SEL)) {
        const c = el.closest && el.closest(sel);
        if (c) {
          changerMode(nom, c); return;
        }
      }
      changerMode('', null);
    });
    let zoomOuvert = false;
    new MutationObserver(() => {
      const z = html.classList.contains('visionneuse-ouverte');
      if (z !== zoomOuvert) { zoomOuvert = z; changerMode(z ? 'fond' : '', null); }
    }).observe(html, { attributes: true, attributeFilter: ['class'] });
    addEventListener('pointerdown', () => {
      // Un clic le réveille en sursaut, comme un tap sur téléphone
      if (mode === 'dort') { changerMode('', null); dire(phrase('reveil_tap', 'Quoi ? Où ?'), 1400); }
      reveil();
      m.classList.remove('clic'); void m.offsetWidth; m.classList.add('clic');
    });
    addEventListener('scroll', () => { if (mode === 'fond' || mode === 'point') return; reveil(); }, { passive: true });
    // Vidéos YouTube / Vimeo : un voile transparent par-dessus, pour qu'il suive la souris normalement et dise « Lecture ».
    // Au clic, la vidéo se lance et il s'efface (la vraie souris sert aux réglages du lecteur), puis revient en sortant.
    document.querySelectorAll('.video').forEach(v => {
      const iframe = v.querySelector('iframe');
      if (!iframe) return;
      const voile = document.createElement('button');
      voile.type = 'button'; voile.className = 'video-voile'; voile.setAttribute('aria-label', 'Lancer la vidéo');
      v.appendChild(voile);
      voile.addEventListener('click', () => {
        const u = new URL(iframe.src, location.href);
        u.searchParams.set('autoplay', '1');
        iframe.src = u.href;
        voile.remove(); v.classList.add('en-lecture');
        changerMode('', null); dire(''); m.classList.add('cache');
      });
      v.addEventListener('mouseleave', () => { if (v.classList.contains('en-lecture')) { m.classList.remove('cache'); changerMode('', null); } });
      v.addEventListener('mouseenter', () => { if (v.classList.contains('en-lecture')) { changerMode('fond', null); dire(''); m.classList.add('cache'); } });
    });
    reveil();
  } else {
    // ── Téléphone : compagnon en bas à droite, qui vient s'épingler au coin du projet à l'écran ──
    let dernierY = scrollY, attente = false, minuterieBond;
    let epingle = null, ox = 0, oy = 0, vx = 0, vy = 0, arrive = false;
    const boucleEpingle = () => {
      let tx = 0, ty = 0;
      if (epingle && (epingle.hidden || !epingle.isConnected)) epingle = null;
      if (epingle && !m.classList.contains('cache')) {
        const zone = (epingle.querySelector('.carte-image') || epingle).getBoundingClientRect();
        const r = m.getBoundingClientRect(), demi = r.width / 2;
        const maisonX = r.left + demi - ox, maisonY = r.top + demi - oy;
        // Coin haut droit du projet, et il glisse le long du bord si le haut est sorti de l'écran
        const cx = zone.right - demi - 8;
        const cy = Math.min(Math.max(zone.top + demi + 8, 76 + demi), zone.bottom - demi - 8);
        // Il ne va qu'une partie du chemin vers le projet, sans quitter le bas de l'écran
        const lim = (v, m) => Math.max(-m, Math.min(m, v));
        tx = lim((cx - maisonX) * ELAN, 90); ty = lim((cy - maisonY) * ELAN, 150);
      }
      // Ressort : bien collé quand il est arrivé, plus souple pendant un saut
      const k = arrive ? 0.5 : 0.05, amorti = arrive ? 0.25 : 0.6;
      vx = vx * amorti + (tx - ox) * k; vy = vy * amorti + (ty - oy) * k;
      ox += vx; oy += vy;
      if (Math.hypot(tx - ox, ty - oy) < 2 && Math.hypot(vx, vy) < 0.6) arrive = true;
      m.style.setProperty('--dx', ox.toFixed(1) + 'px');
      m.style.setProperty('--dy', oy.toFixed(1) + 'px');
      requestAnimationFrame(boucleEpingle);
    };
    requestAnimationFrame(boucleEpingle);
    // Sur téléphone il reste en bas à droite. Pendant le défilement il ne bouge pas ;
    // quand on s'arrête, il glisse un peu (ELAN = part du chemin) vers le projet visible.
    const ELAN = 0.3;
    let candidat = null, minuterieElan;
    const sauterVers = el => {
      candidat = el;
      if (epingle) { epingle = null; arrive = false; }
      clearTimeout(minuterieElan);
      minuterieElan = setTimeout(() => { if (candidat && !candidat.hidden) { epingle = candidat; arrive = false; } }, 450);
    };
    const centre = () => { const r = corps.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
    const auDefilement = () => {
      attente = false;
      const dy = scrollY - dernierY; dernierY = scrollY;
      // Il suit le défilement des yeux et rebondit un peu
      corps.style.setProperty('--bond', Math.max(-6, Math.min(6, -dy * 0.3)) + 'px');
      clearTimeout(minuterieBond); minuterieBond = setTimeout(() => corps.style.setProperty('--bond', '0px'), 120);
      if (!mode || mode === 'dort') regarder(0, dy > 0 ? 100 : -100, 2.6);
      // Ce qui est au milieu de l'écran
      const milieu = innerHeight / 2;
      let trouve = null;
      document.querySelectorAll('.carte:not([hidden]), .projet-suivant, .pied, .services li, .contact-mail').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.top < milieu + 60 && r.bottom > milieu - 60) trouve = el;
      });
      // Aucun projet au milieu (ex. juste après avoir choisi une catégorie) : le premier projet visible à l'écran
      if (!trouve) trouve = [...document.querySelectorAll('.carte:not([hidden])')].find(el => { const r = el.getBoundingClientRect(); return r.height && r.top < innerHeight * 0.75 && r.bottom > 90; }) || null;
      // En bas de page, le contact passe avant le dernier projet : il se décroche pour parler du mail
      const pied = document.querySelector('.pied');
      const enBas = innerHeight + scrollY > document.documentElement.scrollHeight - 160;
      if (pied && (enBas || pied.getBoundingClientRect().top < innerHeight * 0.6)) trouve = pied;
      sauterVers(trouve && trouve.matches('.carte, .projet-suivant') ? trouve : null);
      if (trouve && (trouve.matches('.carte, .projet-suivant'))) {
        if (cible !== trouve) { changerMode('regarde', trouve); const info = infoProjet(trouve); if (info) dire(info, 1600); }
        const r = trouve.getBoundingClientRect(), c = centre();
        regarder(r.left + r.width / 2 - c.x, r.top + r.height / 2 - c.y, 3.6);
      } else if (trouve && trouve.matches('.pied, .contact-mail')) {
        if (mode !== 'contact') { changerMode('contact', trouve); dire(phrase('contact', 'Écris-moi !'), 1800); clin(); }
      } else if (mode === 'regarde' || mode === 'contact') changerMode('', null);
      reveil();
    };
    addEventListener('scroll', () => { if (!attente) { attente = true; requestAnimationFrame(auDefilement); } }, { passive: true });
    setTimeout(auDefilement, 400);
    // Changement de catégorie (projets masqués/affichés sans défilement) : il saute sur le premier projet de la nouvelle liste
    const grilleM = document.querySelector('.grille');
    if (grilleM) new MutationObserver(() => { cible = null; setTimeout(auDefilement, 60); }).observe(grilleM, { subtree: true, attributes: true, attributeFilter: ['hidden'] });

    // Il regarde là où on touche, et redit sa phrase du moment (info du projet, ou une phrase de contact)
    addEventListener('pointerdown', e => {
      if (e.target.closest('.mascotte')) return;
      const c = centre();
      regarder(e.clientX - c.x, e.clientY - c.y, 3.6);
      const lien = e.target.closest('a, button');
      if (lien && lien.matches('a[href*="instagram.com"]')) dire(phrase('insta', 'Insta !'), 900);
      else if (lien && lien.matches(SEL.contact)) { dire(phrase('contact_tap', 'Yes !'), 900); humeur('bisou'); clin(); }
      else if (mode === 'regarde' && cible) { const info = infoProjet(cible); if (info) dire(info, 1800); }
      else if (mode === 'contact') { dire(phrase('contact', 'Écris-moi !'), 1800); clin(); }
      else {
        // Sinon, s'il y a un email de contact à l'écran, il en parle
        const mail = [...document.querySelectorAll('.contact-mail, .pied-mail')].find(el => { const r = el.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; });
        if (mail) { changerMode('contact', mail); dire(phrase('contact', 'Écris-moi !'), 1800); clin(); }
      }
      reveil();
    }, { passive: true });

    // Le toucher fait ce que dit sa bulle :
    // accroché à un projet → ouvre le projet ; « écris-moi » → ouvre l'email ; sinon → il se fait chatouiller
    m.addEventListener('click', () => {
      // Endormi : un tap le réveille en sursaut
      if (mode === 'dort') {
        changerMode('', null); reveil();
        corps.classList.remove('bondit'); void corps.offsetWidth; corps.classList.add('bondit');
        dire(phrase('reveil_tap', 'Quoi ? Où ?'), 1400);
        return;
      }
      reveil();
      if (mode === 'regarde' && cible) {
        const lien = cible.matches('a') ? cible : cible.querySelector('a');
        if (lien) { dire(phrase('ouvre', 'On y va !'), 900); setTimeout(() => lien.click(), 180); return; }
      }
      if (mode === 'contact') {
        const mail = (cible && cible.closest && cible.closest('a[href^="mailto:"]')) || (cible && cible.querySelector && cible.querySelector('a[href^="mailto:"]')) || document.querySelector('a[href^="mailto:"]');
        if (mail) { dire(phrase('contact_tap', 'Yes !'), 900); clin(); setTimeout(() => { location.href = mail.href; }, 180); return; }
      }
      m.classList.remove('saute'); void m.offsetWidth; m.classList.add('saute');
      dire(phrase('tap', 'Salut !'), 1100);
    });
    // ── Petite vie quand on ne fait rien : il regarde autour, sourit, penche la tête, s'étonne ──
    let derniereVie = 0;
    const geste = (classe, duree) => { m.classList.remove(classe); void m.offsetWidth; m.classList.add(classe); setTimeout(() => m.classList.remove(classe), duree); };
    const coupDOeil = () => {
      // Vers un élément au hasard à l'écran (un projet, le titre, le menu…), puis il revient vers ce qu'il regardait
      const choix = [...document.querySelectorAll('.carte:not([hidden]) .carte-image, h1, h2, .logo, .menu-bouton, .filtre.actif, .bouton')].filter(el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width; });
      const el = choix[Math.floor(Math.random() * choix.length)];
      const c = centre();
      if (el) { const r = el.getBoundingClientRect(); regarder(r.left + r.width / 2 - c.x, r.top + r.height / 2 - c.y, 3.8); }
      else regarder((Math.random() - .5) * 200, -Math.random() * 200, 3.4);
      setTimeout(() => { if (mode !== 'dort') regarder(-1, 0, 0); }, 1300 + Math.random() * 700);
    };
    const GESTES = [
      () => coupDOeil(),
      () => coupDOeil(),
      () => geste('content', 1100),
      () => geste('penche', 1400),
      () => { geste('surpris', 700); },
      () => { m.classList.add('cligne'); setTimeout(() => m.classList.remove('cligne'), 110); setTimeout(() => { m.classList.add('cligne'); setTimeout(() => m.classList.remove('cligne'), 110); }, 260); },
      () => geste('hoche', 900),
    ];
    const vie = () => {
      setTimeout(vie, 2200 + Math.random() * 2600);
      if (calme || mode === 'dort' || m.classList.contains('cache') || m.classList.contains('parle') || document.hidden) return;
      if (performance.now() - derniereVie < 1800) return;
      derniereVie = performance.now();
      GESTES[Math.floor(Math.random() * GESTES.length)]();
    };
    setTimeout(vie, 2500);
    // Défilement très rapide : il écarquille les yeux
    let dernierYVie = scrollY, dernierTVie = performance.now();
    addEventListener('scroll', () => {
      const t = performance.now(), v = Math.abs(scrollY - dernierYVie) / Math.max(16, t - dernierTVie);
      dernierYVie = scrollY; dernierTVie = t;
      if (v > 4 && !m.classList.contains('surpris') && mode !== 'dort') { geste('surpris', 600); derniereVie = t; }
    }, { passive: true });

    // Menu ouvert : il s'éclipse en douceur, et revient quand le menu se ferme (croix ou tap dans le vide)
    new MutationObserver(() => m.classList.toggle('cache', document.body.classList.contains('menu-ouvert'))).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    reveil();
  }
})();

// ═════════ Rideau entre les pages ═════════
(() => {
  const html = document.documentElement;
  if (!html.classList.contains('anim')) return;
  // Fermeture : on intercepte les liens internes (sauf projets, qui ont leur propre transition)
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]');
    if (!a || a.target || a.hasAttribute('download')) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || /^(mailto|tel):/.test(a.getAttribute('href'))) return;
    if (u.pathname === location.pathname) {
      // « Travaux » depuis l'accueil : le rideau passe aussi, et on arrive directement sur les projets
      const cibleAncre = u.hash && a.closest('.nav, .pied-liens, .entete') && document.querySelector(u.hash);
      if (!cibleAncre || html.classList.contains('rideau-sort')) return;
      e.preventDefault();
      html.classList.add('rideau-sort');
      setTimeout(() => {
        document.body.classList.remove('menu-ouvert'); html.classList.remove('menu-bloque');
        history.replaceState(history.state, '', u.hash);
        cibleAncre.scrollIntoView({ behavior: 'instant', block: 'start' });
        html.classList.remove('rideau-sort'); html.classList.add('rideau-entree');
        requestAnimationFrame(() => requestAnimationFrame(() => {
          html.classList.add('rideau-ouvre');
          setTimeout(() => html.classList.remove('rideau-entree', 'rideau-ouvre'), 650);
        }));
      }, 450);
      return;
    }
    if (a.matches('.carte a, .projet-suivant, .galerie-item') || /\/assets\//.test(u.pathname)) return;
    e.preventDefault();
    try { sessionStorage.setItem('rideau', '1'); } catch (er) { location.href = u.href; return; }
    html.classList.add('rideau-sort');
    setTimeout(() => { location.href = u.href; }, 430);
  });
  addEventListener('pageshow', e => { if (e.persisted) html.classList.remove('rideau-sort', 'rideau-entree', 'rideau-ouvre'); });
})();
