<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Middlewares\AuthMiddleware;
use App\Middlewares\RoleMiddleware;
use App\Models\CategoriaModel;
use Flight;
use Throwable;

final class CategoriaController
{
    private CategoriaModel $categoriaModel;

    public function __construct()
    {
        $this->categoriaModel = new CategoriaModel();
    }

    public function index(): void
    {
        if (!AuthMiddleware::handle()) return;

        try {
            $onlyActive = Flight::get('currentUser')['rol'] !== 'admin';
            $categorias = $this->categoriaModel->findAll($onlyActive);
            Flight::json([
                'status' => 'success',
                'data' => $categorias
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

        $data = Flight::request()->data->getData();
        $nombre = trim((string)($data['nombre'] ?? ''));
        $descripcion = !empty($data['descripcion']) ? trim((string)$data['descripcion']) : null;

        if (empty($nombre)) {
            Flight::json(['status' => 'error', 'message' => 'El nombre de la categoría es obligatorio'], 400);
            return;
        }

        try {
            $id = $this->categoriaModel->create($nombre, $descripcion);
            Flight::json([
                'status' => 'success',
                'message' => 'Categoría creada exitosamente',
                'data' => ['id_categoria' => $id, 'nombre' => $nombre, 'descripcion' => $descripcion]
            ], 201);
        } catch (Throwable $e) {
            Flight::json(['status' => 'error', 'message' => $e->getMessage()], 400);
        }
    }

    public function update(string $id): void
    {
        if (!AuthMiddleware::handle()) return;
        if (!RoleMiddleware::allow(['admin'])) return;

        $idCategoria = (int)$id;
        $categoria = $this->categoriaModel->findById($idCategoria);
        if (!$categoria) {
            Flight::json(['status' => 'error', 'message' => 'Categoría no encontrada'], 404);
            return;
        }

        $data = Flight::request()->data->getData();
        $nombre = trim((string)($data['nombre'] ?? $categoria['nombre']));
        $descripcion = array_key_exists('descripcion', $data) ? $data['descripcion'] : $categoria['descripcion'];
        $estado = isset($data['estado']) ? (bool)$data['estado'] : (bool)$categoria['estado'];

        try {
            $this->categoriaModel->update($idCategoria, $nombre, $descripcion, $estado);
            Flight::json([
                'status' => 'success',
                'message' => 'Categoría actualizada exitosamente'
            ], 200);
        } catch (Throwable $e) {
            Flight::json(['status' => 'error', 'message' => $e->getMessage()], 400);
        }
    }
}
