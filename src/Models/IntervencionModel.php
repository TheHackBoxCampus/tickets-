<?php
declare(strict_types=1);

namespace App\Models;

use App\Config\Database;
use PDO;

final class IntervencionModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    public function create(string $idTicket, int $encargadoTicket, string $tipo, string $descripcion, bool $esSolucion): int
    {
        $stmt = $this->db->prepare('
            INSERT INTO intervenciones (id_ticket, encargado_ticket, tipo, descripcion, es_solucion)
            VALUES (:id_ticket, :encargado_ticket, :tipo, :descripcion, :es_solucion)
        ');
        $stmt->execute([
            ':id_ticket' => $idTicket,
            ':encargado_ticket' => $encargadoTicket,
            ':tipo' => $tipo,
            ':descripcion' => $descripcion,
            ':es_solucion' => $esSolucion ? 1 : 0
        ]);
        return (int)$this->db->lastInsertId();
    }

    public function findByTicket(string $idTicket): array
    {
        $stmt = $this->db->prepare('
            SELECT i.id_intervencion, i.id_ticket, i.encargado_ticket, i.tipo, i.descripcion,
                   i.es_solucion, i.fecha_intervencion,
                   u.nombre AS encargado_nombre, u.email AS encargado_email
            FROM intervenciones i
            JOIN usuarios u ON u.id_usuario = i.encargado_ticket
            WHERE i.id_ticket = :id
            ORDER BY i.fecha_intervencion ASC
        ');
        $stmt->execute([':id' => $idTicket]);
        return $stmt->fetchAll();
    }

    public function hasSolucion(string $idTicket): bool
    {
        $stmt = $this->db->prepare('SELECT COUNT(*) FROM intervenciones WHERE id_ticket = :id AND es_solucion = 1');
        $stmt->execute([':id' => $idTicket]);
        return ((int)$stmt->fetchColumn()) > 0;
    }
}
