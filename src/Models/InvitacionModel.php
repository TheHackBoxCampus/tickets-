<?php
declare(strict_types=1);

namespace App\Models;

use App\Config\Database;
use PDO;

final class InvitacionModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    public function create(int $idUsuario, string $email, string $rol, string $tokenHash, string $fechaExpiracion): int
    {
        $stmt = $this->db->prepare('
            INSERT INTO invitaciones (id_usuario, email, rol, token_id, fecha_expiracion, estado_invitacion)
            VALUES (:id_usuario, :email, :rol, :token_id, :fecha_expiracion, "pendiente")
        ');
        $stmt->execute([
            ':id_usuario' => $idUsuario,
            ':email' => $email,
            ':rol' => $rol,
            ':token_id' => $tokenHash,
            ':fecha_expiracion' => $fechaExpiracion
        ]);

        return (int)$this->db->lastInsertId();
    }

    public function findByTokenHash(string $tokenHash): ?array
    {
        $stmt = $this->db->prepare('
            SELECT i.*, u.nombre AS admin_nombre, u.email AS admin_email
            FROM invitaciones i
            JOIN usuarios u ON u.id_usuario = i.id_usuario
            WHERE i.token_id = :token_id
            LIMIT 1
        ');
        $stmt->execute([':token_id' => $tokenHash]);
        $result = $stmt->fetch();
        return $result ?: null;
    }

    public function findValidPending(string $email, string $tokenHash): ?array
    {
        $stmt = $this->db->prepare('
            SELECT *
            FROM invitaciones
            WHERE email = :email
              AND token_id = :token_id
              AND estado_invitacion = "pendiente"
              AND fecha_expiracion > NOW()
            LIMIT 1
        ');
        $stmt->execute([
            ':email' => $email,
            ':token_id' => $tokenHash
        ]);
        $result = $stmt->fetch();
        return $result ?: null;
    }

    public function markAsUsed(int $idInvitacion): bool
    {
        $stmt = $this->db->prepare('
            UPDATE invitaciones
            SET estado_invitacion = "utilizada"
            WHERE id_invitacion = :id
            LIMIT 1
        ');
        return $stmt->execute([':id' => $idInvitacion]);
    }

    public function revoke(int $idInvitacion): bool
    {
        $stmt = $this->db->prepare('
            UPDATE invitaciones
            SET estado_invitacion = "revocada"
            WHERE id_invitacion = :id AND estado_invitacion = "pendiente"
            LIMIT 1
        ');
        return $stmt->execute([':id' => $idInvitacion]);
    }

    public function findAll(): array
    {
        $stmt = $this->db->query('
            SELECT i.id_invitacion, i.email, i.rol, i.estado_invitacion,
                   i.fecha_invitacion, i.fecha_expiracion,
                   u.nombre AS admin_creador
            FROM invitaciones i
            JOIN usuarios u ON u.id_usuario = i.id_usuario
            ORDER BY i.fecha_invitacion DESC
        ');
        return $stmt->fetchAll();
    }
}
