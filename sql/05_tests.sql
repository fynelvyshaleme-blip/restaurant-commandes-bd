-- =====================================================================
-- 05_tests.sql : vérification des règles de gestion
-- À exécuter après 01, 02 et 03. Les tests sont faits dans une
-- transaction annulée à la fin : les données restent inchangées.
-- Chaque test affiche OK ou ECHEC.
-- =====================================================================
set names utf8mb4;
set sql_mode = 'STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION';
use RESTAURANT;

drop procedure if exists DOIT_REFUSER;
drop procedure if exists DOIT_ETRE_VRAI;

drop temporary table if exists RESULTAT;
create temporary table RESULTAT (
    NUMTEST integer not null auto_increment primary key,
    REGLE   varchar(5),
    TEST    varchar(100),
    VERDICT varchar(500)
);

delimiter $$

-- La commande SQL doit être refusée, avec un message contenant P_ATTENDU
create procedure DOIT_REFUSER(in P_REGLE varchar(5), in P_TEST varchar(100),
                              in P_SQL varchar(1000), in P_ATTENDU varchar(50))
begin
    declare V_MESSAGE varchar(500) default 'opération acceptée';
    declare continue handler for sqlexception
        get diagnostics condition 1 V_MESSAGE = message_text;

    set @REQUETE = P_SQL;
    prepare REQ from @REQUETE;
    execute REQ;
    deallocate prepare REQ;

    insert into RESULTAT (REGLE, TEST, VERDICT)
    values (P_REGLE, P_TEST,
            if(locate(lower(P_ATTENDU), lower(V_MESSAGE)) > 0,
               'OK', concat('ECHEC : ', V_MESSAGE)));
end$$

-- La condition doit être vraie
create procedure DOIT_ETRE_VRAI(in P_REGLE varchar(5), in P_TEST varchar(100),
                                in P_CONDITION boolean)
begin
    insert into RESULTAT (REGLE, TEST, VERDICT)
    values (P_REGLE, P_TEST, if(P_CONDITION, 'OK', 'ECHEC'));
end$$

delimiter ;

start transaction;

-- Clients et adresses
call DOIT_REFUSER('RG01', 'Deux clients avec le même téléphone',
    "insert into CLIENT (NOM, PRENOM, TELEPHONE) values ('X', 'Y', '+24100000001')",
    'un_client_tel');
call DOIT_ETRE_VRAI('RG02', 'Un client possède plusieurs adresses',
    (select count(*) from ADRESSE where NUMCLIENT = 1) = 2);
call DOIT_REFUSER('RG02', 'Adresse sans client',
    "insert into ADRESSE (LIBELLE, RUE, QUARTIER, VILLE) values ('A', 'B', 'C', 'D')",
    'numclient');
call DOIT_ETRE_VRAI('RG03', 'Un client sans commande est accepté',
    (select count(*) from CLIENT where NUMCLIENT = 8) = 1
    and (select count(*) from COMMANDE where NUMCLIENT = 8) = 0);

-- Carte et stock
call DOIT_REFUSER('RG04', 'Article à prix nul',
    "insert into ARTICLE (NOM, CATEGORIE, PRIX) values ('Gratuit', 'PLAT', 0)",
    'ck_article_prix');
call DOIT_REFUSER('RG04', 'Deux articles de même nom',
    "insert into ARTICLE (NOM, CATEGORIE, PRIX) values ('Riz blanc', 'PLAT', 900)",
    'un_article_nom');
call DOIT_REFUSER('RG05', 'Commander un article retiré de la carte',
    'insert into DETAIL (NUMCOMMANDE, NUMARTICLE, QUANTITE) values (15, 13, 1)', 'RG05');
call DOIT_REFUSER('RG05', 'Supprimer un article déjà commandé',
    'delete from ARTICLE where NUMARTICLE = 13', 'fk_detail_article');
insert into ARTICLE (NUMARTICLE, NOM, CATEGORIE, PRIX)
    values (900, 'Article sans composition', 'PLAT', 1000);
call DOIT_REFUSER('RG06', 'Commander un article sans composition',
    'insert into DETAIL (NUMCOMMANDE, NUMARTICLE, QUANTITE) values (15, 900, 1)', 'RG06');
call DOIT_REFUSER('RG07', 'Stock négatif',
    'update INGREDIENT set QTESTOCK = -1 where NUMINGREDIENT = 1', 'ck_ingredient_stock');

-- Commandes
call DOIT_REFUSER('RG09', 'Type de commande inconnu',
    "insert into COMMANDE (TYPECOMMANDE, NUMCLIENT) values ('DRIVE', 1)",
    'ck_commande_type');
call DOIT_REFUSER('RG10', 'Livraison sans client',
    "insert into COMMANDE (TYPECOMMANDE) values ('LIVRAISON')", 'ck_commande_client');
call DOIT_REFUSER('RG10', 'Commande à l''avance sans client',
    "insert into COMMANDE (TYPECOMMANDE, DATEPREVUE) values ('A_L_AVANCE', now() + interval 1 day)", 'ck_commande_client');

insert into COMMANDE (TYPECOMMANDE) values ('A_EMPORTER');
set @N = last_insert_id();
call DOIT_ETRE_VRAI('RG10', 'À emporter sans client accepté', @N is not null);
call DOIT_REFUSER('RG11', 'Préparer une commande vide',
    concat("insert into SUIVI (NUMCOMMANDE, ETAT) values (", @N, ", 'EN_PREPARATION')"), 'RG11');
call DOIT_REFUSER('RG11', 'Payer une commande vide',
    concat("insert into PAIEMENT (NUMCOMMANDE, MODEPAIEMENT) values (", @N, ", 'ESPECES')"), 'RG11');
insert into DETAIL (NUMCOMMANDE, NUMARTICLE, QUANTITE) values (@N, 3, 2);
call DOIT_REFUSER('RG11', 'Même article deux fois dans une commande',
    concat("insert into DETAIL (NUMCOMMANDE, NUMARTICLE, QUANTITE) values (", @N, ", 3, 1)"), 'primary');
call DOIT_REFUSER('RG11', 'Quantité nulle',
    concat("insert into DETAIL (NUMCOMMANDE, NUMARTICLE, QUANTITE) values (", @N, ", 7, 0)"),
    'ck_detail_quantite');
call DOIT_ETRE_VRAI('RG12', 'Le prix du jour est recopié',
    (select PRIXUNITAIRE from DETAIL where NUMCOMMANDE = @N and NUMARTICLE = 3) = 5000);
call DOIT_ETRE_VRAI('RG12', 'Les anciennes commandes gardent l''ancien prix',
    (select PRIXUNITAIRE from DETAIL where NUMCOMMANDE = 1 and NUMARTICLE = 3) = 4500);
call DOIT_REFUSER('RG13', 'Sur place sans numéro de table',
    "insert into COMMANDE (TYPECOMMANDE) values ('SUR_PLACE')", 'ck_commande_table');
call DOIT_REFUSER('RG13', 'À emporter avec un numéro de table',
    "insert into COMMANDE (TYPECOMMANDE, NUMTABLE) values ('A_EMPORTER', 2)",
    'ck_commande_table');
call DOIT_REFUSER('RG14', 'À l''avance sans date prévue',
    "insert into COMMANDE (TYPECOMMANDE, NUMCLIENT) values ('A_L_AVANCE', 1)",
    'ck_commande_prevue');
call DOIT_REFUSER('RG14', 'Date prévue dans le passé',
    "insert into COMMANDE (TYPECOMMANDE, NUMCLIENT, DATEPREVUE) values ('A_L_AVANCE', 1, now() - interval 1 day)", 'ck_commande_dates');

-- Livraisons
call DOIT_REFUSER('RG15', 'Livraison pour une commande à emporter',
    concat("insert into LIVRAISON (NUMCOMMANDE, NUMADRESSE) values (", @N, ", 1)"), 'RG15');
call DOIT_REFUSER('RG15', 'Deux livraisons pour une commande',
    'insert into LIVRAISON (NUMCOMMANDE, NUMADRESSE) values (15, 3)', 'primary');
insert into COMMANDE (TYPECOMMANDE, NUMCLIENT) values ('LIVRAISON', 1);
set @N = last_insert_id();
insert into DETAIL (NUMCOMMANDE, NUMARTICLE, QUANTITE) values (@N, 7, 1);
call DOIT_REFUSER('RG15', 'Préparer une livraison sans adresse saisie',
    concat("insert into SUIVI (NUMCOMMANDE, ETAT) values (", @N, ", 'EN_PREPARATION')"), 'RG15');
call DOIT_REFUSER('RG16', 'Livrer à l''adresse d''un autre client',
    concat("insert into LIVRAISON (NUMCOMMANDE, NUMADRESSE) values (", @N, ", 3)"), 'RG16');
call DOIT_REFUSER('RG16', 'Modifier une adresse déjà utilisée',
    "update ADRESSE set RUE = 'Autre rue' where NUMADRESSE = 1", 'RG16');
call DOIT_REFUSER('RG16', 'Changer le client d''une commande à livrer',
    'update COMMANDE set NUMCLIENT = 1 where NUMCOMMANDE = 15', 'RG16');
call DOIT_REFUSER('RG17', 'Frais de livraison négatifs',
    concat("insert into LIVRAISON (NUMCOMMANDE, NUMADRESSE, FRAIS) values (", @N, ", 1, -500)"), 'ck_livraison_frais');
insert into LIVRAISON (NUMCOMMANDE, NUMADRESSE, FRAIS) values (@N, 1, 1000);
insert into SUIVI (NUMCOMMANDE, ETAT) values (@N, 'EN_PREPARATION');
insert into SUIVI (NUMCOMMANDE, ETAT) values (@N, 'PRETE');
call DOIT_REFUSER('RG17', 'Départ sans livreur',
    concat("insert into SUIVI (NUMCOMMANDE, ETAT) values (", @N, ", 'EN_LIVRAISON')"), 'RG17');
update LIVRAISON set NUMLIVREUR = 1 where NUMCOMMANDE = @N;
insert into SUIVI (NUMCOMMANDE, ETAT) values (@N, 'EN_LIVRAISON');
call DOIT_REFUSER('RG17', 'Changer de livreur après le départ',
    concat("update LIVRAISON set NUMLIVREUR = 2 where NUMCOMMANDE = ", @N), 'RG17');

-- Paiements
call DOIT_REFUSER('RG24', 'Terminer une commande non payée',
    concat("insert into SUIVI (NUMCOMMANDE, ETAT) values (", @N, ", 'TERMINEE')"), 'RG24');
insert into PAIEMENT (NUMCOMMANDE, MODEPAIEMENT) values (@N, 'ESPECES');
insert into SUIVI (NUMCOMMANDE, ETAT) values (@N, 'TERMINEE');
call DOIT_ETRE_VRAI('RG24', 'Une commande payée et remise est terminée',
    (select ETAT from V_ETAT_COMMANDE where NUMCOMMANDE = @N) = 'TERMINEE');
call DOIT_ETRE_VRAI('RG18', 'Le total comprend les frais de livraison',
    (select MONTANTTOTAL from V_MONTANT_COMMANDE where NUMCOMMANDE = @N) = 2000);
call DOIT_REFUSER('RG18', 'Payer deux fois la même commande',
    "insert into PAIEMENT (NUMCOMMANDE, MODEPAIEMENT) values (1, 'CARTE')",
    'un_paiement_commande');
call DOIT_REFUSER('RG18', 'Supprimer un paiement',
    'delete from PAIEMENT where NUMCOMMANDE = 1', 'RG18');
call DOIT_REFUSER('RG19', 'Mode de paiement inconnu',
    "insert into PAIEMENT (NUMCOMMANDE, MODEPAIEMENT) values (15, 'CHEQUE')",
    'ck_paiement_mode');
call DOIT_REFUSER('RG19', 'Paiement antérieur à la commande',
    "insert into PAIEMENT (NUMCOMMANDE, MODEPAIEMENT, DATEPAIEMENT) values (15, 'CARTE', '2026-12-01 10:00')", 'RG19');
call DOIT_REFUSER('RG20', 'Ajouter un article à une commande payée',
    'insert into DETAIL (NUMCOMMANDE, NUMARTICLE, QUANTITE) values (16, 7, 1)', 'RG20');
call DOIT_REFUSER('RG20', 'Retirer un article d''une commande payée',
    'delete from DETAIL where NUMCOMMANDE = 16 and NUMARTICLE = 3', 'RG20');
call DOIT_REFUSER('RG20', 'Modifier une commande en préparation',
    'update COMMANDE set NUMTABLE = 9 where NUMCOMMANDE = 14', 'RG20');
call DOIT_REFUSER('RG20', 'Changer les frais après paiement',
    'update LIVRAISON set FRAIS = 0 where NUMCOMMANDE = 12', 'RG20');

-- Suivi
call DOIT_REFUSER('RG21', 'Sauter une étape',
    "insert into SUIVI (NUMCOMMANDE, ETAT) values (15, 'PRETE')", 'RG21');
call DOIT_REFUSER('RG21', 'Passer deux fois par le même état',
    "insert into SUIVI (NUMCOMMANDE, ETAT) values (14, 'EN_PREPARATION')", 'RG21');
call DOIT_REFUSER('RG21', 'Modifier l''historique',
    'delete from SUIVI where NUMCOMMANDE = 1', 'RG21');
call DOIT_REFUSER('RG22', 'Départ en livraison d''une commande à emporter',
    "insert into SUIVI (NUMCOMMANDE, ETAT) values (13, 'EN_LIVRAISON')", 'RG22');
call DOIT_REFUSER('RG23', 'Annuler une commande payée',
    "insert into SUIVI (NUMCOMMANDE, ETAT) values (16, 'ANNULEE')", 'RG23');
call DOIT_REFUSER('RG23', 'Annuler une commande en préparation',
    "insert into SUIVI (NUMCOMMANDE, ETAT) values (14, 'ANNULEE')", 'RG23');
call DOIT_REFUSER('RG23', 'Payer une commande annulée',
    "insert into PAIEMENT (NUMCOMMANDE, MODEPAIEMENT) values (6, 'CARTE')", 'RG23');

-- Stock (RG08)
set @STOCK0 = (select QTESTOCK from INGREDIENT where NUMINGREDIENT = 4);
insert into COMMANDE (TYPECOMMANDE) values ('A_EMPORTER');
set @N = last_insert_id();
insert into DETAIL (NUMCOMMANDE, NUMARTICLE, QUANTITE) values (@N, 7, 3);
call DOIT_ETRE_VRAI('RG08', 'L''enregistrement ne touche pas au stock',
    (select QTESTOCK from INGREDIENT where NUMINGREDIENT = 4) = @STOCK0);
insert into SUIVI (NUMCOMMANDE, ETAT) values (@N, 'EN_PREPARATION');
call DOIT_ETRE_VRAI('RG08', 'La préparation retire 3 x 150 g de riz',
    (select QTESTOCK from INGREDIENT where NUMINGREDIENT = 4) = @STOCK0 - 450);
insert into COMMANDE (TYPECOMMANDE) values ('A_EMPORTER');
set @N = last_insert_id();
insert into DETAIL (NUMCOMMANDE, NUMARTICLE, QUANTITE) values (@N, 1, 50);
call DOIT_REFUSER('RG08', 'Préparation refusée si le stock est insuffisant',
    concat("insert into SUIVI (NUMCOMMANDE, ETAT) values (", @N, ", 'EN_PREPARATION')"), 'RG08');

-- Comptes du personnel
call DOIT_REFUSER('RG25', 'Deux comptes avec le même identifiant',
    'insert into COMPTE (IDENTIFIANT, MOTDEPASSE, NOM, ROLE) values ("gerant", repeat("x", 60), "X", "SERVEUR")',
    'un_compte_identifiant');
call DOIT_REFUSER('RG26', 'Mot de passe enregistré en clair',
    'insert into COMPTE (IDENTIFIANT, MOTDEPASSE, NOM, ROLE) values ("test", "Resto-2026", "X", "SERVEUR")',
    'ck_compte_motdepasse');
call DOIT_ETRE_VRAI('RG26', 'Même mot de passe, mais empreintes différentes',
    (select count(distinct MOTDEPASSE) = count(*) from COMPTE));
call DOIT_REFUSER('RG27', 'Rôle inconnu',
    'insert into COMPTE (IDENTIFIANT, MOTDEPASSE, NOM, ROLE) values ("test", repeat("x", 60), "X", "PATRON")',
    'ck_compte_role');
call DOIT_REFUSER('RG28', 'Compte de livreur sans livreur',
    'insert into COMPTE (IDENTIFIANT, MOTDEPASSE, NOM, ROLE) values ("test", repeat("x", 60), "X", "LIVREUR")',
    'ck_compte_livreur');
call DOIT_REFUSER('RG28', 'Compte de serveur relié à un livreur',
    'update COMPTE set ROLE = "SERVEUR" where IDENTIFIANT = "livreur1"',
    'ck_compte_livreur');
call DOIT_REFUSER('RG28', 'Deux comptes pour le même livreur',
    'insert into COMPTE (IDENTIFIANT, MOTDEPASSE, ROLE, NUMLIVREUR) values ("test", repeat("x", 60), "LIVREUR", 1)',
    'un_compte_livreur');
call DOIT_REFUSER('RG28', 'Supprimer un livreur qui a un compte',
    'delete from LIVREUR where NUMLIVREUR = 3', 'fk_compte_livreur');

select NUMTEST, REGLE, TEST, VERDICT from RESULTAT order by NUMTEST;

select count(*)                       as TESTS,
       sum(VERDICT = 'OK')            as REUSSIS,
       sum(VERDICT <> 'OK')           as ECHECS,
       count(distinct REGLE)          as REGLES_COUVERTES
from   RESULTAT;

rollback;

drop procedure DOIT_REFUSER;
drop procedure DOIT_ETRE_VRAI;
