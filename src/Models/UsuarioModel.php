<?php
declare(strict_types=1);

namespace App\Models;

use App\Config\Database;
use PDO;

final class UsuarioModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    public function findById(int $id): ?array
    {
        $stmt = $this->db->prepare('SELECT id_usuario, nombre, email, google_id, rol, estado_cuenta, fecha_registro FROM usuarios WHERE id_usuario = :id LIMIT 1');
        $stmt->execute([':id' => $id]);
        $result = $stmt->fetch();
        return $result ?: null;
    }

    public function findByEmail(string $email): ?array
    {
        $stmt = $this->db->prepare('SELECT id_usuario, nombre, email, google_id, rol, estado_cuenta, fecha_registro FROM usuarios WHERE email = :email LIMIT 1');
        $stmt->execute([':email' => $email]);
        $result = $stmt->fetch();
        return $result ?: null;
    }

    public function findByGoogleId(string $googleId): ?array
    {
        $stmt = $this->db->prepare('SELECT id_usuario, nombre, email, google_id, rol, estado_cuenta, fecha_registro FROM usuarios WHERE google_id = :google_id LIMIT 1');
        $stmt->execute([':google_id' => $googleId]);
        $result = $stmt->fetch();
        return $result ?: null;
    }

    public function create(string $nombre, string $email, string $googleId, string $rol, string $estadoCuenta = 'activo'): int
    {
        $stmt = $this->db->prepare('
            INSERT INTO usuarios (nombre, email, google_id, rol, estado_cuenta)
            VALUES (:nombre, :email, :google_id, :rol, :estado_cuenta)
        ');
        $stmt->execute([
            ':nombre' => $nombre,
            ':email' => $email,
            ':google_id' => $googleId,
            ':rol' => $rol,
            ':estado_cuenta' => $estadoCuenta
        ]);

        return (int)$this->db->lastInsertId();
    }

    public function updateGoogleId(int $idUsuario, string $googleId): bool
    {
        $stmt = $this->db->prepare('UPDATE usuarios SET google_id = :google_id WHERE id_usuario = :id LIMIT 1');
        return $stmt->execute([
            ':google_id' => $googleId,
            ':id' => $idUsuario
        ]);
    }

    public function update(int $idUsuario, string $nombre, string $rol, string $estadoCuenta): bool
    {
        $stmt = $this->db->prepare('
            UPDATE usuarios
            SET nombre = :nombre, rol = :rol, estado_cuenta = :estado_cuenta
            WHERE id_usuario = :id
            LIMIT 1
        ');
        return $stmt->execute([
            ':nombre' => $nombre,
            ':rol' => $rol,
            ':estado_cuenta' => $estadoCuenta,
            ':id' => $idUsuario
        ]);
    }

    public function findAll(): array
    {
        $stmt = $this->db->query('
            SELECT id_usuario, nombre, email, rol, estado_cuenta, fecha_registro
            FROM usuarios
            ORDER BY id_usuario ASC
        ');
        return $stmt->fetchAll();
    }

    public function findActiveAgentes(): array
    {
        $stmt = $this->db->prepare('
            SELECT id_usuario, nombre, email
            FROM usuarios
            WHERE rol = "agente" AND estado_cuenta = "activo"
            ORDER BY nombre ASC
        ');
        $stmt->execute();
        return $stmt->fetchAll();
    }
}
