<?php
declare(strict_types=1);

namespace App\Models;

use App\Config\Database;
use PDO;

final class ComentarioModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    public function create(string $idTicket, int $idUsuario, string $comentario): int
    {
        $stmt = $this->db->prepare('
            INSERT INTO comentarios (id_ticket, id_usuario, comentario)
            VALUES (:id_ticket, :id_usuario, :comentario)
        ');
        $stmt->execute([
            ':id_ticket' => $idTicket,
            ':id_usuario' => $idUsuario,
            ':comentario' => $comentario
        ]);
        return (int)$this->db->lastInsertId();
    }

    public function findByTicket(string $idTicket): array
    {
        $stmt = $this->db->prepare('
            SELECT c.id_comentario, c.id_ticket, c.id_usuario, c.comentario,
                   c.fecha_creacion, c.fecha_actualizacion,
                   u.nombre AS usuario_nombre, u.rol AS usuario_rol, u.email AS usuario_email
            FROM comentarios c
            JOIN usuarios u ON u.id_usuario = c.id_usuario
            WHERE c.id_ticket = :id
            ORDER BY c.fecha_creacion ASC
        ');
        $stmt->execute([':id' => $idTicket]);
        return $stmt->fetchAll();
    }
}
