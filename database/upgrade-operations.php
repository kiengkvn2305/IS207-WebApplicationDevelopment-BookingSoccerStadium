<?php
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require dirname(__DIR__) . '/app/core/Env.php';
Env::load(dirname(__DIR__) . '/.env');
require dirname(__DIR__) . '/app/config.php';
require dirname(__DIR__) . '/app/core/Database.php';
$pdo = Database::pdo();
$before = (int)$pdo->query('SELECT COUNT(*) FROM bookings')->fetchColumn();
foreach (explode(';', file_get_contents(__DIR__ . '/upgrade_operations.sql')) as $sql) {
    if (trim($sql) !== '') { $pdo->exec($sql); }
}
$after = (int)$pdo->query('SELECT COUNT(*) FROM bookings')->fetchColumn();
if ($before !== $after) { throw new RuntimeException('Booking count changed during upgrade; inspect concurrent activity.'); }
echo "Pitch management, check-in and owner voucher schema ready. Existing bookings preserved: $after.\n";
