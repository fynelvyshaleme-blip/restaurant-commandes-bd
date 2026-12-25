// Écrans de l'application. Les données viennent de la fonction api(),
// définie dans api.js (MySQL) ou dans demo.js (démonstration).
{
  const $ = (s) => document.querySelector(s);
  const NOMS = {
    SUR_PLACE: 'Sur place', A_EMPORTER: 'À emporter', A_L_AVANCE: "À l'avance", LIVRAISON: 'Livraison',
    ENREGISTREE: 'Enregistrée', EN_PREPARATION: 'En préparation', PRETE: 'Prête',
    EN_LIVRAISON: 'En livraison', TERMINEE: 'Terminée', ANNULEE: 'Annulée',
    ESPECES: 'Espèces', CARTE: 'Carte', MOBILE_MONEY: 'Mobile money',
    GERANT: 'Gérant', SERVEUR: 'Serveur', CAISSIER: 'Caissier', CUISINIER: 'Cuisinier', LIVREUR: 'Livreur',
    ENTREE: 'Entrées', PLAT: 'Plats', ACCOMPAGNEMENT: 'Accompagnements', DESSERT: 'Desserts', BOISSON: 'Boissons',
  };
  // Écrans de chaque rôle ; le premier est l'écran d'accueil
  const ROLES = {
    GERANT: ['bilan', 'carte', 'equipe'],
    SERVEUR: ['commandes', 'nouvelle', 'historique'],
    CAISSIER: ['caisse'],
    CUISINIER: ['cuisine', 'stock'],
    LIVREUR: ['livraisons'],
  };
  const MODES = ['ESPECES', 'CARTE', 'MOBILE_MONEY'];
  const VIDE = { type: 'SUR_PLACE', numtable: '', prevue: '', client: '', adresse: '', frais: '1000', lignes: {} };

  let D = null;                                  // données du compte connecté, ou null
  let brouillon = lireBrouillon();               // commande en cours de saisie
  let jour = null;                               // journée choisie par le gérant
  let filtre = '';                               // recherche dans l'historique
  const suis = (role) => D.compte.role === role;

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
      if (e.connexion) deconnecter();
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

  // ---------- Connexion ----------
  function vueConnexion() {
    // COMPTES_TEST n'existe que dans la démonstration
    const essais = typeof COMPTES_TEST === 'undefined' ? '' : `<section><h2>Comptes d'essai</h2><p>Choisissez un métier pour voir son interface.</p>${COMPTES_TEST.map(([identifiant, texte]) => `<button class="essai" data-essai="${identifiant}"><b>${NOMS[identifiant.replace(/\d/, '').toUpperCase()]}</b><span>${texte}</span></button>`).join('')}</section>`;
    $('#moi').innerHTML = '';
    $('#ecrans').innerHTML = '';
    $('#vue').innerHTML = `<div class="connexion"><form id="connexion"><h2>Connexion</h2>
      <label>Identifiant<input name="identifiant" id="identifiant" required autocomplete="username" autocapitalize="none" spellcheck="false"></label>
      <label>Mot de passe<input name="motdepasse" id="motdepasse" type="password" required autocomplete="current-password"></label>
      <button class="fort">Se connecter</button>
      <p class="note">Mot de passe oublié ? Demandez au gérant.</p></form>${essais}</div>`;
  }
  async function connecter(donnees) {
    const r = await agir('connexion', donnees, () => 'Bonjour ' + D.compte.nom);
    if (!r) return;
    history.replaceState(null, '', '#'); // chacun arrive sur son écran d'accueil
    ouvrir();
  }
  // Prépare l'interface du rôle connecté
  function ouvrir() {
    brouillon = { ...lireBrouillon() };
    jour = null;
    filtre = '';
    $('#moi').innerHTML = `<span><b>${h(D.compte.nom)}</b> ${NOMS[D.compte.role]}</span><button id="mon-motdepasse">Mot de passe</button><button id="quitter">Se déconnecter</button>`;
    $('#ecrans').innerHTML = ROLES[D.compte.role].map((n) => `<a href="#${n}">${ECRANS[n][0]}</a>`).join('');
    afficher();
  }
  function deconnecter() {
    D = null;
    brouillon = { ...VIDE, lignes: {} };
    garderBrouillon();
    if ($('#boite').open) $('#boite').close();
    vueConnexion();
  }
  $('#moi').addEventListener('click', async (e) => {
    if (e.target.id === 'quitter') {
      try { await api('deconnexion', {}); } catch (x) { /* la session est fermée */ }
      deconnecter();
    } else if (e.target.id === 'mon-motdepasse') {
      demander('Changer mon mot de passe', `<label>Mot de passe actuel<input name="ancien" type="password" required autocomplete="current-password"></label><label>Nouveau mot de passe (8 caractères au moins)<input name="nouveau" type="password" minlength="8" required autocomplete="new-password"></label>`, 'Changer',
        (f) => agir('motdepasse', f, 'Mot de passe changé'));
    }
  });

  // ---------- Commandes en cours ----------
  const bouton = (action, num, texte, fort) => `<button data-a="${action}" data-n="${num}"${fort ? ' class="fort"' : ''}>${texte}</button>`;
  const enCours = () => D.commandes.filter((c) => c.etat !== 'TERMINEE' && c.etat !== 'ANNULEE');
  const annulable = (c) => c.etat === 'ENREGISTREE' && !c.paiement;

  // infos : lignes propres au rôle ; prix : afficher le montant et le paiement
  function ticket(c, infos, boutons, prix = true) {
    return `<article class="ticket"><div class="tete"><b>${c.numtable ? 'Table ' + c.numtable : NOMS[c.type]}</b><span>N° ${c.num}</span></div>
      ${infos.filter(Boolean).map((x) => `<p>${x}</p>`).join('')}
      <ul>${c.lignes.map((l) => `<li><b>${l.qte} ×</b> ${h(trouver('articles', l.article).nom)}</li>`).join('')}</ul>
      ${prix ? `<div class="pied"><b>${francs(c.montant)}</b>${c.paiement ? '<span>Payée</span>' : '<span class="du">À payer</span>'}</div>` : ''}
      ${boutons ? `<div class="actions">${boutons}</div>` : ''}</article>`;
  }
  function colonnes(aide, liste) {
    $('#vue').innerHTML = `<p class="aide">${aide}</p><div class="tableau" style="--n:${liste.length}">${liste.map(([titre, commandes, dessin]) => `<section><h2><span>${titre}</span><span>${commandes.length}</span></h2>${commandes.map(dessin).join('') || '<p class="note">Aucune commande</p>'}</section>`).join('')}</div>`;
  }
  const prevue = (c) => c.prevue && 'Prévue le ' + date(c.prevue);
  const adresseDe = (c) => { const a = c.adresse && trouver('adresses', c.adresse); return a ? `${h(a.rue)}, ${h(a.quartier)}, ${h(a.ville)}` : ''; };
  const livreurDe = (c) => 'Livreur : ' + (c.livreur ? h(trouver('livreurs', c.livreur).nom) : 'à désigner');

  // Serveur : toutes les commandes en cours, de la cuisine au client
  function vueCommandes() {
    const autres = enCours().filter((c) => c.type !== 'LIVRAISON');
    const client = (c) => (c.client || !c.numtable ? h(nomClient(c.client)) : '');
    const annuler = (c) => (annulable(c) ? bouton('ANNULEE', c.num, 'Annuler') : '');
    colonnes('Apportez les plats prêts. Quand la caisse a encaissé, terminez la commande.', [
      ['En cuisine', autres.filter((c) => c.etat !== 'PRETE'), (c) => ticket(c, [client(c), NOMS[c.etat], prevue(c)], annuler(c))],
      ['Prêtes', autres.filter((c) => c.etat === 'PRETE'), (c) => ticket(c,
        [client(c), !c.paiement && (c.numtable ? 'À servir. Le client paie ensuite à la caisse.' : 'Le client doit d\'abord payer à la caisse.')],
        c.paiement ? bouton('TERMINEE', c.num, c.numtable ? 'Libérer la table' : 'Remettre au client', true) : '')],
      ['Livraisons', enCours().filter((c) => c.type === 'LIVRAISON'), (c) => ticket(c, [client(c), NOMS[c.etat], livreurDe(c)],
        (c.etat === 'EN_LIVRAISON' ? '' : bouton('livreur', c.num, c.livreur ? 'Changer de livreur' : 'Choisir le livreur', !c.livreur)) + annuler(c))],
    ]);
  }

  // Caissier : encaisser, et rien d'autre. Les commandes prêtes viennent en premier.
  function vueCaisse() {
    const liste = [...D.commandes].sort((x, y) => (y.etat === 'PRETE') - (x.etat === 'PRETE') || x.num - y.num);
    $('#vue').innerHTML = `<h2>À encaisser</h2>${liste.length ? `<div class="caisse">${liste.map((c) => ticket(c, [h(nomClient(c.client))], bouton('payer', c.num, 'Encaisser', true))).join('')}</div>` : '<p class="aide">Toutes les commandes sont payées.</p>'}`;
  }

  // Cuisinier : ce qu'il faut préparer, sans prix ni client
  function vueCuisine() {
    const liste = (etat) => enCours().filter((c) => c.etat === etat);
    colonnes('Commencez une commande, puis signalez qu\'elle est prête.', [
      ['À préparer', liste('ENREGISTREE'), (c) => ticket(c, ['Commandée le ' + date(c.date), prevue(c)], bouton('EN_PREPARATION', c.num, 'Commencer', true), false)],
      ['En préparation', liste('EN_PREPARATION'), (c) => ticket(c, [prevue(c)], bouton('PRETE', c.num, 'C\'est prêt', true), false)],
    ]);
  }

  // Livreur : ses livraisons seulement
  function vueLivraisons() {
    const dessin = (boutons) => (c) => {
      const client = trouver('clients', c.client);
      const a = trouver('adresses', c.adresse);
      return ticket(c, [`<b>${h(nomClient(c.client))}</b>`, `<a href="tel:${h(client.telephone)}">${h(client.telephone)}</a>`, adresseDe(c), h(a.indications)], boutons(c));
    };
    colonnes('Prenez les commandes prêtes, puis confirmez chaque remise au client.', [
      ['Bientôt prêtes', enCours().filter((c) => ['ENREGISTREE', 'EN_PREPARATION'].includes(c.etat)), dessin(() => '')],
      ['À emporter', enCours().filter((c) => c.etat === 'PRETE'), dessin((c) => bouton('EN_LIVRAISON', c.num, 'Je pars livrer', true))],
      ['En route', enCours().filter((c) => c.etat === 'EN_LIVRAISON'), dessin((c) => (c.paiement ? bouton('TERMINEE', c.num, 'Remise au client', true) : bouton('payer', c.num, 'Encaisser', true)))],
    ]);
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
      demander(`Livreur de la commande ${num}`, `<label>Livreur<select name="livreur">${options(D.livreurs.filter((l) => l.actif || l.num === c.livreur).map((l) => [l.num, l.nom]), c.livreur)}</select></label>`, 'Choisir',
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
      <button class="fort">Envoyer en cuisine</button></form></div>`;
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
      lignes: Object.entries(b.lignes).map(([article, qte]) => ({ article: Number(article), qte })),
    }, (num) => `Commande ${num} enregistrée`);
    if (r) {
      brouillon = { ...VIDE, lignes: {} };
      garderBrouillon();
      location.hash = '#' + ROLES[D.compte.role][0];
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

  // ---------- Écran : carte et stock ----------
  function vueCarte() {
    $('#vue').innerHTML = `<h2>Carte</h2><p class="aide">Changez un prix ou retirez un article de la carte.</p>${tableau(['Article', '*Prix', 'Présence', ''],
      D.articles.map((a) => [h(a.nom), francs(a.prix), a.aumenu ? 'À la carte' : '<span class="bas">Retiré</span>', `<button data-article="${a.num}">Modifier</button>`]))}`;
  }
  function vueStock() {
    $('#vue').innerHTML = `<h2>Stock</h2><p class="aide">Quand un produit arrive, ajoutez la quantité reçue.</p>${tableau(['Ingrédient', '*En stock', '*Alerte', ''],
      D.ingredients.map((i) => [h(i.nom), `<span class="${i.stock <= i.seuil ? 'bas' : ''}">${nombre(i.stock)} ${i.unite === 'piece' ? 'pièces' : i.unite}${i.stock <= i.seuil ? ', à racheter' : ''}</span>`, nombre(i.seuil), `<button data-stock="${i.num}">Ajouter</button>`]))}`;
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

  // ---------- Écran : tableau de bord ----------
  function vueBilan() {
    const v = D.bilan;
    const enDate = (x, format) => new Date(x + 'T12:00').toLocaleDateString('fr-FR', format);
    const somme = (liste, champ) => liste.reduce((s, x) => s + x[champ], 0);
    const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
    const barres = (liste, nom) => {
      const max = Math.max(...liste.map((x) => x.valeur), 1);
      return liste.length ? `<div class="barres">${liste.map((x) => `<div><span>${h(nom(x.nom))}</span><i><b style="width:${x.valeur / max * 100}%"></b></i><strong>${x.valeur}</strong></div>`).join('')}</div>` : '<p class="note">Aucune commande ce jour-là</p>';
    };
    const recette = v.semaine[6].valeur;
    const livraisons = v.types.find((t) => t.nom === 'LIVRAISON') || { valeur: 0, terminees: 0 };
    const max = Math.max(...v.semaine.map((x) => x.valeur), 1);
    const case_ = (titre, valeur, detail) => `<div><h3>${titre}</h3><p class="chiffre">${valeur}</p><p>${detail}</p></div>`;
    $('#vue').innerHTML = `<div class="entete"><h2>${enDate(v.jour, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2>
        <div class="jours"><button data-jour="-1" aria-label="Jour précédent">◀</button><input type="date" id="jour" value="${v.jour}" aria-label="Choisir une journée"><button data-jour="1" aria-label="Jour suivant">▶</button></div></div>
      <div class="chiffres">
        ${case_('Argent encaissé', francs(recette), pluriel(v.paiements, 'paiement'))}
        ${case_('Commandes', somme(v.types, 'valeur'), 'dont ' + pluriel(somme(v.types, 'terminees'), 'terminée'))}
        ${case_('Livraisons', livraisons.valeur, 'dont ' + pluriel(livraisons.terminees, 'terminée'))}
      </div>
      <section class="semaine"><h3>Argent encaissé sur sept jours : ${francs(somme(v.semaine, 'valeur'))}</h3>
        <div class="colonnes">${v.semaine.map((x) => `<button data-date="${x.nom}"${x.nom === v.jour ? ' aria-current="date"' : ''} aria-label="${enDate(x.nom, { weekday: 'long', day: 'numeric', month: 'long' })} : ${francs(x.valeur)}"><span>${nombre(x.valeur)}</span><i style="height:${x.valeur / max * 130}px"></i><b>${enDate(x.nom, { weekday: 'short', day: 'numeric' })}</b></button>`).join('')}</div></section>
      <div class="deux"><section><h3>Commandes par type</h3>${barres(v.types, (x) => NOMS[x])}</section>
      <section><h3>Articles les plus commandés</h3>${barres(v.articles, (x) => x)}</section></div>
      <p class="note">L'argent encaissé n'est pas le bénéfice : les dépenses ne sont pas enregistrées dans la base.</p>`;
  }
  async function choisirJour(nouveau) {
    if (!nouveau) return;
    try {
      const r = await api(null, null, nouveau);
      jour = nouveau;
      D = r.donnees;
      afficher();
    } catch (e) {
      if (e.connexion) deconnecter();
      annoncer(e.message, true);
    }
  }
  function decaler(n) {
    const d = new Date(D.bilan.jour + 'T12:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  // ---------- Écran : équipe ----------
  function vueEquipe() {
    $('#vue').innerHTML = `<div class="entete"><h2>Équipe</h2><button class="fort" id="ajout-compte">Ajouter un compte</button></div>${tableau(['Nom', 'Métier', 'Identifiant', 'Accès', ''],
      D.comptes.map((c) => [h(c.nom), NOMS[c.role], h(c.identifiant), c.actif ? 'Actif' : '<span class="bas">Désactivé</span>',
        `<span class="cote"><button data-reinit="${c.num}">Nouveau mot de passe</button>${c.num === D.compte.num ? '' : `<button data-acces="${c.num}">${c.actif ? 'Désactiver' : 'Réactiver'}</button>`}</span>`]))}`;
  }
  const CHAMP_MDP = (nom) => `<label>Mot de passe (8 caractères au moins)<input name="${nom}" type="password" minlength="8" required autocomplete="new-password"></label>`;
  function nouveauCompte() {
    demander('Nouveau compte', `<label>Métier<select name="role">${options(Object.keys(ROLES).map((x) => [x, NOMS[x]]), 'SERVEUR')}</select></label>
      <label>Prénom et nom<input name="nom" required maxlength="60"></label>
      <label hidden>Téléphone du livreur<input name="telephone" type="tel" maxlength="20"></label>
      <label>Identifiant<input name="identifiant" required maxlength="30" autocapitalize="none" autocomplete="off" placeholder="prenom.nom"></label>${CHAMP_MDP('motdepasse')}`, 'Créer le compte',
      async (f) => { const r = await agir('compte', f, 'Compte créé'); if (r) afficher(); return r; });
    const role = $('#boite [name=role]');
    const telephone = $('#boite [name=telephone]');
    role.onchange = () => {
      telephone.required = role.value === 'LIVREUR';
      telephone.parentElement.hidden = !telephone.required;
    };
  }
  function reinitialiser(num) {
    demander('Nouveau mot de passe', `<p>Pour ${h(trouver('comptes', num).nom)}</p>${CHAMP_MDP('nouveau')}`, 'Enregistrer',
      (f) => agir('compte_motdepasse', { num, nouveau: f.nouveau }, 'Mot de passe changé'));
  }
  async function changerAcces(num) {
    const c = trouver('comptes', num);
    if (await agir('compte_actif', { num, actif: c.actif ? 0 : 1 }, c.actif ? 'Compte désactivé' : 'Compte réactivé')) afficher();
  }

  // ---------- Navigation et événements ----------
  const ECRANS = {
    bilan: ['Tableau de bord', vueBilan], commandes: ['Commandes', vueCommandes], caisse: ['Caisse', vueCaisse],
    cuisine: ['Cuisine', vueCuisine], livraisons: ['Mes livraisons', vueLivraisons],
    nouvelle: ['Nouvelle commande', vueNouvelle], historique: ['Historique', vueHistorique],
    carte: ['Carte', vueCarte], stock: ['Stock', vueStock], equipe: ['Équipe', vueEquipe],
  };
  function ecran() {
    const permis = ROLES[D.compte.role];
    return permis.includes(location.hash.slice(1)) ? location.hash.slice(1) : permis[0];
  }
  function afficher() {
    if (!D) return;
    const nom = ecran();
    document.querySelectorAll('nav a').forEach((a) => (a.hash === '#' + nom ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    ECRANS[nom][1]();
  }
  // Toutes les 10 secondes, on affiche ce que les collègues ont changé
  setInterval(async () => {
    if (!D || occupe || document.hidden || $('#boite').open || ['nouvelle', 'historique'].includes(ecran()) || document.activeElement.id === 'jour') return;
    try {
      const avant = D;
      const r = await api(null, null, jour);
      // Une action a eu lieu pendant l'attente : ses données sont plus récentes
      if (D !== avant || occupe || $('#boite').open) return;
      D = r.donnees;
      if (JSON.stringify(D) !== JSON.stringify(avant)) afficher();
    } catch (e) {
      if (e.connexion && D) { deconnecter(); annoncer(e.message, true); }
    }
  }, 10000);
  addEventListener('hashchange', () => { afficher(); scrollTo(0, 0); });

  $('#vue').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.essai) connecter({ identifiant: d.essai, motdepasse: MOTDEPASSE_TEST });
    else if (d.jour) choisirJour(decaler(Number(d.jour)));
    else if (d.date) choisirJour(d.date);
    else if (d.a) actionTicket(d.a, Number(d.n));
    else if (d.plus) { brouillon.lignes[d.plus] = (brouillon.lignes[d.plus] || 0) + 1; vuePanier(); annoncer(`${trouver('articles', d.plus).nom} : ${brouillon.lignes[d.plus]} dans la commande`); }
    else if (d.moins) { if (--brouillon.lignes[d.moins] < 1) delete brouillon.lignes[d.moins]; vuePanier(); }
    else if (d.detail) detailCommande(Number(d.detail));
    else if (d.article) modifierArticle(Number(d.article));
    else if (d.stock) ajouterStock(Number(d.stock));
    else if (d.reinit) reinitialiser(Number(d.reinit));
    else if (d.acces) changerAcces(Number(d.acces));
    else if (b.id === 'ajout-compte') nouveauCompte();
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
  $('#vue').addEventListener('change', (e) => { if (e.target.id === 'jour') choisirJour(e.target.value); });
  $('#vue').addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.id === 'connexion') connecter(Object.fromEntries(new FormData(e.target)));
    else enregistrerCommande();
  });

  api().then((r) => { D = r.donnees; $('#source').textContent = SOURCE; ouvrir(); }).catch((e) => {
    if (e.connexion) { $('#source').textContent = SOURCE; vueConnexion(); return; }
    $('#vue').innerHTML = `<h2>L'application ne peut pas démarrer</h2><p>${h(e.message)}</p>`;
  });
}
