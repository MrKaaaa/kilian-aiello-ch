// Menu téléphone
// Ouvert, il prend tout l'écran et bloque le défilement : on le ferme avec la croix ou en touchant le vide
{
  const bouton = document.querySelector('.menu-bouton');
  const nav = document.querySelector('.nav');
  const basculer = ouvert => {
    document.body.classList.toggle('menu-ouvert', ouvert);
    document.documentElement.classList.toggle('menu-bloque', ouvert);
    bouton?.setAttribute('aria-expanded', ouvert);
  };
  bouton?.addEventListener('click', () => basculer(!document.body.classList.contains('menu-ouvert')));
  nav?.addEventListener('click', e => {
    if (!document.body.classList.contains('menu-ouvert')) return;
    // Un lien du menu (même vers la page actuelle, ex. « Travaux » sur l'accueil) ferme le menu ; un tap dans le vide aussi
    if (e.target === nav || e.target.closest('a')) basculer(false);
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('menu-ouvert')) basculer(false); });
  addEventListener('pageshow', e => { if (e.persisted) basculer(false); });
  addEventListener('pagehide', () => basculer(false));
  // « Accueil » depuis l'accueil : on ferme le menu et on remonte en douceur, sans recharger la page
  nav?.querySelectorAll('a').forEach(a => a.addEventListener('click', e => {
    const u = new URL(a.href, location.href);
    if (u.pathname === location.pathname && !u.hash) { e.preventDefault(); basculer(false); scrollTo({ top: 0, behavior: 'smooth' }); }
  }));
}

// Visionneuse plein écran des photos
const v = document.querySelector('.visionneuse');
if (v) {
  const liens = [...document.querySelectorAll('.galerie-item')];
  const img = v.querySelector('img');
  let i = 0;
  const compteur = v.querySelector('.v-compteur');
  const montrer = n => {
    i = (n + liens.length) % liens.length; img.src = liens[i].href;
    if (compteur) compteur.textContent = liens.length > 1 ? (i + 1) + ' / ' + liens.length : '';
  };
  // Pendant le zoom, le bonhomme laisse la place à un petit point (classe visionneuse-ouverte)
  const fermer = () => { v.hidden = true; document.body.style.overflow = ''; document.documentElement.classList.remove('visionneuse-ouverte'); };
  liens.forEach((a, n) => a.addEventListener('click', e => {
    e.preventDefault(); montrer(n); v.hidden = false; document.body.style.overflow = 'hidden';
    document.documentElement.classList.add('visionneuse-ouverte');
  }));
  v.querySelector('.v-fermer').onclick = fermer;
  v.querySelector('.v-prec').onclick = () => montrer(i - 1);
  v.querySelector('.v-suiv').onclick = () => montrer(i + 1);
  v.addEventListener('click', e => { if (e.target === v) fermer(); });
  document.addEventListener('keydown', e => {
    if (v.hidden) return;
    if (e.key === 'Escape') fermer();
    if (e.key === 'ArrowLeft') montrer(i - 1);
    if (e.key === 'ArrowRight') montrer(i + 1);
  });
  // Glisser du doigt sur téléphone : gauche/droite pour changer de photo, vers le bas pour fermer (comme l'app Photos)
  let x0 = null, y0 = null, vertical = false;
  v.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; vertical = false; img.style.transition = 'none'; }, { passive: true });
  v.addEventListener('touchmove', e => {
    if (x0 === null) return;
    const dx = e.touches[0].clientX - x0, dy = e.touches[0].clientY - y0;
    if (!vertical && dy > 12 && dy > Math.abs(dx) * 1.2) vertical = true;
    if (vertical) {
      const d = Math.max(0, dy);
      img.style.transform = `translateY(${d}px) scale(${1 - Math.min(d, 400) / 1600})`;
      v.style.backgroundColor = `rgba(0,0,0,${(.96 * (1 - Math.min(d, 300) / 400)).toFixed(2)})`;
    }
  }, { passive: true });
  v.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    img.style.transition = 'transform .3s cubic-bezier(.2,.8,.2,1)';
    if (vertical) {
      if (dy > 110) fermer();
      img.style.transform = ''; v.style.backgroundColor = '';
    } else if (Math.abs(dx) > 50) montrer(i + (dx < 0 ? 1 : -1));
    x0 = y0 = null;
  });
}

// Vidéo d'accueil : chargée seulement si l'écran et la connexion le permettent,
// sinon l'image de repli reste affichée.
const hv = document.querySelector('.hero-video');
if (hv) {
  const c = navigator.connection || {};
  const lente = c.saveData || /(^|-)2g|3g/.test(c.effectiveType || '');
  const calme = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const telephone = window.matchMedia('(max-width: 700px)').matches;
  const petit = telephone && !hv.hasAttribute('data-telephone');
  if (!lente && !calme && !petit) {
    hv.src = (telephone && hv.dataset.srcLeger) || hv.dataset.src;
    hv.addEventListener('playing', () => hv.classList.add('prete'), { once: true });
    hv.play().catch(() => {});
  }
}

// Vidéo de bannière des projets : se lance en boucle au survol de la vignette
// Sur téléphone, les vignettes restent des photos (plus fluide, moins de données).
{
  const vids = [...document.querySelectorAll('.carte-video')];
  const c = navigator.connection || {};
  const lente = c.saveData || /(^|-)2g|3g/.test(c.effectiveType || '');
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lancer = v => {
    if (!v.src) {
      v.src = v.dataset.src;
      v.addEventListener('playing', () => v.classList.add('joue'));
      v.addEventListener('pause', () => v.classList.remove('joue'));
    }
    v.play().catch(() => {});
  };
  const arreter = v => { v.pause(); };
  if (vids.length && !lente && !calme) {
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
      vids.forEach(v => {
        const a = v.closest('a');
        a.addEventListener('pointerenter', () => lancer(v));
        a.addEventListener('pointerleave', () => arreter(v));
      });
    }
  }
}

// Filtrage des catégories sur place : pas de rechargement, pas de retour en haut,
// mais l'adresse change (kilian-aiello.ch/musique…) pour rester partageable.
const donneesEl = document.getElementById('donnees-rubriques');
if (donneesEl) {
  const rubriques = JSON.parse(donneesEl.textContent);
  const cartes = [...document.querySelectorAll('.grille .carte')];
  const liens = [...document.querySelectorAll('[data-rubrique]')];
  const vide = document.querySelector('.vide');
  const compteur = document.querySelector('.compteur');
  const entete = document.querySelector('.rubrique-entete');
  const titreSite = document.title.split(' · ').pop();
  const base = (liens.find(l => l.dataset.rubrique === '') || {}).getAttribute?.('href') || '/';

  const appliquer = slug => {
    let n = 0;
    cartes.forEach(c => {
      const dedans = !slug || c.dataset.rubriques.split(' ').includes(slug);
      c.hidden = !dedans;
      c.classList.toggle('grande', dedans && n % 5 === 0);
      if (dedans) {
        n++;
        c.classList.remove('apparait'); void c.offsetWidth; c.classList.add('apparait'); // rejoue l'apparition
      }
    });
    liens.forEach(l => l.classList.toggle('actif', l.classList.contains('filtre') && l.dataset.rubrique === slug));
    if (compteur) compteur.textContent = '(' + String(n).padStart(2, '0') + ')';
    if (vide) vide.hidden = n > 0;
    const r = slug && rubriques[slug];
    if (entete) {
      const titre = r ? r.titre : 'Tous les travaux';
      entete.querySelectorAll('.rub-titre').forEach(e => { e.textContent = titre; });
      entete.querySelector('h1')?.setAttribute('aria-label', titre + '.');
      const acc = entete.querySelector('.rubrique-accroche');
      acc.hidden = !(r && r.accroche); acc.querySelector('em').textContent = r ? r.accroche : '';
      const txt = entete.querySelector('.rubrique-texte');
      txt.hidden = !(r && r.texte.trim()); txt.innerHTML = r ? r.texte : '';
      entete.querySelector('.rub-mail').href = 'mailto:' + entete.dataset.email + '?subject=' + encodeURIComponent((entete.dataset.objet || 'Demande : ') + titre);
    }
    if (window.__teinteRubrique) window.__teinteRubrique(r ? r.couleur : '');
    document.title = r ? r.titre + ' · ' + titreSite : (entete ? 'Travaux · ' + titreSite : document.title);
  };

  const slugDepuisAdresse = () => {
    const chemin = location.pathname.replace(/\/?$/, '/');
    const trouve = Object.entries(rubriques).find(([, r]) => r.url === chemin);
    return trouve ? trouve[0] : '';
  };

  liens.forEach(l => l.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // nouvel onglet : comportement normal
    e.preventDefault();
    const slug = l.dataset.rubrique;
    const url = slug ? rubriques[slug].url : base;
    if (url !== location.pathname) history.pushState({ rubrique: slug }, '', url);
    appliquer(slug);
  }));

  window.addEventListener('popstate', () => appliquer(slugDepuisAdresse()));
}

// ═════════ Effets (seulement si les animations sont autorisées) ═════════
const animOK = document.documentElement.classList.contains('anim');

// Gros titres : chaque lettre monte à son tour
if (animOK) {
  document.querySelectorAll('.hero-texte h1, .page h1, .rubrique-entete h1, .hero-texte-chantier').forEach(h => {
    h.setAttribute('aria-label', h.textContent.trim());
    let i = 0;
    const marcher = noeud => {
      [...noeud.childNodes].forEach(n => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(mot => {
            if (!mot) return;
            if (/^\s+$/.test(mot)) { frag.append(' '); return; }
            const ligne = document.createElement('span');
            ligne.className = 'ligne-titre'; ligne.setAttribute('aria-hidden', 'true');
            [...mot].forEach(ch => {
              const l = document.createElement('span');
              l.className = 'lettre'; l.textContent = ch; l.style.setProperty('--i', i++);
              ligne.append(l);
            });
            frag.append(ligne);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== 'BR') {
          marcher(n);
        }
      });
    };
    marcher(h);
  });
}

// Apparition au défilement
if (animOK && 'IntersectionObserver' in window) {
  const cibles = document.querySelectorAll('.intro > *, .travaux-entete, .carte, .projet-infos > *, .video, .galerie-item, .services li, .rubrique-entete > :not(h1), .page > :not(h1), .pied-appel, .pied-mail, .contact-liste, .bouton');
  const obs = new IntersectionObserver(entrees => {
    entrees.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visible'); obs.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px' });
  const hauteur = innerHeight;
  cibles.forEach(el => {
    // Ce qui est déjà à l'écran au chargement reste affiché (pas de clignotement entre deux pages)
    if (el.getBoundingClientRect().top < hauteur * 0.92) return;
    el.classList.add('reveal');
    if (el.classList.contains('carte')) {
      el.querySelector('.carte-image')?.classList.add('reveal-image');
      const rang = [...el.parentNode.children].filter(c => !c.hidden).indexOf(el);
      el.style.setProperty('--d', (Math.max(rang, 0) % 3) * 0.08 + 's');
    }
    obs.observe(el);
  });
  // Les projets affichés par un filtre apparaissent tout de suite
  document.querySelectorAll('[data-rubrique]').forEach(l => l.addEventListener('click', () => {
    document.querySelectorAll('.carte').forEach(c => c.classList.add('visible'));
  }));
}

// Profondeur : la grande image défile plus lentement que la page
const medias = document.querySelectorAll('.hero .hero-media, .projet-hero .hero-media');
if (animOK && medias.length) {
  let attente = false;
  const maj = () => {
    const y = Math.min(window.scrollY, window.innerHeight * 1.2);
    medias.forEach(m => m.style.setProperty('--decalage', (y * 0.3).toFixed(1) + 'px'));
    attente = false;
  };
  window.addEventListener('scroll', () => { if (!attente) { attente = true; requestAnimationFrame(maj); } }, { passive: true });
  maj();
}


// ═════════ Couleur : le fond prend la teinte du projet survolé (ou visible sur téléphone) ═════════
const corps = document.body;
let teinteBase = corps.style.getPropertyValue('--teinte').trim();
// Fond ↔ couleur : rapide ; couleur ↔ couleur : lent et doux
let teinteActuelle = teinteBase;
const poserTeinte = c => {
  c = c || '';
  if (c === teinteActuelle) return;
  const versFond = !c || c === teinteBase, depuisFond = !teinteActuelle || teinteActuelle === teinteBase;
  corps.style.transitionDuration = (versFond || depuisFond) ? '.55s' : '1.6s';
  teinteActuelle = c;
  if (c) corps.style.setProperty('--teinte', c); else corps.style.removeProperty('--teinte');
};
window.__teinteRubrique = c => { teinteBase = c || ''; poserTeinte(teinteBase); };

// Couleur la plus vive d'une image (pour les projets sans couleur de fond choisie)
const couleurImage = img => {
  try {
    const t = 12, cv = document.createElement('canvas'); cv.width = cv.height = t;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, t, t);
    const d = ctx.getImageData(0, 0, t, t).data;
    let meilleur = null, score = -1;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2], max = Math.max(r, g, b), min = Math.min(r, g, b);
      const s = max ? (max - min) / max : 0, v = max / 255;
      const sc = s * 0.7 + v * 0.3 - (v < 0.2 ? 1 : 0);
      if (sc > score) { score = sc; meilleur = [r, g, b]; }
    }
    return meilleur ? '#' + meilleur.map(x => x.toString(16).padStart(2, '0')).join('') : '';
  } catch (e) { return ''; }
};

if (corps.hasAttribute('data-teintes')) {
  const cartesC = [...document.querySelectorAll('.grille .carte')];
  const couleurDe = carte => {
    if (carte.dataset.couleur) return carte.dataset.couleur;
    const img = carte.querySelector('img');
    if (img && img.complete && img.naturalWidth) carte.dataset.couleur = couleurImage(img);
    return carte.dataset.couleur || '';
  };
  cartesC.forEach(c => { const img = c.querySelector('img'); if (img && !c.dataset.couleur) img.addEventListener('load', () => couleurDe(c), { once: true }); });

  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    cartesC.forEach(c => {
      // Petit délai au départ : en passant d'un projet à l'autre, la couleur glisse directement sans repasser par le fond
      c.addEventListener('pointerenter', () => { clearTimeout(poserTeinte.t); poserTeinte(couleurDe(c)); });
      c.addEventListener('pointerleave', () => { clearTimeout(poserTeinte.t); poserTeinte.t = setTimeout(() => poserTeinte(teinteBase), 350); });
    });
  } else if ('IntersectionObserver' in window) {
    const obsT = new IntersectionObserver(es => {
      es.forEach(e => { if (e.isIntersecting && !e.target.hidden) poserTeinte(couleurDe(e.target)); });
    }, { rootMargin: '-45% 0px -45% 0px' });
    cartesC.forEach(c => obsT.observe(c));
    const grilleT = document.querySelector('.grille');
    if (grilleT) new IntersectionObserver(es => { es.forEach(e => { if (!e.isIntersecting) poserTeinte(teinteBase); }); }).observe(grilleT);
  }
}

// Flèche « Défiler » : apparaît après quelques secondes si le visiteur n'a pas encore bougé
document.querySelectorAll('.indice-scroll').forEach(fleche => {
  const section = fleche.closest('.hero, .projet-hero');
  let minuteur = null;
  const cacher = () => fleche.classList.remove('visible');
  const programmer = () => {
    clearTimeout(minuteur);
    minuteur = setTimeout(() => { if (window.scrollY < 40) fleche.classList.add('visible'); }, 1500);
  };
  window.addEventListener('scroll', () => {
    if (window.scrollY > 40) { cacher(); clearTimeout(minuteur); }
    else programmer();
  }, { passive: true });
  programmer();
  fleche.addEventListener('click', () => {
    window.scrollTo({ top: section.offsetTop + section.offsetHeight, behavior: 'smooth' });
    cacher();
  });
});

// ═════════ Effets « juicy » au survol et au clic ═════════
{
  const animOk = document.documentElement.classList.contains('anim');
  const souris = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const selMails = '.pied-mail, .contact-mail, .chantier-mail';

  // Découpe le texte en lettres (garde les <em>…) pour les faire sauter une à une
  const decouper = el => {
    let i = 0;
    const marcher = n => [...n.childNodes].forEach(c => {
      if (c.nodeType === 3) {
        const frag = document.createDocumentFragment();
        [...c.textContent].forEach(ch => {
          const s = document.createElement('span');
          s.className = 'saute'; s.textContent = ch; s.style.setProperty('--i', i++);
          frag.appendChild(s);
        });
        c.replaceWith(frag);
      } else if (c.nodeType === 1) marcher(c);
    });
    if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', el.textContent.trim());
    marcher(el);
    el.classList.add('vague');
  };

  // Texte qui « roule » : le mot glisse vers le haut et un double arrive par dessous
  const rouler = el => {
    const t = el.textContent.trim();
    if (!t || el.querySelector('.roule')) return;
    el.innerHTML = '<span class="roule"><span>' + el.innerHTML + '</span><span aria-hidden="true">' + el.innerHTML + '</span></span>';
  };

  // Flèche des boutons à part, pour qu'elle file au survol
  document.querySelectorAll('.bouton').forEach(b => {
    const t = b.textContent.trim();
    if (/→$/.test(t)) b.innerHTML = '<span class="libelle">' + t.replace(/\s*→$/, '') + '</span><span class="fleche" aria-hidden="true">→</span>';
  });

  if (animOk) {
    document.querySelectorAll(selMails + ', .logo').forEach(decouper);
    if (souris) document.querySelectorAll('.nav a, .filtre, .pied-liens a, .bouton .libelle, .chantier-liens a').forEach(rouler);
  }

  if (animOk && souris) {
    // Vignettes qui s'inclinent légèrement en suivant la souris
    document.querySelectorAll('.carte a').forEach(a => {
      const img = a.querySelector('.carte-image');
      if (!img) return;
      a.addEventListener('pointermove', e => {
        const r = img.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        img.style.setProperty('--rx', (-y * 5) + 'deg');
        img.style.setProperty('--ry', (x * 6) + 'deg');
      });
      a.addEventListener('pointerleave', () => { img.style.setProperty('--rx', '0deg'); img.style.setProperty('--ry', '0deg'); });
    });
  }

  // Petite explosion de couleur au clic
  const exploser = (x, y) => {
    if (!animOk) return;
    for (let k = 0; k < 12; k++) {
      const p = document.createElement('span');
      p.className = 'eclat';
      const ang = (k / 12) * Math.PI * 2 + Math.random() * 0.4, dist = 40 + Math.random() * 45;
      p.style.left = x + 'px'; p.style.top = y + 'px';
      p.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      p.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
      p.style.setProperty('--t', (6 + Math.random() * 6) + 'px');
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 800);
    }
  };
  document.addEventListener('click', e => {
    const c = e.target.closest('.bouton, ' + selMails);
    if (c) exploser(e.clientX || c.getBoundingClientRect().left + 20, e.clientY || c.getBoundingClientRect().top + 20);
  });

  // Clic sur l'email : il est aussi copié, avec un petit message de confirmation
  const bulle = document.createElement('div');
  bulle.className = 'bulle-copie'; bulle.setAttribute('role', 'status');
  document.body.appendChild(bulle);
  let minuterieBulle;
  document.querySelectorAll(selMails).forEach(m => m.addEventListener('click', () => {
    const adresse = m.getAttribute('href').replace('mailto:', '').split('?')[0];
    if (navigator.clipboard) navigator.clipboard.writeText(adresse).then(() => {
      bulle.textContent = 'Adresse copiée ✓';
      bulle.classList.add('visible');
      clearTimeout(minuterieBulle);
      minuterieBulle = setTimeout(() => bulle.classList.remove('visible'), 2200);
    }).catch(() => {});
  }));
}

// ═════════ Vignettes inclinées sur téléphone ═════════
// Avec le capteur du téléphone quand il est disponible sans autorisation (Android),
// sinon les vignettes s'inclinent doucement selon leur position pendant le défilement (iPhone).
{
  const animOk = document.documentElement.classList.contains('anim');
  const tactile = matchMedia('(hover: none), (pointer: coarse)').matches;
  const images = [...document.querySelectorAll('.carte .carte-image')];
  if (animOk && tactile && images.length) {
    let capteur = false;
    const borne = (v, m) => Math.max(-m, Math.min(m, v));
    const avecCapteur = e => {
      if (e.beta == null) return;
      capteur = true;
      const rx = borne((e.beta - 45) * -0.15, 5), ry = borne(e.gamma * 0.18, 6);
      images.forEach(im => { im.style.setProperty('--rx', rx + 'deg'); im.style.setProperty('--ry', ry + 'deg'); });
    };
    if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission !== 'function') {
      window.addEventListener('deviceorientation', avecCapteur, { passive: true });
    }
    let attente = false;
    const parDefilement = () => {
      attente = false;
      if (capteur) return;
      const h = innerHeight;
      images.forEach(im => {
        const r = im.getBoundingClientRect();
        if (r.bottom < 0 || r.top > h) return;
        const pos = ((r.top + r.height / 2) / h - 0.5) * 2; // -1 en haut, 1 en bas
        im.style.setProperty('--rx', (pos * 4).toFixed(2) + 'deg');
      });
    };
    addEventListener('scroll', () => { if (!attente) { attente = true; requestAnimationFrame(parDefilement); } }, { passive: true });
    parDefilement();
  }
}

// ═════════ Navigation fluide ═════════
// 2. Les pages sont préchargées dès qu'on survole ou touche un lien : le clic est instantané.
{
  const dejaVu = new Set([location.pathname]);
  const precharger = a => {
    if (!a || !a.href || a.target || a.origin !== location.origin || a.hasAttribute('download')) return;
    const u = new URL(a.href); if (dejaVu.has(u.pathname)) return;
    dejaVu.add(u.pathname);
    const l = document.createElement('link'); l.rel = 'prefetch'; l.href = u.pathname;
    document.head.appendChild(l);
  };
  const quandSurvol = e => precharger(e.target.closest && e.target.closest('a[href]'));
  document.addEventListener('pointerover', quandSurvol, { passive: true });
  document.addEventListener('touchstart', quandSurvol, { passive: true });
}



// Photos et vidéos protégées : pas de menu « Enregistrer l'image » (appui long, clic droit) ni de glisser-déposer
{
  const media = '.carte-image, .galerie, .galerie-item, .visionneuse, .projet-hero, .hero, .projet-suivant, img, video';
  document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest(media)) e.preventDefault(); });
  document.addEventListener('dragstart', e => { if (e.target.closest && e.target.closest(media)) e.preventDefault(); });
}

// Formulaire de contact : envoi sans quitter la page (FormSubmit), message de remerciement
document.querySelectorAll('.formulaire').forEach(f => {
  const etat = f.querySelector('.formulaire-etat');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    if (f.classList.contains('envoi')) return;
    f.classList.add('envoi'); etat.className = 'formulaire-etat'; etat.textContent = '…';
    try {
      const donnees = Object.fromEntries(new FormData(f));
      const r = await fetch(f.action, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(donnees) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || String(j.success) === 'false') throw new Error(j.message || r.status);
      f.reset(); etat.classList.add('ok'); etat.textContent = f.dataset.ok;
    } catch (er) {
      // On affiche aussi la raison donnée par le service d'envoi, pour savoir ce qui bloque
      const raison = String(er && er.message || '');
      etat.textContent = /activat/i.test(raison) ? 'Formulaire pas encore activé : clique le lien « Activate Form » reçu par mail (regarde aussi les spams).' : f.dataset.erreur + (raison ? ' (' + raison + ')' : '');
    } finally { f.classList.remove('envoi'); }
  });
});
