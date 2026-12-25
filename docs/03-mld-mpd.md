# 3. Modèles logique et physique (MLD et MPD)

Le schéma de la base est produit en trois phases, comme dans le cours : traduction en tables, ajout des structures physiques, puis écriture en SQL.

## 1. Règles de traduction appliquées

| Élément du MCD | Traduction | Exemple |
|---|---|---|
| Type d'entités | Une table | CLIENT devient la table CLIENT |
| Attribut | Une colonne, facultative si l'attribut l'est | `Email[0-1]` devient `EMAIL` sans `not null` |
| Association 1:N | Clé étrangère du côté « 1 » | `NUMCLIENT` dans COMMANDE |
| Association 1:1 | Clé étrangère unique du côté obligatoire (1-1) | `NUMCOMMANDE` dans PAIEMENT |
| Identifiant hybride | Clé primaire de plusieurs colonnes | `(NUMCOMMANDE, NUMARTICLE)` dans DETAIL |
| Identifiant implicite | Clé primaire qui est aussi clé étrangère | `NUMCOMMANDE` dans LIVRAISON |
| Noms | Majuscules, sans accent | `DatePrévue` devient `DATEPREVUE` |

Pour une association 1:1, la clé étrangère est placée du côté `1-1`. Placée dans COMMANDE, elle serait vide pour toutes les commandes non payées ou non livrées.

L'association entre COMPTE et LIVREUR est facultative des deux côtés. La clé est placée dans COMPTE : la règle RG28 porte alors sur une seule ligne, et un simple `check` la contrôle.

## 2. Modèle logique de données

La clé primaire est en **gras**, les clés étrangères sont suivies de `#`. `[0-1]` signale une colonne facultative.

- CLIENT (**NUMCLIENT**, NOM, PRENOM, TELEPHONE, EMAIL[0-1])
- ADRESSE (**NUMADRESSE**, LIBELLE, RUE, QUARTIER, VILLE, INDICATIONS[0-1], NUMCLIENT#)
- ARTICLE (**NUMARTICLE**, NOM, CATEGORIE, PRIX, AUMENU)
- INGREDIENT (**NUMINGREDIENT**, NOM, UNITE, QTESTOCK, SEUILALERTE)
- COMPOSITION (**NUMARTICLE#, NUMINGREDIENT#**, QUANTITE)
- COMMANDE (**NUMCOMMANDE**, DATECOMMANDE, TYPECOMMANDE, NUMTABLE[0-1], DATEPREVUE[0-1], NUMCLIENT#[0-1])
- DETAIL (**NUMCOMMANDE#, NUMARTICLE#**, QUANTITE, PRIXUNITAIRE)
- SUIVI (**NUMCOMMANDE#, ETAT**, DATEETAT)
- PAIEMENT (**NUMPAIEMENT**, DATEPAIEMENT, MODEPAIEMENT, NUMCOMMANDE#)
- LIVREUR (**NUMLIVREUR**, NOM, TELEPHONE)
- LIVRAISON (**NUMCOMMANDE#**, FRAIS, NUMADRESSE#, NUMLIVREUR#[0-1])
- COMPTE (**NUMCOMPTE**, IDENTIFIANT, MOTDEPASSE, NOM[0-1], ROLE, ACTIF, NUMLIVREUR#[0-1])

Identifiants secondaires : CLIENT (TELEPHONE), ADRESSE (NUMCLIENT, LIBELLE), ARTICLE (NOM), INGREDIENT (NOM), PAIEMENT (NUMCOMMANDE), LIVREUR (TELEPHONE), COMPTE (IDENTIFIANT), COMPTE (NUMLIVREUR).

Le schéma compte 12 tables et 12 clés étrangères, une par type d'associations du MCD.

## 3. Normalisation

**Première forme normale.** Chaque colonne contient une seule valeur. Les listes d'articles, d'ingrédients et d'états ont leurs propres tables.

**Deuxième forme normale.** Elle concerne les tables à clé composée. Chaque colonne doit dépendre de la clé entière :

| Table | Dépendance fonctionnelle |
|---|---|
| DETAIL | NUMCOMMANDE, NUMARTICLE → QUANTITE, PRIXUNITAIRE |
| COMPOSITION | NUMARTICLE, NUMINGREDIENT → QUANTITE |
| SUIVI | NUMCOMMANDE, ETAT → DATEETAT |

Le cas de PRIXUNITAIRE mérite une explication. Si c'était le prix *actuel* de l'article, il dépendrait de NUMARTICLE seul et la deuxième forme normale serait violée. Il s'agit du prix *appliqué* dans une commande donnée : il dépend donc bien des deux colonnes.

**Troisième forme normale.** Aucune colonne ne doit dépendre d'une colonne qui n'est pas une clé. Trois exemples :

- dans LIVRAISON, enregistrer le nom du livreur créerait NUMLIVREUR → NOM. Ce nom reste donc dans LIVREUR ;
- dans COMMANDE, enregistrer le téléphone du client créerait NUMCLIENT → TELEPHONE. Il reste dans CLIENT ;
- dans COMPTE, répéter le nom d'un livreur créerait une redondance avec LIVREUR. NOM reste donc vide pour ces comptes, et un `check` l'impose.

Dans ADRESSE, on ne retient pas QUARTIER → VILLE, car deux villes peuvent avoir un quartier du même nom.

Dans toutes les tables, les seuls déterminants sont les identifiants primaires et secondaires. Le schéma est donc en troisième forme normale, et même en forme normale de Boyce-Codd.

## 4. Modèle physique de données

![Modèle physique de données](schemas/mpd.png)

`acc` signale un index. Les flèches vont de la clé étrangère vers la table référencée.

### 4.1 Types des colonnes

| Choix | Raison |
|---|---|
| Montants en `integer` | Le franc CFA n'a pas de centimes en pratique ; un entier évite les erreurs d'arrondi |
| Quantités d'ingrédients en `decimal(10,2)` | Permet une fraction d'unité, avec une valeur exacte |
| Téléphones en `varchar(16)` avec un `check` | Un téléphone n'est pas un nombre : il peut commencer par 0 ou + |
| Numéros en `auto_increment` | La base attribue les numéros automatiquement |
| `varchar` plutôt que `char` | La place occupée dépend de la longueur réelle du texte |
| `datetime` | L'heure est nécessaire au suivi |
| Codes en `collate utf8mb4_bin` | Distingue majuscules et minuscules : seul `LIVRAISON` est accepté, pas `livraison` |

Toutes les tables utilisent le moteur InnoDB, qui gère les clés étrangères et les transactions.

### 4.2 Index

Le cours conseille un index par identifiant et un par clé étrangère. InnoDB crée automatiquement les premiers. Pour les clés étrangères, un index existant suffit lorsque la clé en occupe le début : `(NUMCOMMANDE, NUMARTICLE)` permet déjà de chercher par `NUMCOMMANDE`. De même, `unique (NUMLIVREUR)` suffit dans COMPTE. Il reste cinq index de clés étrangères. InnoDB les ajouterait lui-même, mais le script les crée avec un nom clair. Un sixième index porte sur la date de commande, souvent utilisée dans les recherches.

### 4.3 Modes de suppression

| Clé étrangère | Mode | Raison |
|---|---|---|
| DETAIL et LIVRAISON vers COMMANDE | `cascade` | Ces lignes n'ont pas de sens sans leur commande |
| COMPOSITION vers ARTICLE | `cascade` | La composition fait partie de l'article |
| ADRESSE vers CLIENT | `cascade` | Une adresse n'existe que pour son client |
| SUIVI et PAIEMENT vers COMMANDE | `no action` | On ne supprime pas une commande qui a un historique ou un paiement |
| Toutes les autres | `no action` | On ne supprime pas une donnée encore utilisée |

Les numéros ne sont jamais modifiés. Le mode `on update no action` est donc utilisé partout.

## 5. Où chaque règle est-elle contrôlée ?

Une règle est confiée au mécanisme le plus simple qui suffit : structure, puis contrainte, puis déclencheur.

| Règle | Mécanisme |
|---|---|
| RG01 | `unique (TELEPHONE)`, `check`, colonnes `not null` |
| RG02 | Clé étrangère obligatoire dans ADRESSE |
| RG03 | Aucune contrainte à prévoir : la cardinalité 0-N l'autorise |
| RG04 | `unique (NOM)`, `check` sur PRIX et CATEGORIE |
| RG05 | Colonne AUMENU, déclencheurs de DETAIL, clé étrangère `no action` |
| RG06 | Table COMPOSITION, déclencheurs de DETAIL |
| RG07 | `check` sur QTESTOCK, SEUILALERTE et UNITE |
| RG08 | Déclencheur de SUIVI |
| RG09 | `check` sur TYPECOMMANDE |
| RG10 | Clé étrangère facultative et `check` |
| RG11 | Clé primaire de DETAIL, `check`, déclencheurs de SUIVI et PAIEMENT |
| RG12 | Colonne PRIXUNITAIRE, remplie par un déclencheur de DETAIL |
| RG13, RG14 | `check` sur COMMANDE |
| RG15 | Clé primaire de LIVRAISON, déclencheurs de LIVRAISON, SUIVI et PAIEMENT |
| RG16 | Déclencheurs de LIVRAISON, ADRESSE et COMMANDE |
| RG17 | `check` sur FRAIS, déclencheurs de LIVRAISON et SUIVI |
| RG18 | `unique (NUMCOMMANDE)`, déclencheurs de PAIEMENT, vue `V_MONTANT_COMMANDE` |
| RG19 | `check` sur MODEPAIEMENT, déclencheur de PAIEMENT |
| RG20 | Déclencheurs de COMMANDE, DETAIL et LIVRAISON |
| RG21 | Clé primaire de SUIVI, déclencheurs de SUIVI |
| RG22, RG24 | Déclencheur de SUIVI |
| RG23 | Déclencheurs de SUIVI et PAIEMENT |
| RG25 | `unique (IDENTIFIANT)`, `check` |
| RG26 | `check` sur la longueur de MOTDEPASSE ; empreinte calculée par l'application |
| RG27 | `check` sur ROLE |
| RG28 | `unique (NUMLIVREUR)`, clé étrangère, `check` |
| RG29 | Colonne ACTIF, lue par l'application à chaque demande |
| RG30 | Application (`api.php`) |

### Exemple de contrainte

```sql
-- RG13 : numéro de table pour les commandes sur place, et elles seules
constraint CK_COMMANDE_TABLE check (
    (TYPECOMMANDE = 'SUR_PLACE') = (NUMTABLE is not null))
```

Les deux conditions doivent être vraies ensemble ou fausses ensemble.

### Pourquoi des déclencheurs ?

Un `check` ne voit que la ligne en cours. Il ne peut pas vérifier qu'une adresse appartient au client d'une commande, car cette information se trouve dans trois tables. Un déclencheur (*trigger*) est une procédure exécutée automatiquement par la base avant une modification : elle peut consulter d'autres tables et refuser l'opération.

Les déclencheurs vont au-delà des supports de cours utilisés. Ils sont donc limités aux six tables qui en ont besoin : COMMANDE, DETAIL, LIVRAISON, ADRESSE, PAIEMENT et SUIVI. MySQL demande un déclencheur différent pour l'ajout, la modification et la suppression, ce qui donne 14 déclencheurs courts. Leurs vérifications communes sont écrites une seule fois, dans des procédures.

### Exemple de déclencheur

```sql
create trigger T_DETAIL_SUPPR before delete on DETAIL
for each row
begin
    call VERROUILLER_COMMANDE(old.NUMCOMMANDE);
    call VERIFIER_NON_FIGEE(old.NUMCOMMANDE);
end
```

Avant de supprimer une ligne de DETAIL, la base réserve la commande concernée, puis vérifie qu'elle n'est ni payée, ni en préparation, ni annulée (RG20). Sinon, la procédure `REFUSER` arrête l'opération avec un message grâce à l'instruction `signal`.

## 6. Vues

| Vue | Rôle |
|---|---|
| `V_ETAT_COMMANDE` | État le plus avancé atteint par chaque commande, et sa date |
| `V_MONTANT_COMMANDE` | Montant des articles, frais et montant total |
| `V_PORTIONS_DISPONIBLES` | Nombre de portions réalisables avec le stock |

Une vue est recalculée à chaque lecture : elle n'enregistre rien et ne crée donc aucune redondance.

## 7. Scripts

- [`sql/01_schema.sql`](../sql/01_schema.sql) : tables, clés, contraintes et index
- [`sql/02_regles.sql`](../sql/02_regles.sql) : vues, procédures et déclencheurs
