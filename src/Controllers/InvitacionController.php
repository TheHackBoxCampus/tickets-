<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Middlewares\AuthMiddleware;
use App\Middlewares\RoleMiddleware;
use App\Services\InvitacionService;
use Flight;
use Throwable;

final class InvitacionController
{
    private InvitacionService $invitacionService;

    public function __construct()
    {
        $this->invitacionService = new InvitacionService();
    }

    public function index(): void
    {
        if (!AuthMiddleware::handle()) return;
        if (!RoleMiddleware::allow(['admin'])) return;

        try {
            $invitaciones = $this->invitacionService->listarInvitaciones();
            Flight::json([
                'status' => 'success',
                'data' => $invitaciones
            ], 200);
        } catch (Throwable $e) {
            Flight::json([
                'status' => 'error',
                'message' => $e->getMessage()
            ], 500);
        }
    }

    public function store(): void
    {
        if (!AuthMiddleware::handle()) return;
        if (!RoleMiddleware::allow(['admin'])) return;

        $currentUser = Flight::get('currentUser');
        $data = Flight::request()->data->getData();

        $email = trim((string)($data['email'] ?? ''));
        $rol = trim((string)($data['rol'] ?? 'solicitante'));

        if (empty($email)) {
            Flight::json([
                'status' => 'error',
                'message' => 'El correo electrónico es obligatorio'
            ], 400);
            return;
        }

        try {
            $invitacion = $this->invitacionService->crearInvitacion((int)$currentUser['id_usuario'], $email, $rol);
            Flight::json([
                'status' => 'success',
                'message' => 'Invitación emitida exitosamente',
                'data' => $invitacion
            ], 201);
        } catch (Throwable $e) {
            Flight::json([
                'status' => 'error',
                'message' => $e->getMessage()
            ], 400);
        }
    }

    public function destroy(string $id): void
    {
        if (!AuthMiddleware::handle()) return;
        if (!RoleMiddleware::allow(['admin'])) return;

        try {
            $this->invitacionService->revocarInvitacion((int)$id);
            Flight::json([
                'status' => 'success',
                'message' => 'Invitación revocada exitosamente'
            ], 200);
        } catch (Throwable $e) {
            Flight::json([
                'status' => 'error',
                'message' => $e->getMessage()
            ], 400);
        }
    }
}
