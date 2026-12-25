// Échanges avec api.php, qui parle à MySQL.
const SOURCE = 'Connecté à la base MySQL';

// jour : journée voulue pour les chiffres du gérant (facultatif)
async function api(action, donnees, jour) {
  let reponse;
  try {
    reponse = await fetch(action ? 'api.php?action=' + action : 'api.php' + (jour ? '?jour=' + jour : ''), action ? {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(donnees),
    } : { cache: 'no-store' });
    reponse = await reponse.json();
  } catch (e) {
    throw new Error("Le serveur ne répond pas. Ouvrez cette page avec Apache, par exemple http://localhost/restaurant/");
  }
  if (reponse.erreur) {
    const e = new Error(reponse.erreur);
    e.connexion = reponse.connexion; // vrai si personne n'est connecté
    throw e;
  }
  return reponse;
}
