# 5. Ce que donne la base

Ce document montre les résultats, sans le code. Tout provient d'une exécution réelle sur MySQL 8.0, avec des données fictives. Les réponses aux 25 requêtes se trouvent dans [le document 4](04-requetes-et-tests.md).

## 1. Aperçu : les commandes en cours

![Commandes en cours](schemas/apercu.png)

Cette image vient de la page [`resultats.html`](resultats.html), qui rassemble tous les résultats. Pour l'ouvrir, téléchargez le fichier et double-cliquez dessus.

## 2. Une commande pas à pas

Lucie Engone commande un repas en livraison. À chaque action, la base met à jour l'état, le montant et le stock.

| Action | État | Montant | Payée | Poisson (pièces) | Banane plantain (g) | Fleurs de bissap (g) |
|---|---|---:|---|---:|---:|---:|
| La commande n° 17 est créée pour Lucie Engone | Enregistrée | 0 F | non | 8 | 5 500 | 420 |
| Un poisson braisé, des bananes et deux jus sont ajoutés, livraison à 1 000 F | Enregistrée | 9 500 F | non | 8 | 5 500 | 420 |
| Correction : un seul jus au lieu de deux | Enregistrée | 8 500 F | non | 8 | 5 500 | 420 |
| La commande est payée par mobile money | Enregistrée | 8 500 F | oui | 8 | 5 500 | 420 |
| La cuisine commence : les ingrédients sortent du stock | En préparation | 8 500 F | oui | 7 | 5 250 | 410 |
| La commande est prête | Prête | 8 500 F | oui | 7 | 5 250 | 410 |
| Christian Nguema part livrer | En livraison | 8 500 F | oui | 7 | 5 250 | 410 |
| La commande est remise à la cliente | Terminée | 8 500 F | oui | 7 | 5 250 | 410 |

Le stock ne baisse qu'au début de la préparation (RG08).

## 3. Ce que la base refuse

Ces opérations ont été tentées volontairement. La base les a toutes refusées et n'a rien enregistré.

| Tentative | Règle | Réponse de MySQL |
|---|---|---|
| Ajouter un plat à la commande 16, déjà payée | RG20 | ERROR 1644 (45000): RG20 : la commande 16 ne peut plus être modifiée |
| Payer une deuxième fois la commande 1 | RG18 | ERROR 1062 (23000): Duplicate entry '1' for key 'PAIEMENT.UN_PAIEMENT_COMMANDE' |
| Commander la soupe de légumes, retirée de la carte | RG05 | ERROR 1644 (45000): RG05 : l'article 13 n'est plus à la carte |
| Enregistrer une commande sur place sans numéro de table | RG13 | ERROR 3819 (HY000): Check constraint 'CK_COMMANDE_TABLE' is violated. |
| Enregistrer une livraison sans client | RG10 | ERROR 3819 (HY000): Check constraint 'CK_COMMANDE_CLIENT' is violated. |
| Livrer la commande 15 à l'adresse d'un autre client | RG16 | ERROR 1644 (45000): RG16 : l'adresse 1 n'appartient pas au client de la commande |
| Annuler la commande 14, déjà en préparation | RG23 | ERROR 1644 (45000): RG23 : cette commande ne peut plus être annulée |
| Terminer la commande 13, prête mais pas encore payée | RG24 | ERROR 1644 (45000): RG24 : cette commande n'est pas payée |
| Préparer 50 salades d'avocat avec 3 avocats en stock | RG08 | ERROR 1644 (45000): RG08 : stock insuffisant pour la commande 15 (Avocat, Tomate) |

## 4. Contenu des 12 tables

### CLIENT

Les clients connus du restaurant (8 lignes).

| NUMCLIENT | NOM | PRENOM | TELEPHONE | EMAIL |
|---|---|---|---|---|
| 1 | MBOUMBA | Alice | +24100000001 | alice.mboumba@example.com |
| 2 | NDONG | Paul | +24100000002 | *null* |
| 3 | OBAME | Clarisse | +24100000003 | clarisse.obame@example.com |
| 4 | KOUMBA | Jean | +24100000004 | *null* |
| 5 | MOUSSAVOU | Grâce | +24100000005 | grace.moussavou@example.com |
| 6 | NZE | Patrick | +24100000006 | *null* |
| 7 | BIYOGHE | Sandra | +24100000007 | sandra.biyoghe@example.com |
| 8 | ONDO | Marc | +24100000008 | *null* |

### ADRESSE

Les adresses de livraison des clients (6 lignes).

| NUMADRESSE | LIBELLE | RUE | QUARTIER | VILLE | INDICATIONS | NUMCLIENT |
|---|---|---|---|---|---|---|
| 1 | Maison | 12 rue des Manguiers | Louis | Libreville | Portail bleu | 1 |
| 2 | Bureau | 4 avenue du Port | Glass | Libreville | Deuxième étage | 1 |
| 3 | Maison | 27 rue de l'École | Nzeng-Ayong | Libreville | *null* | 3 |
| 4 | Maison | 8 rue des Palmiers | Batterie IV | Libreville | Derrière la pharmacie | 5 |
| 5 | Maison | 31 rue du Marché | Akébé | Libreville | *null* | 6 |
| 6 | Bureau | 15 boulevard de la Gare | Centre | Owendo | Demander l'accueil | 7 |

### ARTICLE

La carte du restaurant (13 lignes).

| NUMARTICLE | NOM | CATEGORIE | PRIX | AUMENU |
|---|---|---|---:|---:|
| 1 | Salade d'avocat | ENTREE | 2000 | 1 |
| 2 | Samoussas au bœuf | ENTREE | 1500 | 1 |
| 3 | Poulet braisé | PLAT | 5000 | 1 |
| 4 | Poisson braisé | PLAT | 5500 | 1 |
| 5 | Poulet sauce arachide | PLAT | 4000 | 1 |
| 6 | Brochettes de bœuf | PLAT | 3500 | 1 |
| 7 | Riz blanc | ACCOMPAGNEMENT | 1000 | 1 |
| 8 | Bananes plantains frites | ACCOMPAGNEMENT | 1000 | 1 |
| 9 | Salade de fruits | DESSERT | 2000 | 1 |
| 10 | Beignets sucrés | DESSERT | 1000 | 1 |
| 11 | Jus de bissap | BOISSON | 1000 | 1 |
| 12 | Eau minérale 50 cl | BOISSON | 500 | 1 |
| 13 | Soupe de légumes | ENTREE | 1500 | 0 |

### INGREDIENT

Le stock, après les 13 commandes préparées (15 lignes).

| NUMINGREDIENT | NOM | UNITE | QTESTOCK | SEUILALERTE |
|---|---|---|---:|---:|
| 1 | Poulet | g | 5900.00 | 4000.00 |
| 2 | Poisson | piece | 8.00 | 4.00 |
| 3 | Bœuf | g | 4090.00 | 1500.00 |
| 4 | Riz | g | 8200.00 | 3000.00 |
| 5 | Banane plantain | g | 5500.00 | 2000.00 |
| 6 | Avocat | piece | 3.00 | 4.00 |
| 7 | Tomate | g | 3050.00 | 1000.00 |
| 8 | Oignon | g | 1910.00 | 800.00 |
| 9 | Huile | ml | 4055.00 | 1000.00 |
| 10 | Pâte d'arachide | g | 1200.00 | 400.00 |
| 11 | Farine | g | 2880.00 | 500.00 |
| 12 | Sucre | g | 1670.00 | 500.00 |
| 13 | Fruits frais | g | 1500.00 | 800.00 |
| 14 | Fleurs de bissap | g | 420.00 | 100.00 |
| 15 | Bouteille d'eau 50 cl | piece | 12.00 | 12.00 |

### COMPOSITION

La recette de chaque article (34 lignes).

| NUMARTICLE | NUMINGREDIENT | QUANTITE |
|---|---|---:|
| 1 | 6 | 1.00 |
| 1 | 7 | 80.00 |
| 1 | 8 | 20.00 |
| 2 | 3 | 80.00 |
| 2 | 8 | 20.00 |
| 2 | 9 | 30.00 |
| 2 | 11 | 60.00 |
| 3 | 1 | 400.00 |
| 3 | 8 | 40.00 |
| 3 | 9 | 20.00 |
| 4 | 2 | 1.00 |
| 4 | 7 | 60.00 |
| 4 | 8 | 40.00 |
| 4 | 9 | 20.00 |
| 5 | 1 | 300.00 |
| 5 | 7 | 80.00 |
| 5 | 8 | 30.00 |
| 5 | 10 | 100.00 |
| 6 | 3 | 250.00 |
| 6 | 8 | 50.00 |
| 6 | 9 | 15.00 |
| 7 | 4 | 150.00 |
| 8 | 5 | 250.00 |
| 8 | 9 | 50.00 |
| 9 | 12 | 15.00 |
| 9 | 13 | 250.00 |
| 10 | 9 | 40.00 |
| 10 | 11 | 100.00 |
| 10 | 12 | 30.00 |
| 11 | 12 | 30.00 |
| 11 | 14 | 10.00 |
| 12 | 15 | 1.00 |
| 13 | 7 | 150.00 |
| 13 | 8 | 50.00 |

### COMMANDE

Les commandes enregistrées (16 lignes).

| NUMCOMMANDE | DATECOMMANDE | TYPECOMMANDE | NUMTABLE | DATEPREVUE | NUMCLIENT |
|---|---|---|---|---|---|
| 1 | 2026-12-14 12:05 | SUR_PLACE | 3 | *null* | *null* |
| 2 | 2026-12-14 12:30 | LIVRAISON | *null* | *null* | 1 |
| 3 | 2026-12-14 19:10 | A_EMPORTER | *null* | *null* | 2 |
| 4 | 2026-12-15 09:00 | A_L_AVANCE | *null* | 2026-12-16 12:30 | 3 |
| 5 | 2026-12-15 13:00 | SUR_PLACE | 5 | *null* | 4 |
| 6 | 2026-12-16 18:45 | LIVRAISON | *null* | *null* | 6 |
| 7 | 2026-12-17 12:20 | LIVRAISON | *null* | *null* | 5 |
| 8 | 2026-12-17 20:00 | SUR_PLACE | 1 | *null* | 1 |
| 9 | 2026-12-18 12:10 | LIVRAISON | *null* | *null* | 7 |
| 10 | 2026-12-18 19:40 | SUR_PLACE | 2 | *null* | *null* |
| 11 | 2026-12-19 12:15 | A_EMPORTER | *null* | *null* | 2 |
| 12 | 2026-12-19 19:00 | LIVRAISON | *null* | *null* | 1 |
| 13 | 2026-12-20 12:00 | A_EMPORTER | *null* | *null* | *null* |
| 14 | 2026-12-20 12:10 | SUR_PLACE | 4 | *null* | 5 |
| 15 | 2026-12-20 12:15 | LIVRAISON | *null* | *null* | 3 |
| 16 | 2026-12-20 12:20 | A_L_AVANCE | *null* | 2026-12-24 19:00 | 4 |

### DETAIL

Les articles de chaque commande (49 lignes).

| NUMCOMMANDE | NUMARTICLE | QUANTITE | PRIXUNITAIRE |
|---|---|---:|---:|
| 1 | 3 | 2 | 4500 |
| 1 | 8 | 2 | 1000 |
| 1 | 12 | 2 | 500 |
| 2 | 5 | 1 | 4000 |
| 2 | 7 | 1 | 1000 |
| 2 | 11 | 1 | 1000 |
| 3 | 6 | 2 | 3500 |
| 3 | 8 | 1 | 1000 |
| 4 | 3 | 4 | 4500 |
| 4 | 7 | 4 | 1000 |
| 4 | 9 | 4 | 2000 |
| 4 | 11 | 2 | 1000 |
| 4 | 12 | 2 | 500 |
| 5 | 4 | 1 | 5500 |
| 5 | 7 | 1 | 1000 |
| 5 | 13 | 1 | 1500 |
| 6 | 4 | 2 | 5500 |
| 7 | 3 | 2 | 4500 |
| 7 | 8 | 2 | 1000 |
| 7 | 11 | 2 | 1000 |
| 8 | 1 | 2 | 2000 |
| 8 | 4 | 2 | 5500 |
| 8 | 7 | 2 | 1000 |
| 8 | 12 | 2 | 500 |
| 9 | 2 | 2 | 1500 |
| 9 | 3 | 1 | 5000 |
| 9 | 7 | 1 | 1000 |
| 10 | 1 | 2 | 2000 |
| 10 | 3 | 2 | 5000 |
| 10 | 8 | 2 | 1000 |
| 10 | 9 | 2 | 2000 |
| 10 | 12 | 4 | 500 |
| 11 | 5 | 2 | 4000 |
| 11 | 7 | 2 | 1000 |
| 11 | 11 | 1 | 1000 |
| 11 | 12 | 1 | 500 |
| 12 | 3 | 2 | 5000 |
| 12 | 8 | 2 | 1000 |
| 12 | 11 | 2 | 1000 |
| 13 | 6 | 1 | 3500 |
| 13 | 8 | 1 | 1000 |
| 14 | 4 | 1 | 5500 |
| 14 | 7 | 1 | 1000 |
| 14 | 12 | 1 | 500 |
| 15 | 5 | 1 | 4000 |
| 15 | 7 | 1 | 1000 |
| 16 | 3 | 6 | 5000 |
| 16 | 8 | 6 | 1000 |
| 16 | 11 | 6 | 1000 |

### SUIVI

L'historique des états (40 lignes).

| NUMCOMMANDE | ETAT | DATEETAT |
|---|---|---|
| 1 | EN_PREPARATION | 2026-12-14 12:08 |
| 1 | PRETE | 2026-12-14 12:30 |
| 1 | TERMINEE | 2026-12-14 13:05 |
| 2 | EN_PREPARATION | 2026-12-14 12:35 |
| 2 | PRETE | 2026-12-14 12:55 |
| 2 | EN_LIVRAISON | 2026-12-14 13:00 |
| 2 | TERMINEE | 2026-12-14 13:25 |
| 3 | EN_PREPARATION | 2026-12-14 19:12 |
| 3 | PRETE | 2026-12-14 19:28 |
| 3 | TERMINEE | 2026-12-14 19:31 |
| 4 | EN_PREPARATION | 2026-12-16 11:30 |
| 4 | PRETE | 2026-12-16 12:20 |
| 4 | TERMINEE | 2026-12-16 12:35 |
| 5 | EN_PREPARATION | 2026-12-15 13:04 |
| 5 | PRETE | 2026-12-15 13:26 |
| 5 | TERMINEE | 2026-12-15 13:56 |
| 6 | ANNULEE | 2026-12-16 18:50 |
| 7 | EN_PREPARATION | 2026-12-17 12:25 |
| 7 | PRETE | 2026-12-17 12:50 |
| 7 | EN_LIVRAISON | 2026-12-17 12:55 |
| 7 | TERMINEE | 2026-12-17 13:16 |
| 8 | EN_PREPARATION | 2026-12-17 20:05 |
| 8 | PRETE | 2026-12-17 20:35 |
| 8 | TERMINEE | 2026-12-17 21:21 |
| 9 | EN_PREPARATION | 2026-12-18 12:15 |
| 9 | PRETE | 2026-12-18 12:45 |
| 9 | EN_LIVRAISON | 2026-12-18 12:50 |
| 9 | TERMINEE | 2026-12-18 13:30 |
| 10 | EN_PREPARATION | 2026-12-18 19:45 |
| 10 | PRETE | 2026-12-18 20:10 |
| 10 | TERMINEE | 2026-12-18 20:51 |
| 11 | EN_PREPARATION | 2026-12-19 12:18 |
| 11 | PRETE | 2026-12-19 12:40 |
| 11 | TERMINEE | 2026-12-19 12:45 |
| 12 | EN_PREPARATION | 2026-12-19 19:05 |
| 12 | PRETE | 2026-12-19 19:30 |
| 12 | EN_LIVRAISON | 2026-12-19 19:35 |
| 13 | EN_PREPARATION | 2026-12-20 12:03 |
| 13 | PRETE | 2026-12-20 12:18 |
| 14 | EN_PREPARATION | 2026-12-20 12:14 |

### PAIEMENT

Les règlements (12 lignes).

| NUMPAIEMENT | DATEPAIEMENT | MODEPAIEMENT | NUMCOMMANDE |
|---|---|---|---|
| 1 | 2026-12-14 13:05 | ESPECES | 1 |
| 2 | 2026-12-14 12:32 | MOBILE_MONEY | 2 |
| 3 | 2026-12-14 19:30 | ESPECES | 3 |
| 4 | 2026-12-15 09:05 | CARTE | 4 |
| 5 | 2026-12-15 13:55 | ESPECES | 5 |
| 6 | 2026-12-17 13:15 | ESPECES | 7 |
| 7 | 2026-12-17 21:20 | CARTE | 8 |
| 8 | 2026-12-18 12:12 | MOBILE_MONEY | 9 |
| 9 | 2026-12-18 20:50 | ESPECES | 10 |
| 10 | 2026-12-19 12:16 | MOBILE_MONEY | 11 |
| 11 | 2026-12-19 19:02 | MOBILE_MONEY | 12 |
| 12 | 2026-12-20 12:22 | CARTE | 16 |

### LIVREUR

Les livreurs (3 lignes).

| NUMLIVREUR | NOM | TELEPHONE |
|---|---|---|
| 1 | Kevin ESSONO | +24100000101 |
| 2 | Rodrigue MBA | +24100000102 |
| 3 | Christian NGUEMA | +24100000103 |

### LIVRAISON

Les livraisons (6 lignes).

| NUMCOMMANDE | FRAIS | NUMADRESSE | NUMLIVREUR |
|---|---:|---|---|
| 2 | 1000 | 2 | 1 |
| 6 | 1500 | 5 | *null* |
| 7 | 1000 | 4 | 2 |
| 9 | 2000 | 6 | 2 |
| 12 | 1000 | 1 | 1 |
| 15 | 1500 | 3 | *null* |

### COMPTE

Les comptes de test du personnel. Les empreintes des mots de passe sont abrégées ici (7 lignes).

| NUMCOMPTE | IDENTIFIANT | MOTDEPASSE | NOM | ROLE | ACTIF | NUMLIVREUR |
|---|---|---|---|---|---:|---|
| 1 | gerant | $2y$10$Lv8ri… | Hélène MINTSA | GERANT | 1 | *null* |
| 2 | serveur | $2y$10$zNiFN… | Yann BOUASSA | SERVEUR | 1 | *null* |
| 3 | caissier | $2y$10$PCrIh… | Inès MOUELE | CAISSIER | 1 | *null* |
| 4 | cuisinier | $2y$10$jk7s4… | Serge NDOUTOUME | CUISINIER | 1 | *null* |
| 5 | livreur1 | $2y$10$smvWQ… | *null* | LIVREUR | 1 | 1 |
| 6 | livreur2 | $2y$10$OfBhQ… | *null* | LIVREUR | 1 | 2 |
| 7 | livreur3 | $2y$10$a3/dh… | *null* | LIVREUR | 1 | 3 |
