<?php
declare(strict_types=1);

namespace App\Config;

use Dotenv\Dotenv;

final class Env
{
    private static bool $loaded = false;

    public static function load(string $baseDir = __DIR__ . '/../../'): void
    {
        if (self::$loaded) {
            return;
        }

        if (file_exists($baseDir . '.env')) {
            $dotenv = Dotenv::createImmutable($baseDir);
            $dotenv->safeLoad();
        }

        self::$loaded = true;
    }

    public static function get(string $key, ?string $default = null): ?string
    {
        return $_ENV[$key] ?? $_SERVER[$key] ?? (getenv($key) !== false ? (string)getenv($key) : $default);
    }
}
