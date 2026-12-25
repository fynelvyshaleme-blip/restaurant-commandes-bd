# Gestion des commandes d'un restaurant

Base de données MySQL et petite application pour gérer un restaurant : clients, commandes, carte, stock, paiements, livraisons et suivi.

Projet académique réalisé par MOULOUNDA Shaleme (CFI-CIRAS) dans le cadre du cours de bases de données de M. Rochy Ewouya.

## Aperçu

![Écran de service de l'application](docs/schemas/app-service.png)

- [Voir l'application](docs/06-application.md) : les écrans et une opération refusée.
- [Voir les résultats](docs/05-resultats.md) : contenu des tables, parcours d'une commande, opérations refusées.
- [Voir les réponses aux requêtes](docs/04-requetes-et-tests.md).
- [`docs/resultats.html`](docs/resultats.html) rassemble tout sur une seule page, à télécharger puis à ouvrir dans un navigateur.

## Modèle conceptuel

![Modèle conceptuel de données](docs/schemas/mcd.png)

## Contenu

| Document | Sujet |
|---|---|
| [Rapport complet (PDF)](docs/rapport.pdf) | L'ensemble du projet en un seul document ([version Word](docs/rapport.docx)) |
| [1. Analyse et cadrage](docs/01-analyse-et-cadrage.md) | Contexte, périmètre, 24 règles de gestion, choix de conception |
| [2. MCD](docs/02-mcd.md) | Entités, associations, cardinalités, dictionnaire des données |
| [3. MLD et MPD](docs/03-mld-mpd.md) | Tables, clés, normalisation, index, contraintes |
| [4. Requêtes et tests](docs/04-requetes-et-tests.md) | Jeu d'essai, requêtes avec leurs résultats, vérification des règles |
| [5. Résultats](docs/05-resultats.md) | Contenu des tables, commande pas à pas, opérations refusées |
| [6. Application](docs/06-application.md) | Écrans, organisation et limites |

| Script | Rôle |
|---|---|
| [`01_schema.sql`](sql/01_schema.sql) | Base, 11 tables, clés, contraintes et index |
| [`02_regles.sql`](sql/02_regles.sql) | 3 vues, 7 procédures et 14 déclencheurs |
| [`03_donnees.sql`](sql/03_donnees.sql) | Jeu d'essai fictif |
| [`04_requetes.sql`](sql/04_requetes.sql) | Opérations courantes et 25 requêtes de consultation |
| [`05_tests.sql`](sql/05_tests.sql) | 54 tests couvrant les 24 règles de gestion |

## Installation

Il faut MySQL 8.0.16 ou plus récent, ou MariaDB, fourni avec XAMPP. Les scripts ont été testés avec MySQL 8.0.46 et MariaDB 10.11.14.

> **Attention :** `01_schema.sql` supprime puis recrée la base `RESTAURANT`.

### En ligne de commande

Depuis le dossier du projet, ouvrir le client MySQL :

```bash
mysql -u root -p --default-character-set=utf8mb4
```

Puis exécuter les scripts dans l'ordre :

```sql
source sql/01_schema.sql
source sql/02_regles.sql
source sql/03_donnees.sql
source sql/04_requetes.sql
source sql/05_tests.sql
```

Le dernier tableau affiché par les tests doit indiquer 54 tests réussis et 0 échec.

### Avec phpMyAdmin (XAMPP)

1. Démarrer Apache et MySQL dans XAMPP, puis ouvrir phpMyAdmin.
2. Dans l'onglet *Importer*, importer `01_schema.sql`, `02_regles.sql`, puis `03_donnees.sql`, dans cet ordre.
3. Sélectionner la base `restaurant`, ouvrir l'onglet *SQL* et y coller les requêtes de `04_requetes.sql`. La partie A s'exécute en une seule fois, de `start transaction` à `rollback` ; les autres requêtes s'exécutent une par une.
4. Coller de même tout le contenu de `05_tests.sql` pour lancer les tests.

## Application

### Essayer sans rien installer

Télécharger le projet, décompresser l'archive, puis double-cliquer sur `index.html`. Une bande jaune rappelle que cette démonstration n'utilise pas MySQL : les données restent dans le navigateur.

### Utiliser la vraie base avec XAMPP

1. Exécuter `01_schema.sql`, `02_regles.sql` et `03_donnees.sql` comme indiqué plus haut.
2. Copier le dossier `app` dans `C:\xampp\htdocs` et le renommer `restaurant`.
3. Démarrer Apache et MySQL, puis ouvrir <http://localhost/restaurant/> dans le navigateur. Un double-clic sur le fichier ne suffit pas : il ouvre la démonstration.

Le bas de la page doit alors indiquer « Connecté à la base MySQL ».

Si MySQL utilise un autre port ou un mot de passe, l'indiquer dans `config.php`. L'application n'a pas de connexion par mot de passe : elle est réservée à un poste local.

## Exemple

```sql
use RESTAURANT;

-- Commandes encore en cours
select C.NUMCOMMANDE, C.TYPECOMMANDE, E.ETAT, M.MONTANTTOTAL
from   COMMANDE C
       join V_ETAT_COMMANDE E    on E.NUMCOMMANDE = C.NUMCOMMANDE
       join V_MONTANT_COMMANDE M on M.NUMCOMMANDE = C.NUMCOMMANDE
where  E.ETAT not in ('TERMINEE', 'ANNULEE')
order by C.NUMCOMMANDE;
```

## Choix principaux

- **Stock par ingrédient.** Chaque article a une composition ; le stock diminue au début de la préparation.
- **Pas de redondance.** Le montant total et l'état actuel sont calculés par des vues, jamais enregistrés.
- **Prix conservé.** Le prix appliqué est gardé dans chaque ligne de commande.
- **Règles contrôlées par la base.** Contraintes `check` et clés d'abord, déclencheurs seulement lorsque plusieurs tables sont concernées.

## Référence

J.-L. Hainaut, *Bases de données*, Dunod, 2022, et supports de cours associés.
