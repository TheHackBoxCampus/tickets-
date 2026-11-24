<?php
declare(strict_types=1);

namespace App\Models;

use App\Config\Database;
use PDO;

final class CategoriaModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    public function findAll(bool $onlyActive = true): array
    {
        $sql = 'SELECT id_categoria, nombre, descripcion, estado, fecha_creacion FROM categorias';
        if ($onlyActive) {
            $sql .= ' WHERE estado = 1';
        }
        $sql .= ' ORDER BY nombre ASC';

        $stmt = $this->db->query($sql);
        return $stmt->fetchAll();
    }

    public function findById(int $id): ?array
    {
        $stmt = $this->db->prepare('SELECT id_categoria, nombre, descripcion, estado, fecha_creacion FROM categorias WHERE id_categoria = :id LIMIT 1');
        $stmt->execute([':id' => $id]);
        $res = $stmt->fetch();
        return $res ?: null;
    }

    public function create(string $nombre, ?string $descripcion): int
    {
        $stmt = $this->db->prepare('INSERT INTO categorias (nombre, descripcion, estado) VALUES (:nombre, :descripcion, 1)');
        $stmt->execute([
            ':nombre' => $nombre,
            ':descripcion' => $descripcion
        ]);
        return (int)$this->db->lastInsertId();
    }

    public function update(int $id, string $nombre, ?string $descripcion, bool $estado): bool
    {
        $stmt = $this->db->prepare('UPDATE categorias SET nombre = :nombre, descripcion = :descripcion, estado = :estado WHERE id_categoria = :id LIMIT 1');
        return $stmt->execute([
            ':nombre' => $nombre,
            ':descripcion' => $descripcion,
            ':estado' => $estado ? 1 : 0,
            ':id' => $id
        ]);
    }
}
