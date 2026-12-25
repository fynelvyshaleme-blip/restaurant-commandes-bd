<?php
// Lien entre les écrans et la base MySQL.
//   GET  api.php                 : renvoie les données utiles au rôle connecté
//   POST api.php?action=payer    : exécute une opération, puis renvoie les données
// Ce fichier vérifie qui est connecté et ce que son rôle permet (RG29, RG30).
// Les autres règles de gestion ne sont pas réécrites ici : c'est la base qui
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

function lire_tout($bd, $moi, $jour = null)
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

    return filtrer([
        'compte' => $moi,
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
            select L.NUMLIVREUR as num, L.NOM as nom, L.TELEPHONE as telephone,
                   coalesce(C.ACTIF, 1) as actif
            from   LIVREUR L
                   left join COMPTE C on C.NUMLIVREUR = L.NUMLIVREUR
            order by L.NOM"), ['num', 'actif']),
        // Les empreintes des mots de passe ne quittent jamais le serveur
        'comptes' => $moi['role'] !== 'GERANT' ? [] : nombres(lignes($bd, "
            select C.NUMCOMPTE as num, C.IDENTIFIANT as identifiant,
                   coalesce(C.NOM, L.NOM) as nom, C.ROLE as role, C.ACTIF as actif
            from   COMPTE C
                   left join LIVREUR L on L.NUMLIVREUR = C.NUMLIVREUR
            order by C.NUMCOMPTE"), ['num', 'actif']),
        'bilan' => $moi['role'] !== 'GERANT' ? null : bilan($bd, $jour),
    ], $moi);
}

// Chiffres du gérant pour une journée : seulement des totaux.
// Sans date demandée, on prend la dernière journée où il s'est passé quelque chose.
function bilan($bd, $jour)
{
    if (!preg_match('/^\d{4}-\d\d-\d\d$/', (string) $jour) || !strtotime($jour)) {
        $jour = $bd->query("
            select cast(greatest(coalesce((select max(DATECOMMANDE) from COMMANDE), '2000-01-01'),
                                 coalesce((select max(DATEPAIEMENT) from PAIEMENT), '2000-01-01')) as date)")
            ->fetchColumn();
    }
    $lire = function ($sql, $debut, $colonnes) use ($bd, $jour) {
        $q = $bd->prepare($sql);
        $q->execute([$debut, date('Y-m-d', strtotime($jour . ' +1 day'))]);
        return nombres($q->fetchAll(), $colonnes);
    };

    // Recettes des sept derniers jours ; un jour sans vente vaut zéro
    $debut = date('Y-m-d', strtotime($jour . ' -6 days'));
    $recettes = array_column($lire("
        select cast(P.DATEPAIEMENT as date) as nom, sum(M.MONTANTTOTAL) as valeur
        from   PAIEMENT P
               join V_MONTANT_COMMANDE M on M.NUMCOMMANDE = P.NUMCOMMANDE
        where  P.DATEPAIEMENT >= ? and P.DATEPAIEMENT < ?
        group by cast(P.DATEPAIEMENT as date)", $debut, ['valeur']), 'valeur', 'nom');
    $semaine = [];
    for ($i = 0; $i < 7; $i++) {
        $d = date('Y-m-d', strtotime("$debut +$i days"));
        $semaine[] = ['nom' => $d, 'valeur' => $recettes[$d] ?? 0];
    }

    return [
        'jour' => $jour,
        'semaine' => $semaine,
        'paiements' => $lire("
            select count(*) as nombre from PAIEMENT
            where  DATEPAIEMENT >= ? and DATEPAIEMENT < ?", $jour, ['nombre'])[0]['nombre'],
        // Commandes de la journée par type, sans les commandes annulées
        'types' => $lire("
            select C.TYPECOMMANDE as nom, count(*) as valeur,
                   sum(E.ETAT = 'TERMINEE') as terminees
            from   COMMANDE C
                   join V_ETAT_COMMANDE E on E.NUMCOMMANDE = C.NUMCOMMANDE
            where  C.DATECOMMANDE >= ? and C.DATECOMMANDE < ? and E.ETAT <> 'ANNULEE'
            group by C.TYPECOMMANDE order by valeur desc, nom", $jour, ['valeur', 'terminees']),
        'articles' => $lire("
            select A.NOM as nom, sum(D.QUANTITE) as valeur
            from   COMMANDE C
                   join V_ETAT_COMMANDE E on E.NUMCOMMANDE = C.NUMCOMMANDE
                   join DETAIL D  on D.NUMCOMMANDE = C.NUMCOMMANDE
                   join ARTICLE A on A.NUMARTICLE = D.NUMARTICLE
            where  C.DATECOMMANDE >= ? and C.DATECOMMANDE < ? and E.ETAT <> 'ANNULEE'
            group by A.NUMARTICLE, A.NOM order by valeur desc, nom limit 5", $jour, ['valeur']),
    ];
}

// Chaque rôle ne reçoit que les données dont il a besoin
function filtrer($d, $moi)
{
    $role = $moi['role'];
    if ($role === 'SERVEUR') {
        $d['ingredients'] = [];
        return $d;
    }
    if ($role !== 'CUISINIER') {
        $d['ingredients'] = [];
    }

    // Les autres ne voient que les commandes qui les concernent ; le gérant, aucune
    $d['commandes'] = array_values(array_filter($d['commandes'], function ($c) use ($moi) {
        switch ($moi['role']) {
            case 'CAISSIER':
                return $c['paiement'] === null && $c['etat'] !== 'ANNULEE';
            case 'CUISINIER':
                return in_array($c['etat'], ['ENREGISTREE', 'EN_PREPARATION']);
            case 'LIVREUR':
                return $c['livreur'] === $moi['livreur'] && !in_array($c['etat'], ['TERMINEE', 'ANNULEE']);
            default:
                return false;
        }
    }));
    $clients = [];
    $adresses = [];
    if ($role === 'LIVREUR' || $role === 'CAISSIER') {
        $clients = array_column($d['commandes'], 'client');
    }
    if ($role === 'LIVREUR') {
        $adresses = array_column($d['commandes'], 'adresse');
    } else {
        foreach ($d['commandes'] as &$c) {
            $c['adresse'] = $c['livreur'] = null;
            if ($role === 'CUISINIER') {
                $c['client'] = $c['montant'] = $c['frais'] = $c['paiement'] = null;
            }
        }
        unset($c);
    }
    $d['clients'] = array_values(array_filter($d['clients'], function ($c) use ($clients) {
        return in_array($c['num'], $clients, true);
    }));
    $d['adresses'] = array_values(array_filter($d['adresses'], function ($a) use ($adresses) {
        return in_array($a['num'], $adresses, true);
    }));
    if ($role === 'CAISSIER') {
        // Le nom suffit pour reconnaître le client à la caisse
        foreach ($d['clients'] as &$c) {
            $c['telephone'] = $c['email'] = null;
        }
        unset($c);
    }
    $d['livreurs'] = [];
    return $d;
}

// ---------------------------------------------------------------------
// Comptes et droits
// ---------------------------------------------------------------------
class NonConnecte extends RuntimeException
{
}

// Compte connecté, relu à chaque demande : un compte désactivé perd l'accès aussitôt
function compte_connecte($bd, $num)
{
    $q = $bd->prepare('
        select C.NUMCOMPTE as num, coalesce(C.NOM, L.NOM) as nom, C.IDENTIFIANT as identifiant,
               C.ROLE as role, C.NUMLIVREUR as livreur
        from   COMPTE C
               left join LIVREUR L on L.NUMLIVREUR = C.NUMLIVREUR
        where  C.NUMCOMPTE = ? and C.ACTIF = 1');
    $q->execute([$num]);
    $moi = $q->fetch();
    if (!$moi) {
        return null;
    }
    return nombres([$moi], ['num', 'livreur'])[0];
}

// Renvoie le numéro du compte si l'identifiant et le mot de passe sont bons
function verifier_connexion($bd, $d)
{
    $q = $bd->prepare('select NUMCOMPTE, MOTDEPASSE from COMPTE where IDENTIFIANT = ? and ACTIF = 1');
    $q->execute([strtolower((string) champ($d, 'identifiant'))]);
    $compte = $q->fetch();
    if (!$compte || !password_verify(secret($d, 'motdepasse'), $compte['MOTDEPASSE'])) {
        sleep(1); // ralentit les essais répétés
        throw new RuntimeException('Identifiant ou mot de passe incorrect');
    }
    return (int) $compte['NUMCOMPTE'];
}

// Un mot de passe est lu tel quel, sans retirer les espaces
function secret($d, $nom)
{
    return isset($d[$nom]) && is_string($d[$nom]) ? $d[$nom] : '';
}

function empreinte($motdepasse)
{
    if (strlen($motdepasse) < 8 || strlen($motdepasse) > 72) {
        throw new RuntimeException('Le mot de passe doit avoir de 8 à 72 caractères');
    }
    return password_hash($motdepasse, PASSWORD_BCRYPT);
}

// RG30 : ce que chaque rôle peut faire
function verifier_droit($bd, $moi, $action, $d)
{
    $role = $moi['role'];
    if ($action === 'motdepasse') {
        return;
    }
    $c = ['TYPECOMMANDE' => null, 'NUMLIVREUR' => null];
    if (in_array($action, ['payer', 'avancer'])) {
        $q = $bd->prepare('
            select C.TYPECOMMANDE, L.NUMLIVREUR
            from   COMMANDE C
                   left join LIVRAISON L on L.NUMCOMMANDE = C.NUMCOMMANDE
            where  C.NUMCOMMANDE = ?');
        $q->execute([champ($d, 'num')]);
        $c = $q->fetch() ?: $c;
    }
    $etat = champ($d, 'etat');
    $permis = false;

    if ($role === 'SERVEUR') {
        $permis = in_array($action, ['commander', 'client', 'adresse', 'livreur'], true)
            || ($action === 'avancer' && ($etat === 'ANNULEE'
                || ($etat === 'TERMINEE' && $c['TYPECOMMANDE'] !== 'LIVRAISON')));
    } elseif ($role === 'CAISSIER') {
        $permis = $action === 'payer';
    } elseif ($role === 'CUISINIER') {
        $permis = $action === 'reapprovisionner'
            || ($action === 'avancer' && in_array($etat, ['EN_PREPARATION', 'PRETE'], true));
    } elseif ($role === 'GERANT') {
        $permis = in_array($action, ['article', 'compte', 'compte_actif', 'compte_motdepasse'], true);
    } elseif ($role === 'LIVREUR') {
        $permis = $c['NUMLIVREUR'] !== null && (int) $c['NUMLIVREUR'] === $moi['livreur']
            && ($action === 'payer'
                || ($action === 'avancer' && in_array($etat, ['EN_LIVRAISON', 'TERMINEE'], true)));
    }
    if (!$permis) {
        throw new RuntimeException('RG30 : votre rôle ne permet pas cette opération');
    }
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

function agir($bd, $action, $d, $moi)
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

        case 'motdepasse':
            $q = $bd->prepare('select MOTDEPASSE from COMPTE where NUMCOMPTE = ?');
            $q->execute([$moi['num']]);
            if (!password_verify(secret($d, 'ancien'), $q->fetchColumn())) {
                throw new RuntimeException('Le mot de passe actuel est incorrect');
            }
            executer($bd, 'update COMPTE set MOTDEPASSE = ? where NUMCOMPTE = ?',
                [empreinte(secret($d, 'nouveau')), $moi['num']]);
            return null;

        case 'compte':
            $livreur = null;
            $nom = champ($d, 'nom');
            if (champ($d, 'role') === 'LIVREUR') {
                executer($bd, 'insert into LIVREUR (NOM, TELEPHONE) values (?, ?)',
                    [$nom, str_replace(' ', '', (string) champ($d, 'telephone'))]);
                $livreur = (int) $bd->lastInsertId();
                $nom = null;
            } elseif ($nom === null) {
                throw new RuntimeException('Une information obligatoire est vide');
            }
            executer($bd, 'insert into COMPTE (IDENTIFIANT, MOTDEPASSE, NOM, ROLE, NUMLIVREUR)
                           values (?, ?, ?, ?, ?)',
                [strtolower((string) champ($d, 'identifiant')), empreinte(secret($d, 'motdepasse')),
                 $nom, champ($d, 'role'), $livreur]);
            return (int) $bd->lastInsertId();

        case 'compte_actif':
            // Le gérant connecté reste actif : il y a donc toujours un gérant
            if ((int) champ($d, 'num') === $moi['num']) {
                throw new RuntimeException('Vous ne pouvez pas désactiver votre propre compte');
            }
            executer($bd, 'update COMPTE set ACTIF = ? where NUMCOMPTE = ?',
                [champ($d, 'actif') ? 1 : 0, champ($d, 'num')]);
            return null;

        case 'compte_motdepasse':
            executer($bd, 'update COMPTE set MOTDEPASSE = ? where NUMCOMPTE = ?',
                [empreinte(secret($d, 'nouveau')), champ($d, 'num')]);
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
        'UN_COMPTE_IDENTIFIANT' => 'RG25 : cet identifiant est déjà utilisé',
        'CK_COMPTE_IDENTIFIANT' => 'RG25 : l\'identifiant doit avoir de 3 à 30 lettres sans accent, chiffres ou points',
        'CK_COMPTE_ROLE'        => 'RG27 : rôle inconnu',
        'UN_LIVREUR_TEL'        => 'Ce numéro de téléphone est déjà utilisé par un livreur',
        'CK_LIVREUR_TEL'        => 'Le téléphone doit contenir de 8 à 15 chiffres',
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

// La session retient le compte connecté. Son cookie est inaccessible au JavaScript.
session_name('RESTAURANT');
session_start([
    'cookie_httponly' => true,
    'cookie_samesite' => 'Strict',
    'use_strict_mode' => true,
]);
$action = $_GET['action'] ?? '';
$lecture = $_SERVER['REQUEST_METHOD'] === 'GET';

// Seules les requêtes envoyées par nos écrans (en JSON) sont acceptées
if (!$lecture && ($_SERVER['REQUEST_METHOD'] !== 'POST'
    || strpos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0)) {
    repondre(['erreur' => 'Requête non acceptée'], 400);
}
$d = $lecture ? [] : json_decode(file_get_contents('php://input'), true);
$d = is_array($d) ? $d : [];

try {
    if (!$lecture && $action === 'deconnexion') {
        $_SESSION = [];
        session_destroy();
        throw new NonConnecte();
    }
    if (!$lecture && $action === 'connexion') {
        $num = verifier_connexion($bd, $d);
        session_regenerate_id(true);
        $_SESSION['compte'] = $num;
    }
    $moi = isset($_SESSION['compte']) ? compte_connecte($bd, $_SESSION['compte']) : null;
    session_write_close();
    if (!$moi) {
        throw new NonConnecte();
    }
    if ($lecture || $action === 'connexion') {
        repondre(['donnees' => lire_tout($bd, $moi, $lecture ? champ($_GET, 'jour') : null)]);
    }

    // Une opération est enregistrée en entier, ou pas du tout
    $bd->beginTransaction();
    verifier_droit($bd, $moi, $action, $d);
    $num = agir($bd, $action, $d, $moi);
    $bd->commit();
    repondre(['num' => $num, 'donnees' => lire_tout($bd, $moi)]);
} catch (Exception $e) {
    if ($bd->inTransaction()) {
        $bd->rollBack();
    }
    if ($e instanceof NonConnecte) {
        repondre(['connexion' => true, 'erreur' => 'Connectez-vous pour continuer'], 401);
    }
    if ($e instanceof PDOException) {
        if ($e->getCode() === '42S02') {
            repondre(['erreur' => 'Une table est absente : exécutez de nouveau les scripts SQL 01, 02 et 03.'], 503);
        }
        repondre(['erreur' => message_erreur($e)], 422);
    }
    repondre(['erreur' => $e->getMessage()], 422);
}
