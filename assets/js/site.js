// Kilian Aiello — DA « Zine ». Peu de choses : menu téléphone, sommaire, visionneuse, bonhomme qui cligne.
(() => {
  const html = document.documentElement;
  html.classList.add('js');
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Menu téléphone ----------
  const bouton = $('.menu-bouton'), menu = $('#menu-tel');
  if (bouton && menu) {
    const basculer = ouvrir => {
      menu.hidden = !ouvrir; bouton.setAttribute('aria-expanded', ouvrir);
      bouton.textContent = ouvrir ? 'Fermer' : 'Menu';
      html.classList.toggle('menu-ouvert', ouvrir);
    };
    bouton.addEventListener('click', () => basculer(menu.hidden));
    menu.addEventListener('click', e => { if (e.target.closest('a') || e.target === menu) basculer(false); });
  }

  // ---------- Apparition douce des photos et des séries ----------
  const aVoir = $$('.planche');
  if ('IntersectionObserver' in window && !calme) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('vu'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    aVoir.forEach(el => io.observe(el));
  } else aVoir.forEach(el => el.classList.add('vu'));

  // ---------- Photos verticales : mise en page adaptée ----------
  $$('.planche img').forEach(img => {
    const marquer = () => { if (img.naturalHeight > img.naturalWidth * 1.05) img.closest('.planche').classList.add('verticale'); };
    img.complete ? marquer() : img.addEventListener('load', marquer, { once: true });
  });

  // ---------- Sommaire : tri par catégorie sans recharger ----------
  const filtres = $('.filtres');
  if (filtres) {
    const series = $$('.serie'), vide = $('.vide'), titre = $('.rub-titre');
    const appliquer = slug => {
      let n = 0;
      series.forEach(s => { const ok = !slug || s.dataset.rubriques.split(' ').includes(slug); s.hidden = !ok; if (ok) { n++; s.classList.add('vu'); } });
      if (vide) vide.hidden = n > 0;
      $$('.filtre', filtres).forEach(f => f.classList.toggle('actif', (f.dataset.rubrique || '') === slug));
    };
    document.addEventListener('click', e => {
      const a = e.target.closest('[data-rubrique]');
      if (!a || e.metaKey || e.ctrlKey || titre) return; // sur une page de catégorie, on suit le lien
      e.preventDefault();
      appliquer(a.dataset.rubrique);
      history.replaceState(null, '', a.dataset.rubrique ? a.getAttribute('href') : '/#sommaire');
    });
  }

  // ---------- Vidéo de couverture (si réglée dans le CMS) ----------
  $$('.couverture-video').forEach(v => {
    const tel = matchMedia('(max-width: 760px)').matches;
    if (calme || (tel && !v.hasAttribute('data-telephone'))) return;
    v.src = v.dataset.src;
    v.addEventListener('canplay', () => { v.classList.add('prete'); v.play().catch(() => {}); }, { once: true });
  });

  // ---------- Visionneuse ----------
  const vis = $('.visionneuse');
  if (vis) {
    const imgs = $$('.planche img'), vImg = $('img', vis);
    let i = 0;
    const montrer = k => { i = (k + imgs.length) % imgs.length; vImg.src = imgs[i].currentSrc || imgs[i].src; };
    const ouvrir = k => { montrer(k); vis.hidden = false; html.classList.add('visionneuse-ouverte'); };
    const fermer = () => { vis.hidden = true; html.classList.remove('visionneuse-ouverte'); };
    imgs.forEach((img, k) => img.closest('.planche').addEventListener('click', () => ouvrir(k)));
    $('.v-fermer', vis).addEventListener('click', fermer);
    $('.v-prec', vis).addEventListener('click', () => montrer(i - 1));
    $('.v-suiv', vis).addEventListener('click', () => montrer(i + 1));
    document.addEventListener('keydown', e => {
      if (vis.hidden) return;
      if (e.key === 'Escape') fermer();
      if (e.key === 'ArrowLeft') montrer(i - 1);
      if (e.key === 'ArrowRight') montrer(i + 1);
    });
    let x0 = null;
    vis.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    vis.addEventListener('touchend', e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) montrer(i + (dx < 0 ? 1 : -1)); x0 = null; });
  }

  // ---------- Le bonhomme : il cligne des yeux et suit la souris du regard ----------
  const bonshommes = $$('.signature .bh');
  if (bonshommes.length && !calme) {
    const cligner = () => {
      bonshommes.forEach(b => { b.classList.add('cligne'); setTimeout(() => b.classList.remove('cligne'), 110); });
      setTimeout(cligner, 2600 + Math.random() * 3800);
    };
    setTimeout(cligner, 1800);
    addEventListener('pointermove', e => {
      bonshommes.forEach(b => {
        const r = b.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1, m = Math.min(3, d / 60);
        $$('.m-pupille', b).forEach(p => { p.style.transform = `translate(${dx / d * m}px, ${dy / d * m}px)`; });
      });
    }, { passive: true });
  }

  // ---------- Photos : pas de clic droit ni de glisser (simple dissuasion) ----------
  document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('img')) e.preventDefault(); });
  document.addEventListener('dragstart', e => { if (e.target.closest && e.target.closest('img')) e.preventDefault(); });

  // ---------- Formulaire de contact (Web3Forms) : envoi sans quitter la page ----------
  $$('.formulaire').forEach(f => {
    const etat = $('.formulaire-etat', f);
    f.addEventListener('submit', async e => {
      e.preventDefault();
      if (f.classList.contains('envoi')) return;
      f.classList.add('envoi'); etat.textContent = '…';
      try {
        const donnees = Object.fromEntries(new FormData(f));
        if (donnees.botcheck) { f.reset(); etat.textContent = f.dataset.ok; return; }
        const r = await fetch(f.action, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(donnees) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || String(j.success) === 'false') throw new Error(j.message || r.status);
        f.reset(); etat.textContent = f.dataset.ok;
      } catch (er) {
        const raison = String(er && er.message || '');
        etat.textContent = f.dataset.erreur + (raison ? ' (' + raison + ')' : '');
      } finally { f.classList.remove('envoi'); }
    });
  });
})();
