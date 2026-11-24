<?php
declare(strict_types=1);

namespace App\Services;

use App\Config\Database;
use PDO;

final class DashboardService
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    public function getMetrics(): array
    {
        // 1. Conteo total de tickets
        $stmtTotal = $this->db->query('SELECT COUNT(*) FROM tickets');
        $totalTickets = (int)$stmtTotal->fetchColumn();

        // 2. Conteo por estado
        $stmtEstados = $this->db->query('
            SELECT e.codigo, e.nombre, COUNT(t.id_ticket) AS total
            FROM estados e
            LEFT JOIN tickets t ON t.id_estado = e.id_estado
            GROUP BY e.id_estado, e.codigo, e.nombre
            ORDER BY e.id_estado ASC
        ');
        $porEstado = $stmtEstados->fetchAll();

        // 3. Conteo por prioridad
        $stmtPrioridad = $this->db->query('
            SELECT prioridad, COUNT(*) AS total
            FROM tickets
            GROUP BY prioridad
        ');
        $porPrioridad = $stmtPrioridad->fetchAll();

        // 4. Conteo por categoría
        $stmtCategorias = $this->db->query('
            SELECT c.nombre, COUNT(t.id_ticket) AS total
            FROM categorias c
            LEFT JOIN tickets t ON t.id_categoria = c.id_categoria
            GROUP BY c.id_categoria, c.nombre
            ORDER BY total DESC
        ');
        $porCategoria = $stmtCategorias->fetchAll();

        // 5. Total de usuarios e invitaciones pendientes
        $stmtUsuarios = $this->db->query('SELECT COUNT(*) FROM usuarios WHERE estado_cuenta = "activo"');
        $totalUsuariosActivos = (int)$stmtUsuarios->fetchColumn();

        $stmtInvitaciones = $this->db->query('SELECT COUNT(*) FROM invitaciones WHERE estado_invitacion = "pendiente" AND fecha_expiracion > NOW()');
        $totalInvitacionesPendientes = (int)$stmtInvitaciones->fetchColumn();

        return [
            'total_tickets' => $totalTickets,
            'usuarios_activos' => $totalUsuariosActivos,
            'invitaciones_pendientes' => $totalInvitacionesPendientes,
            'por_estado' => $porEstado,
            'por_prioridad' => $porPrioridad,
            'por_categoria' => $porCategoria
        ];
    }
}
