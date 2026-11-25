<?php

// Non-destructive, repeatable upgrade for the database configured by this application.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require dirname(__DIR__) . '/app/core/Env.php';
Env::load(dirname(__DIR__) . '/.env');
require dirname(__DIR__) . '/app/config.php';
require dirname(__DIR__) . '/app/core/Database.php';
$pdo = Database::pdo();
$before = (int)$pdo->query('SELECT COUNT(*) FROM bookings')->fetchColumn();
foreach (explode(';', file_get_contents(__DIR__ . '/upgrade_owner_accounting.sql')) as $statement) {
    if (trim($statement) !== '') { $pdo->exec($statement); }
}
$after = (int)$pdo->query('SELECT COUNT(*) FROM bookings')->fetchColumn();
if ($before !== $after) { throw new RuntimeException('Booking count changed during upgrade; inspect concurrent activity.'); }
echo "Owner accounting schema ready. Existing bookings preserved: $after.\n";
