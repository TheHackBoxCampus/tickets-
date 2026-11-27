<?php
declare(strict_types=1);

namespace App\Routes;

use App\Controllers\AuthController;
use App\Controllers\CategoriaController;
use App\Controllers\DashboardController;
use App\Controllers\InvitacionController;
use App\Controllers\TicketController;
use App\Controllers\UsuarioController;
use App\Middlewares\CsrfMiddleware;
use Flight;

final class ApiRoutes
{
    public static function register(): void
    {
        $authController = new AuthController();
        $invitacionController = new InvitacionController();
        $usuarioController = new UsuarioController();
        $categoriaController = new CategoriaController();
        $ticketController = new TicketController();
        $dashboardController = new DashboardController();

        // Middleware global para CSRF en peticiones API mutantes
        Flight::before('start', function () {
            $uri = Flight::request()->url;
            if (str_starts_with($uri, '/api/')) {
                if (!CsrfMiddleware::handle()) {
                    return false;
                }
            }
            return true;
        });

        // ----------------------------------------------------
        // Rutas de Autenticación (/api/v1/auth/*)
        // ----------------------------------------------------
        Flight::route('GET /api/v1/auth/csrf', [$authController, 'csrf']);
        Flight::route('GET /api/v1/auth/me', [$authController, 'me']);
        Flight::route('GET /api/v1/auth/google-url', [$authController, 'googleUrl']);
        Flight::route('GET /api/v1/auth/google-redirect', [$authController, 'googleRedirect']);
        Flight::route('GET /api/v1/auth/google-callback', [$authController, 'googleCallback']);
        Flight::route('POST /api/v1/auth/google', [$authController, 'googleLogin']);
        Flight::route('POST /api/v1/auth/dev-login', [$authController, 'devLogin']);
        Flight::route('POST /api/v1/auth/logout', [$authController, 'logout']);

        // ----------------------------------------------------
        // Rutas de Invitaciones (/api/v1/invitaciones/*)
        // ----------------------------------------------------
        Flight::route('GET /api/v1/invitaciones', [$invitacionController, 'index']);
        Flight::route('POST /api/v1/invitaciones', [$invitacionController, 'store']);
        Flight::route('DELETE /api/v1/invitaciones/@id:[0-9]+', [$invitacionController, 'destroy']);

        // ----------------------------------------------------
        // Rutas de Usuarios (/api/v1/usuarios/*)
        // ----------------------------------------------------
        Flight::route('GET /api/v1/usuarios', [$usuarioController, 'index']);
        Flight::route('GET /api/v1/usuarios/agentes', [$usuarioController, 'agentes']);
        Flight::route('PUT /api/v1/usuarios/@id:[0-9]+', [$usuarioController, 'update']);

        // ----------------------------------------------------
        // Rutas de Categorías (/api/v1/categorias/*)
        // ----------------------------------------------------
        Flight::route('GET /api/v1/categorias', [$categoriaController, 'index']);
        Flight::route('POST /api/v1/categorias', [$categoriaController, 'store']);
        Flight::route('PUT /api/v1/categorias/@id:[0-9]+', [$categoriaController, 'update']);

        // ----------------------------------------------------
        // Rutas de Tickets (/api/v1/tickets/*)
        // ----------------------------------------------------
        Flight::route('GET /api/v1/tickets', [$ticketController, 'index']);
        Flight::route('POST /api/v1/tickets', [$ticketController, 'store']);
        Flight::route('GET /api/v1/tickets/@id:[a-f0-9\-]+', [$ticketController, 'show']);
        Flight::route('GET /api/v1/tickets/@id:[a-f0-9\-]+/pdf', [$ticketController, 'descargarPdf']);
        Flight::route('POST /api/v1/tickets/@id:[a-f0-9\-]+/asignar', [$ticketController, 'asignar']);
        Flight::route('POST /api/v1/tickets/@id:[a-f0-9\-]+/estado', [$ticketController, 'cambiarEstado']);
        Flight::route('POST /api/v1/tickets/@id:[a-f0-9\-]+/intervenciones', [$ticketController, 'intervenir']);
        Flight::route('POST /api/v1/tickets/@id:[a-f0-9\-]+/comentarios', [$ticketController, 'comentar']);

        // ----------------------------------------------------
        // Rutas de Dashboard (/api/v1/dashboard/*)
        // ----------------------------------------------------
        Flight::route('GET /api/v1/dashboard/metrics', [$dashboardController, 'metrics']);
    }
}
