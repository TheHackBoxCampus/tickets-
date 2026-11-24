<?php
declare(strict_types=1);

namespace App\Middlewares;

use App\Models\UsuarioModel;
use App\Services\AuthService;
use Flight;

final class AuthMiddleware
{
    public static function handle(): bool
    {
        AuthService::startSession();

        $sessionUser = $_SESSION['user'] ?? null;
        if (!$sessionUser || empty($sessionUser['id_usuario'])) {
            Flight::response()->header('Content-Type', 'application/json');
            Flight::halt(401, json_encode([
                'status' => 'error',
                'message' => 'No autenticado. Por favor inicie sesión.'
            ]));
            return false;
        }

        $usuarioModel = new UsuarioModel();
        $dbUser = $usuarioModel->findById((int)$sessionUser['id_usuario']);

        if (!$dbUser || $dbUser['estado_cuenta'] !== 'activo') {
            unset($_SESSION['user']);
            Flight::response()->header('Content-Type', 'application/json');
            Flight::halt(403, json_encode([
                'status' => 'error',
                'message' => 'Cuenta inactiva o inexistente. Acceso revocado.'
            ]));
            return false;
        }

        // Inyectar usuario autenticado en el contexto de la petición
        Flight::set('currentUser', $dbUser);
        return true;
    }
}
