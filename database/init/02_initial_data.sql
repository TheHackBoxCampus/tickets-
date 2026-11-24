-- ============================================================
-- 02_initial_data.sql
-- Datos Semilla Obligatorios y Usuario Administrador Inicial
-- ============================================================

USE `db_tickets`;

-- Estados maestros del ciclo de vida
INSERT INTO `estados` (`id_estado`, `codigo`, `nombre`, `descripcion`, `es_final`, `activo`) VALUES
(1, 'abierto', 'Abierto', 'Ticket registrado pendiente de asignación', 0, 1),
(2, 'asignado', 'Asignado', 'Ticket asignado a un agente de soporte', 0, 1),
(3, 'en_proceso', 'En proceso', 'Agente trabajando activamente en el ticket', 0, 1),
(4, 'resuelto', 'Resuelto', 'Solución registrada y atención finalizada', 1, 1)
ON DUPLICATE KEY UPDATE `nombre` = VALUES(`nombre`);

-- Categorías iniciales de soporte técnico
INSERT INTO `categorias` (`id_categoria`, `nombre`, `descripcion`, `estado`) VALUES
(1, 'Hardware', 'Problemas con componentes físicos, periféricos y equipos de cómputo', 1),
(2, 'Software', 'Incidencias con aplicaciones, programas, sistemas operativos o licencias', 1),
(3, 'Redes y Conectividad', 'Fallas de conexión a internet, VPN, Wi-Fi o cableado estructurado', 1),
(4, 'Cuentas y Accesos', 'Gestión de credenciales, permisos y altas/bajas de servicios corporativos', 1),
(5, 'Otros', 'Solicitudes y consultas generales no clasificadas en las anteriores', 1)
ON DUPLICATE KEY UPDATE `descripcion` = VALUES(`descripcion`);

-- Usuario Administrador Inicial de Arranque (Bootstrap Admin)
-- Permite iniciar sesión inmediatamente para emitir invitaciones
INSERT INTO `usuarios` (`id_usuario`, `nombre`, `email`, `google_id`, `rol`, `estado_cuenta`) VALUES
(1, 'Administrador del Sistema', 'admin@helpdesk.local', 'bootstrap_admin_sub_001', 'admin', 'activo')
ON DUPLICATE KEY UPDATE `rol` = 'admin';
