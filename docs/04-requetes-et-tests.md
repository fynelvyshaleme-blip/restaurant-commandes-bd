# 4. Données, requêtes et tests

Tous les résultats de ce document proviennent de l'exécution réelle des scripts sur MySQL 8.0.

## 1. Jeu d'essai

Le script [`sql/03_donnees.sql`](../sql/03_donnees.sql) charge des données fictives : 8 clients, 6 adresses, 13 articles, 15 ingrédients, 16 commandes, 49 lignes de détail, 12 paiements, 6 livraisons, 3 livreurs et 7 comptes. Elles sont choisies pour couvrir les cas utiles :

- les quatre types de commandes et tous les états ;
- une commande annulée, trois commandes non payées et une livraison sans livreur désigné ;
- un client sans commande, un article jamais commandé et un article retiré de la carte ;
- un prix modifié le 18 décembre (poulet braisé, de 4 500 à 5 000 F) ;
- deux ingrédients au niveau d'alerte ou en dessous.

Les données passent par les déclencheurs. Les prix sont recopiés automatiquement et le stock diminue à chaque préparation.

## 2. Opérations courantes

Voici le parcours complet d'une nouvelle cliente qui se fait livrer. Dans le script, cette partie se termine par `rollback` pour ne pas modifier le jeu d'essai.

```sql
-- A1. Enregistrer un nouveau client et son adresse
-- last_insert_id() donne le dernier numéro attribué par auto_increment
insert into CLIENT (NOM, PRENOM, TELEPHONE)
values ('ENGONE', 'Lucie', '+24100000009');
set @CLIENT = last_insert_id();

insert into ADRESSE (NUMCLIENT, LIBELLE, RUE, QUARTIER, VILLE)
values (@CLIENT, 'Maison', '3 rue du Stade', 'Glass', 'Libreville');
set @ADRESSE = last_insert_id();

-- A2. Enregistrer sa commande en livraison
insert into COMMANDE (TYPECOMMANDE, NUMCLIENT)
values ('LIVRAISON', @CLIENT);
set @COMMANDE = last_insert_id();

insert into DETAIL (NUMCOMMANDE, NUMARTICLE, QUANTITE)
values (@COMMANDE, 4, 1), (@COMMANDE, 8, 1), (@COMMANDE, 11, 2);

insert into LIVRAISON (NUMCOMMANDE, NUMADRESSE, FRAIS)
values (@COMMANDE, @ADRESSE, 1000);

-- A3. Corriger une quantité avant le paiement
update DETAIL
set    QUANTITE = 1
where  NUMCOMMANDE = @COMMANDE
and    NUMARTICLE = 11;

-- A4. Payer, préparer, désigner le livreur, livrer et terminer
insert into PAIEMENT (NUMCOMMANDE, MODEPAIEMENT) values (@COMMANDE, 'MOBILE_MONEY');
insert into SUIVI (NUMCOMMANDE, ETAT) values (@COMMANDE, 'EN_PREPARATION');
insert into SUIVI (NUMCOMMANDE, ETAT) values (@COMMANDE, 'PRETE');
update LIVRAISON set NUMLIVREUR = 3 where NUMCOMMANDE = @COMMANDE;
insert into SUIVI (NUMCOMMANDE, ETAT) values (@COMMANDE, 'EN_LIVRAISON');
insert into SUIVI (NUMCOMMANDE, ETAT) values (@COMMANDE, 'TERMINEE');

-- A5. Réapprovisionner un ingrédient
update INGREDIENT
set    QTESTOCK = QTESTOCK + 10
where  NOM = 'Avocat';
```

Résultat final :

| NUMCOMMANDE | ETAT | MONTANTARTICLES | FRAIS | MONTANTTOTAL |
|---:|---|---:|---:|---:|
| 17 | TERMINEE | 7500 | 1000 | 8500 |

Le total vaut 5 500 + 1 000 + 1 000 = 7 500 F d'articles, plus 1 000 F de livraison, soit 8 500 F.

## 3. Suivi du service

### B1. Quelle est la carte actuelle, par catégorie ?

**Notion utilisée :** extraction simple, tri.

```sql
select CATEGORIE, NOM, PRIX
from   ARTICLE
where  AUMENU
order by CATEGORIE, NOM;
```

| CATEGORIE | NOM | PRIX |
|---|---|---:|
| ACCOMPAGNEMENT | Bananes plantains frites | 1000 |
| ACCOMPAGNEMENT | Riz blanc | 1000 |
| BOISSON | Eau minérale 50 cl | 500 |
| BOISSON | Jus de bissap | 1000 |
| DESSERT | Beignets sucrés | 1000 |
| DESSERT | Salade de fruits | 2000 |
| ENTREE | Salade d'avocat | 2000 |
| ENTREE | Samoussas au bœuf | 1500 |
| PLAT | Brochettes de bœuf | 3500 |
| PLAT | Poisson braisé | 5500 |
| PLAT | Poulet braisé | 5000 |
| PLAT | Poulet sauce arachide | 4000 |

### B2. Quelles commandes sont encore en cours, et dans quel état ?

**Notion utilisée :** jointure avec une vue, not in.

```sql
select C.NUMCOMMANDE, C.TYPECOMMANDE, E.ETAT, E.DEPUIS
from   COMMANDE C
       join V_ETAT_COMMANDE E on E.NUMCOMMANDE = C.NUMCOMMANDE
where  E.ETAT not in ('TERMINEE', 'ANNULEE')
order by C.DATECOMMANDE;
```

| NUMCOMMANDE | TYPECOMMANDE | ETAT | DEPUIS |
|---:|---|---|---|
| 12 | LIVRAISON | EN_LIVRAISON | 2026-12-19 19:35 |
| 13 | A_EMPORTER | PRETE | 2026-12-20 12:18 |
| 14 | SUR_PLACE | EN_PREPARATION | 2026-12-20 12:14 |
| 15 | LIVRAISON | ENREGISTREE | 2026-12-20 12:15 |
| 16 | A_L_AVANCE | ENREGISTREE | 2026-12-20 12:20 |

### B3. Que doit préparer la cuisine pour la commande 14 ?

**Notion utilisée :** jointure.

```sql
select A.NOM, D.QUANTITE
from   DETAIL D
       join ARTICLE A on A.NUMARTICLE = D.NUMARTICLE
where  D.NUMCOMMANDE = 14
order by A.NOM;
```

| NOM | QUANTITE |
|---|---:|
| Eau minérale 50 cl | 1 |
| Poisson braisé | 1 |
| Riz blanc | 1 |

### B4. Quelles commandes à l'avance sont prévues le 24 décembre ?

**Notion utilisée :** jointure, condition sur une date.

```sql
select C.NUMCOMMANDE, C.DATEPREVUE, K.NOM, K.PRENOM, K.TELEPHONE
from   COMMANDE C
       join CLIENT K on K.NUMCLIENT = C.NUMCLIENT
where  C.TYPECOMMANDE = 'A_L_AVANCE'
and    C.DATEPREVUE >= '2026-12-24'
and    C.DATEPREVUE <  '2026-12-25'
order by C.DATEPREVUE;
```

| NUMCOMMANDE | DATEPREVUE | NOM | PRENOM | TELEPHONE |
|---:|---|---|---|---|
| 16 | 2026-12-24 19:00 | KOUMBA | Jean | +24100000004 |

### B5. Quelles livraisons restent à faire, où et par qui ?

**Notion utilisée :** jointures et jointure externe (livreur facultatif).

```sql
select L.NUMCOMMANDE, K.NOM as CLIENT, A.RUE, A.QUARTIER,
       coalesce(V.NOM, 'à désigner') as LIVREUR
from   LIVRAISON L
       join COMMANDE C        on C.NUMCOMMANDE = L.NUMCOMMANDE
       join CLIENT K          on K.NUMCLIENT = C.NUMCLIENT
       join ADRESSE A         on A.NUMADRESSE = L.NUMADRESSE
       join V_ETAT_COMMANDE E on E.NUMCOMMANDE = L.NUMCOMMANDE
       left join LIVREUR V    on V.NUMLIVREUR = L.NUMLIVREUR
where  E.ETAT not in ('TERMINEE', 'ANNULEE')
order by L.NUMCOMMANDE;
```

| NUMCOMMANDE | CLIENT | RUE | QUARTIER | LIVREUR |
|---:|---|---|---|---|
| 12 | MBOUMBA | 12 rue des Manguiers | Louis | Kevin ESSONO |
| 15 | OBAME | 27 rue de l'École | Nzeng-Ayong | à désigner |

### B6. Quelles commandes non annulées ne sont pas encore payées ?

**Notion utilisée :** not exists, valeur dérivée.

```sql
select C.NUMCOMMANDE, C.TYPECOMMANDE, M.MONTANTTOTAL
from   COMMANDE C
       join V_MONTANT_COMMANDE M on M.NUMCOMMANDE = C.NUMCOMMANDE
where  not exists (select *
                   from   PAIEMENT P
                   where  P.NUMCOMMANDE = C.NUMCOMMANDE)
and    not exists (select *
                   from   SUIVI S
                   where  S.NUMCOMMANDE = C.NUMCOMMANDE
                   and    S.ETAT = 'ANNULEE')
order by C.NUMCOMMANDE;
```

| NUMCOMMANDE | TYPECOMMANDE | MONTANTTOTAL |
|---:|---|---:|
| 13 | A_EMPORTER | 4500 |
| 14 | SUR_PLACE | 7000 |
| 15 | LIVRAISON | 6500 |

### B7. Quel est le détail de la facture de la commande 10 ?

**Notion utilisée :** expression de calcul.

```sql
select A.NOM, D.QUANTITE, D.PRIXUNITAIRE,
       D.QUANTITE * D.PRIXUNITAIRE as MONTANT
from   DETAIL D
       join ARTICLE A on A.NUMARTICLE = D.NUMARTICLE
where  D.NUMCOMMANDE = 10
order by A.NOM;
```

| NOM | QUANTITE | PRIXUNITAIRE | MONTANT |
|---|---:|---:|---:|
| Bananes plantains frites | 2 | 1000 | 2000 |
| Eau minérale 50 cl | 4 | 500 | 2000 |
| Poulet braisé | 2 | 5000 | 10000 |
| Salade d'avocat | 2 | 2000 | 4000 |
| Salade de fruits | 2 | 2000 | 4000 |

## 4. Clients et historique

### C1. Quel est l'historique des commandes d'Alice Mboumba ?

**Notion utilisée :** jointures avec des vues.

```sql
select C.NUMCOMMANDE, C.DATECOMMANDE, C.TYPECOMMANDE, E.ETAT, M.MONTANTTOTAL
from   CLIENT K
       join COMMANDE C           on C.NUMCLIENT = K.NUMCLIENT
       join V_ETAT_COMMANDE E    on E.NUMCOMMANDE = C.NUMCOMMANDE
       join V_MONTANT_COMMANDE M on M.NUMCOMMANDE = C.NUMCOMMANDE
where  K.NOM = 'MBOUMBA' and K.PRENOM = 'Alice'
order by C.DATECOMMANDE;
```

| NUMCOMMANDE | DATECOMMANDE | TYPECOMMANDE | ETAT | MONTANTTOTAL |
|---:|---|---|---|---:|
| 2 | 2026-12-14 12:30 | LIVRAISON | TERMINEE | 7000 |
| 8 | 2026-12-17 20:00 | SUR_PLACE | TERMINEE | 18000 |
| 12 | 2026-12-19 19:00 | LIVRAISON | EN_LIVRAISON | 15000 |

### C2. Quelles étapes la commande 7 a-t-elle suivies ?

**Notion utilisée :** union, tri.

```sql
select 'ENREGISTREE' as ETAT, DATECOMMANDE as DATEETAT
from   COMMANDE
where  NUMCOMMANDE = 7
union all
select ETAT, DATEETAT
from   SUIVI
where  NUMCOMMANDE = 7
order by DATEETAT;
```

| ETAT | DATEETAT |
|---|---|
| ENREGISTREE | 2026-12-17 12:20 |
| EN_PREPARATION | 2026-12-17 12:25 |
| PRETE | 2026-12-17 12:50 |
| EN_LIVRAISON | 2026-12-17 12:55 |
| TERMINEE | 2026-12-17 13:16 |

### C3. Quels clients n'ont jamais commandé ?

**Notion utilisée :** sous-requête, not in (attention aux valeurs null).

```sql
select NUMCLIENT, NOM, PRENOM
from   CLIENT
where  NUMCLIENT not in (select NUMCLIENT
                         from   COMMANDE
                         where  NUMCLIENT is not null);
```

| NUMCLIENT | NOM | PRENOM |
|---:|---|---|
| 8 | ONDO | Marc |

### C4. Combien chaque client a-t-il dépensé (commandes payées) ?

**Notion utilisée :** jointures externes et groupement ; les clients sans achat restent.

```sql
select K.NUMCLIENT, K.NOM, K.PRENOM,
       count(P.NUMPAIEMENT)             as NBPAYEES,
       coalesce(sum(M.MONTANTTOTAL), 0) as TOTALDEPENSE
from   CLIENT K
       left join (COMMANDE C
                  join PAIEMENT P           on P.NUMCOMMANDE = C.NUMCOMMANDE
                  join V_MONTANT_COMMANDE M on M.NUMCOMMANDE = C.NUMCOMMANDE)
              on C.NUMCLIENT = K.NUMCLIENT
group by K.NUMCLIENT, K.NOM, K.PRENOM
order by TOTALDEPENSE desc, K.NUMCLIENT;
```

| NUMCLIENT | NOM | PRENOM | NBPAYEES | TOTALDEPENSE |
|---:|---|---|---:|---:|
| 4 | KOUMBA | Jean | 2 | 50000 |
| 1 | MBOUMBA | Alice | 3 | 40000 |
| 3 | OBAME | Clarisse | 1 | 33000 |
| 2 | NDONG | Paul | 2 | 19500 |
| 5 | MOUSSAVOU | Grâce | 1 | 14000 |
| 7 | BIYOGHE | Sandra | 1 | 11000 |
| 6 | NZE | Patrick | 0 | 0 |
| 8 | ONDO | Marc | 0 | 0 |

### C5. Quels clients ont payé au moins deux commandes ?

**Notion utilisée :** groupement et sélection de groupes (having).

```sql
select K.NUMCLIENT, K.NOM, count(*) as NBPAYEES
from   CLIENT K
       join COMMANDE C on C.NUMCLIENT = K.NUMCLIENT
       join PAIEMENT P on P.NUMCOMMANDE = C.NUMCOMMANDE
group by K.NUMCLIENT, K.NOM
having count(*) >= 2
order by K.NUMCLIENT;
```

| NUMCLIENT | NOM | NBPAYEES |
|---:|---|---:|
| 1 | MBOUMBA | 3 |
| 2 | NDONG | 2 |
| 4 | KOUMBA | 2 |

### C6. Quels clients ont commandé toutes les boissons de la carte ?

**Notion utilisée :** quantificateur « pour tout » (double not exists) : il n'existe pas de boisson que le client n'ait pas commandée.

```sql
select K.NUMCLIENT, K.NOM
from   CLIENT K
where  not exists
       (select *
        from   ARTICLE A
        where  A.CATEGORIE = 'BOISSON'
        and    A.AUMENU
        and    not exists
               (select *
                from   COMMANDE C
                       join DETAIL D on D.NUMCOMMANDE = C.NUMCOMMANDE
                where  C.NUMCLIENT = K.NUMCLIENT
                and    D.NUMARTICLE = A.NUMARTICLE))
order by K.NUMCLIENT;
```

| NUMCLIENT | NOM |
|---:|---|
| 1 | MBOUMBA |
| 2 | NDONG |
| 3 | OBAME |
| 5 | MOUSSAVOU |

## 5. Ventes et stock

### D1. Quelle est la recette encaissée par jour ?

**Notion utilisée :** groupement par une fonction de date.

```sql
select cast(P.DATEPAIEMENT as date) as JOUR,
       count(*)                     as NBPAIEMENTS,
       sum(M.MONTANTTOTAL)          as RECETTE
from   PAIEMENT P
       join V_MONTANT_COMMANDE M on M.NUMCOMMANDE = P.NUMCOMMANDE
group by cast(P.DATEPAIEMENT as date)
order by JOUR;
```

| JOUR | NBPAIEMENTS | RECETTE |
|---|---:|---:|
| 2026-12-14 | 3 | 27000 |
| 2026-12-15 | 2 | 41000 |
| 2026-12-17 | 2 | 32000 |
| 2026-12-18 | 2 | 33000 |
| 2026-12-19 | 2 | 26500 |
| 2026-12-20 | 1 | 42000 |

### D2. Quelle est la recette par mode de paiement ?

**Notion utilisée :** groupement.

```sql
select P.MODEPAIEMENT, count(*) as NBPAIEMENTS, sum(M.MONTANTTOTAL) as RECETTE
from   PAIEMENT P
       join V_MONTANT_COMMANDE M on M.NUMCOMMANDE = P.NUMCOMMANDE
group by P.MODEPAIEMENT
order by RECETTE desc;
```

| MODEPAIEMENT | NBPAIEMENTS | RECETTE |
|---|---:|---:|
| CARTE | 3 | 93000 |
| ESPECES | 5 | 64000 |
| MOBILE_MONEY | 4 | 44500 |

### D3. Combien de commandes de chaque type, et quel montant moyen ?

**Notion utilisée :** fonctions agrégatives, commandes annulées exclues.

```sql
select C.TYPECOMMANDE, count(*) as NBCOMMANDES,
       round(avg(M.MONTANTTOTAL)) as MONTANTMOYEN
from   COMMANDE C
       join V_MONTANT_COMMANDE M on M.NUMCOMMANDE = C.NUMCOMMANDE
       join V_ETAT_COMMANDE E    on E.NUMCOMMANDE = C.NUMCOMMANDE
where  E.ETAT <> 'ANNULEE'
group by C.TYPECOMMANDE
order by NBCOMMANDES desc, C.TYPECOMMANDE;
```

| TYPECOMMANDE | NBCOMMANDES | MONTANTMOYEN |
|---|---:|---:|
| LIVRAISON | 5 | 10700 |
| SUR_PLACE | 5 | 13400 |
| A_EMPORTER | 3 | 8000 |
| A_L_AVANCE | 2 | 37500 |

### D4. Quels sont les cinq articles les plus vendus ?

**Notion utilisée :** groupement, tri, limitation du nombre de lignes.

```sql
select A.NOM, sum(D.QUANTITE) as QTEVENDUE,
       sum(D.QUANTITE * D.PRIXUNITAIRE) as MONTANT
from   ARTICLE A
       join DETAIL D   on D.NUMARTICLE = A.NUMARTICLE
       join PAIEMENT P on P.NUMCOMMANDE = D.NUMCOMMANDE
group by A.NUMARTICLE, A.NOM
order by QTEVENDUE desc, MONTANT desc, A.NOM
limit 5;
```

| NOM | QTEVENDUE | MONTANT |
|---|---:|---:|
| Poulet braisé | 19 | 91000 |
| Bananes plantains frites | 15 | 15000 |
| Jus de bissap | 14 | 14000 |
| Riz blanc | 11 | 11000 |
| Eau minérale 50 cl | 11 | 5500 |

### D5. Quels articles de la carte n'ont jamais été commandés ?

**Notion utilisée :** not exists.

```sql
select A.NUMARTICLE, A.NOM
from   ARTICLE A
where  A.AUMENU
and    not exists (select * from DETAIL D where D.NUMARTICLE = A.NUMARTICLE);
```

| NUMARTICLE | NOM |
|---:|---|
| 10 | Beignets sucrés |

### D6. Quels plats sont vendus plus cher que le prix moyen des plats ?

**Notion utilisée :** sous-requête avec fonction agrégative.

```sql
select NOM, PRIX
from   ARTICLE
where  CATEGORIE = 'PLAT' and AUMENU
and    PRIX > (select avg(PRIX)
               from   ARTICLE
               where  CATEGORIE = 'PLAT' and AUMENU)
order by PRIX desc;
```

| NOM | PRIX |
|---|---:|
| Poisson braisé | 5500 |
| Poulet braisé | 5000 |

### D7. Quels articles sont souvent commandés ensemble (au moins 3 fois) ?

**Notion utilisée :** jointure d'une table avec elle-même.

```sql
select A1.NOM as ARTICLE1, A2.NOM as ARTICLE2, count(*) as NBCOMMANDES
from   DETAIL D1
       join DETAIL D2  on  D2.NUMCOMMANDE = D1.NUMCOMMANDE
                       and D2.NUMARTICLE > D1.NUMARTICLE
       join ARTICLE A1 on A1.NUMARTICLE = D1.NUMARTICLE
       join ARTICLE A2 on A2.NUMARTICLE = D2.NUMARTICLE
group by A1.NUMARTICLE, A1.NOM, A2.NUMARTICLE, A2.NOM
having count(*) >= 3
order by NBCOMMANDES desc, ARTICLE1, ARTICLE2;
```

| ARTICLE1 | ARTICLE2 | NBCOMMANDES |
|---|---|---:|
| Poulet braisé | Bananes plantains frites | 5 |
| Poulet braisé | Jus de bissap | 4 |
| Riz blanc | Eau minérale 50 cl | 4 |
| Bananes plantains frites | Jus de bissap | 3 |
| Poisson braisé | Riz blanc | 3 |
| Poulet braisé | Eau minérale 50 cl | 3 |
| Poulet sauce arachide | Riz blanc | 3 |
| Riz blanc | Jus de bissap | 3 |

### D8. Quels ingrédients faut-il réapprovisionner ?

**Notion utilisée :** comparaison de deux colonnes.

```sql
select NOM, QTESTOCK, SEUILALERTE, UNITE
from   INGREDIENT
where  QTESTOCK <= SEUILALERTE
order by NOM;
```

| NOM | QTESTOCK | SEUILALERTE | UNITE |
|---|---:|---:|---|
| Avocat | 3.00 | 4.00 | piece |
| Bouteille d'eau 50 cl | 12.00 | 12.00 | piece |

### D9. Combien de portions de chaque article peut-on encore préparer ?

**Notion utilisée :** vue avec groupement.

```sql
select NOM, PORTIONS
from   V_PORTIONS_DISPONIBLES
where  AUMENU
order by PORTIONS, NOM;
```

| NOM | PORTIONS |
|---|---:|
| Salade d'avocat | 3 |
| Salade de fruits | 6 |
| Poisson braisé | 8 |
| Eau minérale 50 cl | 12 |
| Poulet sauce arachide | 12 |
| Poulet braisé | 14 |
| Brochettes de bœuf | 16 |
| Bananes plantains frites | 22 |
| Beignets sucrés | 28 |
| Jus de bissap | 42 |
| Samoussas au bœuf | 48 |
| Riz blanc | 54 |

### D10. Le stock suffit-il pour les commandes en attente de préparation ?

**Notion utilisée :** jointures et groupement sur plusieurs tables.

```sql
select I.NOM, sum(D.QUANTITE * K.QUANTITE) as BESOIN, I.QTESTOCK,
       case when I.QTESTOCK >= sum(D.QUANTITE * K.QUANTITE)
            then 'suffisant' else 'insuffisant' end as VERDICT
from   V_ETAT_COMMANDE E
       join DETAIL D      on D.NUMCOMMANDE = E.NUMCOMMANDE
       join COMPOSITION K on K.NUMARTICLE = D.NUMARTICLE
       join INGREDIENT I  on I.NUMINGREDIENT = K.NUMINGREDIENT
where  E.ETAT = 'ENREGISTREE'
group by I.NUMINGREDIENT, I.NOM, I.QTESTOCK
order by I.NOM;
```

| NOM | BESOIN | QTESTOCK | VERDICT |
|---|---:|---:|---|
| Banane plantain | 1500.00 | 5500.00 | suffisant |
| Fleurs de bissap | 60.00 | 420.00 | suffisant |
| Huile | 420.00 | 4055.00 | suffisant |
| Oignon | 270.00 | 1910.00 | suffisant |
| Pâte d'arachide | 100.00 | 1200.00 | suffisant |
| Poulet | 2700.00 | 5900.00 | suffisant |
| Riz | 150.00 | 8200.00 | suffisant |
| Sucre | 180.00 | 1670.00 | suffisant |
| Tomate | 80.00 | 3050.00 | suffisant |

### D11. Combien de livraisons et de frais pour chaque livreur ?

**Notion utilisée :** jointure externe et groupement.

```sql
select V.NOM, count(L.NUMCOMMANDE) as NBLIVRAISONS,
       coalesce(sum(L.FRAIS), 0)   as TOTALFRAIS
from   LIVREUR V
       left join LIVRAISON L on L.NUMLIVREUR = V.NUMLIVREUR
group by V.NUMLIVREUR, V.NOM
order by NBLIVRAISONS desc, V.NOM;
```

| NOM | NBLIVRAISONS | TOTALFRAIS |
|---|---:|---:|
| Kevin ESSONO | 2 | 2000 |
| Rodrigue MBA | 2 | 3000 |
| Christian NGUEMA | 0 | 0 |

### D12. Combien de temps dure la préparation, en moyenne, par type ?

**Notion utilisée :** deux occurrences de SUIVI, calcul sur les dates.

```sql
select C.TYPECOMMANDE, count(*) as NBCOMMANDES,
       round(avg(timestampdiff(minute, S1.DATEETAT, S2.DATEETAT))) as MINUTES
from   COMMANDE C
       join SUIVI S1 on S1.NUMCOMMANDE = C.NUMCOMMANDE and S1.ETAT = 'EN_PREPARATION'
       join SUIVI S2 on S2.NUMCOMMANDE = C.NUMCOMMANDE and S2.ETAT = 'PRETE'
group by C.TYPECOMMANDE
order by MINUTES, C.TYPECOMMANDE;
```

| TYPECOMMANDE | NBCOMMANDES | MINUTES |
|---|---:|---:|
| A_EMPORTER | 3 | 18 |
| LIVRAISON | 4 | 25 |
| SUR_PLACE | 4 | 25 |
| A_L_AVANCE | 1 | 50 |

## 6. Vérification des règles de gestion

Une règle n'est réellement garantie que si la base refuse ce qui la viole. Le script [`sql/05_tests.sql`](../sql/05_tests.sql) tente des opérations interdites et vérifie que chacune est rejetée *pour la bonne raison*. Il vérifie aussi que les opérations permises donnent le résultat attendu.

**Résultat : 62 tests réussis sur 62. Ils couvrent les 28 règles contrôlées par la base.** Les règles RG29 et RG30 relèvent de l'application et sont vérifiées dans [le document 6](06-application.md). Le script se termine par `rollback` et laisse les données inchangées.

| N° | Règle | Test | Verdict |
|---:|---|---|---|
| 1 | RG01 | Deux clients avec le même téléphone | OK |
| 2 | RG02 | Un client possède plusieurs adresses | OK |
| 3 | RG02 | Adresse sans client | OK |
| 4 | RG03 | Un client sans commande est accepté | OK |
| 5 | RG04 | Article à prix nul | OK |
| 6 | RG04 | Deux articles de même nom | OK |
| 7 | RG05 | Commander un article retiré de la carte | OK |
| 8 | RG05 | Supprimer un article déjà commandé | OK |
| 9 | RG06 | Commander un article sans composition | OK |
| 10 | RG07 | Stock négatif | OK |
| 11 | RG09 | Type de commande inconnu | OK |
| 12 | RG10 | Livraison sans client | OK |
| 13 | RG10 | Commande à l'avance sans client | OK |
| 14 | RG10 | À emporter sans client accepté | OK |
| 15 | RG11 | Préparer une commande vide | OK |
| 16 | RG11 | Payer une commande vide | OK |
| 17 | RG11 | Même article deux fois dans une commande | OK |
| 18 | RG11 | Quantité nulle | OK |
| 19 | RG12 | Le prix du jour est recopié | OK |
| 20 | RG12 | Les anciennes commandes gardent l'ancien prix | OK |
| 21 | RG13 | Sur place sans numéro de table | OK |
| 22 | RG13 | À emporter avec un numéro de table | OK |
| 23 | RG14 | À l'avance sans date prévue | OK |
| 24 | RG14 | Date prévue dans le passé | OK |
| 25 | RG15 | Livraison pour une commande à emporter | OK |
| 26 | RG15 | Deux livraisons pour une commande | OK |
| 27 | RG15 | Préparer une livraison sans adresse saisie | OK |
| 28 | RG16 | Livrer à l'adresse d'un autre client | OK |
| 29 | RG16 | Modifier une adresse déjà utilisée | OK |
| 30 | RG16 | Changer le client d'une commande à livrer | OK |
| 31 | RG17 | Frais de livraison négatifs | OK |
| 32 | RG17 | Départ sans livreur | OK |
| 33 | RG17 | Changer de livreur après le départ | OK |
| 34 | RG24 | Terminer une commande non payée | OK |
| 35 | RG24 | Une commande payée et remise est terminée | OK |
| 36 | RG18 | Le total comprend les frais de livraison | OK |
| 37 | RG18 | Payer deux fois la même commande | OK |
| 38 | RG18 | Supprimer un paiement | OK |
| 39 | RG19 | Mode de paiement inconnu | OK |
| 40 | RG19 | Paiement antérieur à la commande | OK |
| 41 | RG20 | Ajouter un article à une commande payée | OK |
| 42 | RG20 | Retirer un article d'une commande payée | OK |
| 43 | RG20 | Modifier une commande en préparation | OK |
| 44 | RG20 | Changer les frais après paiement | OK |
| 45 | RG21 | Sauter une étape | OK |
| 46 | RG21 | Passer deux fois par le même état | OK |
| 47 | RG21 | Modifier l'historique | OK |
| 48 | RG22 | Départ en livraison d'une commande à emporter | OK |
| 49 | RG23 | Annuler une commande payée | OK |
| 50 | RG23 | Annuler une commande en préparation | OK |
| 51 | RG23 | Payer une commande annulée | OK |
| 52 | RG08 | L'enregistrement ne touche pas au stock | OK |
| 53 | RG08 | La préparation retire 3 x 150 g de riz | OK |
| 54 | RG08 | Préparation refusée si le stock est insuffisant | OK |
| 55 | RG25 | Deux comptes avec le même identifiant | OK |
| 56 | RG26 | Mot de passe enregistré en clair | OK |
| 57 | RG26 | Même mot de passe, mais empreintes différentes | OK |
| 58 | RG27 | Rôle inconnu | OK |
| 59 | RG28 | Compte de livreur sans livreur | OK |
| 60 | RG28 | Compte de serveur relié à un livreur | OK |
| 61 | RG28 | Deux comptes pour le même livreur | OK |
| 62 | RG28 | Supprimer un livreur qui a un compte | OK |

## 7. Limites de la solution

- Une commande payée ne peut plus être annulée. Si un ingrédient manque ensuite, il faut réapprovisionner avant de la préparer. La requête D9 permet de vérifier les portions disponibles avant d'accepter le paiement.
- Les anciennes compositions d'un article ne sont pas conservées : seule la recette actuelle est connue.
- Les entrées de stock modifient directement la quantité, sans historique des approvisionnements.
