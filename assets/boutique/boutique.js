// Boutique : ajout au panier, panier (pays, frais de port, stock), paiement de test, page de commande.
// Le panier vit dans le navigateur ; les prix, le stock et les frais de port sont toujours recalculés par le serveur.
(() => {
  const web3 = document.currentScript.dataset.web3;
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const prix = c => (c % 100 ? (c / 100).toFixed(2) : c / 100) + ' CHF';
  const lire = () => { try { return JSON.parse(localStorage.getItem('ka_panier')) || {}; } catch (_) { return {}; } };
  const total = p => Object.values(p).reduce((s, n) => s + n, 0);
  const compter = () => {
    const n = total(lire()), texte = n ? `Panier (${n})` : 'Panier';
    $$('[data-panier-lien]').forEach(a => { const r = $$('.roule > span', a); (r.length ? r : $$('span', a)).forEach(x => { x.textContent = texte; }); });
  };
  const ecrire = p => { try { localStorage.setItem('ka_panier', JSON.stringify(p)); } catch (_) {} compter(); };
  const poster = async (action, donnees) => {
    const r = await fetch('/boutique/api/' + action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(donnees) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.erreur || 'Connexion impossible. Réessayez.'), { devis: d.devis });
    return d;
  };
  compter();
  addEventListener('pageshow', compter);
  addEventListener('storage', compter);

  // ---------- Un produit ----------
  const achat = $('[data-achat]');
  if (achat) {
    const bouton = $('[type=submit]', achat), voir = $('.b-vers-panier', achat), dispo = $('p[data-dispo]', achat);
    const nombre = $('[data-nombre]', achat), plein = $('[data-plein]', achat);
    let n = 1, retour;
    const choisi = () => $('input[name=variante]:checked', achat) || $('input[name=variante]', achat);
    // On ne peut pas demander plus que le stock, en comptant ce qui est déjà dans le panier
    const reste = () => Number(choisi().dataset.max) - (lire()[choisi().value] || 0);
    const regler = q => {
      const r = reste();
      n = Math.max(1, Math.min(q, r));
      if (r > 0) plein.hidden = true;
      if (!nombre) return;
      nombre.textContent = n;
      $('[data-pas="-1"]', achat).disabled = n <= 1;
      $('[data-pas="1"]', achat).disabled = n >= r;
    };
    achat.addEventListener('change', e => {
      const v = e.target;
      $('[data-prix]:not(input)').textContent = v.dataset.prix;
      dispo.textContent = v.dataset.dispo;
      plein.hidden = true;
      regler(n);
    });
    achat.addEventListener('click', e => { const b = e.target.closest('[data-pas]'); if (b) regler(n + Number(b.dataset.pas)); });
    const depart = bouton.innerHTML;
    achat.addEventListener('submit', e => {
      e.preventDefault();
      voir.hidden = false;
      if (reste() < 1) { plein.hidden = false; return; }
      const id = choisi().value, p = lire();
      p[id] = (p[id] || 0) + n;
      ecrire(p);
      bouton.textContent = n > 1 ? `${n} ajoutés` : 'Ajouté';
      regler(1);
      clearTimeout(retour); retour = setTimeout(() => { bouton.innerHTML = depart; }, 1600);
    });
    regler(1);
    addEventListener('pageshow', () => regler(n));
  }

  // ---------- Panier ----------
  const page = $('[data-panier]');
  if (page) {
    $$('[data-panier-lien]').forEach(a => { a.style.display = 'none'; });
    const zone = $('[data-contenu]', page), options = $('template[data-pays]', page).innerHTML;
    let pays = 'CH', devis = null, demande = 0;
    try { pays = localStorage.getItem('ka_pays') || 'CH'; } catch (_) {}
    if (!options.includes(`value="${pays}"`)) pays = 'CH';
    const articles = () => Object.entries(lire()).map(([variante, qte]) => ({ variante, qte }));
    const afficher = (d, erreur) => {
      devis = d;
      ecrire(Object.fromEntries(d.lignes.map(l => [l.variante, l.qte])));
      const messages = [...new Set([erreur, ...d.messages].filter(Boolean))].map(m => `<p>${esc(m)}</p>`).join('');
      const alerte = messages ? `<div class="b-messages" role="alert">${messages}</div>` : '';
      if (!d.lignes.length) { zone.innerHTML = `${alerte}<p class="chapeau">Votre panier est vide.</p><p class="b-actions"><a class="lien" href="/boutique">Voir la boutique</a></p>`; return; }
      zone.innerHTML = `${alerte}<div>${d.lignes.map(l => `<div class="b-ligne" data-v="${esc(l.variante)}">
          ${l.image ? `<img src="/boutique/m/${l.image.id}/mini" alt="">` : '<span></span>'}
          <div class="b-ligne-titre"><strong><a href="/boutique/${esc(l.slug)}">${esc(l.titre)}</a></strong>${l.nom ? `<span>${esc(l.nom)}</span><br>` : ''}<button type="button" data-q="0">Retirer</button></div>
          ${l.max > 1 ? `<div class="b-qte"><button type="button" data-q="${l.qte - 1}" aria-label="Un de moins"${l.qte < 2 ? ' disabled' : ''}>−</button><span>${l.qte}</span><button type="button" data-q="${l.qte + 1}" aria-label="Un de plus"${l.qte >= l.max ? ' disabled' : ''}>+</button></div>` : '<span class="b-qte" style="visibility:hidden"></span>'}
          <span class="b-ligne-prix">${prix(l.prix * l.qte)}</span></div>`).join('')}</div>
        <div class="b-recap">
          ${d.physique ? `<div><label for="b-pays">Livraison</label><select id="b-pays">${options}</select></div>
          <div><span>Frais de port</span><span>${d.erreurPort ? '' : prix(d.port)}</span></div>` : ''}
          ${d.erreurPort ? `<p class="b-erreur" role="alert">${esc(d.erreurPort)}</p>` : `<div class="b-total"><span>Total</span><span>${prix(d.total)}</span></div>`}
          <button class="bouton-plein" type="button" data-payer${d.erreurPort ? ' disabled' : ''}>Payer <span aria-hidden="true">→</span></button>
          ${d.physique && d.delai ? `<p class="b-note">Délai de livraison estimé après l'envoi : ${esc(d.delai)}.</p>` : ''}
          ${d.physique && !['CH', 'LI'].includes(d.pays) ? '<p class="b-note">Hors de Suisse, des taxes ou des droits de douane peuvent être demandés à la réception.</p>' : ''}
          <p class="b-note">En payant, vous acceptez les <a href="/boutique/conditions">conditions de vente</a>.</p></div>`;
      const s = $('#b-pays', zone);
      if (s) s.value = d.pays;
    };
    const chiffrer = async () => {
      const n = ++demande;
      zone.classList.add('attente');
      try { const d = await poster('devis', { articles: articles(), pays }); if (n === demande) afficher(d); }
      catch (e) { if (n === demande) zone.innerHTML = `<p class="chapeau" role="alert">${esc(e.message)}</p>`; }
      finally { if (n === demande) zone.classList.remove('attente'); }
    };
    zone.addEventListener('change', e => { if (e.target.id !== 'b-pays') return; pays = e.target.value; try { localStorage.setItem('ka_pays', pays); } catch (_) {} chiffrer(); });
    zone.addEventListener('click', async e => {
      const q = e.target.closest('[data-q]');
      if (q) {
        const p = lire(), id = q.closest('[data-v]').dataset.v, n = Number(q.dataset.q);
        if (n > 0) p[id] = n; else delete p[id];
        ecrire(p); chiffrer(); return;
      }
      const b = e.target.closest('[data-payer]');
      if (!b) return;
      b.disabled = true; b.textContent = 'Un instant…';
      try { location.href = (await poster('commander', { articles: articles(), pays: devis.pays, total: devis.total })).url; }
      catch (er) { if (er.devis) afficher(er.devis, er.message); else { afficher(devis, er.message); } $('.b-messages', zone)?.scrollIntoView({ block: 'center' }); }
    });
    // Retour depuis la page de paiement : les exemplaires réservés sont rendus tout de suite
    const annule = new URLSearchParams(location.search).get('annule');
    const depart = annule ? poster('annuler', { commande: annule }).catch(() => {}).then(() => history.replaceState(null, '', '/boutique/panier')) : Promise.resolve();
    depart.then(chiffrer);
    addEventListener('pageshow', e => { if (e.persisted) chiffrer(); });
  }

  // ---------- Paiement de test ----------
  const essai = $('[data-paiement-test]');
  if (essai) essai.addEventListener('submit', async e => {
    e.preventDefault();
    const b = $('button', essai), etat = $('.formulaire-etat', essai);
    b.disabled = true;
    try { location.href = (await poster('payer-test', { commande: essai.dataset.paiementTest, ...Object.fromEntries(new FormData(essai)) })).url; }
    catch (er) { etat.textContent = er.message; b.disabled = false; }
  });

  // ---------- Commande ----------
  if ($('[data-attente]')) {
    const cle = 'attente' + location.pathname, n = Number(sessionStorage.getItem(cle) || 0);
    if (n < 20) { sessionStorage.setItem(cle, n + 1); setTimeout(() => location.reload(), 4000); }
  }
  const commande = $('[data-commande]');
  if (commande) {
    $('[data-copier-lien]', commande).addEventListener('click', async e => {
      try { await navigator.clipboard.writeText(location.origin + location.pathname); e.target.textContent = 'Lien copié'; } catch (_) { prompt('Copiez ce lien :', location.href); }
    });
    poster('annoncer', { commande: commande.dataset.commande }).then(d => {
      if (!d.premiere) return;
      ecrire({}); // première ouverture après l'achat : le panier est vidé
      if (!web3) return;
      return fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({
        access_key: web3, from_name: 'Boutique', subject: `${d.test ? '[TEST] ' : ''}Nouvelle commande ${d.numero}`, message: `${d.articles}\nTotal : ${d.total}\n\nLe détail et l'adresse : ${d.dashboard}` }) });
    }).catch(() => {});
  }
})();
