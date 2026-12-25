<?php
// Lien entre les écrans et la base MySQL.
//   GET  api.php                 : renvoie toutes les données affichées
//   POST api.php?action=payer    : exécute une opération, puis renvoie les données
// Les règles de gestion ne sont pas réécrites ici : c'est la base qui
// accepte ou refuse, et son message est affiché à l'écran.

header('Content-Type: application/json; charset=utf-8');

function repondre($donnees, $code = 200)
{
    http_response_code($code);
    echo json_encode($donnees, JSON_UNESCAPED_UNICODE);
    exit;
}

// ---------------------------------------------------------------------
// Lecture
// ---------------------------------------------------------------------
function lignes($bd, $sql)
{
    return $bd->query($sql)->fetchAll();
}

// Convertit en nombres les colonnes indiquées (null reste null)
function nombres($lignes, $colonnes)
{
    foreach ($lignes as &$l) {
        foreach ($colonnes as $c) {
            if ($l[$c] !== null) {
                $l[$c] = $l[$c] + 0;
            }
        }
    }
    return $lignes;
}

function lire_tout($bd)
{
    $commandes = nombres(lignes($bd, "
        select C.NUMCOMMANDE as num, C.DATECOMMANDE as date, C.TYPECOMMANDE as type,
               C.NUMTABLE as numtable, C.DATEPREVUE as prevue, C.NUMCLIENT as client,
               E.ETAT as etat, M.MONTANTTOTAL as montant, M.FRAIS as frais,
               L.NUMADRESSE as adresse, L.NUMLIVREUR as livreur,
               P.MODEPAIEMENT as paiement
        from   COMMANDE C
               join V_ETAT_COMMANDE E    on E.NUMCOMMANDE = C.NUMCOMMANDE
               join V_MONTANT_COMMANDE M on M.NUMCOMMANDE = C.NUMCOMMANDE
               left join LIVRAISON L     on L.NUMCOMMANDE = C.NUMCOMMANDE
               left join PAIEMENT P      on P.NUMCOMMANDE = C.NUMCOMMANDE
        order by C.NUMCOMMANDE"),
        ['num', 'numtable', 'client', 'montant', 'frais', 'adresse', 'livreur']);

    $details = nombres(lignes($bd, "
        select NUMCOMMANDE as commande, NUMARTICLE as article,
               QUANTITE as qte, PRIXUNITAIRE as prix
        from   DETAIL order by NUMCOMMANDE, NUMARTICLE"),
        ['commande', 'article', 'qte', 'prix']);

    $suivis = nombres(lignes($bd, "
        select NUMCOMMANDE as commande, ETAT as etat, DATEETAT as date
        from   SUIVI
        order by NUMCOMMANDE, field(ETAT, 'EN_PREPARATION', 'PRETE',
                                    'EN_LIVRAISON', 'TERMINEE', 'ANNULEE')"),
        ['commande']);

    // On range les détails et le suivi dans leur commande
    $parNum = [];
    foreach ($commandes as $c) {
        $c['lignes'] = [];
        $c['suivi'] = [];
        $parNum[$c['num']] = $c;
    }
    foreach ($details as $d) {
        $parNum[$d['commande']]['lignes'][] = $d;
    }
    foreach ($suivis as $s) {
        $parNum[$s['commande']]['suivi'][] = $s;
    }

    return [
        'commandes' => array_values($parNum),
        'articles' => nombres(lignes($bd, "
            select A.NUMARTICLE as num, A.NOM as nom, A.CATEGORIE as categorie,
                   A.PRIX as prix, A.AUMENU as aumenu, coalesce(V.PORTIONS, 0) as portions
            from   ARTICLE A
                   left join V_PORTIONS_DISPONIBLES V on V.NUMARTICLE = A.NUMARTICLE
            order by A.NUMARTICLE"), ['num', 'prix', 'aumenu', 'portions']),
        'ingredients' => nombres(lignes($bd, "
            select NUMINGREDIENT as num, NOM as nom, UNITE as unite,
                   QTESTOCK as stock, SEUILALERTE as seuil
            from   INGREDIENT order by NOM"), ['num', 'stock', 'seuil']),
        'clients' => nombres(lignes($bd, "
            select NUMCLIENT as num, NOM as nom, PRENOM as prenom,
                   TELEPHONE as telephone, EMAIL as email
            from   CLIENT order by NOM, PRENOM"), ['num']),
        'adresses' => nombres(lignes($bd, "
            select NUMADRESSE as num, NUMCLIENT as client, LIBELLE as libelle, RUE as rue,
                   QUARTIER as quartier, VILLE as ville, INDICATIONS as indications
            from   ADRESSE order by NUMADRESSE"), ['num', 'client']),
        'livreurs' => nombres(lignes($bd, "
            select NUMLIVREUR as num, NOM as nom, TELEPHONE as telephone
            from   LIVREUR order by NOM"), ['num']),
        'ventes' => [
            'jours' => nombres(lignes($bd, "
                select cast(P.DATEPAIEMENT as date) as nom, sum(M.MONTANTTOTAL) as valeur
                from   PAIEMENT P
                       join V_MONTANT_COMMANDE M on M.NUMCOMMANDE = P.NUMCOMMANDE
                group by cast(P.DATEPAIEMENT as date) order by nom"), ['valeur']),
            'modes' => nombres(lignes($bd, "
                select P.MODEPAIEMENT as nom, sum(M.MONTANTTOTAL) as valeur
                from   PAIEMENT P
                       join V_MONTANT_COMMANDE M on M.NUMCOMMANDE = P.NUMCOMMANDE
                group by P.MODEPAIEMENT order by valeur desc"), ['valeur']),
            'articles' => nombres(lignes($bd, "
                select A.NOM as nom, sum(D.QUANTITE) as valeur
                from   ARTICLE A
                       join DETAIL D   on D.NUMARTICLE = A.NUMARTICLE
                       join PAIEMENT P on P.NUMCOMMANDE = D.NUMCOMMANDE
                group by A.NUMARTICLE, A.NOM order by valeur desc, nom limit 8"), ['valeur']),
        ],
    ];
}

// ---------------------------------------------------------------------
// Écriture : toutes les valeurs passent par des requêtes préparées
// ---------------------------------------------------------------------
function executer($bd, $sql, $valeurs)
{
    $requete = $bd->prepare($sql);
    $requete->execute($valeurs);
    return $requete->rowCount();
}

// Valeur envoyée par l'écran ; un champ vide devient null
function champ($d, $nom)
{
    if (!isset($d[$nom]) || is_array($d[$nom])) {
        return null;
    }
    $v = is_string($d[$nom]) ? trim($d[$nom]) : $d[$nom];
    return $v === '' ? null : $v;
}

function agir($bd, $action, $d)
{
    switch ($action) {
        case 'commander':
            $prevue = champ($d, 'prevue');
            executer($bd, 'insert into COMMANDE (TYPECOMMANDE, NUMTABLE, DATEPREVUE, NUMCLIENT)
                           values (?, ?, ?, ?)',
                [champ($d, 'type'), champ($d, 'numtable'),
                 $prevue === null ? null : str_replace('T', ' ', $prevue), champ($d, 'client')]);
            $num = (int) $bd->lastInsertId();
            $lignes = isset($d['lignes']) && is_array($d['lignes']) ? $d['lignes'] : [];
            if (!$lignes) {
                throw new RuntimeException('RG11 : ajoutez au moins un article à la commande');
            }
            foreach ($lignes as $l) {
                executer($bd, 'insert into DETAIL (NUMCOMMANDE, NUMARTICLE, QUANTITE) values (?, ?, ?)',
                    [$num, champ($l, 'article'), champ($l, 'qte')]);
            }
            if (champ($d, 'type') === 'LIVRAISON') {
                if (champ($d, 'adresse') === null) {
                    throw new RuntimeException('RG15 : choisissez une adresse de livraison');
                }
                executer($bd, 'insert into LIVRAISON (NUMCOMMANDE, NUMADRESSE, FRAIS) values (?, ?, ?)',
                    [$num, champ($d, 'adresse'), champ($d, 'frais') ?? 0]);
            }
            if (champ($d, 'paiement') !== null) {
                executer($bd, 'insert into PAIEMENT (NUMCOMMANDE, MODEPAIEMENT) values (?, ?)',
                    [$num, champ($d, 'paiement')]);
            }
            return $num;

        case 'payer':
            executer($bd, 'insert into PAIEMENT (NUMCOMMANDE, MODEPAIEMENT) values (?, ?)',
                [champ($d, 'num'), champ($d, 'mode')]);
            return null;

        case 'avancer':
            executer($bd, 'insert into SUIVI (NUMCOMMANDE, ETAT) values (?, ?)',
                [champ($d, 'num'), champ($d, 'etat')]);
            return null;

        case 'livreur':
            executer($bd, 'update LIVRAISON set NUMLIVREUR = ? where NUMCOMMANDE = ?',
                [champ($d, 'livreur'), champ($d, 'num')]);
            return null;

        case 'client':
            executer($bd, 'insert into CLIENT (NOM, PRENOM, TELEPHONE, EMAIL) values (?, ?, ?, ?)',
                [champ($d, 'nom'), champ($d, 'prenom'),
                 str_replace(' ', '', (string) champ($d, 'telephone')), champ($d, 'email')]);
            return (int) $bd->lastInsertId();

        case 'adresse':
            executer($bd, 'insert into ADRESSE (NUMCLIENT, LIBELLE, RUE, QUARTIER, VILLE, INDICATIONS)
                           values (?, ?, ?, ?, ?, ?)',
                [champ($d, 'client'), champ($d, 'libelle'), champ($d, 'rue'),
                 champ($d, 'quartier'), champ($d, 'ville'), champ($d, 'indications')]);
            return (int) $bd->lastInsertId();

        case 'reapprovisionner':
            $qte = champ($d, 'qte');
            if (!is_numeric($qte) || $qte <= 0) {
                throw new RuntimeException('Indiquez une quantité supérieure à zéro');
            }
            executer($bd, 'update INGREDIENT set QTESTOCK = QTESTOCK + ? where NUMINGREDIENT = ?',
                [$qte, champ($d, 'num')]);
            return null;

        case 'article':
            executer($bd, 'update ARTICLE set PRIX = ?, AUMENU = ? where NUMARTICLE = ?',
                [champ($d, 'prix'), champ($d, 'aumenu') ? 1 : 0, champ($d, 'num')]);
            return null;
    }
    throw new RuntimeException('Action inconnue');
}

// Message lisible pour une erreur renvoyée par MySQL
function message_erreur($e)
{
    $texte = $e->getMessage();
    // Message écrit dans un déclencheur : « RG08 : stock insuffisant... »
    if (preg_match('/RG\d\d : .*/u', $texte, $m)) {
        return $m[0];
    }
    $contraintes = [
        'UN_CLIENT_TEL'         => 'RG01 : ce numéro de téléphone est déjà utilisé par un client',
        'CK_CLIENT_TEL'         => 'RG01 : le téléphone doit contenir de 8 à 15 chiffres',
        'UN_ADRESSE_LIBELLE'    => 'Ce client a déjà une adresse de ce nom',
        'CK_ARTICLE_PRIX'       => 'RG04 : le prix doit être supérieur à zéro',
        'CK_COMMANDE_TYPE'      => 'RG09 : type de commande inconnu',
        'CK_COMMANDE_CLIENT'    => 'RG10 : choisissez un client pour ce type de commande',
        'CK_DETAIL_QUANTITE'    => 'RG11 : la quantité doit être supérieure à zéro',
        'CK_COMMANDE_TABLE'     => 'RG13 : indiquez le numéro de table',
        'CK_COMMANDE_NUMTABLE'  => 'RG13 : le numéro de table doit être supérieur à zéro',
        'CK_COMMANDE_PREVUE'    => 'RG14 : indiquez la date et l\'heure prévues',
        'CK_COMMANDE_DATES'     => 'RG14 : la date prévue doit être dans le futur',
        'CK_LIVRAISON_FRAIS'    => 'RG17 : les frais ne peuvent pas être négatifs',
        'UN_PAIEMENT_COMMANDE'  => 'RG18 : cette commande est déjà payée',
        'CK_PAIEMENT_MODE'      => 'RG19 : mode de paiement inconnu',
    ];
    foreach ($contraintes as $nom => $message) {
        if (stripos($texte, $nom) !== false) {
            return $message;
        }
    }
    if (stripos($texte, 'cannot be null') !== false) {
        return 'Une information obligatoire est vide';
    }
    return 'La base a refusé cette opération : vérifiez les valeurs saisies';
}

// ---------------------------------------------------------------------
// Programme principal
// ---------------------------------------------------------------------
$c = require __DIR__ . '/config.php';
try {
    $bd = new PDO(
        "mysql:host={$c['hote']};port={$c['port']};dbname={$c['base']};charset=utf8mb4",
        $c['utilisateur'], $c['mot_de_passe'],
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
         PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
         PDO::ATTR_EMULATE_PREPARES => false]
    );
    $bd->exec("set sql_mode = 'STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION'");
} catch (PDOException $e) {
    repondre(['erreur' => 'Connexion à MySQL impossible. Vérifiez que MySQL est démarré, '
        . 'que les scripts SQL ont été exécutés et que app/config.php est correct.'], 503);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    repondre(['donnees' => lire_tout($bd)]);
}

// Seules les requêtes envoyées par nos écrans (en JSON) sont acceptées
if ($_SERVER['REQUEST_METHOD'] !== 'POST'
    || strpos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) {
    repondre(['erreur' => 'Requête non acceptée'], 400);
}
$d = json_decode(file_get_contents('php://input'), true);
try {
    // Une opération est enregistrée en entier, ou pas du tout
    $bd->beginTransaction();
    $num = agir($bd, $_GET['action'] ?? '', is_array($d) ? $d : []);
    $bd->commit();
    repondre(['num' => $num, 'donnees' => lire_tout($bd)]);
} catch (PDOException $e) {
    if ($bd->inTransaction()) {
        $bd->rollBack();
    }
    repondre(['erreur' => message_erreur($e)], 422);
} catch (RuntimeException $e) {
    if ($bd->inTransaction()) {
        $bd->rollBack();
    }
    repondre(['erreur' => $e->getMessage()], 422);
}
