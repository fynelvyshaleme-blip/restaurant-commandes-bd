# 6. L'application

Une petite application permet d'utiliser la base sans écrire de SQL. Elle fonctionne avec XAMPP, comme la base. Les captures viennent d'une exécution réelle sur MySQL 8.0, avec le jeu d'essai.

## 1. Les écrans

### Service

Les commandes en cours sont rangées par état. Un bouton fait passer chaque commande à l'étape suivante, l'encaisse ou choisit le livreur.

![Écran de service](schemas/app-service.png)

### Nouvelle commande

L'employé choisit les articles, puis le type de commande. Le nombre de portions possibles vient du stock.

![Saisie d'une commande](schemas/app-commande.png)

### Carte et stock

Les ingrédients à racheter sont signalés. L'écran permet aussi de changer un prix, de retirer un article de la carte ou d'ajouter du stock.

![Carte et stock](schemas/app-stock.png)

### Ventes

La recette est calculée à partir des commandes payées.

![Ventes](schemas/app-ventes.png)

Deux autres écrans complètent l'ensemble : l'historique des commandes, avec leur détail et leur suivi, et la liste des clients.

## 2. Qui contrôle les règles ?

C'est la base, pas l'application. Ici, l'employé essaie de remettre au client la commande 13, qui n'est pas payée. MySQL refuse et l'application affiche son message.

![Opération refusée](schemas/app-refus.png)

Une opération est enregistrée en entier ou pas du tout, grâce à une transaction. Un numéro de commande peut donc manquer dans la liste : il a été attribué à une commande refusée.

## 3. Organisation

| Fichier | Rôle |
|---|---|
| `app/index.html`, `app/style.css` | Page et présentation |
| `app/app.js` | Affichage des écrans |
| `app/api.js` | Envoi des demandes au serveur |
| `app/api.php` | Lecture et écriture dans MySQL |
| `app/config.php` | Paramètres de connexion |
| `app/demo/` | Démonstration sans serveur |

La démonstration présente les mêmes écrans, mais elle n'utilise pas MySQL : elle imite les règles en JavaScript et garde les données dans le navigateur. Elle s'ouvre par un double-clic sur `index.html`, et une bande jaune la distingue de la vraie version.

## 4. Limites

- L'application n'a ni compte ni mot de passe. Elle est prévue pour un poste local et ne doit pas être mise telle quelle sur Internet.
- Elle ne modifie pas une commande déjà enregistrée, même si la base le permet avant le paiement.
- Les écrans ne se mettent pas à jour seuls quand un autre poste change une donnée : il faut recharger la page.
