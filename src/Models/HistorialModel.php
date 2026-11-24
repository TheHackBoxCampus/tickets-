<?php
declare(strict_types=1);

namespace App\Models;

use App\Config\Database;
use PDO;

final class HistorialModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    public function create(
        string $idTicket,
        int $idUsuario,
        ?int $idEstadoAnterior,
        int $idEstadoNuevo,
        ?int $idIntervencion = null,
        ?string $observacion = null
    ): int {
        $stmt = $this->db->prepare('
            INSERT INTO tickets_historial (id_ticket, id_usuario, id_estado_anterior, id_estado_nuevo, id_intervencion, observacion)
            VALUES (:id_ticket, :id_usuario, :id_estado_ant, :id_estado_nvo, :id_intervencion, :observacion)
        ');
        $stmt->execute([
            ':id_ticket' => $idTicket,
            ':id_usuario' => $idUsuario,
            ':id_estado_ant' => $idEstadoAnterior,
            ':id_estado_nvo' => $idEstadoNuevo,
            ':id_intervencion' => $idIntervencion,
            ':observacion' => $observacion
        ]);
        return (int)$this->db->lastInsertId();
    }

    public function findByTicket(string $idTicket): array
    {
        $stmt = $this->db->prepare('
            SELECT h.id_historial, h.id_ticket, h.id_usuario, h.observacion, h.fecha_cambio,
                   u.nombre AS usuario_nombre, u.rol AS usuario_rol,
                   ea.nombre AS estado_anterior_nombre, ea.codigo AS estado_anterior_codigo,
                   en.nombre AS estado_nuevo_nombre, en.codigo AS estado_nuevo_codigo,
                   h.id_intervencion
            FROM tickets_historial h
            JOIN usuarios u ON u.id_usuario = h.id_usuario
            JOIN estados en ON en.id_estado = h.id_estado_nuevo
            LEFT JOIN estados ea ON ea.id_estado = h.id_estado_anterior
            WHERE h.id_ticket = :id
            ORDER BY h.fecha_cambio ASC
        ');
        $stmt->execute([':id' => $idTicket]);
        return $stmt->fetchAll();
    }
}
