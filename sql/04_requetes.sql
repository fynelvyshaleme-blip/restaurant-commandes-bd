-- =====================================================================
-- 04_requetes.sql : requêtes du restaurant
-- À exécuter après 01, 02 et 03, requête par requête de préférence.
-- Partie A : opérations courantes (transaction annulée à la fin)
-- Partie B : suivi du service
-- Partie C : clients et historique
-- Partie D : ventes et stock
-- =====================================================================
set names utf8mb4;
use RESTAURANT;

-- ---------------------------------------------------------------------
-- Partie A. Opérations courantes
-- ---------------------------------------------------------------------
start transaction;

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

-- A6. Contrôler le résultat
select E.NUMCOMMANDE, E.ETAT, M.MONTANTARTICLES, M.FRAIS, M.MONTANTTOTAL
from   V_ETAT_COMMANDE E
       join V_MONTANT_COMMANDE M on M.NUMCOMMANDE = E.NUMCOMMANDE
where  E.NUMCOMMANDE = @COMMANDE;

rollback;   -- remplacer par « commit » pour conserver les données

-- ---------------------------------------------------------------------
-- Partie B. Suivi du service
-- ---------------------------------------------------------------------

-- B1. Quelle est la carte actuelle, par catégorie ?
-- Notion : extraction simple, tri
select CATEGORIE, NOM, PRIX
from   ARTICLE
where  AUMENU
order by CATEGORIE, NOM;

-- B2. Quelles commandes sont encore en cours, et dans quel état ?
-- Notion : jointure avec une vue, not in
select C.NUMCOMMANDE, C.TYPECOMMANDE, E.ETAT, E.DEPUIS
from   COMMANDE C
       join V_ETAT_COMMANDE E on E.NUMCOMMANDE = C.NUMCOMMANDE
where  E.ETAT not in ('TERMINEE', 'ANNULEE')
order by C.DATECOMMANDE;

-- B3. Que doit préparer la cuisine pour la commande 14 ?
-- Notion : jointure
select A.NOM, D.QUANTITE
from   DETAIL D
       join ARTICLE A on A.NUMARTICLE = D.NUMARTICLE
where  D.NUMCOMMANDE = 14
order by A.NOM;

-- B4. Quelles commandes à l'avance sont prévues le 24 décembre ?
-- Notion : jointure, condition sur une date
select C.NUMCOMMANDE, C.DATEPREVUE, K.NOM, K.PRENOM, K.TELEPHONE
from   COMMANDE C
       join CLIENT K on K.NUMCLIENT = C.NUMCLIENT
where  C.TYPECOMMANDE = 'A_L_AVANCE'
and    C.DATEPREVUE >= '2026-12-24'
and    C.DATEPREVUE <  '2026-12-25'
order by C.DATEPREVUE;

-- B5. Quelles livraisons restent à faire, où et par qui ?
-- Notion : jointures et jointure externe (livreur facultatif)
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

-- B6. Quelles commandes non annulées ne sont pas encore payées ?
-- Notion : not exists, valeur dérivée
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

-- B7. Quel est le détail de la facture de la commande 10 ?
-- Notion : expression de calcul
select A.NOM, D.QUANTITE, D.PRIXUNITAIRE,
       D.QUANTITE * D.PRIXUNITAIRE as MONTANT
from   DETAIL D
       join ARTICLE A on A.NUMARTICLE = D.NUMARTICLE
where  D.NUMCOMMANDE = 10
order by A.NOM;

-- ---------------------------------------------------------------------
-- Partie C. Clients et historique
-- ---------------------------------------------------------------------

-- C1. Quel est l'historique des commandes d'Alice Mboumba ?
-- Notion : jointures avec des vues
select C.NUMCOMMANDE, C.DATECOMMANDE, C.TYPECOMMANDE, E.ETAT, M.MONTANTTOTAL
from   CLIENT K
       join COMMANDE C           on C.NUMCLIENT = K.NUMCLIENT
       join V_ETAT_COMMANDE E    on E.NUMCOMMANDE = C.NUMCOMMANDE
       join V_MONTANT_COMMANDE M on M.NUMCOMMANDE = C.NUMCOMMANDE
where  K.NOM = 'MBOUMBA' and K.PRENOM = 'Alice'
order by C.DATECOMMANDE;

-- C2. Quelles étapes la commande 7 a-t-elle suivies ?
-- Notion : union, tri
select 'ENREGISTREE' as ETAT, DATECOMMANDE as DATEETAT
from   COMMANDE
where  NUMCOMMANDE = 7
union all
select ETAT, DATEETAT
from   SUIVI
where  NUMCOMMANDE = 7
order by DATEETAT;

-- C3. Quels clients n'ont jamais commandé ?
-- Notion : sous-requête, not in (attention aux valeurs null)
select NUMCLIENT, NOM, PRENOM
from   CLIENT
where  NUMCLIENT not in (select NUMCLIENT
                         from   COMMANDE
                         where  NUMCLIENT is not null);

-- C4. Combien chaque client a-t-il dépensé (commandes payées) ?
-- Notion : jointures externes et groupement ; les clients sans achat restent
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

-- C5. Quels clients ont payé au moins deux commandes ?
-- Notion : groupement et sélection de groupes (having)
select K.NUMCLIENT, K.NOM, count(*) as NBPAYEES
from   CLIENT K
       join COMMANDE C on C.NUMCLIENT = K.NUMCLIENT
       join PAIEMENT P on P.NUMCOMMANDE = C.NUMCOMMANDE
group by K.NUMCLIENT, K.NOM
having count(*) >= 2
order by K.NUMCLIENT;

-- C6. Quels clients ont commandé toutes les boissons de la carte ?
-- Notion : quantificateur « pour tout » (double not exists) :
-- il n'existe pas de boisson que le client n'ait pas commandée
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

-- ---------------------------------------------------------------------
-- Partie D. Ventes et stock
-- ---------------------------------------------------------------------

-- D1. Quelle est la recette encaissée par jour ?
-- Notion : groupement par une fonction de date
select cast(P.DATEPAIEMENT as date) as JOUR,
       count(*)                     as NBPAIEMENTS,
       sum(M.MONTANTTOTAL)          as RECETTE
from   PAIEMENT P
       join V_MONTANT_COMMANDE M on M.NUMCOMMANDE = P.NUMCOMMANDE
group by cast(P.DATEPAIEMENT as date)
order by JOUR;

-- D2. Quelle est la recette par mode de paiement ?
-- Notion : groupement
select P.MODEPAIEMENT, count(*) as NBPAIEMENTS, sum(M.MONTANTTOTAL) as RECETTE
from   PAIEMENT P
       join V_MONTANT_COMMANDE M on M.NUMCOMMANDE = P.NUMCOMMANDE
group by P.MODEPAIEMENT
order by RECETTE desc;

-- D3. Combien de commandes de chaque type, et quel montant moyen ?
-- Notion : fonctions agrégatives, commandes annulées exclues
select C.TYPECOMMANDE, count(*) as NBCOMMANDES,
       round(avg(M.MONTANTTOTAL)) as MONTANTMOYEN
from   COMMANDE C
       join V_MONTANT_COMMANDE M on M.NUMCOMMANDE = C.NUMCOMMANDE
       join V_ETAT_COMMANDE E    on E.NUMCOMMANDE = C.NUMCOMMANDE
where  E.ETAT <> 'ANNULEE'
group by C.TYPECOMMANDE
order by NBCOMMANDES desc, C.TYPECOMMANDE;

-- D4. Quels sont les cinq articles les plus vendus ?
-- Notion : groupement, tri, limitation du nombre de lignes
select A.NOM, sum(D.QUANTITE) as QTEVENDUE,
       sum(D.QUANTITE * D.PRIXUNITAIRE) as MONTANT
from   ARTICLE A
       join DETAIL D   on D.NUMARTICLE = A.NUMARTICLE
       join PAIEMENT P on P.NUMCOMMANDE = D.NUMCOMMANDE
group by A.NUMARTICLE, A.NOM
order by QTEVENDUE desc, MONTANT desc, A.NOM
limit 5;

-- D5. Quels articles de la carte n'ont jamais été commandés ?
-- Notion : not exists
select A.NUMARTICLE, A.NOM
from   ARTICLE A
where  A.AUMENU
and    not exists (select * from DETAIL D where D.NUMARTICLE = A.NUMARTICLE);

-- D6. Quels plats sont vendus plus cher que le prix moyen des plats ?
-- Notion : sous-requête avec fonction agrégative
select NOM, PRIX
from   ARTICLE
where  CATEGORIE = 'PLAT' and AUMENU
and    PRIX > (select avg(PRIX)
               from   ARTICLE
               where  CATEGORIE = 'PLAT' and AUMENU)
order by PRIX desc;

-- D7. Quels articles sont souvent commandés ensemble (au moins 3 fois) ?
-- Notion : jointure d'une table avec elle-même
select A1.NOM as ARTICLE1, A2.NOM as ARTICLE2, count(*) as NBCOMMANDES
from   DETAIL D1
       join DETAIL D2  on  D2.NUMCOMMANDE = D1.NUMCOMMANDE
                       and D2.NUMARTICLE > D1.NUMARTICLE
       join ARTICLE A1 on A1.NUMARTICLE = D1.NUMARTICLE
       join ARTICLE A2 on A2.NUMARTICLE = D2.NUMARTICLE
group by A1.NUMARTICLE, A1.NOM, A2.NUMARTICLE, A2.NOM
having count(*) >= 3
order by NBCOMMANDES desc, ARTICLE1, ARTICLE2;

-- D8. Quels ingrédients faut-il réapprovisionner ?
-- Notion : comparaison de deux colonnes
select NOM, QTESTOCK, SEUILALERTE, UNITE
from   INGREDIENT
where  QTESTOCK <= SEUILALERTE
order by NOM;

-- D9. Combien de portions de chaque article peut-on encore préparer ?
-- Notion : vue avec groupement
select NOM, PORTIONS
from   V_PORTIONS_DISPONIBLES
where  AUMENU
order by PORTIONS, NOM;

-- D10. Le stock suffit-il pour les commandes en attente de préparation ?
-- Notion : jointures et groupement sur plusieurs tables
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

-- D11. Combien de livraisons et de frais pour chaque livreur ?
-- Notion : jointure externe et groupement
select V.NOM, count(L.NUMCOMMANDE) as NBLIVRAISONS,
       coalesce(sum(L.FRAIS), 0)   as TOTALFRAIS
from   LIVREUR V
       left join LIVRAISON L on L.NUMLIVREUR = V.NUMLIVREUR
group by V.NUMLIVREUR, V.NOM
order by NBLIVRAISONS desc, V.NOM;

-- D12. Combien de temps dure la préparation, en moyenne, par type ?
-- Notion : deux occurrences de SUIVI, calcul sur les dates
select C.TYPECOMMANDE, count(*) as NBCOMMANDES,
       round(avg(timestampdiff(minute, S1.DATEETAT, S2.DATEETAT))) as MINUTES
from   COMMANDE C
       join SUIVI S1 on S1.NUMCOMMANDE = C.NUMCOMMANDE and S1.ETAT = 'EN_PREPARATION'
       join SUIVI S2 on S2.NUMCOMMANDE = C.NUMCOMMANDE and S2.ETAT = 'PRETE'
group by C.TYPECOMMANDE
order by MINUTES, C.TYPECOMMANDE;
