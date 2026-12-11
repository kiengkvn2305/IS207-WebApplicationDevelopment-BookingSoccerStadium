<?php

// Front controller: mọi request đi qua file này.
if (php_sapi_name() === 'cli-server') {   // php -S: chỉ phục vụ file tĩnh nằm TRONG thư mục public/
    $publicRoot = realpath(__DIR__);
    $candidate = realpath(__DIR__ . (string)parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
    if ($publicRoot !== false && $candidate !== false
        && str_starts_with($candidate, $publicRoot . DIRECTORY_SEPARATOR) && is_file($candidate)) {
        return false;
    }
}
require __DIR__ . '/../app/bootstrap.php';
(require __DIR__ . '/../app/routes.php')->dispatch();
