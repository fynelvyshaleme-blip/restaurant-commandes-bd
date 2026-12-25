-- =====================================================================
-- 02_regles.sql : vues, procédures et déclencheurs
-- Les règles qui portent sur une seule ligne sont déjà contrôlées par
-- les contraintes de 01_schema.sql. Ce script traite celles qui
-- demandent de consulter plusieurs lignes ou plusieurs tables.
-- MySQL demande un déclencheur par événement (insert, update, delete) :
-- les vérifications communes sont donc placées dans des procédures.
-- =====================================================================
set names utf8mb4;
set sql_mode = 'STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION';
use RESTAURANT;

-- ---------------------------------------------------------------------
-- Vues : informations calculées, donc jamais enregistrées
-- ---------------------------------------------------------------------

-- État actuel : l'état le plus avancé du suivi, ou ENREGISTREE sans suivi.
-- field(X, a, b, c...) donne la position de X dans la liste.
create view V_ETAT_COMMANDE as
select C.NUMCOMMANDE,
       coalesce(S.ETAT, 'ENREGISTREE')      as ETAT,
       coalesce(S.DATEETAT, C.DATECOMMANDE) as DEPUIS
from   COMMANDE C
       left join SUIVI S
              on  S.NUMCOMMANDE = C.NUMCOMMANDE
              and not exists
                  (select *
                   from   SUIVI S2
                   where  S2.NUMCOMMANDE = S.NUMCOMMANDE
                   and    field(S2.ETAT, 'EN_PREPARATION', 'PRETE',
                                'EN_LIVRAISON', 'TERMINEE', 'ANNULEE')
                        > field(S.ETAT,  'EN_PREPARATION', 'PRETE',
                                'EN_LIVRAISON', 'TERMINEE', 'ANNULEE'));

-- Montant total : articles + frais de livraison
create view V_MONTANT_COMMANDE as
select C.NUMCOMMANDE,
       coalesce(sum(D.QUANTITE * D.PRIXUNITAIRE), 0) as MONTANTARTICLES,
       coalesce(L.FRAIS, 0)                          as FRAIS,
       coalesce(sum(D.QUANTITE * D.PRIXUNITAIRE), 0)
           + coalesce(L.FRAIS, 0)                    as MONTANTTOTAL
from   COMMANDE C
       left join DETAIL D    on D.NUMCOMMANDE = C.NUMCOMMANDE
       left join LIVRAISON L on L.NUMCOMMANDE = C.NUMCOMMANDE
group by C.NUMCOMMANDE, L.FRAIS;

-- Portions réalisables de chaque article avec le stock actuel
create view V_PORTIONS_DISPONIBLES as
select A.NUMARTICLE, A.NOM, A.AUMENU,
       min(floor(I.QTESTOCK / K.QUANTITE)) as PORTIONS
from   ARTICLE A
       join COMPOSITION K on K.NUMARTICLE = A.NUMARTICLE
       join INGREDIENT I  on I.NUMINGREDIENT = K.NUMINGREDIENT
group by A.NUMARTICLE, A.NOM, A.AUMENU;

-- Le délimiteur change pour que les « ; » internes ne coupent pas le code
delimiter $$

-- ---------------------------------------------------------------------
-- Procédures communes
-- ---------------------------------------------------------------------

-- Refuser l'opération en cours avec un message
create procedure REFUSER(in P_MESSAGE varchar(128))
begin
    signal sqlstate '45000' set message_text = P_MESSAGE;
end$$

-- RG20 : une commande est figée dès qu'elle est payée ou qu'elle possède
-- un suivi (préparation commencée ou annulation)
create procedure VERIFIER_NON_FIGEE(in P_NUM integer)
begin
    if exists (select * from PAIEMENT where NUMCOMMANDE = P_NUM)
       or exists (select * from SUIVI where NUMCOMMANDE = P_NUM) then
        call REFUSER(concat('RG20 : la commande ', P_NUM,
                            ' ne peut plus être modifiée'));
    end if;
end$$

-- Verrouiller une commande : si deux employés travaillent sur la même
-- commande, le second attend que le premier ait terminé
create procedure VERROUILLER_COMMANDE(in P_NUM integer)
begin
    declare V_NUM integer;
    select NUMCOMMANDE into V_NUM
    from   COMMANDE where NUMCOMMANDE = P_NUM for update;
end$$

-- RG11 et RG15 : une commande payée ou préparée doit être complète
create procedure VERIFIER_COMPLETE(in P_NUM integer)
begin
    if not exists (select * from DETAIL where NUMCOMMANDE = P_NUM) then
        call REFUSER(concat('RG11 : la commande ', P_NUM,
                            ' ne contient aucun article'));
    end if;
    if exists (select * from COMMANDE
               where NUMCOMMANDE = P_NUM and TYPECOMMANDE = 'LIVRAISON')
       and not exists (select * from LIVRAISON where NUMCOMMANDE = P_NUM) then
        call REFUSER(concat('RG15 : la livraison de la commande ', P_NUM,
                            ' n''est pas saisie'));
    end if;
end$$

-- RG05 et RG06 : un article commandé est à la carte et a une composition
create procedure VERIFIER_ARTICLE(in P_NUM integer)
begin
    if exists (select * from ARTICLE
               where NUMARTICLE = P_NUM and not AUMENU) then
        call REFUSER(concat('RG05 : l''article ', P_NUM,
                            ' n''est plus à la carte'));
    end if;
    if exists (select * from ARTICLE where NUMARTICLE = P_NUM)
       and not exists (select * from COMPOSITION where NUMARTICLE = P_NUM) then
        call REFUSER(concat('RG06 : l''article ', P_NUM,
                            ' n''a pas de composition'));
    end if;
end$$

-- RG15 et RG16 : la commande est à livrer, à une adresse de son client
create procedure VERIFIER_LIVRAISON(in P_COMMANDE integer, in P_ADRESSE integer)
begin
    if exists (select * from COMMANDE
               where NUMCOMMANDE = P_COMMANDE
               and   TYPECOMMANDE <> 'LIVRAISON') then
        call REFUSER(concat('RG15 : la commande ', P_COMMANDE,
                            ' n''est pas à livrer'));
    end if;
    if exists (select *
               from   COMMANDE C, ADRESSE A
               where  C.NUMCOMMANDE = P_COMMANDE
               and    A.NUMADRESSE  = P_ADRESSE
               and    A.NUMCLIENT  <> C.NUMCLIENT) then
        call REFUSER(concat('RG16 : l''adresse ', P_ADRESSE,
                            ' n''appartient pas au client de la commande'));
    end if;
end$$

-- ---------------------------------------------------------------------
-- COMMANDE : RG20, et cohérence avec une livraison déjà saisie (RG16)
-- « <=> » est l'égalité qui accepte aussi les valeurs null
-- ---------------------------------------------------------------------
create trigger T_COMMANDE_MODIF before update on COMMANDE
for each row
begin
    call VERIFIER_NON_FIGEE(old.NUMCOMMANDE);
    if not (new.TYPECOMMANDE = old.TYPECOMMANDE
            and new.NUMCLIENT <=> old.NUMCLIENT)
       and exists (select * from LIVRAISON
                   where NUMCOMMANDE = old.NUMCOMMANDE) then
        call REFUSER('RG16 : supprimer d''abord la livraison de la commande');
    end if;
end$$

-- ---------------------------------------------------------------------
-- DETAIL : RG05, RG06, RG12 et RG20
-- ---------------------------------------------------------------------
create trigger T_DETAIL_AJOUT before insert on DETAIL
for each row
begin
    call VERROUILLER_COMMANDE(new.NUMCOMMANDE);
    call VERIFIER_NON_FIGEE(new.NUMCOMMANDE);
    call VERIFIER_ARTICLE(new.NUMARTICLE);
    -- RG12 : prix du jour, sauf si un prix est fourni explicitement
    if new.PRIXUNITAIRE is null or new.PRIXUNITAIRE = 0 then
        set new.PRIXUNITAIRE = (select PRIX from ARTICLE
                                where NUMARTICLE = new.NUMARTICLE);
    end if;
end$$

create trigger T_DETAIL_MODIF before update on DETAIL
for each row
begin
    call VERROUILLER_COMMANDE(old.NUMCOMMANDE);
    call VERIFIER_NON_FIGEE(old.NUMCOMMANDE);
    if new.NUMCOMMANDE <> old.NUMCOMMANDE then
        call VERROUILLER_COMMANDE(new.NUMCOMMANDE);
        call VERIFIER_NON_FIGEE(new.NUMCOMMANDE);
    end if;
    if new.NUMARTICLE <> old.NUMARTICLE then
        call VERIFIER_ARTICLE(new.NUMARTICLE);
        set new.PRIXUNITAIRE = (select PRIX from ARTICLE
                                where NUMARTICLE = new.NUMARTICLE);
    end if;
end$$

create trigger T_DETAIL_SUPPR before delete on DETAIL
for each row
begin
    call VERROUILLER_COMMANDE(old.NUMCOMMANDE);
    call VERIFIER_NON_FIGEE(old.NUMCOMMANDE);
end$$

-- ---------------------------------------------------------------------
-- LIVRAISON : RG15, RG16, RG17 et RG20
-- ---------------------------------------------------------------------
create trigger T_LIVRAISON_AJOUT before insert on LIVRAISON
for each row
begin
    call VERROUILLER_COMMANDE(new.NUMCOMMANDE);
    call VERIFIER_NON_FIGEE(new.NUMCOMMANDE);
    call VERIFIER_LIVRAISON(new.NUMCOMMANDE, new.NUMADRESSE);
end$$

-- Une fois la commande figée, seul le livreur peut encore changer,
-- et seulement avant le départ
create trigger T_LIVRAISON_MODIF before update on LIVRAISON
for each row
begin
    call VERROUILLER_COMMANDE(old.NUMCOMMANDE);
    if new.NUMCOMMANDE <> old.NUMCOMMANDE then
        call REFUSER('RG15 : une livraison ne change pas de commande');
    end if;
    if new.NUMADRESSE <> old.NUMADRESSE or new.FRAIS <> old.FRAIS then
        call VERIFIER_NON_FIGEE(old.NUMCOMMANDE);
        call VERIFIER_LIVRAISON(new.NUMCOMMANDE, new.NUMADRESSE);
    end if;
    if not (new.NUMLIVREUR <=> old.NUMLIVREUR)
       and exists (select * from SUIVI
                   where NUMCOMMANDE = old.NUMCOMMANDE
                   and   ETAT in ('EN_LIVRAISON', 'ANNULEE')) then
        call REFUSER('RG17 : le livreur ne peut plus changer');
    end if;
end$$

create trigger T_LIVRAISON_SUPPR before delete on LIVRAISON
for each row
begin
    call VERROUILLER_COMMANDE(old.NUMCOMMANDE);
    call VERIFIER_NON_FIGEE(old.NUMCOMMANDE);
end$$

-- ---------------------------------------------------------------------
-- ADRESSE : une adresse déjà utilisée ne change plus (RG16)
-- ---------------------------------------------------------------------
create trigger T_ADRESSE_MODIF before update on ADRESSE
for each row
begin
    if exists (select * from LIVRAISON where NUMADRESSE = old.NUMADRESSE) then
        call REFUSER('RG16 : cette adresse a déjà servi ; en créer une nouvelle');
    end if;
end$$

-- ---------------------------------------------------------------------
-- PAIEMENT : RG11, RG15, RG18, RG19 et RG23
-- ---------------------------------------------------------------------
create trigger T_PAIEMENT_AJOUT before insert on PAIEMENT
for each row
begin
    call VERROUILLER_COMMANDE(new.NUMCOMMANDE);
    if exists (select * from COMMANDE where NUMCOMMANDE = new.NUMCOMMANDE) then
        call VERIFIER_COMPLETE(new.NUMCOMMANDE);
    end if;
    if exists (select * from SUIVI
               where NUMCOMMANDE = new.NUMCOMMANDE and ETAT = 'ANNULEE') then
        call REFUSER('RG23 : une commande annulée ne peut pas être payée');
    end if;
    if exists (select * from COMMANDE
               where NUMCOMMANDE = new.NUMCOMMANDE
               and   DATECOMMANDE > new.DATEPAIEMENT) then
        call REFUSER('RG19 : le paiement est antérieur à la commande');
    end if;
end$$

create trigger T_PAIEMENT_MODIF before update on PAIEMENT
for each row
begin
    call REFUSER('RG18 : un paiement enregistré est définitif');
end$$

create trigger T_PAIEMENT_SUPPR before delete on PAIEMENT
for each row
begin
    call REFUSER('RG18 : un paiement enregistré est définitif');
end$$

-- ---------------------------------------------------------------------
-- SUIVI : enchaînement des états et mise à jour du stock
-- RG08, RG11, RG15, RG17, RG21, RG22, RG23 et RG24
-- ---------------------------------------------------------------------

-- RG08 : contrôler puis diminuer le stock pour une commande
create procedure RETIRER_DU_STOCK(in P_NUM integer)
begin
    declare V_MANQUE varchar(1000);

    select group_concat(I.NOM order by I.NOM separator ', ') into V_MANQUE
    from   INGREDIENT I
           join (select K.NUMINGREDIENT, sum(D.QUANTITE * K.QUANTITE) as BESOIN
                 from   DETAIL D
                        join COMPOSITION K on K.NUMARTICLE = D.NUMARTICLE
                 where  D.NUMCOMMANDE = P_NUM
                 group by K.NUMINGREDIENT) B
           on B.NUMINGREDIENT = I.NUMINGREDIENT
    where  I.QTESTOCK < B.BESOIN;

    if V_MANQUE is not null then
        call REFUSER(left(concat('RG08 : stock insuffisant pour la commande ',
                                 P_NUM, ' (', V_MANQUE, ')'), 128));
    end if;

    update INGREDIENT I
           join (select K.NUMINGREDIENT, sum(D.QUANTITE * K.QUANTITE) as BESOIN
                 from   DETAIL D
                        join COMPOSITION K on K.NUMARTICLE = D.NUMARTICLE
                 where  D.NUMCOMMANDE = P_NUM
                 group by K.NUMINGREDIENT) B
           on B.NUMINGREDIENT = I.NUMINGREDIENT
    set    I.QTESTOCK = I.QTESTOCK - B.BESOIN;
end$$

create trigger T_SUIVI_AJOUT before insert on SUIVI
for each row
begin
    declare V_TYPE     varchar(12);
    declare V_ETAT     varchar(15);
    declare V_DEPUIS   datetime;
    declare V_ATTENDU  varchar(15);
    declare V_PAYEE    boolean;

    call VERROUILLER_COMMANDE(new.NUMCOMMANDE);
    -- Sans commande, V_TYPE reste null : la clé étrangère signalera l'erreur
    set V_TYPE   = (select TYPECOMMANDE from COMMANDE
                    where NUMCOMMANDE = new.NUMCOMMANDE);
    set V_ETAT   = (select ETAT from V_ETAT_COMMANDE
                    where NUMCOMMANDE = new.NUMCOMMANDE);
    set V_DEPUIS = (select DEPUIS from V_ETAT_COMMANDE
                    where NUMCOMMANDE = new.NUMCOMMANDE);
    set V_PAYEE  = exists (select * from PAIEMENT
                           where NUMCOMMANDE = new.NUMCOMMANDE
                           and   DATEPAIEMENT <= new.DATEETAT);

    -- RG22 : seule une commande en livraison peut partir en livraison
    if new.ETAT = 'EN_LIVRAISON' and V_TYPE <> 'LIVRAISON' then
        call REFUSER('RG22 : cette commande n''est pas à livrer');
    end if;

    -- RG23 : annulation possible seulement avant préparation et paiement
    if new.ETAT = 'ANNULEE'
       and (V_ETAT <> 'ENREGISTREE'
            or exists (select * from PAIEMENT
                       where NUMCOMMANDE = new.NUMCOMMANDE)) then
        call REFUSER('RG23 : cette commande ne peut plus être annulée');
    end if;

    -- RG21 : chaque état doit suivre celui qui est attendu
    set V_ATTENDU = case new.ETAT
        when 'EN_PREPARATION' then 'ENREGISTREE'
        when 'PRETE'          then 'EN_PREPARATION'
        when 'EN_LIVRAISON'   then 'PRETE'
        when 'TERMINEE'       then if(V_TYPE = 'LIVRAISON', 'EN_LIVRAISON', 'PRETE')
        else V_ETAT
    end;
    if V_ETAT <> V_ATTENDU then
        call REFUSER(concat('RG21 : passage de ', V_ETAT, ' à ', new.ETAT,
                            ' impossible'));
    end if;
    if new.DATEETAT < V_DEPUIS then
        call REFUSER('RG21 : la date précède celle de l''état actuel');
    end if;

    -- RG17 : un livreur doit être désigné avant le départ
    if new.ETAT = 'EN_LIVRAISON'
       and exists (select * from LIVRAISON
                   where NUMCOMMANDE = new.NUMCOMMANDE
                   and   NUMLIVREUR is null) then
        call REFUSER('RG17 : aucun livreur désigné pour cette commande');
    end if;

    -- RG24 : une commande n'est terminée qu'une fois payée
    if new.ETAT = 'TERMINEE' and not V_PAYEE then
        call REFUSER('RG24 : cette commande n''est pas payée');
    end if;

    -- RG08 : le stock diminue au début de la préparation
    if new.ETAT = 'EN_PREPARATION' and V_TYPE is not null then
        call VERIFIER_COMPLETE(new.NUMCOMMANDE);
        call RETIRER_DU_STOCK(new.NUMCOMMANDE);
    end if;
end$$

create trigger T_SUIVI_MODIF before update on SUIVI
for each row
begin
    call REFUSER('RG21 : l''historique ne peut pas être modifié');
end$$

create trigger T_SUIVI_SUPPR before delete on SUIVI
for each row
begin
    call REFUSER('RG21 : l''historique ne peut pas être modifié');
end$$

delimiter ;
