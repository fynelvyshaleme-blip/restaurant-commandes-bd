# 6. L'application

L'application permet d'utiliser la base sans écrire de SQL. Chaque membre du personnel se connecte avec son compte et arrive sur l'interface de son métier. Les captures viennent d'une exécution réelle sur MySQL 8.0, avec le jeu d'essai.

## 1. La connexion

Sans compte, aucune donnée n'est accessible.

![Page de connexion](schemas/app-connexion.png)

Les comptes de test sont fictifs et ont tous le même mot de passe, `Resto-2026` :

| Rôle | Identifiant | Écrans |
|---|---|---|
| Serveur | `serveur` | Mes tables, Nouvelle commande |
| Cuisinier | `cuisinier` | Cuisine, Stock |
| Caissier | `caissier` | Caisse, Nouvelle commande, Clients, Historique |
| Livreur | `livreur1`, `livreur2`, `livreur3` | Mes livraisons |
| Gérant | `gerant` | Tous les écrans, dont Ventes et Équipe |

Chacun peut changer son mot de passe. Le gérant crée les comptes, en désactive ou donne un nouveau mot de passe depuis l'écran Équipe.

## 2. Une interface par métier

### Serveur

Il voit ses tables : ce qui est en cuisine, ce qu'il faut servir et les tables payées à libérer.

![Interface du serveur](schemas/app-serveur.png)

### Cuisinier

Il voit ce qu'il faut préparer, sans les prix ni les clients. Il consulte aussi le stock.

![Interface du cuisinier](schemas/app-cuisine.png)

### Caissier

Chaque commande est rangée selon ce qu'il reste à faire : encaisser, choisir un livreur ou remettre au client.

![Interface du caissier](schemas/app-caisse.png)

Il enregistre aussi les commandes à emporter, à l'avance et en livraison. Le nombre de portions possibles vient du stock.

![Saisie d'une commande](schemas/app-commande.png)

### Livreur

Il ne voit que ses livraisons, avec l'adresse et le téléphone du client. Il encaisse à l'arrivée si la commande n'est pas payée.

![Interface du livreur](schemas/app-livreur.png)

### Gérant

Il suit tout le service et peut remplacer un collègue absent. Il gère la carte, le stock, les ventes et les comptes.

![Interface du gérant](schemas/app-service.png)

![Carte et stock](schemas/app-stock.png)

![Ventes](schemas/app-ventes.png)

![Équipe](schemas/app-equipe.png)

## 3. Qui contrôle les règles ?

**La base** contrôle les règles des commandes. Ici, le gérant essaie de remettre au client la commande 13, qui n'est pas payée. MySQL refuse et l'application affiche son message.

![Opération refusée](schemas/app-refus.png)

**L'application** contrôle les droits (RG29 et RG30), dans le fichier `api.php`. Cacher un bouton ne suffirait pas, car une demande peut être envoyée sans passer par l'écran. Le serveur vérifie donc chaque demande et n'envoie à chaque rôle que les données dont il a besoin.

| Opération | Serveur | Cuisinier | Caissier | Livreur | Gérant |
|---|---|---|---|---|---|
| Enregistrer une commande | sur place | non | oui | non | oui |
| Commencer, marquer comme prête | non | oui | non | non | oui |
| Encaisser | non | non | oui | ses livraisons | oui |
| Choisir le livreur | non | non | oui | non | oui |
| Partir en livraison | non | non | non | ses livraisons | oui |
| Terminer une commande | sur place | non | à emporter, à l'avance | ses livraisons | oui |
| Annuler une commande | sur place | non | oui | non | oui |
| Ajouter un client, une adresse | non | non | oui | non | oui |
| Gérer la carte, le stock, les comptes | non | non | non | non | oui |

Les demandes interdites ont été envoyées directement au serveur pour chaque rôle : toutes ont été refusées.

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
