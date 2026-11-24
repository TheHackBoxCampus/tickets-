<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Middlewares\AuthMiddleware;
use App\Middlewares\RoleMiddleware;
use App\Models\UsuarioModel;
use Flight;
use Throwable;

final class UsuarioController
{
    private UsuarioModel $usuarioModel;

    public function __construct()
    {
        $this->usuarioModel = new UsuarioModel();
    }

    public function index(): void
    {
        if (!AuthMiddleware::handle()) return;
        if (!RoleMiddleware::allow(['admin'])) return;

        try {
            $usuarios = $this->usuarioModel->findAll();
            Flight::json([
                'status' => 'success',
                'data' => $usuarios
            ], 200);
        } catch (Throwable $e) {
            Flight::json([
                'status' => 'error',
                'message' => $e->getMessage()
            ], 500);
        }
    }

    public function agentes(): void
    {
        if (!AuthMiddleware::handle()) return;
        if (!RoleMiddleware::allow(['admin', 'agente'])) return;

        try {
            $agentes = $this->usuarioModel->findActiveAgentes();
            Flight::json([
                'status' => 'success',
                'data' => $agentes
            ], 200);
        } catch (Throwable $e) {
            Flight::json([
                'status' => 'error',
                'message' => $e->getMessage()
            ], 500);
        }
    }

    public function update(string $id): void
    {
        if (!AuthMiddleware::handle()) return;
        if (!RoleMiddleware::allow(['admin'])) return;

        $idUsuario = (int)$id;
        $usuario = $this->usuarioModel->findById($idUsuario);
        if (!$usuario) {
            Flight::json([
                'status' => 'error',
                'message' => 'Usuario no encontrado'
            ], 404);
            return;
        }

        $data = Flight::request()->data->getData();
        $nombre = trim((string)($data['nombre'] ?? $usuario['nombre']));
        $rol = trim((string)($data['rol'] ?? $usuario['rol']));
        $estadoCuenta = trim((string)($data['estado_cuenta'] ?? $usuario['estado_cuenta']));

        if (!in_array($rol, ['admin', 'agente', 'solicitante'], true)) {
            Flight::json(['status' => 'error', 'message' => 'Rol inválido'], 400);
            return;
        }

        if (!in_array($estadoCuenta, ['activo', 'inactivo'], true)) {
            Flight::json(['status' => 'error', 'message' => 'Estado de cuenta inválido'], 400);
            return;
        }

        try {
            $this->usuarioModel->update($idUsuario, $nombre, $rol, $estadoCuenta);
            $usuarioActualizado = $this->usuarioModel->findById($idUsuario);

            Flight::json([
                'status' => 'success',
                'message' => 'Usuario actualizado exitosamente',
                'data' => $usuarioActualizado
            ], 200);
        } catch (Throwable $e) {
            Flight::json([
                'status' => 'error',
                'message' => $e->getMessage()
            ], 500);
        }
    }

    public function delete(string $id): void 
    { 
        if (!AuthMiddleware::handle()) return;
        if (!RoleMiddleware::allow(['admin'])) return;
    } 
}
