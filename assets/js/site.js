// Menu téléphone
document.querySelector('.menu-bouton')?.addEventListener('click', function () {
  const ouvert = document.body.classList.toggle('menu-ouvert');
  this.setAttribute('aria-expanded', ouvert);
});

// Visionneuse plein écran des photos
const v = document.querySelector('.visionneuse');
if (v) {
  const liens = [...document.querySelectorAll('.galerie-item')];
  const img = v.querySelector('img');
  let i = 0;
  const montrer = n => { i = (n + liens.length) % liens.length; img.src = liens[i].href; };
  const fermer = () => { v.hidden = true; document.body.style.overflow = ''; };
  liens.forEach((a, n) => a.addEventListener('click', e => {
    e.preventDefault(); montrer(n); v.hidden = false; document.body.style.overflow = 'hidden';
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
  // Glisser du doigt sur téléphone
  let x0 = null;
  v.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  v.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) montrer(i + (dx < 0 ? 1 : -1));
    x0 = null;
  });
}

// Vidéo d'accueil : chargée seulement si l'écran et la connexion le permettent,
// sinon l'image de repli reste affichée.
const hv = document.querySelector('.hero-video');
if (hv) {
  const c = navigator.connection || {};
  const lente = c.saveData || /(^|-)2g|3g/.test(c.effectiveType || '');
  const calme = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const petit = window.matchMedia('(max-width: 700px)').matches && !hv.hasAttribute('data-telephone');
  if (!lente && !calme && !petit) {
    hv.src = hv.dataset.src;
    hv.addEventListener('playing', () => hv.classList.add('prete'), { once: true });
    hv.play().catch(() => {});
  }
}

// Vidéo de bannière des projets : se lance en boucle au survol de la vignette
// (sur téléphone : quand la vignette est bien visible à l'écran).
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
    } else if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => es.forEach(e => {
        e.isIntersecting ? lancer(e.target) : arreter(e.target);
      }), { threshold: 0.75 });
      vids.forEach(v => io.observe(v));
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
  cibles.forEach(el => {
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

// Curseur « Voir » / « Lire » au survol des projets
const curseur = document.querySelector('.curseur');
if (curseur && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  const texte = curseur.querySelector('span');
  window.addEventListener('pointermove', e => {
    curseur.style.setProperty('--x', e.clientX + 'px');
    curseur.style.setProperty('--y', e.clientY + 'px');
  }, { passive: true });
  document.addEventListener('pointerover', e => {
    const cible = e.target.closest('.carte a, .projet-suivant, .galerie-item');
    if (cible) {
      texte.textContent = cible.closest('.galerie-item') ? 'Agrandir' : 'Voir';
      curseur.classList.add('actif');
    } else {
      curseur.classList.remove('actif');
    }
  });
  document.addEventListener('pointerleave', () => curseur.classList.remove('actif'));
}

// ═════════ Couleur : le fond prend la teinte du projet survolé (ou visible sur téléphone) ═════════
const corps = document.body;
let teinteBase = corps.style.getPropertyValue('--teinte').trim();
const poserTeinte = c => {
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
      c.addEventListener('pointerenter', () => poserTeinte(couleurDe(c)));
      c.addEventListener('pointerleave', () => poserTeinte(teinteBase));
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
    minuteur = setTimeout(() => { if (window.scrollY < 40) fleche.classList.add('visible'); }, 3500);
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
