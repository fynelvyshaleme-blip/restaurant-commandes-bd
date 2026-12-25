-- =====================================================================
-- 03_donnees.sql : jeu d'essai
-- Toutes les personnes, adresses et numéros sont fictifs.
-- Les lignes passent par les déclencheurs : le stock, les prix et
-- l'enchaînement des états sont donc contrôlés dès le chargement.
-- =====================================================================
set names utf8mb4;
set sql_mode = 'STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION';
use RESTAURANT;

start transaction;

insert into CLIENT (NUMCLIENT, NOM, PRENOM, TELEPHONE, EMAIL) values
    (1, 'MBOUMBA',  'Alice',   '+24100000001', 'alice.mboumba@example.com'),
    (2, 'NDONG',    'Paul',    '+24100000002', null),
    (3, 'OBAME',    'Clarisse','+24100000003', 'clarisse.obame@example.com'),
    (4, 'KOUMBA',   'Jean',    '+24100000004', null),
    (5, 'MOUSSAVOU','Grâce',   '+24100000005', 'grace.moussavou@example.com'),
    (6, 'NZE',      'Patrick', '+24100000006', null),
    (7, 'BIYOGHE',  'Sandra',  '+24100000007', 'sandra.biyoghe@example.com'),
    (8, 'ONDO',     'Marc',    '+24100000008', null);      -- aucune commande

insert into ADRESSE (NUMADRESSE, NUMCLIENT, LIBELLE, RUE, QUARTIER, VILLE, INDICATIONS) values
    (1, 1, 'Maison', '12 rue des Manguiers',     'Louis',        'Libreville', 'Portail bleu'),
    (2, 1, 'Bureau', '4 avenue du Port',         'Glass',        'Libreville', 'Deuxième étage'),
    (3, 3, 'Maison', '27 rue de l''École',       'Nzeng-Ayong',  'Libreville', null),
    (4, 5, 'Maison', '8 rue des Palmiers',       'Batterie IV',  'Libreville', 'Derrière la pharmacie'),
    (5, 6, 'Maison', '31 rue du Marché',         'Akébé',        'Libreville', null),
    (6, 7, 'Bureau', '15 boulevard de la Gare',  'Centre',       'Owendo',     'Demander l''accueil');

insert into LIVREUR (NUMLIVREUR, NOM, TELEPHONE) values
    (1, 'Kevin ESSONO',   '+24100000101'),
    (2, 'Rodrigue MBA',   '+24100000102'),
    (3, 'Christian NGUEMA','+24100000103');                -- aucune livraison

insert into ARTICLE (NUMARTICLE, NOM, CATEGORIE, PRIX) values
    ( 1, 'Salade d''avocat',         'ENTREE',         2000),
    ( 2, 'Samoussas au bœuf',        'ENTREE',         1500),
    ( 3, 'Poulet braisé',            'PLAT',           4500),
    ( 4, 'Poisson braisé',           'PLAT',           5500),
    ( 5, 'Poulet sauce arachide',    'PLAT',           4000),
    ( 6, 'Brochettes de bœuf',       'PLAT',           3500),
    ( 7, 'Riz blanc',                'ACCOMPAGNEMENT', 1000),
    ( 8, 'Bananes plantains frites', 'ACCOMPAGNEMENT', 1000),
    ( 9, 'Salade de fruits',         'DESSERT',        2000),
    (10, 'Beignets sucrés',          'DESSERT',        1000),  -- jamais commandé
    (11, 'Jus de bissap',            'BOISSON',        1000),
    (12, 'Eau minérale 50 cl',       'BOISSON',         500),
    (13, 'Soupe de légumes',         'ENTREE',         1500);  -- retirée plus bas

-- Stock au soir du 13 décembre 2026
insert into INGREDIENT (NUMINGREDIENT, NOM, UNITE, QTESTOCK, SEUILALERTE) values
    ( 1, 'Poulet',            'g',     12000, 4000),
    ( 2, 'Poisson',           'piece',    12,    4),
    ( 3, 'Bœuf',              'g',      5000, 1500),
    ( 4, 'Riz',               'g',     10000, 3000),
    ( 5, 'Banane plantain',   'g',      8000, 2000),
    ( 6, 'Avocat',            'piece',     7,    4),
    ( 7, 'Tomate',            'g',      4000, 1000),
    ( 8, 'Oignon',            'g',      3000,  800),
    ( 9, 'Huile',             'ml',     5000, 1000),
    (10, 'Pâte d''arachide',  'g',      1500,  400),
    (11, 'Farine',            'g',      3000,  500),
    (12, 'Sucre',             'g',      2000,  500),
    (13, 'Fruits frais',      'g',      3000,  800),
    (14, 'Fleurs de bissap',  'g',       500,  100),
    (15, 'Bouteille d''eau 50 cl', 'piece', 24,   12);

-- Comptes de test, fictifs. Leur mot de passe commun est Resto-2026.
-- Seule son empreinte est enregistrée ; elle change d'un compte à l'autre.
insert into COMPTE (NUMCOMPTE, IDENTIFIANT, MOTDEPASSE, NOM, ROLE, NUMLIVREUR) values
    (1, 'gerant', '$2y$10$Lv8riqGXGk5SfUDqwDRt0u/wdSe3E/lMnEEat0tc2C.ARYjoehWUK',
        'Hélène MINTSA', 'GERANT', null),
    (2, 'serveur', '$2y$10$zNiFN2VaBZovxPQEr4VnZ.xF8BmlSo01yNsAFoEtxHFn5gMAJJQNi',
        'Yann BOUASSA', 'SERVEUR', null),
    (3, 'caissier', '$2y$10$PCrIhotTW5b.hLLRJNZ1pupKa6fvsoDXCf.HAkRN4.2c0zih69ioe',
        'Inès MOUELE', 'CAISSIER', null),
    (4, 'cuisinier', '$2y$10$jk7s4xYjlJCoJnCdZe.CY.B11wm3jpyvM3UvjKfh588Q7lW6Nyh/W',
        'Serge NDOUTOUME', 'CUISINIER', null),
    (5, 'livreur1', '$2y$10$smvWQyjPfiUgcjWbGruT.eBEZo1Nihki9.GTeBaQJlGvkSsvZ3mZe',
        null, 'LIVREUR', 1),
    (6, 'livreur2', '$2y$10$OfBhQkA8m3I.D409Notp9.cR9mD606zfsDqs02yZ4fhP.z2HvEKq2',
        null, 'LIVREUR', 2),
    (7, 'livreur3', '$2y$10$a3/dh8z9TxIhPdZmcKUzj.I7ZnACfgGI3Fhm0VKIamGjreWfpDV3q',
        null, 'LIVREUR', 3);

insert into COMPOSITION (NUMARTICLE, NUMINGREDIENT, QUANTITE) values
    ( 1,  6,   1), ( 1,  7,  80), ( 1,  8,  20),
    ( 2,  3,  80), ( 2,  8,  20), ( 2, 11,  60), ( 2,  9,  30),
    ( 3,  1, 400), ( 3,  8,  40), ( 3,  9,  20),
    ( 4,  2,   1), ( 4,  7,  60), ( 4,  8,  40), ( 4,  9,  20),
    ( 5,  1, 300), ( 5, 10, 100), ( 5,  7,  80), ( 5,  8,  30),
    ( 6,  3, 250), ( 6,  8,  50), ( 6,  9,  15),
    ( 7,  4, 150),
    ( 8,  5, 250), ( 8,  9,  50),
    ( 9, 13, 250), ( 9, 12,  15),
    (10, 11, 100), (10, 12,  30), (10,  9,  40),
    (11, 14,  10), (11, 12,  30),
    (12, 15,   1),
    (13,  7, 150), (13,  8,  50);

-- ---------------------------------------------------------------------
-- Commandes du 14 au 17 décembre (poulet braisé à 4 500 F)
-- PRIXUNITAIRE n'est pas fourni : le déclencheur recopie le prix du jour.
-- ---------------------------------------------------------------------
insert into COMMANDE (NUMCOMMANDE, DATECOMMANDE, TYPECOMMANDE, NUMTABLE, DATEPREVUE, NUMCLIENT) values
    ( 1, '2026-12-14 12:05', 'SUR_PLACE',  3,    null,               null),
    ( 2, '2026-12-14 12:30', 'LIVRAISON',  null, null,               1),
    ( 3, '2026-12-14 19:10', 'A_EMPORTER', null, null,               2),
    ( 4, '2026-12-15 09:00', 'A_L_AVANCE', null, '2026-12-16 12:30', 3),
    ( 5, '2026-12-15 13:00', 'SUR_PLACE',  5,    null,               4),
    ( 6, '2026-12-16 18:45', 'LIVRAISON',  null, null,               6),
    ( 7, '2026-12-17 12:20', 'LIVRAISON',  null, null,               5),
    ( 8, '2026-12-17 20:00', 'SUR_PLACE',  1,    null,               1);

insert into DETAIL (NUMCOMMANDE, NUMARTICLE, QUANTITE) values
    (1,  3, 2), (1,  8, 2), (1, 12, 2),
    (2,  5, 1), (2,  7, 1), (2, 11, 1),
    (3,  6, 2), (3,  8, 1),
    (4,  3, 4), (4,  7, 4), (4,  9, 4), (4, 11, 2), (4, 12, 2),
    (5, 13, 1), (5,  4, 1), (5,  7, 1),
    (6,  4, 2),
    (7,  3, 2), (7,  8, 2), (7, 11, 2),
    (8,  1, 2), (8,  4, 2), (8,  7, 2), (8, 12, 2);

insert into LIVRAISON (NUMCOMMANDE, NUMADRESSE, NUMLIVREUR, FRAIS) values
    (2, 2, 1, 1000),
    (6, 5, null, 1500),
    (7, 4, 2, 1000);

insert into PAIEMENT (NUMPAIEMENT, NUMCOMMANDE, DATEPAIEMENT, MODEPAIEMENT) values
    (1, 1, '2026-12-14 13:05', 'ESPECES'),
    (2, 2, '2026-12-14 12:32', 'MOBILE_MONEY'),
    (3, 3, '2026-12-14 19:30', 'ESPECES'),
    (4, 4, '2026-12-15 09:05', 'CARTE'),
    (5, 5, '2026-12-15 13:55', 'ESPECES'),
    (6, 7, '2026-12-17 13:15', 'ESPECES'),
    (7, 8, '2026-12-17 21:20', 'CARTE');

insert into SUIVI (NUMCOMMANDE, ETAT, DATEETAT) values
    (1, 'EN_PREPARATION', '2026-12-14 12:08'),
    (1, 'PRETE',          '2026-12-14 12:30'),
    (1, 'TERMINEE',       '2026-12-14 13:05'),
    (2, 'EN_PREPARATION', '2026-12-14 12:35'),
    (2, 'PRETE',          '2026-12-14 12:55'),
    (2, 'EN_LIVRAISON',   '2026-12-14 13:00'),
    (2, 'TERMINEE',       '2026-12-14 13:25'),
    (3, 'EN_PREPARATION', '2026-12-14 19:12'),
    (3, 'PRETE',          '2026-12-14 19:28'),
    (3, 'TERMINEE',       '2026-12-14 19:31'),
    (5, 'EN_PREPARATION', '2026-12-15 13:04'),
    (5, 'PRETE',          '2026-12-15 13:26'),
    (5, 'TERMINEE',       '2026-12-15 13:56'),
    (4, 'EN_PREPARATION', '2026-12-16 11:30'),
    (4, 'PRETE',          '2026-12-16 12:20'),
    (4, 'TERMINEE',       '2026-12-16 12:35'),
    (6, 'ANNULEE',        '2026-12-16 18:50'),
    (7, 'EN_PREPARATION', '2026-12-17 12:25'),
    (7, 'PRETE',          '2026-12-17 12:50'),
    (7, 'EN_LIVRAISON',   '2026-12-17 12:55'),
    (7, 'TERMINEE',       '2026-12-17 13:16'),
    (8, 'EN_PREPARATION', '2026-12-17 20:05'),
    (8, 'PRETE',          '2026-12-17 20:35'),
    (8, 'TERMINEE',       '2026-12-17 21:21');

-- ---------------------------------------------------------------------
-- Évolution de la carte le 18 décembre au matin
-- ---------------------------------------------------------------------
update ARTICLE set PRIX = 5000    where NUMARTICLE = 3;    -- poulet braisé
update ARTICLE set AUMENU = false where NUMARTICLE = 13;   -- soupe de légumes

-- ---------------------------------------------------------------------
-- Commandes du 18 au 20 décembre (poulet braisé à 5 000 F)
-- ---------------------------------------------------------------------
insert into COMMANDE (NUMCOMMANDE, DATECOMMANDE, TYPECOMMANDE, NUMTABLE, DATEPREVUE, NUMCLIENT) values
    ( 9, '2026-12-18 12:10', 'LIVRAISON',  null, null,               7),
    (10, '2026-12-18 19:40', 'SUR_PLACE',  2,    null,               null),
    (11, '2026-12-19 12:15', 'A_EMPORTER', null, null,               2),
    (12, '2026-12-19 19:00', 'LIVRAISON',  null, null,               1),
    (13, '2026-12-20 12:00', 'A_EMPORTER', null, null,               null),
    (14, '2026-12-20 12:10', 'SUR_PLACE',  4,    null,               5),
    (15, '2026-12-20 12:15', 'LIVRAISON',  null, null,               3),
    (16, '2026-12-20 12:20', 'A_L_AVANCE', null, '2026-12-24 19:00', 4);

insert into DETAIL (NUMCOMMANDE, NUMARTICLE, QUANTITE) values
    ( 9,  2, 2), ( 9,  3, 1), ( 9,  7, 1),
    (10,  1, 2), (10,  3, 2), (10,  8, 2), (10,  9, 2), (10, 12, 4),
    (11,  5, 2), (11,  7, 2), (11, 11, 1), (11, 12, 1),
    (12,  3, 2), (12,  8, 2), (12, 11, 2),
    (13,  6, 1), (13,  8, 1),
    (14,  4, 1), (14,  7, 1), (14, 12, 1),
    (15,  5, 1), (15,  7, 1),
    (16,  3, 6), (16,  8, 6), (16, 11, 6);

insert into LIVRAISON (NUMCOMMANDE, NUMADRESSE, NUMLIVREUR, FRAIS) values
    ( 9, 6, 2, 2000),
    (12, 1, 1, 1000),
    (15, 3, null, 1500);

insert into PAIEMENT (NUMPAIEMENT, NUMCOMMANDE, DATEPAIEMENT, MODEPAIEMENT) values
    ( 8,  9, '2026-12-18 12:12', 'MOBILE_MONEY'),
    ( 9, 10, '2026-12-18 20:50', 'ESPECES'),
    (10, 11, '2026-12-19 12:16', 'MOBILE_MONEY'),
    (11, 12, '2026-12-19 19:02', 'MOBILE_MONEY'),
    (12, 16, '2026-12-20 12:22', 'CARTE');

insert into SUIVI (NUMCOMMANDE, ETAT, DATEETAT) values
    ( 9, 'EN_PREPARATION', '2026-12-18 12:15'),
    ( 9, 'PRETE',          '2026-12-18 12:45'),
    ( 9, 'EN_LIVRAISON',   '2026-12-18 12:50'),
    ( 9, 'TERMINEE',       '2026-12-18 13:30'),
    (10, 'EN_PREPARATION', '2026-12-18 19:45'),
    (10, 'PRETE',          '2026-12-18 20:10'),
    (10, 'TERMINEE',       '2026-12-18 20:51'),
    (11, 'EN_PREPARATION', '2026-12-19 12:18'),
    (11, 'PRETE',          '2026-12-19 12:40'),
    (11, 'TERMINEE',       '2026-12-19 12:45'),
    (12, 'EN_PREPARATION', '2026-12-19 19:05'),
    (12, 'PRETE',          '2026-12-19 19:30'),
    (12, 'EN_LIVRAISON',   '2026-12-19 19:35'),
    (13, 'EN_PREPARATION', '2026-12-20 12:03'),
    (13, 'PRETE',          '2026-12-20 12:18'),
    (14, 'EN_PREPARATION', '2026-12-20 12:14');
-- Les commandes 15 et 16 n'ont pas de suivi : elles sont « enregistrées ».

-- Les compteurs auto_increment se placent d'eux-mêmes à la suite.

commit;
