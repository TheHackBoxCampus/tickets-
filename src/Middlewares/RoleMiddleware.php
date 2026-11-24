<?php
declare(strict_types=1);

namespace App\Middlewares;

use Flight;

final class RoleMiddleware
{
    /**
     * @param string[] $allowedRoles
     */
    public static function allow(array $allowedRoles): bool
    {
        $currentUser = Flight::get('currentUser');

        if (!$currentUser || empty($currentUser['rol'])) {
            Flight::response()->header('Content-Type', 'application/json');
            Flight::halt(401, json_encode([
                'status' => 'error',
                'message' => 'No autorizado'
            ]));
            return false;
        }

        if (!in_array($currentUser['rol'], $allowedRoles, true)) {
            Flight::response()->header('Content-Type', 'application/json');
            Flight::halt(403, json_encode([
                'status' => 'error',
                'message' => 'Permisos insuficientes para realizar esta acción'
            ]));
            return false;
        }

        return true;
    }
}
