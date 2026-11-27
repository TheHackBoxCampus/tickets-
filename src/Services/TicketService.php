<?php
declare(strict_types=1);

namespace App\Services;

use App\Config\Database;
use App\Models\ComentarioModel;
use App\Models\EstadoModel;
use App\Models\HistorialModel;
use App\Models\IntervencionModel;
use App\Models\TicketModel;
use App\Models\UsuarioModel;
use InvalidArgumentException;
use PDO;
use Ramsey\Uuid\Uuid;
use RuntimeException;

final class TicketService
{
    private TicketModel $ticketModel;
    private EstadoModel $estadoModel;
    private IntervencionModel $intervencionModel;
    private ComentarioModel $comentarioModel;
    private HistorialModel $historialModel;
    private UsuarioModel $usuarioModel;
    private S3StorageService $s3Service;
    private PDO $db;

    public function __construct()
    {
        $this->ticketModel = new TicketModel();
        $this->estadoModel = new EstadoModel();
        $this->intervencionModel = new IntervencionModel();
        $this->comentarioModel = new ComentarioModel();
        $this->historialModel = new HistorialModel();
        $this->usuarioModel = new UsuarioModel();
        $this->s3Service = new S3StorageService();
        $this->db = Database::getConnection();
    }

    public function crearTicket(
        int $idUsuarioGenerador,
        string $titulo,
        string $descripcion,
        string $prioridad,
        int $idCategoria,
        ?array $archivoImagen = null
    ): array {
        $titulo = trim($titulo);
        $descripcion = trim($descripcion);
        $prioridad = strtolower(trim($prioridad));

        if (empty($titulo)) {
            throw new InvalidArgumentException('El título del ticket es obligatorio.');
        }

        if (empty($descripcion)) {
            throw new InvalidArgumentException('La descripción del ticket es obligatoria.');
        }

        if (!in_array($prioridad, ['baja', 'media', 'alta', 'critica'], true)) {
            $prioridad = 'media';
        }

        $estadoAbierto = $this->estadoModel->findByCodigo('abierto');
        if (!$estadoAbierto) {
            throw new RuntimeException('Estado inicial "abierto" no configurado en la base de datos.');
        }

        $multimediaKey = $this->s3Service->uploadTicketImage($archivoImagen);
        $idTicket = Uuid::uuid4()->toString();

        $this->db->beginTransaction();
        try {
            $this->ticketModel->create(
                $idTicket,
                $titulo,
                $descripcion,
                $prioridad,
                $idCategoria,
                $idUsuarioGenerador,
                (int)$estadoAbierto['id_estado'],
                $multimediaKey
            );

            $this->historialModel->create(
                $idTicket,
                $idUsuarioGenerador,
                null,
                (int)$estadoAbierto['id_estado'],
                null,
                'Ticket registrado en la plataforma'
            );

            $this->db->commit();
            return $this->ticketModel->findById($idTicket) ?? [];
        } catch (\Throwable $e) {
            $this->db->rollBack();
            $this->s3Service->deleteObject($multimediaKey);
            throw new RuntimeException('Error al crear el ticket: ' . $e->getMessage(), 0, $e);
        }
    }

    public function listarTickets(array $currentUser, array $filters = []): array
    {
        $rol = $currentUser['rol'];
        $idUsuario = (int)$currentUser['id_usuario'];

        if ($rol === 'solicitante') {
            $filters['usuario_generador'] = $idUsuario;
        } elseif ($rol === 'agente') {
            $filters['encargado'] = $idUsuario;
        }
        // Admin ve todos sin forzar filtro de usuario

        return $this->ticketModel->findAll($filters);
    }

    public function obtenerDetalle(string $idTicket, array $currentUser): array
    {
        $ticket = $this->ticketModel->findById($idTicket);
        if (!$ticket) {
            throw new InvalidArgumentException('Ticket no encontrado.');
        }

        $rol = $currentUser['rol'];
        $idUsuario = (int)$currentUser['id_usuario'];

        // Control de acceso RBAC
        if ($rol === 'solicitante' && (int)$ticket['usuario_generador'] !== $idUsuario) {
            throw new RuntimeException('No tiene permisos para ver este ticket.');
        }

        if ($rol === 'agente' && (int)($ticket['encargado'] ?? 0) !== $idUsuario) {
            throw new RuntimeException('Solo puede acceder a los tickets asignados a su cargo.');
        }

        $ticket['multimedia_url'] = null;
        if (!empty($ticket['multimedia'])) {
            try {
                $ticket['multimedia_url'] = $this->s3Service->getPresignedUrl((string)$ticket['multimedia']);
            } catch (\Throwable) {
                $ticket['multimedia_url'] = null;
            }
        }
        
        return [
            'ticket' => $ticket,
            'intervenciones' => $this->intervencionModel->findByTicket($idTicket),
            'comentarios' => $this->comentarioModel->findByTicket($idTicket),
            'historial' => $this->historialModel->findByTicket($idTicket)
        ];
    }

    public function asignarAgente(string $idTicket, int $idAgente, array $adminUser): array
    {
        if ($adminUser['rol'] !== 'admin') {
            throw new RuntimeException('Solo un administrador puede asignar agentes a los tickets.');
        }

        $ticket = $this->ticketModel->findById($idTicket);
        if (!$ticket) {
            throw new InvalidArgumentException('Ticket no encontrado.');
        }

        $agente = $this->usuarioModel->findById($idAgente);
        if (!$agente || $agente['rol'] !== 'agente' || $agente['estado_cuenta'] !== 'activo') {
            throw new InvalidArgumentException('El agente seleccionado no es válido o está inactivo.');
        }

        $estadoAsignado = $this->estadoModel->findByCodigo('asignado');
        if (!$estadoAsignado) {
            throw new RuntimeException('Estado "asignado" no encontrado.');
        }

        $this->db->beginTransaction();
        try {
            $this->ticketModel->asignarEncargado($idTicket, $idAgente, (int)$estadoAsignado['id_estado']);
            $this->historialModel->create(
                $idTicket,
                (int)$adminUser['id_usuario'],
                (int)$ticket['id_estado'],
                (int)$estadoAsignado['id_estado'],
                null,
                "Ticket asignado al agente: {$agente['nombre']}"
            );

            $this->db->commit();
            return $this->obtenerDetalle($idTicket, $adminUser);
        } catch (\Throwable $e) {
            $this->db->rollBack();
            throw new RuntimeException('Error al asignar el agente: ' . $e->getMessage(), 0, $e);
        }
    }

    public function cambiarEstado(string $idTicket, string $codigoNuevoEstado, array $currentUser, ?string $observacion = null): array
    {
        $ticket = $this->ticketModel->findById($idTicket);
        if (!$ticket) {
            throw new InvalidArgumentException('Ticket no encontrado.');
        }

        $rol = $currentUser['rol'];
        $idUsuario = (int)$currentUser['id_usuario'];

        if ($rol === 'solicitante') {
            throw new RuntimeException('Los solicitantes no pueden cambiar el estado del ticket.');
        }

        if ($rol === 'agente' && (int)$ticket['encargado'] !== $idUsuario) {
            throw new RuntimeException('Solo el agente asignado puede cambiar el estado.');
        }

        $estadoNuevo = $this->estadoModel->findByCodigo($codigoNuevoEstado);
        if (!$estadoNuevo) {
            throw new InvalidArgumentException("Estado destino '{$codigoNuevoEstado}' no válido.");
        }

        // RN-20: No se puede marcar como resuelto sin intervención con es_solucion = 1
        if ($codigoNuevoEstado === 'resuelto') {
            if (!$this->intervencionModel->hasSolucion($idTicket)) {
                throw new RuntimeException('RN-20: Debe registrar al menos una intervención técnica marcada como Solución antes de resolver el ticket.');
            }
        }

        $this->db->beginTransaction();
        try {
            $this->ticketModel->updateEstado($idTicket, (int)$estadoNuevo['id_estado']);
            $this->historialModel->create(
                $idTicket,
                $idUsuario,
                (int)$ticket['id_estado'],
                (int)$estadoNuevo['id_estado'],
                null,
                $observacion ?? "Estado actualizado a {$estadoNuevo['nombre']}"
            );

            $this->db->commit();
            return $this->obtenerDetalle($idTicket, $currentUser);
        } catch (\Throwable $e) {
            $this->db->rollBack();
            throw new RuntimeException('Error al actualizar estado: ' . $e->getMessage(), 0, $e);
        }
    }

    public function registrarIntervencion(
        string $idTicket,
        array $agenteUser,
        string $tipo,
        string $descripcion,
        bool $esSolucion
    ): array {
        $ticket = $this->ticketModel->findById($idTicket);
        if (!$ticket) {
            throw new InvalidArgumentException('Ticket no encontrado.');
        }

        $rol = $agenteUser['rol'];
        $idUsuario = (int)$agenteUser['id_usuario'];

        if ($rol !== 'agente' || (int)$ticket['encargado'] !== $idUsuario) {
            throw new RuntimeException('Solo el agente técnico asignado puede registrar intervenciones.');
        }

        if ((int)$ticket['es_final'] === 1) {
            throw new RuntimeException('No se pueden registrar intervenciones en un ticket ya finalizado/resuelto.');
        }

        if (!in_array($tipo, ['diagnostico', 'avance', 'solucion'], true)) {
            throw new InvalidArgumentException('Tipo de intervención inválido (diagnostico, avance o solucion).');
        }

        $descripcion = trim($descripcion);
        if (empty($descripcion)) {
            throw new InvalidArgumentException('La descripción técnica de la intervención es obligatoria.');
        }

        $this->db->beginTransaction();
        try {
            $idIntervencion = $this->intervencionModel->create(
                $idTicket,
                $idUsuario,
                $tipo,
                $descripcion,
                $esSolucion
            );

            // Si es solución, pasar automáticamente a resuelto (RN-20)
            if ($esSolucion || $tipo === 'solucion') {
                $estadoResuelto = $this->estadoModel->findByCodigo('resuelto');
                if ($estadoResuelto) {
                    $this->ticketModel->updateEstado($idTicket, (int)$estadoResuelto['id_estado']);
                    $this->historialModel->create(
                        $idTicket,
                        $idUsuario,
                        (int)$ticket['id_estado'],
                        (int)$estadoResuelto['id_estado'],
                        $idIntervencion,
                        'Solución técnica registrada y ticket resuelto'
                    );
                }
            } else {
                // Si el ticket estaba en 'asignado', al registrar avance/diagnóstico pasa a 'en_proceso'
                if ($ticket['estado_codigo'] === 'asignado') {
                    $estadoEnProceso = $this->estadoModel->findByCodigo('en_proceso');
                    if ($estadoEnProceso) {
                        $this->ticketModel->updateEstado($idTicket, (int)$estadoEnProceso['id_estado']);
                        $this->historialModel->create(
                            $idTicket,
                            $idUsuario,
                            (int)$ticket['id_estado'],
                            (int)$estadoEnProceso['id_estado'],
                            $idIntervencion,
                            "Intervención de tipo {$tipo} registrada: inicio de atención técnica"
                        );
                    }
                } else {
                    $this->historialModel->create(
                        $idTicket,
                        $idUsuario,
                        (int)$ticket['id_estado'],
                        (int)$ticket['id_estado'],
                        $idIntervencion,
                        "Intervención de tipo {$tipo} registrada"
                    );
                }
            }

            $this->db->commit();
            return $this->obtenerDetalle($idTicket, $agenteUser);
        } catch (\Throwable $e) {
            $this->db->rollBack();
            throw new RuntimeException('Error al registrar intervención: ' . $e->getMessage(), 0, $e);
        }
    }

    public function agregarComentario(string $idTicket, array $currentUser, string $comentario): array
    {
        $ticket = $this->ticketModel->findById($idTicket);
        if (!$ticket) {
            throw new InvalidArgumentException('Ticket no encontrado.');
        }

        $rol = $currentUser['rol'];
        $idUsuario = (int)$currentUser['id_usuario'];

        // Permisos de comentarios
        if ($rol === 'solicitante') {
            if ((int)$ticket['usuario_generador'] !== $idUsuario) {
                throw new RuntimeException('No tiene permisos para comentar en este ticket.');
            }
            if ((int)$ticket['es_final'] === 1) {
                throw new RuntimeException('No se puede comentar en un ticket con estado final resuelto.');
            }
        } elseif ($rol === 'agente') {
            if ((int)$ticket['encargado'] !== $idUsuario) {
                throw new RuntimeException('Solo puede comentar en tickets asignados a su cargo.');
            }
        }

        $comentario = trim($comentario);
        if (empty($comentario)) {
            throw new InvalidArgumentException('El comentario no puede estar vacío.');
        }

        $this->comentarioModel->create($idTicket, $idUsuario, $comentario);
        return $this->comentarioModel->findByTicket($idTicket);
    }
}
