<?php

class Http
{
    public static function json(array $d, int $code = 200): void
    {
        http_response_code($code);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store, no-cache, must-revalidate, private');
        header('Pragma: no-cache');
        header('Vary: Cookie');
        echo json_encode($d, JSON_UNESCAPED_UNICODE);
        exit;
    }
    public static function error(string $m, int $code = 400): void
    {
        throw new HttpException($m, $code);
    }
    public static function redirect(string $path): void
    {
        header('Location: ' . BASE . '/' . ltrim($path, '/'));
        exit;
    }
}
