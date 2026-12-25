# 6. L'application

L'application permet d'utiliser la base sans écrire de SQL. Chaque membre du personnel se connecte avec son compte et arrive sur l'interface de son métier. Les captures viennent d'une exécution réelle sur MySQL 8.0, avec le jeu d'essai.

## 1. La connexion

Sans compte, aucune donnée n'est accessible.

![Page de connexion](schemas/app-connexion.png)

Les comptes de test sont fictifs et ont tous le même mot de passe, `Resto-2026` :

| Rôle | Identifiant | Écrans |
|---|---|---|
| Serveur | `serveur` | Commandes, Nouvelle commande, Historique |
| Cuisinier | `cuisinier` | Cuisine, Stock |
| Caissier | `caissier` | Caisse |
| Livreur | `livreur1`, `livreur2`, `livreur3` | Mes livraisons |
| Gérant | `gerant` | Tableau de bord, Carte, Équipe |

Chacun peut changer son mot de passe. Le gérant crée les comptes, en désactive ou donne un nouveau mot de passe depuis l'écran Équipe.

## 2. Une interface par métier

### Serveur

Il suit chaque commande, de la cuisine au client. Il apporte les plats prêts, remet les commandes payées et choisit le livreur.

![Interface du serveur](schemas/app-serveur.png)

Il enregistre les quatre types de commandes et peut ajouter un client. Le nombre de portions possibles vient du stock.

![Saisie d'une commande](schemas/app-commande.png)

### Cuisinier

Il voit ce qu'il faut préparer, sans les prix ni les clients.

![Interface du cuisinier](schemas/app-cuisine.png)

Il tient aussi le stock : les ingrédients à racheter sont signalés, et il ajoute les quantités reçues.

![Stock](schemas/app-stock.png)

### Caissier

Il voit seulement les commandes à encaisser. Une commande payée disparaît de son écran.

![Interface du caissier](schemas/app-caisse.png)

### Livreur

Il ne voit que ses livraisons, avec l'adresse et le téléphone du client. Il encaisse à l'arrivée si la commande n'est pas payée.

![Interface du livreur](schemas/app-livreur.png)

### Gérant

Son tableau de bord répond à trois questions : combien d'argent est entré dans la journée, combien de commandes ont été passées et combien de livraisons. Il peut choisir une autre journée. Il ne reçoit aucune liste de commandes ni de clients.

![Tableau de bord du gérant](schemas/app-ventes.png)

| Chiffre | Calcul |
|---|---|
| Argent encaissé | Total des commandes payées ce jour-là, frais de livraison compris |
| Commandes | Commandes enregistrées ce jour-là, sans les commandes annulées |
| Livraisons | Parmi ces commandes, celles qui sont en livraison |

L'argent encaissé n'est pas un bénéfice : la base n'enregistre pas les dépenses. Au départ, l'écran montre la dernière journée où il y a eu une commande ou un paiement.

Le gérant s'occupe aussi des prix de la carte et des comptes de l'équipe.

![Équipe](schemas/app-equipe.png)

## 3. Qui contrôle les règles ?

**La base** contrôle les règles des commandes. Ici, le cuisinier essaie de préparer cinq salades d'avocat alors qu'il reste trois avocats. MySQL refuse et l'application affiche son message.

![Opération refusée](schemas/app-refus.png)

**L'application** contrôle les droits (RG29 et RG30), dans le fichier `api.php`. Cacher un bouton ne suffirait pas, car une demande peut être envoyée sans passer par l'écran. Le serveur vérifie donc chaque demande et n'envoie à chaque rôle que les données dont il a besoin.

| Opération | Serveur | Cuisinier | Caissier | Livreur | Gérant |
|---|---|---|---|---|---|
| Enregistrer ou annuler une commande | oui | non | non | non | non |
| Ajouter un client, une adresse | oui | non | non | non | non |
| Choisir le livreur | oui | non | non | non | non |
| Préparer une commande | non | oui | non | non | non |
| Ajouter du stock | non | oui | non | non | non |
| Encaisser | non | non | oui | ses livraisons | non |
| Remettre la commande au client | sauf livraison | non | non | ses livraisons | non |
| Voir les chiffres de la journée | non | non | non | non | oui |
| Gérer la carte et les comptes | non | non | non | non | oui |

Pour chaque rôle, les demandes interdites ont été envoyées directement au serveur : toutes ont été refusées.

Une opération est enregistrée en entier ou pas du tout, grâce à une transaction. Un numéro de commande peut donc manquer dans la liste : il a été attribué à une commande refusée.

## 4. Protection des comptes

- Le mot de passe est transformé en empreinte par la fonction `password_hash` de PHP. On ne peut pas retrouver le mot de passe à partir de l'empreinte.
- Les empreintes ne sont jamais envoyées au navigateur.
- Un compte désactivé perd l'accès dès sa demande suivante.
- Les valeurs saisies passent par des requêtes préparées, ce qui évite les injections SQL.

## 5. Organisation

| Fichier | Rôle |
|---|---|
| `app/index.html`, `app/style.css` | Page et présentation |
| `app/app.js` | Affichage des écrans |
| `app/api.js` | Envoi des demandes au serveur |
| `app/api.php` | Connexion, droits, lecture et écriture dans MySQL |
| `app/config.php` | Paramètres de connexion à MySQL |
| `app/demo/` | Démonstration sans serveur |

La démonstration présente les mêmes écrans, mais elle n'utilise pas MySQL : elle imite les règles en JavaScript et garde les données dans le navigateur. Elle s'ouvre par un double-clic sur `index.html`, et une bande jaune la distingue de la vraie version. Ses comptes ne protègent rien : ils servent à découvrir les interfaces.

## 6. Limites

- L'application est prévue pour le réseau local du restaurant. Avant de la mettre sur Internet, il faudrait au moins une connexion chiffrée (HTTPS) et un blocage après plusieurs mots de passe erronés.
- La base ne retient pas quel employé a effectué chaque opération.
- L'application ne modifie pas une commande déjà enregistrée, même si la base le permet avant le paiement.
- Les écrans se mettent à jour toutes les dix secondes, pas immédiatement.
