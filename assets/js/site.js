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
        c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; // rejoue l'apparition
      }
    });
    liens.forEach(l => l.classList.toggle('actif', l.classList.contains('filtre') && l.dataset.rubrique === slug));
    if (compteur) compteur.textContent = '(' + String(n).padStart(2, '0') + ')';
    if (vide) vide.hidden = n > 0;
    const r = slug && rubriques[slug];
    if (entete) {
      const titre = r ? r.titre : 'Tous les travaux';
      entete.querySelectorAll('.rub-titre').forEach(e => { e.textContent = titre; });
      const acc = entete.querySelector('.rubrique-accroche');
      acc.hidden = !(r && r.accroche); acc.querySelector('em').textContent = r ? r.accroche : '';
      const txt = entete.querySelector('.rubrique-texte');
      txt.hidden = !(r && r.texte.trim()); txt.innerHTML = r ? r.texte : '';
      entete.querySelector('.rub-mail').href = 'mailto:' + entete.dataset.email + '?subject=' + encodeURIComponent('Demande : ' + titre);
    }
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
