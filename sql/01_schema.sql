-- =====================================================================
-- 01_schema.sql : création de la base, des tables, des clés et des index
-- Projet  : gestion des commandes d'un restaurant
-- SGBD    : MySQL 8.0.16 ou plus récent, ou MariaDB (XAMPP)
-- Attention : ce script supprime la base RESTAURANT si elle existe déjà.
-- =====================================================================
set names utf8mb4;
set sql_mode = 'STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION';

drop database if exists RESTAURANT;
create database RESTAURANT character set utf8mb4 collate utf8mb4_unicode_ci;
use RESTAURANT;

-- Conventions
--   * Montants en francs CFA : entiers, sans décimales.
--   * Les numéros (clés primaires) ne sont jamais modifiés : les clés
--     étrangères sont donc toutes en « on update no action ».
--   * Les colonnes qui contiennent un code (type, état, etc.) sont en
--     « collate utf8mb4_bin » pour distinguer majuscules et minuscules.

-- ---------------------------------------------------------------------
-- Clients et adresses
-- ---------------------------------------------------------------------
create table CLIENT (
    NUMCLIENT   integer not null auto_increment,
    NOM         varchar(40)  not null,
    PRENOM      varchar(40)  not null,
    TELEPHONE   varchar(16)  not null,
    EMAIL       varchar(80),
    constraint PK_CLIENT     primary key (NUMCLIENT),
    constraint UN_CLIENT_TEL unique (TELEPHONE),
    constraint CK_CLIENT_TEL check (TELEPHONE regexp '^[+]?[0-9]{8,15}$')
) engine = InnoDB;

create table ADRESSE (
    NUMADRESSE  integer not null auto_increment,
    LIBELLE     varchar(30)  not null,
    RUE         varchar(80)  not null,
    QUARTIER    varchar(40)  not null,
    VILLE       varchar(40)  not null,
    INDICATIONS varchar(150),
    NUMCLIENT   integer      not null,
    constraint PK_ADRESSE         primary key (NUMADRESSE),
    constraint UN_ADRESSE_LIBELLE unique (NUMCLIENT, LIBELLE),
    constraint FK_ADRESSE_CLIENT  foreign key (NUMCLIENT)
        references CLIENT (NUMCLIENT)
        on delete cascade on update no action
) engine = InnoDB;

-- ---------------------------------------------------------------------
-- Carte et stock
-- ---------------------------------------------------------------------
create table ARTICLE (
    NUMARTICLE  integer not null auto_increment,
    NOM         varchar(50)  not null,
    CATEGORIE   varchar(15) collate utf8mb4_bin not null,
    PRIX        integer      not null,
    AUMENU      boolean      not null default true,
    constraint PK_ARTICLE           primary key (NUMARTICLE),
    constraint UN_ARTICLE_NOM       unique (NOM),
    constraint CK_ARTICLE_CATEGORIE check (CATEGORIE in
        ('ENTREE', 'PLAT', 'ACCOMPAGNEMENT', 'DESSERT', 'BOISSON')),
    constraint CK_ARTICLE_PRIX      check (PRIX > 0)
) engine = InnoDB;

create table INGREDIENT (
    NUMINGREDIENT integer not null auto_increment,
    NOM           varchar(50) not null,
    UNITE         varchar(10) collate utf8mb4_bin not null,
    QTESTOCK      decimal(10,2) not null default 0,
    SEUILALERTE   decimal(10,2) not null default 0,
    constraint PK_INGREDIENT       primary key (NUMINGREDIENT),
    constraint UN_INGREDIENT_NOM   unique (NOM),
    constraint CK_INGREDIENT_UNITE check (UNITE in ('g', 'ml', 'piece')),
    -- RG07 : un stock n'est jamais négatif
    constraint CK_INGREDIENT_STOCK check (QTESTOCK >= 0),
    constraint CK_INGREDIENT_SEUIL check (SEUILALERTE >= 0)
) engine = InnoDB;

create table COMPOSITION (
    NUMARTICLE    integer not null,
    NUMINGREDIENT integer not null,
    QUANTITE      decimal(10,2) not null,
    constraint PK_COMPOSITION            primary key (NUMARTICLE, NUMINGREDIENT),
    constraint FK_COMPOSITION_ARTICLE    foreign key (NUMARTICLE)
        references ARTICLE (NUMARTICLE)
        on delete cascade on update no action,
    constraint FK_COMPOSITION_INGREDIENT foreign key (NUMINGREDIENT)
        references INGREDIENT (NUMINGREDIENT)
        on delete no action on update no action,
    constraint CK_COMPOSITION_QUANTITE   check (QUANTITE > 0)
) engine = InnoDB;

-- ---------------------------------------------------------------------
-- Commandes
-- ---------------------------------------------------------------------
create table COMMANDE (
    NUMCOMMANDE  integer not null auto_increment,
    DATECOMMANDE datetime    not null default current_timestamp,
    TYPECOMMANDE varchar(12) collate utf8mb4_bin not null,
    NUMTABLE     smallint,
    DATEPREVUE   datetime,
    NUMCLIENT    integer,
    constraint PK_COMMANDE        primary key (NUMCOMMANDE),
    constraint FK_COMMANDE_CLIENT foreign key (NUMCLIENT)
        references CLIENT (NUMCLIENT)
        on delete no action on update no action,
    -- RG09 : quatre types de commandes
    constraint CK_COMMANDE_TYPE   check (TYPECOMMANDE in
        ('SUR_PLACE', 'A_EMPORTER', 'A_L_AVANCE', 'LIVRAISON')),
    -- RG10 : client obligatoire à l'avance et en livraison
    constraint CK_COMMANDE_CLIENT check (NUMCLIENT is not null
        or TYPECOMMANDE in ('SUR_PLACE', 'A_EMPORTER')),
    -- RG13 : numéro de table pour les commandes sur place, et elles seules
    constraint CK_COMMANDE_TABLE  check (
        (TYPECOMMANDE = 'SUR_PLACE') = (NUMTABLE is not null)),
    constraint CK_COMMANDE_NUMTABLE check (NUMTABLE > 0),
    -- RG14 : date prévue pour les commandes à l'avance, et elles seules
    constraint CK_COMMANDE_PREVUE check (
        (TYPECOMMANDE = 'A_L_AVANCE') = (DATEPREVUE is not null)),
    constraint CK_COMMANDE_DATES  check (DATEPREVUE > DATECOMMANDE)
) engine = InnoDB;

create table DETAIL (
    NUMCOMMANDE  integer  not null,
    NUMARTICLE   integer  not null,
    QUANTITE     smallint not null,
    PRIXUNITAIRE integer  not null,
    constraint PK_DETAIL          primary key (NUMCOMMANDE, NUMARTICLE),
    constraint FK_DETAIL_COMMANDE foreign key (NUMCOMMANDE)
        references COMMANDE (NUMCOMMANDE)
        on delete cascade on update no action,
    constraint FK_DETAIL_ARTICLE  foreign key (NUMARTICLE)
        references ARTICLE (NUMARTICLE)
        on delete no action on update no action,
    constraint CK_DETAIL_QUANTITE check (QUANTITE > 0),
    constraint CK_DETAIL_PRIX     check (PRIXUNITAIRE > 0)
) engine = InnoDB;

create table SUIVI (
    NUMCOMMANDE integer     not null,
    ETAT        varchar(15) collate utf8mb4_bin not null,
    DATEETAT    datetime    not null default current_timestamp,
    -- RG21 : une commande passe au plus une fois par chaque état
    constraint PK_SUIVI          primary key (NUMCOMMANDE, ETAT),
    constraint FK_SUIVI_COMMANDE foreign key (NUMCOMMANDE)
        references COMMANDE (NUMCOMMANDE)
        on delete no action on update no action,
    constraint CK_SUIVI_ETAT     check (ETAT in
        ('EN_PREPARATION', 'PRETE', 'EN_LIVRAISON', 'TERMINEE', 'ANNULEE'))
) engine = InnoDB;

create table PAIEMENT (
    NUMPAIEMENT  integer not null auto_increment,
    DATEPAIEMENT datetime    not null default current_timestamp,
    MODEPAIEMENT varchar(12) collate utf8mb4_bin not null,
    NUMCOMMANDE  integer     not null,
    constraint PK_PAIEMENT          primary key (NUMPAIEMENT),
    -- RG18 : un seul paiement par commande
    constraint UN_PAIEMENT_COMMANDE unique (NUMCOMMANDE),
    constraint FK_PAIEMENT_COMMANDE foreign key (NUMCOMMANDE)
        references COMMANDE (NUMCOMMANDE)
        on delete no action on update no action,
    constraint CK_PAIEMENT_MODE     check (MODEPAIEMENT in
        ('ESPECES', 'CARTE', 'MOBILE_MONEY'))
) engine = InnoDB;

-- ---------------------------------------------------------------------
-- Livraisons
-- ---------------------------------------------------------------------
create table LIVREUR (
    NUMLIVREUR integer not null auto_increment,
    NOM        varchar(60) not null,
    TELEPHONE  varchar(16)  not null,
    constraint PK_LIVREUR     primary key (NUMLIVREUR),
    constraint UN_LIVREUR_TEL unique (TELEPHONE),
    constraint CK_LIVREUR_TEL check (TELEPHONE regexp '^[+]?[0-9]{8,15}$')
) engine = InnoDB;

create table LIVRAISON (
    -- RG15 : l'identifiant de la livraison est celui de sa commande
    NUMCOMMANDE integer not null,
    FRAIS       integer not null default 0,
    NUMADRESSE  integer not null,
    NUMLIVREUR  integer,
    constraint PK_LIVRAISON          primary key (NUMCOMMANDE),
    constraint FK_LIVRAISON_COMMANDE foreign key (NUMCOMMANDE)
        references COMMANDE (NUMCOMMANDE)
        on delete cascade on update no action,
    constraint FK_LIVRAISON_ADRESSE  foreign key (NUMADRESSE)
        references ADRESSE (NUMADRESSE)
        on delete no action on update no action,
    constraint CK_LIVRAISON_FRAIS    check (FRAIS >= 0),
    constraint FK_LIVRAISON_LIVREUR  foreign key (NUMLIVREUR)
        references LIVREUR (NUMLIVREUR)
        on delete no action on update no action
) engine = InnoDB;

-- ---------------------------------------------------------------------
-- Comptes du personnel
-- ---------------------------------------------------------------------
create table COMPTE (
    NUMCOMPTE   integer not null auto_increment,
    IDENTIFIANT varchar(30)  not null,
    MOTDEPASSE  varchar(255) not null,
    NOM         varchar(60),
    ROLE        varchar(10) collate utf8mb4_bin not null,
    ACTIF       boolean      not null default true,
    NUMLIVREUR  integer,
    constraint PK_COMPTE             primary key (NUMCOMPTE),
    -- RG25 : un identifiant différent pour chaque compte
    constraint UN_COMPTE_IDENTIFIANT unique (IDENTIFIANT),
    constraint CK_COMPTE_IDENTIFIANT check (IDENTIFIANT regexp '^[a-z0-9.]{3,30}$'),
    -- RG26 : une empreinte a au moins 60 caractères, un mot de passe
    -- écrit en clair est donc refusé
    constraint CK_COMPTE_MOTDEPASSE  check (char_length(MOTDEPASSE) >= 60),
    -- RG27 : cinq rôles
    constraint CK_COMPTE_ROLE        check (ROLE in
        ('GERANT', 'SERVEUR', 'CAISSIER', 'CUISINIER', 'LIVREUR')),
    -- RG28 : un compte de livreur est relié à un livreur, et lui seul.
    -- Le nom du livreur est déjà dans LIVREUR : il n'est pas répété ici.
    constraint UN_COMPTE_LIVREUR     unique (NUMLIVREUR),
    constraint FK_COMPTE_LIVREUR     foreign key (NUMLIVREUR)
        references LIVREUR (NUMLIVREUR)
        on delete no action on update no action,
    constraint CK_COMPTE_LIVREUR     check (
        (ROLE = 'LIVREUR') = (NUMLIVREUR is not null)),
    constraint CK_COMPTE_NOM         check (
        (NOM is null) = (NUMLIVREUR is not null))
) engine = InnoDB;

-- ---------------------------------------------------------------------
-- Index
-- InnoDB crée un index pour chaque clé primaire ou unique. Il en faut
-- aussi un pour chaque clé étrangère qui n'est pas au début d'un de ces
-- index : on les crée ici avec un nom clair. Le dernier sert aux
-- recherches par date.
-- ---------------------------------------------------------------------
create index XCOMPOSITION_INGREDIENT on COMPOSITION (NUMINGREDIENT);
create index XCOMMANDE_CLIENT        on COMMANDE (NUMCLIENT);
create index XCOMMANDE_DATE          on COMMANDE (DATECOMMANDE);
create index XDETAIL_ARTICLE         on DETAIL (NUMARTICLE);
create index XLIVRAISON_ADRESSE      on LIVRAISON (NUMADRESSE);
create index XLIVRAISON_LIVREUR      on LIVRAISON (NUMLIVREUR);
