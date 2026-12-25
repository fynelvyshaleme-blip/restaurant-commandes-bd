// Écrans de l'application. Les données viennent de la fonction api(),
// définie dans api.js (MySQL) ou dans demo.js (démonstration).
{
  const $ = (s) => document.querySelector(s);
  const NOMS = {
    SUR_PLACE: 'Sur place', A_EMPORTER: 'À emporter', A_L_AVANCE: "À l'avance", LIVRAISON: 'Livraison',
    ENREGISTREE: 'Enregistrée', EN_PREPARATION: 'En préparation', PRETE: 'Prête',
    EN_LIVRAISON: 'En livraison', TERMINEE: 'Terminée', ANNULEE: 'Annulée',
    ESPECES: 'Espèces', CARTE: 'Carte', MOBILE_MONEY: 'Mobile money',
    ENTREE: 'Entrées', PLAT: 'Plats', ACCOMPAGNEMENT: 'Accompagnements', DESSERT: 'Desserts', BOISSON: 'Boissons',
  };
  const MODES = ['ESPECES', 'CARTE', 'MOBILE_MONEY'];
  const VIDE = { type: 'SUR_PLACE', numtable: '', prevue: '', client: '', adresse: '', frais: '1000', paiement: '', lignes: {} };

  let D = null;                                  // données affichées
  let brouillon = lireBrouillon();               // commande en cours de saisie
  let filtre = '';                               // recherche dans l'historique

  // ---------- Petites fonctions ----------
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const nombre = (v) => Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  const francs = (v) => nombre(v) + '\u00a0F';
  const date = (v) => { const m = /^(\d+)-(\d+)-(\d+)(?:[ T](\d+:\d+))?/.exec(v || ''); return m ? `${m[3]}/${m[2]}/${m[1]}${m[4] ? ' ' + m[4] : ''}` : ''; };
  const trouver = (liste, num) => D[liste].find((x) => x.num === Number(num));
  const nomClient = (num) => { const c = num && trouver('clients', num); return c ? c.prenom + ' ' + c.nom : 'Client de passage'; };
  const options = (liste, choisi, vide) => (vide ? `<option value="">${vide}</option>` : '')
    + liste.map(([v, t]) => `<option value="${h(v)}"${String(v) === String(choisi) ? ' selected' : ''}>${h(t)}</option>`).join('');

  function lireBrouillon() {
    try { return { ...VIDE, lignes: {}, ...JSON.parse(localStorage.getItem('brouillon')) }; } catch (e) { return { ...VIDE, lignes: {} }; }
  }
  function garderBrouillon() {
    try { localStorage.setItem('brouillon', JSON.stringify(brouillon)); } catch (e) { /* sans importance */ }
  }

  let minuteur;
  function annoncer(texte, refus) {
    const m = $('#message');
    m.textContent = texte;
    m.className = refus ? 'vu non' : 'vu';
    clearTimeout(minuteur);
    minuteur = setTimeout(() => { m.className = ''; }, refus ? 7000 : 3500);
  }

  // Exécute une opération ; la base accepte ou refuse
  let occupe = false;
  async function agir(action, donnees, succes) {
    if (occupe) return null;
    occupe = true;
    try {
      const r = await api(action, donnees);
      D = r.donnees;
      annoncer(typeof succes === 'function' ? succes(r.num) : succes);
      return { num: r.num };
    } catch (e) {
      annoncer(e.message, true);
      return null;
    } finally { occupe = false; }
  }

  // Ouvre une boîte avec un formulaire ; « valider » renvoie vrai pour fermer
  function demander(titre, contenu, bouton, valider) {
    const b = $('#boite');
    b.innerHTML = `<form><h2>${h(titre)}</h2>${contenu}<div class="actions"><button type="button" id="fermer">Retour</button><button class="fort">${h(bouton)}</button></div></form>`;
    b.querySelector('#fermer').onclick = () => b.close();
    b.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      if (await valider(Object.fromEntries(new FormData(e.target)))) b.close();
    };
    b.showModal();
  }

  // ---------- Écran : service ----------
  function ticket(c) {
    const b = (action, texte, fort) => `<button data-a="${action}" data-n="${c.num}"${fort ? ' class="fort"' : ''}>${texte}</button>`;
    const livraison = c.type === 'LIVRAISON';
    const adresse = livraison && trouver('adresses', c.adresse);
    const livreur = c.livreur && trouver('livreurs', c.livreur);
    const suite = {
      ENREGISTREE: b('EN_PREPARATION', 'Commencer la préparation', true),
      EN_PREPARATION: b('PRETE', 'Marquer comme prête', true),
      PRETE: livraison ? b('EN_LIVRAISON', 'Départ en livraison', true) : b('TERMINEE', 'Remettre au client', true),
      EN_LIVRAISON: b('TERMINEE', 'Marquer comme livrée', true),
    }[c.etat];
    const lieu = c.numtable ? 'Table ' + c.numtable : c.prevue ? 'Prévue le ' + date(c.prevue)
      : adresse ? `${adresse.rue}, ${adresse.quartier}` : '';
    return `<article class="ticket"><div class="tete"><b>N° ${c.num}</b><span>${NOMS[c.type]}</span></div>
      <p>${h(nomClient(c.client))}</p>${lieu ? `<p class="note">${h(lieu)}</p>` : ''}
      ${livraison ? `<p class="note">Livreur : ${livreur ? h(livreur.nom) : 'à désigner'}</p>` : ''}
      <ul>${c.lignes.map((l) => `<li>${l.qte} × ${h(trouver('articles', l.article).nom)}</li>`).join('')}</ul>
      <div class="pied"><b>${francs(c.montant)}</b>${c.paiement ? '<span>Payée</span>' : '<span class="du">À payer</span>'}</div>
      <div class="actions">${suite}${c.paiement ? '' : b('payer', 'Encaisser')}
      ${livraison && c.etat !== 'EN_LIVRAISON' ? b('livreur', livreur ? 'Changer de livreur' : 'Choisir le livreur') : ''}
      ${c.etat === 'ENREGISTREE' && !c.paiement ? b('ANNULEE', 'Annuler') : ''}</div></article>`;
  }

  function vueService() {
    const colonnes = [['ENREGISTREE', 'Enregistrées'], ['EN_PREPARATION', 'En préparation'], ['PRETE', 'Prêtes'], ['EN_LIVRAISON', 'En livraison']];
    $('#vue').innerHTML = `<div class="tableau">${colonnes.map(([etat, titre]) => {
      const liste = D.commandes.filter((c) => c.etat === etat);
      return `<section><h2><span>${titre}</span><span>${liste.length}</span></h2>${liste.map(ticket).join('') || '<p class="note">Aucune commande</p>'}</section>`;
    }).join('')}</div>`;
  }

  const MESSAGES = {
    EN_PREPARATION: 'Préparation commencée, stock mis à jour', PRETE: 'Commande prête',
    EN_LIVRAISON: 'Commande partie en livraison', TERMINEE: 'Commande terminée', ANNULEE: 'Commande annulée',
  };
  async function actionTicket(action, num) {
    const c = trouver('commandes', num);
    if (action === 'payer') {
      demander(`Encaisser la commande ${num}`, `<p class="chiffre">${francs(c.montant)}</p><br><label>Mode de paiement<select name="mode">${options(MODES.map((m) => [m, NOMS[m]]))}</select></label><p class="note">Un paiement est définitif.</p>`, 'Encaisser',
        async (f) => { const r = await agir('payer', { num, mode: f.mode }, 'Paiement enregistré'); if (r) afficher(); return r; });
    } else if (action === 'livreur') {
      demander(`Livreur de la commande ${num}`, `<label>Livreur<select name="livreur">${options(D.livreurs.map((l) => [l.num, l.nom]), c.livreur)}</select></label>`, 'Choisir',
        async (f) => { const r = await agir('livreur', { num, livreur: Number(f.livreur) }, 'Livreur désigné'); if (r) afficher(); return r; });
    } else if (action === 'ANNULEE') {
      demander(`Annuler la commande ${num} ?`, '<p>Une commande annulée reste dans l\'historique, mais ne peut plus être reprise.</p>', 'Annuler la commande',
        async () => { const r = await agir('avancer', { num, etat: action }, MESSAGES[action]); if (r) afficher(); return r; });
    } else if (await agir('avancer', { num, etat: action }, MESSAGES[action])) afficher();
  }

  // ---------- Écran : nouvelle commande ----------
  function vueNouvelle() {
    const b = brouillon;
    const categories = ['ENTREE', 'PLAT', 'ACCOMPAGNEMENT', 'DESSERT', 'BOISSON'];
    const oblige = b.type === 'LIVRAISON' || b.type === 'A_L_AVANCE';
    if (b.client && !trouver('clients', b.client)) b.client = '';
    const adresses = D.adresses.filter((a) => a.client === Number(b.client));
    if (!adresses.some((a) => a.num === Number(b.adresse))) b.adresse = adresses[0] ? adresses[0].num : '';
    for (const n of Object.keys(b.lignes)) { const a = trouver('articles', n); if (!a || !a.aumenu) delete b.lignes[n]; }
    $('#vue').innerHTML = `<div class="saisie"><div><h2>La carte</h2>${categories.map((k) => {
      const liste = D.articles.filter((a) => a.categorie === k && a.aumenu);
      return liste.length ? `<h3>${NOMS[k]}</h3><div class="carte">${liste.map((a) => `<button class="plat" data-plus="${a.num}"${a.portions < 1 ? ' disabled' : ''}><b>${h(a.nom)}</b><span>${francs(a.prix)}</span><small>${a.portions < 1 ? 'Épuisé' : a.portions + (a.portions > 1 ? ' portions possibles' : ' portion possible')}</small></button>`).join('')}</div>` : '';
    }).join('')}</div>
    <form class="note-commande" id="commande"><h2>Commande</h2>
      <fieldset class="choix"><legend>Type</legend>${['SUR_PLACE', 'A_EMPORTER', 'A_L_AVANCE', 'LIVRAISON'].map((t) => `<label><input type="radio" name="type" value="${t}"${t === b.type ? ' checked' : ''}>${NOMS[t]}</label>`).join('')}</fieldset>
      ${b.type === 'SUR_PLACE' ? `<label>Numéro de table<input name="numtable" id="numtable" type="number" min="1" inputmode="numeric" value="${h(b.numtable)}"></label>` : ''}
      ${b.type === 'A_L_AVANCE' ? `<label>Date et heure prévues<input name="prevue" id="prevue" type="datetime-local" value="${h(b.prevue)}"></label>` : ''}
      <label>Client${oblige ? '' : ' (facultatif)'}<select name="client" id="client">${options(D.clients.map((c) => [c.num, `${c.nom} ${c.prenom}`]), b.client, oblige ? 'Choisir un client' : 'Client de passage')}</select></label>
      <p><button type="button" class="lien" id="nouveau-client">Ajouter un client</button></p>
      ${b.type === 'LIVRAISON' ? `<label>Adresse de livraison<select name="adresse" id="adresse">${options(adresses.map((a) => [a.num, `${a.libelle} : ${a.rue}, ${a.quartier}`]), b.adresse, adresses.length ? '' : b.client ? 'Aucune adresse' : 'Choisir d\'abord le client')}</select></label>
        ${b.client ? '<p><button type="button" class="lien" id="nouvelle-adresse">Ajouter une adresse</button></p>' : ''}
        <label>Frais de livraison (F)<input name="frais" id="frais" type="number" min="0" step="100" inputmode="numeric" value="${h(b.frais)}"></label>` : ''}
      <div id="panier"></div>
      <label>Paiement<select name="paiement" id="paiement">${options(MODES.map((m) => [m, 'Payée en ' + NOMS[m].toLowerCase()]), b.paiement, 'Plus tard')}</select></label>
      <button class="fort">Enregistrer la commande</button></form></div>`;
    vuePanier();
  }

  function vuePanier() {
    const lignes = Object.entries(brouillon.lignes).map(([n, q]) => ({ a: trouver('articles', n), q }));
    const frais = brouillon.type === 'LIVRAISON' ? Number(brouillon.frais) || 0 : 0;
    const total = lignes.reduce((s, l) => s + l.a.prix * l.q, frais);
    $('#panier').innerHTML = (lignes.length ? `<ul class="panier">${lignes.map(({ a, q }) => `<li><span>${h(a.nom)}</span><span class="pas"><button type="button" data-moins="${a.num}" aria-label="Retirer un ${h(a.nom)}">−</button><b>${q}</b><button type="button" data-plus="${a.num}" aria-label="Ajouter un ${h(a.nom)}">+</button></span><span>${francs(a.prix * q)}</span></li>`).join('')}</ul>`
      : '<p class="note">Touchez un article de la carte pour l\'ajouter.</p>') + `<p class="total"><span>Total</span><span>${francs(total)}</span></p>`;
    garderBrouillon();
  }

  async function enregistrerCommande() {
    const b = brouillon;
    const r = await agir('commander', {
      type: b.type,
      numtable: b.type === 'SUR_PLACE' ? b.numtable : null,
      prevue: b.type === 'A_L_AVANCE' ? b.prevue : null,
      client: b.client || null,
      adresse: b.type === 'LIVRAISON' ? b.adresse || null : null,
      frais: b.frais || 0,
      paiement: b.paiement || null,
      lignes: Object.entries(b.lignes).map(([article, qte]) => ({ article: Number(article), qte })),
    }, (num) => `Commande ${num} enregistrée`);
    if (r) {
      brouillon = { ...VIDE, lignes: {} };
      garderBrouillon();
      location.hash = '#service';
    }
  }

  function nouveauClient(apres) {
    demander('Nouveau client', `<label>Nom<input name="nom" required maxlength="40"></label><label>Prénom<input name="prenom" required maxlength="40"></label>
      <label>Téléphone<input name="telephone" type="tel" required maxlength="20" placeholder="+24100000010"></label><label>Email (facultatif)<input name="email" type="email" maxlength="80"></label>`, 'Ajouter',
      async (f) => { const r = await agir('client', f, 'Client ajouté'); if (r) apres(r.num); return r; });
  }
  function nouvelleAdresse(client, apres) {
    demander('Nouvelle adresse', `<p>Pour ${h(nomClient(client))}</p><label>Nom de l'adresse<input name="libelle" required maxlength="30" placeholder="Maison"></label><label>Rue<input name="rue" required maxlength="80"></label>
      <label>Quartier<input name="quartier" required maxlength="40"></label><label>Ville<input name="ville" required maxlength="40" value="Libreville"></label><label>Indications (facultatif)<input name="indications" maxlength="150"></label>`, 'Ajouter',
      async (f) => { const r = await agir('adresse', { ...f, client: Number(client) }, 'Adresse ajoutée'); if (r) apres(r.num); return r; });
  }

  // ---------- Écran : historique ----------
  function vueHistorique() {
    $('#vue').innerHTML = `<div class="entete"><h2>Historique des commandes</h2><input id="recherche" type="search" placeholder="Numéro, client, état…" aria-label="Rechercher une commande" value="${h(filtre)}"></div><div id="liste"></div>`;
    listeHistorique();
  }
  function listeHistorique() {
    const mots = filtre.toLowerCase();
    const liste = [...D.commandes].reverse().filter((c) => `${c.num} ${nomClient(c.client)} ${NOMS[c.type]} ${NOMS[c.etat]}`.toLowerCase().includes(mots));
    $('#liste').innerHTML = liste.length ? tableau(['N°', 'Date', 'Client', 'Type', 'État', '*Montant', ''],
      liste.map((c) => [c.num, date(c.date), h(nomClient(c.client)), NOMS[c.type], NOMS[c.etat], francs(c.montant), `<button data-detail="${c.num}">Détail</button>`])) : '<p>Aucune commande ne correspond.</p>';
  }
  function detailCommande(num) {
    const c = trouver('commandes', num);
    const b = $('#boite');
    b.innerHTML = `<h2>Commande ${num}</h2><p>${NOMS[c.type]}, ${h(nomClient(c.client))}</p>
      ${tableau(['Article', '*Qté', '*Prix', '*Montant'], [...c.lignes.map((l) => [h(trouver('articles', l.article).nom), l.qte, francs(l.prix), francs(l.prix * l.qte)]), ...(c.type === 'LIVRAISON' ? [['Livraison', '', '', francs(c.frais)]] : [])], '')}
      <p class="total"><span>Total</span><span>${francs(c.montant)}</span></p><p>${c.paiement ? 'Payée : ' + NOMS[c.paiement].toLowerCase() : 'Non payée'}</p>
      <h3>Suivi</h3>${tableau(['État', 'Date'], [['Enregistrée', date(c.date)], ...c.suivi.map((s) => [NOMS[s.etat], date(s.date)])], '')}
      <div class="actions"><button id="fermer">Fermer</button></div>`;
    b.querySelector('#fermer').onclick = () => b.close();
    b.showModal();
  }

  // Tableau : un titre qui commence par « * » est aligné à droite
  function tableau(titres, lignes, classe = 'pile') {
    const n = (t) => (t[0] === '*' ? ' class="n"' : '');
    const t = (x) => x.replace('*', '');
    return `<div class="defile"><table class="${classe}"><thead><tr>${titres.map((x) => `<th${n(x)}>${t(x)}</th>`).join('')}</tr></thead><tbody>${lignes.map((l) => `<tr>${l.map((v, i) => `<td${n(titres[i])} data-l="${t(titres[i])}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  // ---------- Écran : clients ----------
  function vueClients() {
    $('#vue').innerHTML = `<div class="entete"><h2>Clients</h2><button class="fort" id="ajout-client">Ajouter un client</button></div>${tableau(
      ['Nom', 'Téléphone', 'Adresses', '*Commandes', '*Total payé', ''],
      D.clients.map((c) => {
        const siennes = D.commandes.filter((x) => x.client === c.num);
        return [`${h(c.nom)} ${h(c.prenom)}`, h(c.telephone), D.adresses.filter((a) => a.client === c.num).map((a) => `${h(a.libelle)} : ${h(a.rue)}, ${h(a.quartier)}`).join('<br>') || 'Aucune',
          siennes.length, francs(siennes.filter((x) => x.paiement).reduce((s, x) => s + x.montant, 0)), `<button data-adresse="${c.num}">Ajouter une adresse</button>`];
      }))}`;
  }

  // ---------- Écran : carte et stock ----------
  function vueCarte() {
    $('#vue').innerHTML = `<div class="deux"><section><h2>Carte</h2>${tableau(['Article', '*Prix', '*Portions', ''],
      D.articles.map((a) => [`<span>${h(a.nom)}${a.aumenu ? '' : ' (retiré)'}</span>`, francs(a.prix), a.portions, `<button data-article="${a.num}">Modifier</button>`]))}</section>
      <section><h2>Stock</h2>${tableau(['Ingrédient', '*En stock', '*Alerte', ''],
      D.ingredients.map((i) => [h(i.nom), `<span class="${i.stock <= i.seuil ? 'bas' : ''}">${nombre(i.stock)} ${i.unite === 'piece' ? 'pièces' : i.unite}${i.stock <= i.seuil ? ', à racheter' : ''}</span>`, nombre(i.seuil), `<button data-stock="${i.num}">Ajouter</button>`]))}</section></div>`;
  }
  function modifierArticle(num) {
    const a = trouver('articles', num);
    demander(a.nom, `<label>Prix (F)<input name="prix" type="number" min="1" inputmode="numeric" required value="${a.prix}"></label><label>Présence<select name="aumenu">${options([['1', 'À la carte'], ['0', 'Retiré de la carte']], a.aumenu ? '1' : '0')}</select></label><p class="note">Les commandes déjà enregistrées gardent leur ancien prix.</p>`, 'Enregistrer',
      async (f) => { const r = await agir('article', { num, prix: f.prix, aumenu: Number(f.aumenu) }, 'Article modifié'); if (r) afficher(); return r; });
  }
  function ajouterStock(num) {
    const i = trouver('ingredients', num);
    demander('Réapprovisionner : ' + i.nom, `<label>Quantité à ajouter (${i.unite === 'piece' ? 'pièces' : i.unite})<input name="qte" type="number" min="0.01" step="any" required></label>`, 'Ajouter au stock',
      async (f) => { const r = await agir('reapprovisionner', { num, qte: f.qte }, 'Stock mis à jour'); if (r) afficher(); return r; });
  }

  // ---------- Écran : ventes ----------
  function vueVentes() {
    const barres = (liste, format, nom) => {
      const max = Math.max(...liste.map((x) => x.valeur), 1);
      return `<div class="barres">${liste.map((x) => `<div><span>${h(nom(x.nom))}</span><i><b style="width:${x.valeur / max * 100}%"></b></i><strong>${format(x.valeur)}</strong></div>`).join('')}</div>`;
    };
    const v = D.ventes;
    $('#vue').innerHTML = `<h2>Recette encaissée</h2><p class="chiffre">${francs(v.jours.reduce((s, x) => s + x.valeur, 0))}</p><p class="note">${D.commandes.filter((c) => c.paiement).length} commandes payées</p><br>
      <div class="deux"><section><h3>Par jour</h3>${barres(v.jours, francs, date)}</section><section><h3>Par mode de paiement</h3>${barres(v.modes, francs, (x) => NOMS[x])}</section>
      <section><h3>Articles les plus vendus</h3>${barres(v.articles, nombre, (x) => x)}</section></div>`;
  }

  // ---------- Navigation et événements ----------
  const VUES = { service: vueService, nouvelle: vueNouvelle, historique: vueHistorique, clients: vueClients, carte: vueCarte, ventes: vueVentes };
  function afficher() {
    if (!D) return;
    const nom = VUES[location.hash.slice(1)] ? location.hash.slice(1) : 'service';
    document.querySelectorAll('nav a').forEach((a) => (a.hash === '#' + nom ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    VUES[nom]();
  }
  addEventListener('hashchange', () => { afficher(); scrollTo(0, 0); });

  $('#vue').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.a) actionTicket(d.a, Number(d.n));
    else if (d.plus) { brouillon.lignes[d.plus] = (brouillon.lignes[d.plus] || 0) + 1; vuePanier(); annoncer(`${trouver('articles', d.plus).nom} : ${brouillon.lignes[d.plus]} dans la commande`); }
    else if (d.moins) { if (--brouillon.lignes[d.moins] < 1) delete brouillon.lignes[d.moins]; vuePanier(); }
    else if (d.detail) detailCommande(Number(d.detail));
    else if (d.adresse) nouvelleAdresse(Number(d.adresse), afficher);
    else if (d.article) modifierArticle(Number(d.article));
    else if (d.stock) ajouterStock(Number(d.stock));
    else if (b.id === 'ajout-client') nouveauClient(afficher);
    else if (b.id === 'nouveau-client') nouveauClient((num) => { brouillon.client = num; afficher(); });
    else if (b.id === 'nouvelle-adresse') nouvelleAdresse(brouillon.client, (num) => { brouillon.adresse = num; afficher(); });
  });
  $('#vue').addEventListener('input', (e) => {
    if (e.target.id === 'recherche') { filtre = e.target.value; listeHistorique(); return; }
    if (!e.target.closest('#commande')) return;
    brouillon[e.target.name] = e.target.value;
    if (e.target.name === 'type' || e.target.name === 'client') vueNouvelle();
    else vuePanier();
  });
  $('#vue').addEventListener('submit', (e) => { e.preventDefault(); enregistrerCommande(); });

  api().then((r) => { D = r.donnees; $('#source').textContent = SOURCE; afficher(); })
    .catch((e) => { $('#vue').innerHTML = `<h2>L'application ne peut pas démarrer</h2><p>${h(e.message)}</p>`; });
}
