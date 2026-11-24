<?php
declare(strict_types=1);

namespace App\Models;

use App\Config\Database;
use PDO;

final class EstadoModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    public function findAll(): array
    {
        $stmt = $this->db->query('SELECT id_estado, codigo, nombre, descripcion, es_final, activo FROM estados ORDER BY id_estado ASC');
        return $stmt->fetchAll();
    }

    public function findById(int $id): ?array
    {
        $stmt = $this->db->prepare('SELECT id_estado, codigo, nombre, descripcion, es_final, activo FROM estados WHERE id_estado = :id LIMIT 1');
        $stmt->execute([':id' => $id]);
        $res = $stmt->fetch();
        return $res ?: null;
    }

    public function findByCodigo(string $codigo): ?array
    {
        $stmt = $this->db->prepare('SELECT id_estado, codigo, nombre, descripcion, es_final, activo FROM estados WHERE codigo = :codigo LIMIT 1');
        $stmt->execute([':codigo' => $codigo]);
        $res = $stmt->fetch();
        return $res ?: null;
    }
}
