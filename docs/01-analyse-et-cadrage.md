# 1. Analyse du thème et cadrage du projet

**Thème :** conception et réalisation d'une base de données pour la gestion des commandes d'un restaurant.

Ce document fixe ce que la base doit gérer, les règles qu'elle doit respecter, la façon dont le travail est organisé et les raisons des principaux choix. Le schéma conceptuel, présenté dans [le document suivant](02-mcd.md), en est la traduction directe.

## 1. Contexte et objectifs

Un restaurant enregistre ses commandes sur papier ou dans des fichiers séparés. Cette organisation pose quatre problèmes concrets :

- une commande peut être perdue, mal recopiée ou oubliée en cuisine ;
- on ne sait pas toujours si une commande a été payée, ni par quel moyen ;
- on découvre qu'un ingrédient manque après avoir accepté la commande ;
- on ne peut pas retrouver facilement les commandes passées d'un client ni connaître les plats les plus vendus.

L'objectif est de concevoir une base de données relationnelle unique, dans laquelle chaque information est enregistrée une seule fois et où les règles du restaurant sont contrôlées par la base elle-même.

L'intérêt du projet est double. Pour le restaurant, il apporte des données fiables et un suivi de l'activité. Sur le plan académique, il parcourt toute la démarche du cours : énoncé, analyse conceptuelle, schéma conceptuel, production du schéma, SQL.

## 2. Périmètre

### 2.1 Ce que la base doit gérer

| Besoin de l'énoncé | Ce que cela demande à la base |
|---|---|
| Clients | Enregistrer l'identité et le téléphone des clients |
| Commandes et détails | Savoir quels articles ont été commandés, en quelle quantité et à quel prix |
| Plats et produits | Tenir la carte : nom, catégorie, prix, présence au menu |
| Types de commandes | Distinguer sur place, à emporter, à l'avance et en livraison |
| Paiements | Enregistrer un paiement unique par commande |
| Livraisons et adresses | Savoir où livrer, qui livre et à quels frais |
| Stocks | Connaître les quantités disponibles et repérer les ruptures |
| Suivi et historique | Connaître l'état d'une commande et la date de chaque changement |

Un neuvième besoin vient de l'usage : chaque membre du personnel se connecte avec son compte et ne voit que ce qui concerne son métier.

### 2.2 Ce qui est volontairement exclu

| Élément exclu | Raison |
|---|---|
| Plusieurs restaurants | L'énoncé précise qu'il s'agit d'un seul restaurant |
| Paiement en plusieurs fois, remboursement | L'énoncé impose un paiement en une seule fois |
| Fournisseurs et achats | Le besoin porte sur les quantités disponibles, pas sur l'approvisionnement |
| Salaires, plannings, gestion du personnel | Hors du thème ; on retient seulement le compte de chaque personne et le livreur, qui fait partie du suivi d'une livraison |
| Plan de salle et réservation de tables | Un numéro de table sur la commande suffit |

## 3. Fonctionnement du restaurant

Une commande suit toujours le même parcours :

1. **Enregistrement.** Le personnel note le type de commande et les articles voulus. Le client est identifié si le type de commande l'exige.
2. **Préparation.** La cuisine commence la commande. Les ingrédients nécessaires sont retirés du stock.
3. **Mise à disposition.** La commande est prête. Si elle est à livrer, un livreur la prend en charge.
4. **Paiement.** Le client règle la totalité en une fois, au plus tard au moment de la remise.
5. **Clôture.** La commande payée et remise au client est terminée. Elle reste dans l'historique.

![États d'une commande](schemas/etats.png)

Cinq métiers participent à ce parcours :

| Rôle | Ce qu'il fait |
|---|---|
| Serveur | Prend les commandes des tables, sert les plats et libère la table |
| Cuisinier | Commence les préparations et signale les commandes prêtes |
| Caissier | Prend tous les types de commandes, encaisse, choisit le livreur et remet les commandes |
| Livreur | Livre ses commandes et encaisse à l'arrivée si besoin |
| Gérant | Suit tout le service, gère la carte, le stock, les ventes et les comptes |

## 4. Règles de gestion

Les règles sont numérotées pour pouvoir être suivies du MCD jusqu'aux scripts SQL. Certaines viennent directement de l'énoncé (**É**). Les autres sont des hypothèses (**H**) nécessaires pour le préciser.

### Clients et adresses

| N° | Règle | Origine |
|---|---|---|
| RG01 | Un client est identifié par un numéro. Il a un nom, un prénom et un téléphone ; deux clients n'ont pas le même téléphone. | H |
| RG02 | Un client peut avoir plusieurs adresses de livraison. Une adresse appartient à un seul client. | H |
| RG03 | Un client peut être enregistré avant d'avoir passé une commande. | H |

### Carte et stock

| N° | Règle | Origine |
|---|---|---|
| RG04 | Un article est un plat ou un produit proposé à la vente. Il a un nom unique, une catégorie et un prix strictement positif. | É |
| RG05 | Un article retiré de la carte n'est pas supprimé, car d'anciennes commandes y font référence. Il ne peut plus être commandé. | H |
| RG06 | Un article est composé d'un ou plusieurs ingrédients, chacun en quantité connue. Un ingrédient peut entrer dans plusieurs articles. | H |
| RG07 | Chaque ingrédient a une unité de mesure, une quantité en stock jamais négative et un seuil d'alerte. | É |
| RG08 | Le stock est diminué au début de la préparation. Si un ingrédient manque, la préparation ne peut pas commencer. | H |

### Commandes

| N° | Règle | Origine |
|---|---|---|
| RG09 | Une commande est d'un seul type : sur place, à emporter, à l'avance ou en livraison. | É |
| RG10 | Une commande est passée par un client au plus. Le client est obligatoire pour une commande à l'avance ou en livraison, facultatif dans les autres cas. | H |
| RG11 | Une commande comporte au moins un article. Un même article n'y apparaît qu'une fois, avec une quantité strictement positive. | H |
| RG12 | Le prix appliqué est celui du jour de la commande. Un changement de prix ultérieur ne modifie pas les commandes passées. | H |
| RG13 | Une commande sur place porte un numéro de table ; les autres n'en ont pas. | H |
| RG14 | Une commande à l'avance porte une date et une heure prévues, postérieures à son enregistrement. Elle est retirée ou consommée au restaurant. Les autres types n'ont pas de date prévue. | H |

### Livraison et paiement

| N° | Règle | Origine |
|---|---|---|
| RG15 | Toute commande en livraison donne lieu à une seule livraison. Les autres types n'en ont pas. | É |
| RG16 | Une livraison se fait à une adresse appartenant au client de la commande. Une adresse déjà utilisée n'est plus modifiée : si le client déménage, on en crée une nouvelle. | H |
| RG17 | Une livraison est confiée à un livreur au plus ; il doit être désigné avant le départ et ne change plus ensuite. Les frais de livraison sont positifs ou nuls. | H |
| RG18 | Une commande est payée en une seule fois, pour sa totalité, frais de livraison compris. | É |
| RG19 | Un paiement a une date et un mode : espèces, carte ou mobile money. | H |
| RG20 | Une commande payée, en préparation ou annulée ne peut plus être modifiée. | H |

### Suivi

| N° | Règle | Origine |
|---|---|---|
| RG21 | Chaque changement d'état est daté et conservé. Une commande passe au plus une fois par chaque état. | É |
| RG22 | L'état « en livraison » est réservé aux commandes en livraison. | H |
| RG23 | Une commande ne peut être annulée que si elle n'est ni payée, ni en préparation. | H |
| RG24 | Une commande n'est terminée qu'une fois payée. | H |

### Comptes du personnel

| N° | Règle | Origine |
|---|---|---|
| RG25 | Chaque membre du personnel a son propre compte, avec un identifiant unique. | H |
| RG26 | Un mot de passe n'est jamais enregistré en clair : la base ne garde que son empreinte. | H |
| RG27 | Un compte a un seul rôle : gérant, serveur, caissier, cuisinier ou livreur. | H |
| RG28 | Le compte d'un livreur est relié à un seul livreur, qui a un compte au plus. Les autres comptes ne sont reliés à aucun livreur. | H |
| RG29 | Un compte n'est pas supprimé : il est désactivé et ne permet plus de se connecter. | H |
| RG30 | Chaque rôle ne voit que les données et n'effectue que les opérations de son travail. Le gérant a accès à tout. | H |

La règle RG23 évite d'avoir à gérer les remboursements et les retours en stock, qui sortent du thème.

## 5. Repérage des concepts importants

Conformément à la suggestion du cours (module 3, analyse préliminaire), voici les concepts qui deviennent des types d'entités. Leurs attributs et leurs associations sont établis dans le modèle conceptuel.

| Concept | Signification |
|---|---|
| CLIENT | Personne connue du restaurant, pouvant passer des commandes |
| ADRESSE | Lieu où un client peut être livré |
| ARTICLE | Plat ou produit proposé à la carte |
| INGREDIENT | Matière stockée : riz, poulet, bouteille de jus |
| COMPOSITION | Quantité d'un ingrédient utilisée pour un article |
| COMMANDE | Demande d'articles enregistrée à une date donnée |
| DETAIL | Présence d'un article dans une commande, avec quantité et prix |
| SUIVI | Passage d'une commande à un nouvel état |
| PAIEMENT | Règlement complet d'une commande |
| LIVRAISON | Acheminement d'une commande vers une adresse |
| LIVREUR | Personne chargée de livraisons |
| COMPTE | Accès d'un membre du personnel à l'application |

**Synonymes.** L'énoncé parle de « plats » et de « produits ». Les deux ont un nom, un prix et sont commandés de la même manière : un seul concept, ARTICLE, les réunit, et la catégorie les distingue.

**Homonymes.** Le mot « produit » pourrait aussi désigner une matière en stock. Pour éviter la confusion, on parle d'ARTICLE pour ce qui est vendu et d'INGREDIENT pour ce qui est stocké.

## 6. Choix de conception et justification

### 6.1 Suivre le stock par ingrédient

| Solution | Avantage | Limite |
|---|---|---|
| Nombre de portions disponibles pour chaque article | Très simple | Un plat cuisiné à la demande n'est pas stocké ; deux plats utilisant le même riz auraient deux stocks sans lien |
| **Quantité de chaque ingrédient, avec la composition des articles** (retenue) | Reflète la réalité ; un ingrédient partagé n'est compté qu'une fois | Deux tables de plus et une mise à jour du stock à programmer |

Une boisson suit la même règle : elle est composée d'une unité de l'ingrédient « bouteille » correspondant. Il n'y a donc pas de cas particulier.

### 6.2 Ne pas enregistrer le montant total

Le montant d'une commande se calcule à partir des quantités, des prix et des frais de livraison. Le cours (module 3, non-redondance) prend justement cet exemple comme redondance indirecte. Le total est donc fourni par une vue SQL. La règle RG20 garantit qu'il ne change plus après le paiement.

### 6.3 Conserver le prix dans le détail

Le prix de l'article et le prix du détail semblent faire double emploi, mais ils expriment deux faits différents : le prix *actuel* de la carte et le prix *appliqué* le jour de la commande. C'est une redondance apparente, qu'il faut conserver.

### 6.4 Déduire l'état actuel du suivi

L'état actuel d'une commande est le dernier état enregistré dans SUIVI. Une commande sans aucun suivi est simplement « enregistrée ». Un attribut « état » dans COMMANDE répéterait cette information et pourrait la contredire.

### 6.5 Représenter le type de commande par un attribut

Les quatre types partagent presque toutes leurs propriétés. Créer un type d'entités par type de commande compliquerait le schéma sans rien apporter. Un attribut à quatre valeurs, complété par les règles RG10, RG13, RG14 et RG15, suffit.

### 6.6 Représenter le rôle par un attribut

Un type d'entités ROLE n'aurait qu'un nom, et les cinq rôles sont fixes : un attribut suffit, comme pour la catégorie d'un article. Les droits de chaque rôle sont contrôlés par l'application, car la base ne sait pas quelle personne utilise l'écran.

### 6.7 Utiliser MySQL

MySQL est gratuit, très répandu et facile à installer, seul ou avec XAMPP, qui fournit MariaDB, un système compatible. Il prend en charge les clés étrangères, les contraintes `check`, les vues et les déclencheurs dont le projet a besoin.

Il faut MySQL 8.0.16 ou une version plus récente : les versions antérieures acceptent les contraintes `check` sans les appliquer.

Certaines notations du cours n'existent pas dans MySQL et ont été adaptées. C'est le cas de `create domain`, remplacé par un type et une contrainte `check` sur la colonne, et de `create dbspace`.

### 6.8 Conventions

- Schémas présentés dans la notation du cours : `id:` pour l'identifiant primaire, `id':` pour un identifiant secondaire, `ref:` pour une clé étrangère, `[0-1]` pour un attribut facultatif, cardinalités `0-1`, `1-1` et `0-N`.
- Noms SQL en majuscules, sans accent ni espace.
- Montants en francs CFA, donc sans décimales.

## 7. Organisation du projet

Le travail suit l'ordre du cours. Chaque étape s'appuie sur la précédente.

| Étape | Contenu | Module du cours | Résultat |
|---|---|---|---|
| 1. Analyse et cadrage | Contexte, périmètre, règles, choix | Construction d'une BD ; Élaboration d'un schéma conceptuel | Ce document |
| 2. Modèle conceptuel | Entités, attributs, associations, cardinalités | Modèle Entité-association ; Élaboration d'un schéma conceptuel | MCD et dictionnaire des données |
| 3. Modèles logique et physique | Tables, clés, normalisation, index, contraintes | Production du schéma ; SQL DDL | MLD, MPD et scripts de création |
| 4. Données et requêtes | Jeu d'essai, requêtes du restaurant, tests des règles | SQL DML (1) et (2) | Scripts exécutés et vérifiés |
| 5. Application | Connexion et une interface par rôle | Hors cours | Application reliée à la base |
