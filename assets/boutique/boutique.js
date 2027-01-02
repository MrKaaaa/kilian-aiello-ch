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
    if (!r.ok) throw Object.assign(new Error(d.erreur || 'Connexion impossible. Réessayez.'), { devis: d.devis, champ: d.champ });
    return d;
  };
  // Email à Kilian par Web3Forms, tant que le serveur ne peut pas l'envoyer lui-même (Resend)
  const relayer = d => d.relais && web3 && fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({
    access_key: web3, from_name: 'Boutique', subject: d.relais.sujet, message: d.relais.message }) }).catch(() => {});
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
    const reste = () => {
      const p = lire(), deja = $$('input[name=variante]', achat).reduce((s, v) => s + (p[v.value] || 0), 0);
      return Math.min(Number(choisi().dataset.max) - (p[choisi().value] || 0), Number(achat.dataset.limite) - deja);
    };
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
    const zone = $('[data-contenu]', page), caisse = $('[data-caisse]', page), livraison = $('[data-livraison]', page), recap = $('[data-recap]', page);
    const champ = nom => caisse.elements[nom], noms = ['pays', 'nom', 'rue', 'complement', 'npa', 'ville', 'region'];
    let devis = null, demande = 0;
    // L'adresse reste dans cet onglet seulement, pour ne pas la retaper après un paiement abandonné
    try { const a = JSON.parse(sessionStorage.getItem('ka_adresse')) || {}; noms.forEach(n => { if (a[n]) champ(n).value = a[n]; }); } catch (_) {}
    const adresse = () => Object.fromEntries(noms.map(n => [n, champ(n).value]));
    const garder = () => { try { sessionStorage.setItem('ka_adresse', JSON.stringify(adresse())); } catch (_) {} };
    // Un fichier seul : seul le pays est demandé
    const region = () => {
      const colis = !devis || devis.physique, oui = colis && livraison.dataset.regions.split(' ').includes(champ('pays').value);
      $('[data-region]', caisse).hidden = !oui; champ('region').disabled = !oui;
      noms.slice(1, -1).forEach(n => { champ(n).disabled = champ(n).closest('label').hidden = !colis; });
      $('[data-legende]', livraison).textContent = colis ? 'Adresse de livraison' : 'Votre pays';
    };
    region();
    const articles = () => Object.entries(lire()).map(([variante, qte]) => ({ variante, qte }));
    // Sous le champ à corriger s'il y en a un, sinon au-dessus du bouton
    const erreur = (texte, c) => {
      $('[data-erreur]', caisse)?.remove();
      if (!texte) return;
      const e = document.createElement('p');
      e.className = 'b-erreur'; e.dataset.erreur = ''; e.setAttribute('role', 'alert'); e.textContent = texte;
      if (c) { c.closest('label').append(e); c.focus(); c.closest('label').scrollIntoView({ block: 'center' }); }
      else { $('[type=submit]', recap).before(e); e.scrollIntoView({ block: 'center' }); }
    };
    const afficher = d => {
      devis = d;
      ecrire(Object.fromEntries(d.lignes.map(l => [l.variante, l.qte])));
      const messages = [...new Set(d.messages)].map(m => `<p>${esc(m)}</p>`).join('');
      const alerte = messages ? `<div class="b-messages" role="alert">${messages}</div>` : '';
      caisse.hidden = !d.lignes.length;
      if (!d.lignes.length) { zone.innerHTML = `${alerte}<p class="chapeau">Votre panier est vide.</p><p class="b-actions"><a class="lien" href="/boutique">Voir la boutique</a></p>`; return; }
      zone.innerHTML = `${alerte}<div>${d.lignes.map(l => `<div class="b-ligne" data-v="${esc(l.variante)}">
          ${l.image ? `<img src="/boutique/m/${l.image.id}/mini" alt="">` : '<span></span>'}
          <div class="b-ligne-titre"><strong><a href="/boutique/${esc(l.slug)}">${esc(l.titre)}</a></strong>${l.nom ? `<span>${esc(l.nom)}</span><br>` : ''}<button type="button" data-q="0">Retirer</button></div>
          ${l.max > 1 ? `<div class="b-qte"><button type="button" data-q="${l.qte - 1}" aria-label="Un de moins"${l.qte < 2 ? ' disabled' : ''}>−</button><span>${l.qte}</span><button type="button" data-q="${l.qte + 1}" aria-label="Un de plus"${l.qte >= l.max ? ' disabled' : ''}>+</button></div>` : '<span class="b-qte" style="visibility:hidden"></span>'}
          <span class="b-ligne-prix">${prix(l.prix * l.qte)}</span></div>`).join('')}</div>`;
      region();
      const coches = Object.fromEntries($$('[type=checkbox]', recap).map(x => [x.name, x.checked ? ' checked' : '']));
      const case_ = (nom, texte) => `<label class="b-case"><input type="checkbox" name="${nom}" required${coches[nom] || ''}><span>${texte}</span></label>`;
      const portConnu = d.physique && !d.sansPays && !d.erreurPort;
      recap.innerHTML = `
          ${d.physique ? `<div><span>Articles</span><span>${prix(d.sousTotal)}</span></div>
          <div aria-live="polite"><span>Frais de livraison</span><span>${portConnu ? (d.port ? prix(d.port) : 'offerts') : d.sansPays ? 'selon votre pays' : ''}</span></div>` : ''}
          ${d.erreurPort ? `<p class="b-erreur" role="alert">${esc(d.erreurPort)} <a class="lien" href="/contact/">M’écrire</a></p>` : `<div class="b-total"><span>Total</span><span>${prix(d.total)}${d.sansPays && d.physique ? '<small>+ frais de livraison</small>' : ''}</span></div>`}
          ${case_('accepte', 'J’accepte les <a href="/boutique/conditions" target="_blank">conditions de vente</a>.')}
          ${d.renonciation ? case_('renonce', 'Je veux recevoir mon fichier tout de suite, et j’accepte de perdre ainsi mon droit de rétractation pour ce fichier.') : ''}
          <button class="bouton-plein" type="submit"${d.erreurPort ? ' disabled' : ''}>Commander et payer <span aria-hidden="true">→</span></button>
          ${portConnu && d.delai ? `<p class="b-note">Délai de livraison estimé après l'envoi : ${esc(d.delai)}.</p>` : ''}
          ${portConnu && !['CH', 'LI'].includes(d.pays) ? '<p class="b-note">Hors de Suisse, la TVA de votre pays, des droits de douane et des frais peuvent être demandés à la réception. Ils s’ajoutent à ce total.</p>' : ''}
          ${d.retractation && d.physique ? '<p class="b-note">Vous avez 14 jours après la réception pour changer d’avis. Les frais de renvoi sont à votre charge. <a href="/boutique/conditions" target="_blank">En savoir plus</a></p>' : ''}`;
    };
    const chiffrer = async () => {
      const n = ++demande;
      page.classList.add('attente');
      try { const d = await poster('devis', { articles: articles(), pays: champ('pays').value }); if (n === demande) afficher(d); }
      catch (e) { if (n === demande) { caisse.hidden = true; zone.innerHTML = `<p class="chapeau" role="alert">${esc(e.message)}</p>`; } }
      finally { if (n === demande) page.classList.remove('attente'); }
    };
    caisse.addEventListener('input', () => { garder(); erreur(''); });
    caisse.addEventListener('change', e => { garder(); if (e.target === champ('pays')) { region(); chiffrer(); } });
    zone.addEventListener('click', e => {
      const q = e.target.closest('[data-q]');
      if (!q) return;
      const p = lire(), id = q.closest('[data-v]').dataset.v, n = Number(q.dataset.q);
      if (n > 0) p[id] = n; else delete p[id];
      ecrire(p); chiffrer();
    });
    caisse.addEventListener('submit', async e => {
      e.preventDefault();
      if (page.classList.contains('attente')) return; // le total est en train de changer
      const b = $('[type=submit]', recap), texte = b.innerHTML;
      b.disabled = true; b.textContent = 'Un instant…';
      try { location.href = (await poster('commander', { articles: articles(), pays: devis.pays, total: devis.total, accepte: !!champ('accepte')?.checked, renonce: !!champ('renonce')?.checked, adresse: devis.physique ? adresse() : undefined })).url; }
      catch (er) {
        if (er.devis) afficher(er.devis); else { b.disabled = false; b.innerHTML = texte; }
        if (caisse.hidden) return;
        erreur(er.message, er.champ && champ(er.champ));
      }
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

  // ---------- Suivre ma commande ----------
  const suivi = $('[data-suivi]');
  if (suivi) suivi.addEventListener('submit', async e => {
    e.preventDefault();
    const b = $('button', suivi), etat = $('.formulaire-etat', suivi);
    b.disabled = true; etat.textContent = '';
    try { location.href = (await poster('suivi', Object.fromEntries(new FormData(suivi)))).url; }
    catch (er) { etat.textContent = er.message; }
    b.disabled = false;
  });

  // ---------- Renoncer au contrat : on remplit, on vérifie, on confirme ----------
  const retrait = $('[data-retractation]');
  if (retrait) {
    const etapes = $$('[data-etape]', retrait), etat = $('.formulaire-etat', retrait);
    const montrer = n => { etapes.forEach((x, i) => { x.hidden = i !== n; }); etat.textContent = ''; };
    const lignes = l => l.map(x => `<li>${esc(x)}</li>`).join('');
    $('[data-modifier]', retrait).addEventListener('click', () => montrer(0));
    retrait.addEventListener('submit', async e => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(retrait));
      if (!etapes[0].hidden) {
        $('[data-resume]', retrait).innerHTML = lignes([`Nom : ${d.nom}`, `Commande : ${d.numero}`, `Email : ${d.email}`, `Articles : ${d.articles.trim() || 'toute la commande'}`]);
        montrer(1);
        $('.b-numero', retrait).focus({ preventScroll: true });
        return;
      }
      const b = $('[type=submit]', etapes[1]);
      b.disabled = true; etat.textContent = '';
      try {
        const r = await poster('retracter', d);
        relayer(r);
        const recu = $('[data-recu]');
        recu.innerHTML = `<p class="b-numero" tabindex="-1">Votre rétractation est enregistrée</p><ul class="b-lignes">${lignes(r.lignes)}</ul><p class="b-note">${r.email ? 'Un accusé de réception part à cette adresse.' : 'Gardez une copie de cette page.'} Je reviens vers vous très vite pour la suite.</p>`;
        retrait.hidden = true; recu.hidden = false;
        $('.b-numero', recu).focus();
      } catch (er) { etat.textContent = er.message; }
      b.disabled = false;
    });
  }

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
      return relayer(d);
    }).catch(() => {});
  }
})();
