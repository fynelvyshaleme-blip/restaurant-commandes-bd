// Démonstration sans serveur : ce fichier remplace api.js.
// Il imite en JavaScript les règles que MySQL contrôle dans la vraie version.
// Les données restent dans le navigateur de la personne qui essaie.
const SOURCE = 'Données gardées dans votre navigateur';
const CLE = 'demo-restaurant-1';

let base;
try { base = JSON.parse(localStorage.getItem(CLE)); } catch (e) { /* stockage indisponible */ }
base = base || JSON.parse(JSON.stringify(DEPART));

function maintenant() {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', ' ');
}
const cherche = (b, table, num) => b[table].find((x) => x.num === Number(num));
const refuser = (texte) => { throw new Error(texte); };
const suivant = (liste) => Math.max(0, ...liste.map((x) => x.num)) + 1;

function lire(b) {
  const d = JSON.parse(JSON.stringify(b));
  for (const c of d.commandes) {
    c.montant = c.lignes.reduce((s, l) => s + l.qte * l.prix, c.frais);
    c.etat = c.suivi.length ? c.suivi[c.suivi.length - 1].etat : 'ENREGISTREE';
  }
  for (const a of d.articles) {
    a.portions = Math.min(...b.composition.filter((k) => k.article === a.num)
      .map((k) => Math.floor(cherche(b, 'ingredients', k.ingredient).stock / k.qte)));
  }
  const total = (paires) => {
    const t = {};
    for (const [nom, v] of paires) t[nom] = (t[nom] || 0) + v;
    return Object.entries(t).map(([nom, valeur]) => ({ nom, valeur }));
  };
  const payees = d.commandes.filter((c) => c.paiement);
  const parValeur = (x, y) => y.valeur - x.valeur || x.nom.localeCompare(y.nom, 'fr');
  d.ventes = {
    jours: total(payees.map((c) => [c.datepaiement.slice(0, 10), c.montant])).sort((x, y) => (x.nom < y.nom ? -1 : 1)),
    modes: total(payees.map((c) => [c.paiement, c.montant])).sort(parValeur),
    articles: total(payees.flatMap((c) => c.lignes.map((l) => [cherche(d, 'articles', l.article).nom, l.qte]))).sort(parValeur).slice(0, 8),
  };
  const nom = (x, y) => (x.nom + ' ' + (x.prenom || '')).localeCompare(y.nom + ' ' + (y.prenom || ''), 'fr');
  d.clients.sort(nom);
  d.ingredients.sort(nom);
  d.livreurs.sort(nom);
  return d;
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
    if (d.paiement) ACTIONS.payer(b, { num, mode: d.paiement });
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
};

async function api(action, donnees) {
  if (!action) return { donnees: lire(base) };
  // On travaille sur une copie : une opération refusée ne change rien
  const copie = JSON.parse(JSON.stringify(base));
  const num = ACTIONS[action](copie, donnees);
  base = copie;
  try { localStorage.setItem(CLE, JSON.stringify(base)); } catch (e) { /* stockage indisponible */ }
  return { num, donnees: lire(base) };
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
    base = JSON.parse(JSON.stringify(DEPART));
    location.reload();
  };
  document.querySelector('footer').append(b);
}
