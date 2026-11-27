<?php
declare(strict_types=1);

namespace App\Models;

use App\Config\Database;
use PDO;

final class TicketModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

   public function create(
        string $idTicket,
        string $titulo,
        string $descripcion,
        string $prioridad,
        int $idCategoria,
        int $usuarioGenerador,
        int $idEstado,
        ?string $multimedia = null
    ): bool {
        $stmt = $this->db->prepare('
            INSERT INTO tickets (id_ticket, titulo, descripcion, prioridad, id_estado, id_categoria, usuario_generador, encargado, multimedia)
            VALUES (:id, :titulo, :descripcion, :prioridad, :id_estado, :id_categoria, :usuario_generador, NULL, :multimedia)
        ');
        return $stmt->execute([
            ':id' => $idTicket,
            ':titulo' => $titulo,
            ':descripcion' => $descripcion,
            ':prioridad' => $prioridad,
            ':id_estado' => $idEstado,
            ':id_categoria' => $idCategoria,
            ':usuario_generador' => $usuarioGenerador,
            ':multimedia' => $multimedia
        ]);
    }

    public function findById(string $idTicket): ?array
    {
        $stmt = $this->db->prepare('
            SELECT t.id_ticket, t.titulo, t.descripcion, t.multimedia, t.prioridad, t.fecha_creacion,
                   t.id_estado, e.codigo AS estado_codigo, e.nombre AS estado_nombre, e.es_final,
                   t.id_categoria, c.nombre AS categoria_nombre,
                   t.usuario_generador, ug.nombre AS solicitante_nombre, ug.email AS solicitante_email,
                   t.encargado, ue.nombre AS encargado_nombre, ue.email AS encargado_email
            FROM tickets t
            JOIN estados e ON e.id_estado = t.id_estado
            JOIN categorias c ON c.id_categoria = t.id_categoria
            JOIN usuarios ug ON ug.id_usuario = t.usuario_generador
            LEFT JOIN usuarios ue ON ue.id_usuario = t.encargado
            WHERE t.id_ticket = :id
            LIMIT 1
        ');
        $stmt->execute([':id' => $idTicket]);
        $res = $stmt->fetch();
        return $res ?: null;
    }

    public function findAll(array $filters = []): array
    {
        $sql = '
            SELECT t.id_ticket, t.titulo, t.prioridad, t.fecha_creacion,
                   t.id_estado, e.codigo AS estado_codigo, e.nombre AS estado_nombre, e.es_final,
                   t.id_categoria, c.nombre AS categoria_nombre,
                   t.usuario_generador, ug.nombre AS solicitante_nombre,
                   t.encargado, ue.nombre AS encargado_nombre
            FROM tickets t
            JOIN estados e ON e.id_estado = t.id_estado
            JOIN categorias c ON c.id_categoria = t.id_categoria
            JOIN usuarios ug ON ug.id_usuario = t.usuario_generador
            LEFT JOIN usuarios ue ON ue.id_usuario = t.encargado
            WHERE 1=1
        ';
        $params = [];

        if (!empty($filters['usuario_generador'])) {
            $sql .= ' AND t.usuario_generador = :ug';
            $params[':ug'] = (int)$filters['usuario_generador'];
        }

        if (!empty($filters['encargado'])) {
            $sql .= ' AND t.encargado = :enc';
            $params[':enc'] = (int)$filters['encargado'];
        }

        if (!empty($filters['id_estado'])) {
            $sql .= ' AND t.id_estado = :est';
            $params[':est'] = (int)$filters['id_estado'];
        }

        if (!empty($filters['id_categoria'])) {
            $sql .= ' AND t.id_categoria = :cat';
            $params[':cat'] = (int)$filters['id_categoria'];
        }

        $sql .= ' ORDER BY t.fecha_creacion DESC';

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll();
    }

    public function updateEstado(string $idTicket, int $idEstadoNuevo): bool
    {
        $stmt = $this->db->prepare('UPDATE tickets SET id_estado = :id_estado WHERE id_ticket = :id LIMIT 1');
        return $stmt->execute([
            ':id_estado' => $idEstadoNuevo,
            ':id' => $idTicket
        ]);
    }

    public function asignarEncargado(string $idTicket, int $idEncargado, int $idEstadoAsignado): bool
    {
        $stmt = $this->db->prepare('
            UPDATE tickets
            SET encargado = :encargado, id_estado = :id_estado
            WHERE id_ticket = :id
            LIMIT 1
        ');
        return $stmt->execute([
            ':encargado' => $idEncargado,
            ':id_estado' => $idEstadoAsignado,
            ':id' => $idTicket
        ]);
    }

    public function updateCategoriaPrioridad(string $idTicket, int $idCategoria, string $prioridad): bool
    {
        $stmt = $this->db->prepare('
            UPDATE tickets
            SET id_categoria = :id_categoria, prioridad = :prioridad
            WHERE id_ticket = :id
            LIMIT 1
        ');
        return $stmt->execute([
            ':id_categoria' => $idCategoria,
            ':prioridad' => $prioridad,
            ':id' => $idTicket
        ]);
    }
}
