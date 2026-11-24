<?php
declare(strict_types=1);

namespace App\Middlewares;

use App\Services\AuthService;
use Flight;

final class CsrfMiddleware
{
    public static function getToken(): string
    {
        AuthService::startSession();

        if (empty($_SESSION['csrf_token'])) {
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        }

        return $_SESSION['csrf_token'];
    }

    public static function handle(): bool
    {
        $method = Flight::request()->method;

        // Métodos seguros (idempotentes/de lectura) no requieren CSRF
        if (in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
            return true;
        }

        $url = Flight::request()->url;
        // Eximir endpoints públicos de autenticación inicial donde aún no hay sesión establecida
        if (str_contains($url, '/auth/google') || str_contains($url, '/auth/dev-login')) {
            return true;
        }

        AuthService::startSession();

        $headers = function_exists('getallheaders') ? getallheaders() : [];
        $tokenHeader = $headers['X-CSRF-Token']
            ?? $headers['x-csrf-token']
            ?? ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)
            ?? (Flight::request()->data->getData()['_csrf_token'] ?? null);

        $sessionToken = $_SESSION['csrf_token'] ?? '';

        if (empty($tokenHeader) || empty($sessionToken) || !hash_equals($sessionToken, (string)$tokenHeader)) {
            Flight::response()->header('Content-Type', 'application/json');
            Flight::halt(403, json_encode([
                'status' => 'error',
                'message' => 'Token CSRF inválido o ausente'
            ]));
            return false;
        }

        return true;
    }
}
