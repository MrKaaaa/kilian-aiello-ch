// Menu téléphone
document.querySelector('.menu-bouton')?.addEventListener('click', function () {
  const ouvert = document.body.classList.toggle('menu-ouvert');
  this.setAttribute('aria-expanded', ouvert);
});

// Filtres Photo / Vidéo sur l'accueil
const filtres = document.querySelectorAll('.filtre');
filtres.forEach(btn => btn.addEventListener('click', () => {
  filtres.forEach(b => b.classList.toggle('actif', b === btn));
  const f = btn.dataset.filtre;
  document.querySelectorAll('.carte').forEach(c => {
    c.hidden = f !== 'tout' && c.dataset.categorie !== f;
  });
}));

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
