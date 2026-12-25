# 2. Modèle conceptuel de données (MCD)

Le modèle conceptuel décrit les informations du restaurant sans s'occuper encore des tables. Il est exprimé dans le modèle Entité-association du cours : types d'entités, attributs, types d'associations binaires, cardinalités et identifiants.

## 1. De l'énoncé aux propositions

L'énoncé et les règles de gestion sont décomposés en propositions élémentaires de la forme « sujet, verbe, objet ». Pour chaque association, on pose les deux questions du cours : combien de B pour chaque A, et combien de A pour chaque B ?

| Proposition | Combien, dans chaque sens ? | Règles |
|---|---|---|
| Un client possède des adresses | Un client en a 0 à N ; une adresse a exactement 1 client | RG02 |
| Un client passe des commandes | Un client en passe 0 à N ; une commande a 0 ou 1 client | RG03, RG10 |
| Une commande comporte des articles | Une commande porte sur N articles ; un article figure dans N commandes | RG11 |
| Un article est composé d'ingrédients | Un article en a N ; un ingrédient sert à N articles | RG06 |
| Une commande change d'état | Une commande a 0 à N changements ; un changement concerne 1 commande | RG21 |
| Un paiement règle une commande | Une commande a 0 ou 1 paiement ; un paiement règle 1 commande | RG18 |
| Une livraison achemine une commande | Une commande a 0 ou 1 livraison ; une livraison achemine 1 commande | RG15 |
| Une livraison se fait vers une adresse | Une livraison va à 1 adresse ; une adresse reçoit 0 à N livraisons | RG16 |
| Une livraison est confiée à un livreur | Une livraison a 0 ou 1 livreur ; un livreur en fait 0 à N | RG17 |
| Un compte appartient à un livreur | Un compte a 0 ou 1 livreur ; un livreur a 0 ou 1 compte | RG28 |

## 2. Transformations nécessaires

**Commande et article.** Cette association est de classe plusieurs-à-plusieurs, et elle doit porter une quantité et un prix. Or, dans le modèle du cours, un type d'associations n'a pas d'attributs. On le transforme donc en type d'entités **DETAIL**, relié à COMMANDE et à ARTICLE.

**Article et ingrédient.** Pour la même raison, la quantité utilisée conduit au type d'entités **COMPOSITION**.

**États successifs.** Une commande a plusieurs états dans le temps : c'est une propriété multivaluée. Elle devient le type d'entités **SUIVI**, qui représente chaque passage à un nouvel état.

**Catégorie d'article.** Un type d'entités CATEGORIE n'aurait qu'un seul attribut, son nom. Le cours recommande dans ce cas de le simplifier en attribut : `Catégorie` est donc un attribut d'ARTICLE.

## 3. Schéma conceptuel

![Modèle conceptuel de données](schemas/mcd.png)

**Lecture.** La cardinalité inscrite près d'un type d'entités indique à combien d'associations chacune de ses entités participe. Par exemple, `0-N` près de CLIENT signifie qu'un client passe de zéro à plusieurs commandes. `0-1` près de COMMANDE signifie qu'une commande est passée par un client au plus.

La notation `[0-1]` signale un attribut facultatif. `id:` désigne l'identifiant primaire et `id':` un identifiant secondaire.

## 4. Types d'associations

| Association | Entre | Cardinalités | Classe |
|---|---|---|---|
| possède | CLIENT, ADRESSE | 0-N, 1-1 | 1:N |
| passe | CLIENT, COMMANDE | 0-N, 0-1 | 1:N |
| de | COMMANDE, DETAIL | 0-N, 1-1 | 1:N |
| porte sur | ARTICLE, DETAIL | 0-N, 1-1 | 1:N |
| compose | ARTICLE, COMPOSITION | 0-N, 1-1 | 1:N |
| utilise | INGREDIENT, COMPOSITION | 0-N, 1-1 | 1:N |
| trace | COMMANDE, SUIVI | 0-N, 1-1 | 1:N |
| règle | COMMANDE, PAIEMENT | 0-1, 1-1 | 1:1 |
| achemine | COMMANDE, LIVRAISON | 0-1, 1-1 | 1:1 |
| vers | ADRESSE, LIVRAISON | 0-N, 1-1 | 1:N |
| confiée à | LIVREUR, LIVRAISON | 0-N, 0-1 | 1:N |
| appartient à | COMPTE, LIVREUR | 0-1, 0-1 | 1:1 |

Le cours n'admet pas la cardinalité `1-N`. Le fait qu'une commande comporte *au moins* un article (RG11), ou qu'un article ait *au moins* un ingrédient (RG06), est donc exprimé par une contrainte additionnelle.

## 5. Identifiants

- **Identifiants simples.** CLIENT, ADRESSE, ARTICLE, INGREDIENT, COMMANDE, PAIEMENT, LIVREUR et COMPTE ont un numéro propre, stable et court. Un nom peut changer ou être partagé.
- **Identifiants hybrides.** DETAIL est identifié par sa commande et son article : un article n'apparaît qu'une fois par commande. COMPOSITION est identifiée par son article et son ingrédient. SUIVI est identifié par sa commande et l'état atteint.
- **Identifiant implicite.** Une commande a au plus une livraison : la commande suffit donc à identifier la LIVRAISON. Selon le cours, un tel identifiant ne se déclare pas dans le schéma.
- **Identifiants secondaires.** Le téléphone d'un client ou d'un livreur, le nom d'un article ou d'un ingrédient, l'identifiant d'un compte, et le libellé d'une adresse pour un client donné sont également uniques.

## 6. Contraintes additionnelles

Certaines règles ne peuvent pas s'exprimer par un identifiant, un attribut obligatoire ou une cardinalité.

| Règle | Contrainte |
|---|---|
| RG10 | Le client existe si TypeCommande vaut « à l'avance » ou « livraison » |
| RG11 | Toute commande préparée ou payée a au moins un DETAIL, avec Quantité > 0 |
| RG13 | NumTable existe si et seulement si TypeCommande vaut « sur place » |
| RG14 | DatePrévue existe si et seulement si TypeCommande vaut « à l'avance », et DatePrévue > DateCommande |
| RG15 | La livraison existe si et seulement si TypeCommande vaut « livraison », au plus tard à la préparation ou au paiement |
| RG16 | L'adresse de la livraison appartient au client de la commande |
| RG08 | La quantité nécessaire ne dépasse pas QteStock au début de la préparation |
| RG21 à RG24 | Les états se suivent dans l'ordre prévu |
| RG28 | Le compte est relié à un livreur si et seulement si Rôle vaut « livreur » ; son Nom est alors absent, car il se trouve déjà dans LIVREUR |

## 7. Dictionnaire des données

O = obligatoire, F = facultatif.

| Entité | Attribut | Signification | Domaine | O/F |
|---|---|---|---|---|
| CLIENT | NumClient | Numéro du client | entier | O |
| | Nom, Prénom | Identité du client | texte (40) | O |
| | Téléphone | Numéro permettant de le joindre | 8 à 15 chiffres, + facultatif | O |
| | Email | Adresse électronique | texte (80) | F |
| ADRESSE | NumAdresse | Numéro de l'adresse | entier | O |
| | Libellé | Nom donné par le client : Maison, Bureau | texte (30) | O |
| | Rue, Quartier, Ville | Localisation | texte | O |
| | Indications | Aide pour le livreur | texte (150) | F |
| ARTICLE | NumArticle | Numéro de l'article | entier | O |
| | Nom | Nom affiché sur la carte | texte (50) | O |
| | Catégorie | Entrée, plat, accompagnement, dessert, boisson | liste | O |
| | Prix | Prix actuel en francs CFA | entier > 0 | O |
| | AuMenu | Vrai si l'article est proposé actuellement | booléen | O |
| INGREDIENT | NumIngrédient | Numéro de l'ingrédient | entier | O |
| | Nom | Nom de l'ingrédient | texte (50) | O |
| | Unité | Gramme, millilitre ou pièce | liste | O |
| | QteStock | Quantité disponible | décimal ≥ 0 | O |
| | SeuilAlerte | Niveau auquel il faut réapprovisionner | décimal ≥ 0 | O |
| COMPOSITION | Quantité | Quantité d'ingrédient pour une portion | décimal > 0 | O |
| COMMANDE | NumCommande | Numéro de la commande | entier | O |
| | DateCommande | Date et heure d'enregistrement | date-heure | O |
| | TypeCommande | Sur place, à emporter, à l'avance, livraison | liste | O |
| | NumTable | Table du client sur place | entier > 0 | F |
| | DatePrévue | Moment prévu pour une commande à l'avance | date-heure | F |
| DETAIL | Quantité | Nombre de portions commandées | entier > 0 | O |
| | PrixUnitaire | Prix appliqué le jour de la commande | entier > 0 | O |
| SUIVI | Etat | En préparation, prête, en livraison, terminée, annulée | liste | O |
| | DateEtat | Date et heure du passage à cet état | date-heure | O |
| PAIEMENT | NumPaiement | Numéro du reçu | entier | O |
| | DatePaiement | Date et heure du règlement | date-heure | O |
| | ModePaiement | Espèces, carte, mobile money | liste | O |
| LIVRAISON | Frais | Frais facturés au client | entier ≥ 0 | O |
| LIVREUR | NumLivreur | Numéro du livreur | entier | O |
| | Nom, Téléphone | Identité et contact | texte ; chiffres | O |
| COMPTE | NumCompte | Numéro du compte | entier | O |
| | Identifiant | Nom saisi à la connexion | 3 à 30 lettres, chiffres ou points | O |
| | MotDePasse | Empreinte du mot de passe, jamais le mot de passe | texte (255) | O |
| | Nom | Identité, sauf pour un livreur | texte (60) | F |
| | Rôle | Gérant, serveur, caissier, cuisinier, livreur | liste | O |
| | Actif | Faux si le compte est désactivé | booléen | O |

L'état « enregistrée » n'apparaît pas dans SUIVI. C'est l'état d'une commande qui n'a encore connu aucun changement, et sa date est DateCommande.

## 8. Vérification du schéma

| Critère du cours | Vérification |
|---|---|
| Complétude | Chacun des huit besoins de l'énoncé correspond à au moins un type d'entités |
| Absence de redondance de structure | Ni montant total, ni état actuel : ils se calculent |
| Absence de redondance interne | Le téléphone d'un livreur n'est enregistré qu'une fois, dans LIVREUR, et non dans chaque livraison |
| Identifiants | Chaque type d'entités en possède un, explicite ou implicite |
| Attributs | Domaine et caractère obligatoire précisés dans le dictionnaire |
| Associations | Toutes binaires, avec des combinaisons de cardinalités admises |
