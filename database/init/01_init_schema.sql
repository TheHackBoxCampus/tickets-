-- ============================================================
-- 01_init_schema.sql
-- Base de Datos: db_tickets
-- Charset: utf8mb4 | Collation: utf8mb4_unicode_ci | Motor: InnoDB
-- ============================================================

CREATE DATABASE IF NOT EXISTS `db_tickets`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `db_tickets`;

-- 1. Tabla de Estados
CREATE TABLE IF NOT EXISTS `estados` (
  `id_estado` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(32) NOT NULL,
  `nombre` VARCHAR(64) NOT NULL,
  `descripcion` TEXT NULL,
  `es_final` BOOLEAN NOT NULL DEFAULT FALSE,
  `activo` BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (`id_estado`),
  UNIQUE KEY `uk_estados_codigo` (`codigo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tabla de Categorías
CREATE TABLE IF NOT EXISTS `categorias` (
  `id_categoria` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nombre` VARCHAR(64) NOT NULL,
  `descripcion` TEXT NULL,
  `estado` BOOLEAN NOT NULL DEFAULT TRUE,
  `fecha_creacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_categoria`),
  UNIQUE KEY `uk_categorias_nombre` (`nombre`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tabla de Usuarios
CREATE TABLE IF NOT EXISTS `usuarios` (
  `id_usuario` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nombre` VARCHAR(128) NOT NULL,
  `email` VARCHAR(128) NOT NULL,
  `google_id` VARCHAR(255) NOT NULL,
  `rol` ENUM('admin', 'agente', 'solicitante') NOT NULL,
  `estado_cuenta` ENUM('activo', 'inactivo') NOT NULL DEFAULT 'activo',
  `fecha_registro` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_usuario`),
  UNIQUE KEY `uk_usuarios_email` (`email`),
  UNIQUE KEY `uk_usuarios_google_id` (`google_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Tabla de Invitaciones
CREATE TABLE IF NOT EXISTS `invitaciones` (
  `id_invitacion` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_usuario` INT UNSIGNED NOT NULL,
  `email` VARCHAR(128) NOT NULL,
  `rol` ENUM('admin', 'agente', 'solicitante') NOT NULL,
  `token_id` VARCHAR(255) NOT NULL,
  `estado_invitacion` ENUM('pendiente', 'utilizada', 'expirada', 'revocada') NOT NULL DEFAULT 'pendiente',
  `fecha_invitacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_expiracion` TIMESTAMP NOT NULL,
  PRIMARY KEY (`id_invitacion`),
  UNIQUE KEY `uk_invitaciones_token_id` (`token_id`),
  KEY `idx_invitaciones_email` (`email`),
  KEY `idx_invitaciones_usuario` (`id_usuario`),
  CONSTRAINT `fk_invitaciones_usuario`
    FOREIGN KEY (`id_usuario`)
    REFERENCES `usuarios` (`id_usuario`)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Tabla de Tickets
CREATE TABLE IF NOT EXISTS `tickets` (
  `id_ticket` CHAR(36) NOT NULL,
  `titulo` VARCHAR(128) NOT NULL,
  `descripcion` TEXT NOT NULL,
  `prioridad` ENUM('baja', 'media', 'alta', 'critica') NOT NULL DEFAULT 'media',
  `id_estado` INT UNSIGNED NOT NULL,
  `id_categoria` INT UNSIGNED NOT NULL,
  `usuario_generador` INT UNSIGNED NOT NULL,
  `encargado` INT UNSIGNED NULL,
  `multimedia` VARCHAR(255) NULL DEFAULT NULL,
  `fecha_creacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_ticket`),
  KEY `idx_tickets_estado` (`id_estado`),
  KEY `idx_tickets_categoria` (`id_categoria`),
  KEY `idx_tickets_generador` (`usuario_generador`),
  KEY `idx_tickets_encargado` (`encargado`),
  CONSTRAINT `fk_tickets_estado`
    FOREIGN KEY (`id_estado`)
    REFERENCES `estados` (`id_estado`)
    ON UPDATE CASCADE,
  CONSTRAINT `fk_tickets_categoria`
    FOREIGN KEY (`id_categoria`)
    REFERENCES `categorias` (`id_categoria`)
    ON UPDATE CASCADE,
  CONSTRAINT `fk_tickets_generador`
    FOREIGN KEY (`usuario_generador`)
    REFERENCES `usuarios` (`id_usuario`)
    ON UPDATE CASCADE,
  CONSTRAINT `fk_tickets_encargado`
    FOREIGN KEY (`encargado`)
    REFERENCES `usuarios` (`id_usuario`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Tabla de Intervenciones
CREATE TABLE IF NOT EXISTS `intervenciones` (
  `id_intervencion` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_ticket` CHAR(36) NOT NULL,
  `encargado_ticket` INT UNSIGNED NOT NULL,
  `tipo` ENUM('diagnostico', 'avance', 'solucion') NOT NULL,
  `descripcion` TEXT NOT NULL,
  `es_solucion` BOOLEAN NOT NULL DEFAULT FALSE,
  `fecha_intervencion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_intervencion`),
  KEY `idx_intervenciones_ticket` (`id_ticket`),
  KEY `idx_intervenciones_encargado` (`encargado_ticket`),
  CONSTRAINT `fk_intervenciones_ticket`
    FOREIGN KEY (`id_ticket`)
    REFERENCES `tickets` (`id_ticket`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_intervenciones_encargado`
    FOREIGN KEY (`encargado_ticket`)
    REFERENCES `usuarios` (`id_usuario`)
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Tabla de Comentarios
CREATE TABLE IF NOT EXISTS `comentarios` (
  `id_comentario` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_ticket` CHAR(36) NOT NULL,
  `id_usuario` INT UNSIGNED NOT NULL,
  `comentario` TEXT NOT NULL,
  `fecha_creacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_actualizacion` TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_comentario`),
  KEY `idx_comentarios_ticket` (`id_ticket`),
  KEY `idx_comentarios_usuario` (`id_usuario`),
  CONSTRAINT `fk_comentarios_ticket`
    FOREIGN KEY (`id_ticket`)
    REFERENCES `tickets` (`id_ticket`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_comentarios_usuario`
    FOREIGN KEY (`id_usuario`)
    REFERENCES `usuarios` (`id_usuario`)
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Tabla de Historial de Tickets (Auditoría inmutable)
CREATE TABLE IF NOT EXISTS `tickets_historial` (
  `id_historial` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_ticket` CHAR(36) NOT NULL,
  `id_usuario` INT UNSIGNED NOT NULL,
  `id_estado_anterior` INT UNSIGNED NULL,
  `id_estado_nuevo` INT UNSIGNED NOT NULL,
  `id_intervencion` INT UNSIGNED NULL,
  `observacion` VARCHAR(255) NULL,
  `fecha_cambio` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_historial`),
  KEY `idx_historial_ticket` (`id_ticket`),
  KEY `idx_historial_usuario` (`id_usuario`),
  KEY `idx_historial_estado_ant` (`id_estado_anterior`),
  KEY `idx_historial_estado_nvo` (`id_estado_nuevo`),
  KEY `idx_historial_intervencion` (`id_intervencion`),
  CONSTRAINT `fk_historial_ticket`
    FOREIGN KEY (`id_ticket`)
    REFERENCES `tickets` (`id_ticket`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_historial_usuario`
    FOREIGN KEY (`id_usuario`)
    REFERENCES `usuarios` (`id_usuario`)
    ON UPDATE CASCADE,
  CONSTRAINT `fk_historial_estado_ant`
    FOREIGN KEY (`id_estado_anterior`)
    REFERENCES `estados` (`id_estado`)
    ON DELETE SET NULL
    ON UPDATE CASCADE,
  CONSTRAINT `fk_historial_estado_nvo`
    FOREIGN KEY (`id_estado_nuevo`)
    REFERENCES `estados` (`id_estado`)
    ON UPDATE CASCADE,
  CONSTRAINT `fk_historial_intervencion`
    FOREIGN KEY (`id_intervencion`)
    REFERENCES `intervenciones` (`id_intervencion`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
