<?php

class Router
{
    private array $routes = [];
    public function add(string $method, string $path, string $class, string $fn): void
    {
        $this->routes[$method][$path] = [$class, $fn];
    }
    public function dispatch(): void
    {
        $path = (string)parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
        if (BASE !== '' && str_starts_with($path, BASE)) {
            $path = substr($path, strlen(BASE));
        }
        $path = '/' . trim($path, '/');
        $h = $this->routes[$_SERVER['REQUEST_METHOD']][$path] ?? null;
        if (!$h) {
            if (strpos($path, '/api/') === 0) {
                Http::json(['error' => 'Không tìm thấy.'], 404);
            }
            http_response_code(404);
            exit('Không tìm thấy trang.');
        }
        try {
            (new $h[0]())->{$h[1]}();
        } catch (HttpException $e) {
            Http::json(['error' => $e->getMessage()], $e->status);
        } catch (PDOException $e) {
            $driverCode = (int)($e->errorInfo[1] ?? 0);
            if (in_array($driverCode, [1205, 1213], true)) {
                header('Retry-After: 2');
                Http::json(['error' => 'Hệ thống đang bận xử lý đồng thời, vui lòng thử lại sau giây lát.'], 503);
            }
            $this->handleUnexpectedError($e, $path);
        } catch (Throwable $e) {
            $this->handleUnexpectedError($e, $path);
        }
    }

    private function handleUnexpectedError(Throwable $e, string $path): void
    {
        $requestId = bin2hex(random_bytes(8));
        $details = [
            'request_id' => $requestId,
            'type' => get_class($e),
            'message' => $e->getMessage(),
            'file' => $e->getFile(),
            'line' => $e->getLine(),
            'trace' => $e->getTraceAsString(),
        ];
        error_log('[request_id=' . $requestId . '] Unhandled exception: ' . json_encode([
            'method' => $_SERVER['REQUEST_METHOD'] ?? '',
            'path' => $path,
            ...$details,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));

        header('X-Request-ID: ' . $requestId);
        http_response_code(500);
        if (strpos($path, '/api/') === 0) {
            Http::json(APP_DEBUG
                ? ['error' => 'Lỗi máy chủ.', 'details' => $details]
                : ['error' => 'Lỗi máy chủ.', 'request_id' => $requestId], 500);
        }
        header('Content-Type: text/plain; charset=utf-8');
        exit(APP_DEBUG
            ? "Lỗi máy chủ.\n" . json_encode($details, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT)
            : "Lỗi máy chủ. Mã tra cứu: $requestId");
    }
}
