<?php
declare(strict_types=1);

require_once __DIR__ . '/../vendor/autoload.php';

use App\Config\Database;
use App\Config\Env;
use App\Routes\ApiRoutes;
use App\Services\AuthService;

Env::load();
AuthService::startSession();

// Healthcheck endpoint
Flight::route('GET /api/v1/health', function () {
    try {
        $pdo = Database::getConnection();
        $stmt = $pdo->query('SELECT 1');
        $stmt->fetch();

        Flight::json([
            'status' => 'ok',
            'database' => 'connected',
            'app' => Env::get('APP_NAME', 'HelpDesk Soporte'),
            'timestamp' => date('c')
        ], 200);
    } catch (\Throwable $e) {
        Flight::json([
            'status' => 'error',
            'database' => 'disconnected',
            'message' => $e->getMessage(),
            'timestamp' => date('c')
        ], 500);
    }
});

// Registrar rutas de la API
ApiRoutes::register();

// Manejador 404 para API y vistas
Flight::map('notFound', function () {
    $uri = Flight::request()->url;
    if (str_starts_with($uri, '/api/')) {
        Flight::json([
            'status' => 'error',
            'message' => 'Ruta no encontrada',
            'path' => $uri
        ], 404);
        return;
    }

    $indexPath = __DIR__ . '/index.html';
    if (file_exists($indexPath)) {
        readfile($indexPath);
        return;
    }

    echo "404 Not Found";
});

Flight::start();
