// Démonstration sans serveur : ce fichier remplace api.js.
// Il imite en JavaScript les règles que MySQL contrôle dans la vraie version.
// Les données restent dans le navigateur de la personne qui essaie.
const SOURCE = 'Données gardées dans votre navigateur';
const CLE = 'demo-restaurant-2';

// Comptes proposés sur la page de connexion
const MOTDEPASSE_TEST = 'Resto-2026';
const COMPTES_TEST = [
  ['serveur', 'Prend et remet les commandes'],
  ['cuisinier', 'Prépare les plats et tient le stock'],
  ['caissier', 'Encaisse les commandes'],
  ['livreur1', 'Voit ses livraisons'],
  ['gerant', 'Voit les chiffres de la journée'],
];

// Simple codage pour ne pas garder le mot de passe lisible dans le navigateur.
// Ce n'est pas une protection : la vraie version utilise password_hash en PHP.
function coder(texte) {
  let n = 5381;
  for (const c of texte) n = (n * 33 + c.codePointAt(0)) % 4294967291;
  return n.toString(36);
}

const depart = () => {
  const b = JSON.parse(JSON.stringify(DEPART));
  for (const c of b.comptes) c.code = coder(MOTDEPASSE_TEST);
  return b;
};
let base = depart();
let session = null; // numéro du compte connecté
try { session = Number(sessionStorage.getItem(CLE)) || null; } catch (e) { /* stockage indisponible */ }

// Relire à chaque fois permet d'ouvrir deux onglets avec deux rôles
function relire() {
  try { base = JSON.parse(localStorage.getItem(CLE)) || depart(); } catch (e) { /* stockage indisponible */ }
}
function garderSession(num) {
  session = num;
  try { if (num) sessionStorage.setItem(CLE, num); else sessionStorage.removeItem(CLE); } catch (e) { /* rien */ }
}

function maintenant() {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', ' ');
}
const cherche = (b, table, num) => b[table].find((x) => x.num === Number(num));
const refuser = (texte) => { throw new Error(texte); };
const suivant = (liste) => Math.max(0, ...liste.map((x) => x.num)) + 1;

function lire(b, moi, jour) {
  const d = JSON.parse(JSON.stringify(b));
  for (const c of d.commandes) {
    c.montant = c.lignes.reduce((s, l) => s + l.qte * l.prix, c.frais);
    c.etat = c.suivi.length ? c.suivi[c.suivi.length - 1].etat : 'ENREGISTREE';
  }
  for (const a of d.articles) {
    a.portions = Math.min(...b.composition.filter((k) => k.article === a.num)
      .map((k) => Math.floor(cherche(b, 'ingredients', k.ingredient).stock / k.qte)));
  }
  const nom = (x, y) => (x.nom + ' ' + (x.prenom || '')).localeCompare(y.nom + ' ' + (y.prenom || ''), 'fr');
  d.clients.sort(nom);
  d.ingredients.sort(nom);
  d.livreurs.sort(nom);
  for (const l of d.livreurs) {
    const c = b.comptes.find((x) => x.livreur === l.num);
    l.actif = c ? c.actif : 1;
  }
  d.compte = moi;
  d.bilan = moi.role === 'GERANT' ? bilan(d, jour) : null;
  d.comptes = d.comptes.map((c) => ({ ...c, nom: nomCompte(b, c), code: undefined }));
  return filtrer(d, moi);
}

// Chiffres du gérant pour une journée : seulement des totaux
function bilan(d, demande) {
  const jourDe = (x) => x.slice(0, 10);
  const jour = demande || d.commandes.flatMap((c) => [c.date, c.datepaiement || '']).map(jourDe).sort().pop();
  const total = (paires) => {
    const t = {};
    for (const [nom, v] of paires) t[nom] = (t[nom] || 0) + v;
    return Object.entries(t).map(([nom, valeur]) => ({ nom, valeur }))
      .sort((x, y) => y.valeur - x.valeur || x.nom.localeCompare(y.nom, 'fr'));
  };
  const payees = d.commandes.filter((c) => c.paiement);
  const semaine = [6, 5, 4, 3, 2, 1, 0].map((n) => {
    const nom = new Date(Date.parse(jour) - n * 86400000).toISOString().slice(0, 10);
    return { nom, valeur: payees.filter((c) => jourDe(c.datepaiement) === nom).reduce((s, c) => s + c.montant, 0) };
  });
  const dujour = d.commandes.filter((c) => jourDe(c.date) === jour && c.etat !== 'ANNULEE');
  return {
    jour,
    semaine,
    paiements: payees.filter((c) => jourDe(c.datepaiement) === jour).length,
    types: total(dujour.map((c) => [c.type, 1])).map((t) => ({ ...t, terminees: dujour.filter((c) => c.type === t.nom && c.etat === 'TERMINEE').length })),
    articles: total(dujour.flatMap((c) => c.lignes.map((l) => [cherche(d, 'articles', l.article).nom, l.qte]))).slice(0, 5),
  };
}

// Le nom d'un livreur se trouve dans la table des livreurs
const nomCompte = (b, c) => (c.livreur ? cherche(b, 'livreurs', c.livreur).nom : c.nom);

// Chaque rôle ne reçoit que les données dont il a besoin
function filtrer(d, moi) {
  if (moi.role !== 'GERANT') d.comptes = [];
  if (moi.role !== 'CUISINIER') d.ingredients = [];
  if (moi.role === 'SERVEUR') return d;
  d.commandes = d.commandes.filter({
    CAISSIER: (c) => !c.paiement && c.etat !== 'ANNULEE',
    CUISINIER: (c) => c.etat === 'ENREGISTREE' || c.etat === 'EN_PREPARATION',
    LIVREUR: (c) => c.livreur === moi.livreur && c.etat !== 'TERMINEE' && c.etat !== 'ANNULEE',
    GERANT: () => false,
  }[moi.role]);
  if (moi.role !== 'LIVREUR') {
    for (const c of d.commandes) {
      c.adresse = c.livreur = null;
      if (moi.role === 'CUISINIER') c.client = c.montant = c.frais = c.paiement = null;
    }
  }
  d.clients = d.clients.filter((x) => d.commandes.some((c) => c.client === x.num));
  if (moi.role === 'CAISSIER') for (const c of d.clients) c.telephone = c.email = null;
  d.adresses = d.adresses.filter((x) => d.commandes.some((c) => c.adresse === x.num));
  d.livreurs = [];
  return d;
}

// RG30 : ce que chaque rôle peut faire
function verifierDroit(b, moi, action, d) {
  if (action === 'motdepasse') return;
  const c = (action === 'payer' || action === 'avancer') ? cherche(b, 'commandes', d.num) : {};
  const avance = (...etats) => action === 'avancer' && etats.includes(d.etat);
  const permis = {
    SERVEUR: () => ['commander', 'client', 'adresse', 'livreur'].includes(action)
      || avance('ANNULEE') || (c.type !== 'LIVRAISON' && avance('TERMINEE')),
    CAISSIER: () => action === 'payer',
    CUISINIER: () => action === 'reapprovisionner' || avance('EN_PREPARATION', 'PRETE'),
    GERANT: () => ['article', 'compte', 'compte_actif', 'compte_motdepasse'].includes(action),
    LIVREUR: () => c.livreur === moi.livreur && (action === 'payer' || avance('EN_LIVRAISON', 'TERMINEE')),
  }[moi.role]();
  if (!permis) refuser('RG30 : votre rôle ne permet pas cette opération');
}

function codeValide(motdepasse) {
  if (motdepasse.length < 8 || motdepasse.length > 72) refuser('Le mot de passe doit avoir de 8 à 72 caractères');
  return coder(motdepasse);
}

const etatDe = (c) => (c.suivi.length ? c.suivi[c.suivi.length - 1].etat : 'ENREGISTREE');

const ACTIONS = {
  commander(b, d) {
    const date = maintenant();
    const prevue = d.prevue ? d.prevue.replace('T', ' ') : null;
    if (!d.client && (d.type === 'A_L_AVANCE' || d.type === 'LIVRAISON')) refuser('RG10 : choisissez un client pour ce type de commande');
    if (d.type === 'SUR_PLACE' && !d.numtable) refuser('RG13 : indiquez le numéro de table');
    if (d.type === 'SUR_PLACE' && !(Number(d.numtable) > 0)) refuser('RG13 : le numéro de table doit être supérieur à zéro');
    if (d.type === 'A_L_AVANCE' && !prevue) refuser("RG14 : indiquez la date et l'heure prévues");
    if (prevue && prevue <= date) refuser('RG14 : la date prévue doit être dans le futur');
    if (!d.lignes.length) refuser('RG11 : ajoutez au moins un article à la commande');
    if (d.type === 'LIVRAISON') {
      if (!d.adresse) refuser('RG15 : choisissez une adresse de livraison');
      if (cherche(b, 'adresses', d.adresse).client !== Number(d.client)) refuser(`RG16 : l'adresse ${d.adresse} n'appartient pas au client de la commande`);
      if (!(Number(d.frais) >= 0)) refuser('RG17 : les frais ne peuvent pas être négatifs');
    }
    const num = suivant(b.commandes);
    b.commandes.push({
      num, date, type: d.type, prevue, livreur: null, paiement: null, datepaiement: null, suivi: [],
      numtable: d.type === 'SUR_PLACE' ? Number(d.numtable) : null,
      client: d.client ? Number(d.client) : null,
      adresse: d.type === 'LIVRAISON' ? Number(d.adresse) : null,
      frais: d.type === 'LIVRAISON' ? Number(d.frais) : 0,
      lignes: d.lignes.map((l) => {
        const a = cherche(b, 'articles', l.article);
        if (!a.aumenu) refuser(`RG05 : l'article ${a.num} n'est plus à la carte`);
        return { article: a.num, qte: l.qte, prix: a.prix };
      }).sort((x, y) => x.article - y.article),
    });
    return num;
  },
  payer(b, d) {
    const c = cherche(b, 'commandes', d.num);
    if (c.paiement) refuser('RG18 : cette commande est déjà payée');
    if (etatDe(c) === 'ANNULEE') refuser('RG23 : une commande annulée ne peut pas être payée');
    c.paiement = d.mode;
    c.datepaiement = maintenant();
  },
  avancer(b, d) {
    const c = cherche(b, 'commandes', d.num);
    const etat = etatDe(c);
    const attendu = {
      EN_PREPARATION: 'ENREGISTREE', PRETE: 'EN_PREPARATION', EN_LIVRAISON: 'PRETE',
      TERMINEE: c.type === 'LIVRAISON' ? 'EN_LIVRAISON' : 'PRETE',
    }[d.etat];
    if (d.etat === 'ANNULEE' && (etat !== 'ENREGISTREE' || c.paiement)) refuser('RG23 : cette commande ne peut plus être annulée');
    if (attendu && etat !== attendu) refuser(`RG21 : passage de ${etat} à ${d.etat} impossible`);
    if (d.etat === 'EN_LIVRAISON' && !c.livreur) refuser('RG17 : aucun livreur désigné pour cette commande');
    if (d.etat === 'TERMINEE' && !c.paiement) refuser("RG24 : cette commande n'est pas payée");
    if (d.etat === 'EN_PREPARATION') {
      const besoin = {};
      for (const l of c.lignes) {
        for (const k of b.composition.filter((x) => x.article === l.article)) besoin[k.ingredient] = (besoin[k.ingredient] || 0) + k.qte * l.qte;
      }
      const manque = Object.keys(besoin).map((n) => cherche(b, 'ingredients', n)).filter((i) => i.stock < besoin[i.num]).map((i) => i.nom).sort((x, y) => x.localeCompare(y, 'fr'));
      if (manque.length) refuser(`RG08 : stock insuffisant pour la commande ${c.num} (${manque.join(', ')})`);
      for (const n of Object.keys(besoin)) cherche(b, 'ingredients', n).stock -= besoin[n];
    }
    c.suivi.push({ etat: d.etat, date: maintenant() });
  },
  livreur(b, d) {
    const c = cherche(b, 'commandes', d.num);
    if (['EN_LIVRAISON', 'TERMINEE', 'ANNULEE'].includes(etatDe(c))) refuser('RG17 : le livreur ne peut plus changer');
    c.livreur = Number(d.livreur);
  },
  client(b, d) {
    const telephone = d.telephone.replace(/ /g, '');
    if (!/^[+]?[0-9]{8,15}$/.test(telephone)) refuser('RG01 : le téléphone doit contenir de 8 à 15 chiffres');
    if (b.clients.some((c) => c.telephone === telephone)) refuser('RG01 : ce numéro de téléphone est déjà utilisé par un client');
    if (!d.nom.trim() || !d.prenom.trim()) refuser('Une information obligatoire est vide');
    const num = suivant(b.clients);
    b.clients.push({ num, nom: d.nom.trim(), prenom: d.prenom.trim(), telephone, email: d.email.trim() || null });
    return num;
  },
  adresse(b, d) {
    if (['libelle', 'rue', 'quartier', 'ville'].some((x) => !d[x].trim())) refuser('Une information obligatoire est vide');
    if (b.adresses.some((a) => a.client === Number(d.client) && a.libelle.toLowerCase() === d.libelle.trim().toLowerCase())) refuser('Ce client a déjà une adresse de ce nom');
    const num = suivant(b.adresses);
    b.adresses.push({ num, client: Number(d.client), libelle: d.libelle.trim(), rue: d.rue.trim(), quartier: d.quartier.trim(), ville: d.ville.trim(), indications: d.indications.trim() || null });
    return num;
  },
  reapprovisionner(b, d) {
    if (!(Number(d.qte) > 0)) refuser('Indiquez une quantité supérieure à zéro');
    cherche(b, 'ingredients', d.num).stock += Number(d.qte);
  },
  article(b, d) {
    if (!(Number(d.prix) > 0)) refuser('RG04 : le prix doit être supérieur à zéro');
    Object.assign(cherche(b, 'articles', d.num), { prix: Math.round(Number(d.prix)), aumenu: d.aumenu ? 1 : 0 });
  },
  motdepasse(b, d) {
    const c = cherche(b, 'comptes', session);
    if (c.code !== coder(d.ancien)) refuser('Le mot de passe actuel est incorrect');
    c.code = codeValide(d.nouveau);
  },
  compte(b, d) {
    const identifiant = d.identifiant.trim().toLowerCase();
    if (!d.nom.trim()) refuser('Une information obligatoire est vide');
    let livreur = null;
    if (d.role === 'LIVREUR') {
      const telephone = d.telephone.replace(/ /g, '');
      if (!/^[+]?[0-9]{8,15}$/.test(telephone)) refuser('Le téléphone doit contenir de 8 à 15 chiffres');
      if (b.livreurs.some((l) => l.telephone === telephone)) refuser('Ce numéro de téléphone est déjà utilisé par un livreur');
      livreur = suivant(b.livreurs);
      b.livreurs.push({ num: livreur, nom: d.nom.trim(), telephone });
    }
    const code = codeValide(d.motdepasse);
    if (!/^[a-z0-9.]{3,30}$/.test(identifiant)) refuser("RG25 : l'identifiant doit avoir de 3 à 30 lettres sans accent, chiffres ou points");
    if (b.comptes.some((c) => c.identifiant === identifiant)) refuser('RG25 : cet identifiant est déjà utilisé');
    const num = suivant(b.comptes);
    b.comptes.push({ num, identifiant, nom: livreur ? null : d.nom.trim(), role: d.role, actif: 1, livreur, code });
    return num;
  },
  compte_actif(b, d) {
    if (Number(d.num) === session) refuser('Vous ne pouvez pas désactiver votre propre compte');
    cherche(b, 'comptes', d.num).actif = d.actif ? 1 : 0;
  },
  compte_motdepasse(b, d) {
    cherche(b, 'comptes', d.num).code = codeValide(d.nouveau);
  },
};

async function api(action, donnees, jour) {
  relire();
  if (action === 'deconnexion') garderSession(null);
  if (action === 'connexion') {
    const c = base.comptes.find((x) => x.identifiant === donnees.identifiant.trim().toLowerCase());
    if (!c || !c.actif || c.code !== coder(donnees.motdepasse)) refuser('Identifiant ou mot de passe incorrect');
    garderSession(c.num);
  }
  const compte = base.comptes.find((x) => x.num === session && x.actif);
  if (!compte) {
    const e = new Error('Connectez-vous pour continuer');
    e.connexion = true;
    throw e;
  }
  const { num: n, identifiant, role, livreur } = compte;
  const moi = { num: n, nom: nomCompte(base, compte), identifiant, role, livreur };
  if (!action || action === 'connexion') return { donnees: lire(base, moi, jour) };

  // On travaille sur une copie : une opération refusée ne change rien
  const copie = JSON.parse(JSON.stringify(base));
  verifierDroit(copie, moi, action, donnees);
  const num = ACTIONS[action](copie, donnees);
  base = copie;
  try { localStorage.setItem(CLE, JSON.stringify(base)); } catch (e) { /* stockage indisponible */ }
  return { num, donnees: lire(base, moi) };
}

{
  const avis = document.createElement('p');
  avis.className = 'avis';
  avis.textContent = "Démonstration sans MySQL : vos essais ne vont pas dans la base.";
  document.querySelector('header').after(avis);
  const b = document.createElement('button');
  b.className = 'lien';
  b.id = 'depart';
  b.textContent = 'Revenir aux données de départ';
  b.onclick = () => {
    try { localStorage.removeItem(CLE); localStorage.removeItem('brouillon'); } catch (e) { /* rien */ }
    garderSession(null);
    location.reload();
  };
  document.querySelector('footer').append(b);
}
