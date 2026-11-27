<?php

/** Lightweight file-backed sliding-window rate limiter (zero DB queries under flood). */
class RateLimit
{
    public static function hit(
        string $key,
        int $limit,
        int $windowSeconds,
        string $message = 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.'
    ): void {
        $dir = rtrim(sys_get_temp_dir(), '/\\') . '/booking-stadium-rl';
        if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) {
            return;
        }
        $file = $dir . '/' . hash('sha256', $key) . '.rl';
        $fp = @fopen($file, 'c+');
        if (!$fp) {
            return;
        }
        try {
            if (!flock($fp, LOCK_EX)) {
                return;
            }
            $now = time();
            $cutoff = $now - $windowSeconds;
            $raw = stream_get_contents($fp);
            $hits = $raw !== false && $raw !== ''
                ? array_values(array_filter(array_map('intval', explode(',', $raw)), fn ($ts) => $ts > $cutoff))
                : [];
            if (count($hits) >= $limit) {
                $retryAfter = max(1, ($hits[0] + $windowSeconds) - $now);
                if (!headers_sent()) {
                    header('Retry-After: ' . $retryAfter);
                }
                Http::error($message, 429);
            }
            $hits[] = $now;
            ftruncate($fp, 0);
            rewind($fp);
            fwrite($fp, implode(',', $hits));
            fflush($fp);
        } finally {
            flock($fp, LOCK_UN);
            fclose($fp);
        }
    }
}
