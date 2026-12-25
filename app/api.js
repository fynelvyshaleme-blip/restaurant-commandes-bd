// Échanges avec api.php, qui parle à MySQL.
const SOURCE = 'Connecté à la base MySQL';

async function api(action, donnees) {
  let reponse;
  try {
    reponse = await fetch(action ? 'api.php?action=' + action : 'api.php', action ? {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(donnees),
    } : {});
    reponse = await reponse.json();
  } catch (e) {
    throw new Error("Le serveur ne répond pas. Ouvrez cette page avec Apache, par exemple http://localhost/restaurant/");
  }
  if (reponse.erreur) throw new Error(reponse.erreur);
  return reponse;
}
