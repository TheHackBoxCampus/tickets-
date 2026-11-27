<?php
declare(strict_types=1);

namespace App\Controllers;
use App\Middlewares\AuthMiddleware;
use App\Middlewares\RoleMiddleware;
use App\Services\TicketService;
use App\Services\TicketPdfService;
use Flight;
use Throwable;

final class TicketController
{
    private TicketService $ticketService;

    public function __construct()
    {
        $this->ticketService = new TicketService();
    }

    public function index(): void
    {
        if (!AuthMiddleware::handle()) return;

        $currentUser = Flight::get('currentUser');
        $query = Flight::request()->query->getData();

        try {
            $tickets = $this->ticketService->listarTickets($currentUser, $query);
            Flight::json([
                'status' => 'success',
                'data' => $tickets
            ], 200);
        } catch (Throwable $e) {
            Flight::json(['status' => 'error', 'message' => $e->getMessage()], 500);
        }
    }

    public function store(): void
    {
        if (!AuthMiddleware::handle()) return;

        $currentUser = Flight::get('currentUser');
        $data = Flight::request()->data->getData() ?: $_POST;

        $titulo = (string)($data['titulo'] ?? '');
        $descripcion = (string)($data['descripcion'] ?? '');
        $prioridad = (string)($data['prioridad'] ?? 'media');
        $idCategoria = (int)($data['id_categoria'] ?? 0);
        $archivoImagen = $_FILES['imagen'] ?? null;

        if ($idCategoria <= 0) {
            Flight::json(['status' => 'error', 'message' => 'Debe seleccionar una categoría válida'], 400);
            return;
        }

        try {
            $ticket = $this->ticketService->crearTicket(
                (int)$currentUser['id_usuario'],
                $titulo,
                $descripcion,
                $prioridad,
                $idCategoria,
                $archivoImagen
            );
            Flight::json([
                'status' => 'success',
                'message' => 'Ticket creado exitosamente',
                'data' => $ticket
            ], 201);
        } catch (Throwable $e) {
            Flight::json(['status' => 'error', 'message' => $e->getMessage()], 400);
        }
    }

    public function show(string $id): void
    {
        if (!AuthMiddleware::handle()) return;

        $currentUser = Flight::get('currentUser');

        try {
            $detalle = $this->ticketService->obtenerDetalle($id, $currentUser);
            Flight::json([
                'status' => 'success',
                'data' => $detalle
            ], 200);
        } catch (Throwable $e) {
            $code = str_contains($e->getMessage(), 'permisos') ? 403 : 404;
            Flight::json(['status' => 'error', 'message' => $e->getMessage()], $code);
        }
    }

    public function asignar(string $id): void
    {
        if (!AuthMiddleware::handle()) return;
        if (!RoleMiddleware::allow(['admin'])) return;

        $adminUser = Flight::get('currentUser');
        $data = Flight::request()->data->getData();
        $idAgente = (int)($data['id_agente'] ?? 0);

        if ($idAgente <= 0) {
            Flight::json(['status' => 'error', 'message' => 'ID de agente requerido'], 400);
            return;
        }

        try {
            $detalle = $this->ticketService->asignarAgente($id, $idAgente, $adminUser);
            Flight::json([
                'status' => 'success',
                'message' => 'Agente asignado exitosamente',
                'data' => $detalle
            ], 200);
        } catch (Throwable $e) {
            Flight::json(['status' => 'error', 'message' => $e->getMessage()], 400);
        }
    }

    public function cambiarEstado(string $id): void
    {
        if (!AuthMiddleware::handle()) return;
        if (!RoleMiddleware::allow(['admin', 'agente'])) return;

        $currentUser = Flight::get('currentUser');
        $data = Flight::request()->data->getData();
        $nuevoEstado = trim((string)($data['estado'] ?? ''));
        $observacion = !empty($data['observacion']) ? trim((string)$data['observacion']) : null;

        if (empty($nuevoEstado)) {
            Flight::json(['status' => 'error', 'message' => 'El código de estado es obligatorio'], 400);
            return;
        }

        try {
            $detalle = $this->ticketService->cambiarEstado($id, $nuevoEstado, $currentUser, $observacion);
            Flight::json([
                'status' => 'success',
                'message' => 'Estado del ticket actualizado exitosamente',
                'data' => $detalle
            ], 200);
        } catch (Throwable $e) {
            Flight::json(['status' => 'error', 'message' => $e->getMessage()], 400);
        }
    }

    public function intervenir(string $id): void
    {
        if (!AuthMiddleware::handle()) return;
        if (!RoleMiddleware::allow(['agente'])) return;

        $agenteUser = Flight::get('currentUser');
        $data = Flight::request()->data->getData();

        $tipo = trim((string)($data['tipo'] ?? 'avance'));
        $descripcion = trim((string)($data['descripcion'] ?? ''));
        $esSolucion = (bool)($data['es_solucion'] ?? ($tipo === 'solucion'));

        try {
            $detalle = $this->ticketService->registrarIntervencion(
                $id,
                $agenteUser,
                $tipo,
                $descripcion,
                $esSolucion
            );
            Flight::json([
                'status' => 'success',
                'message' => 'Intervención técnica registrada exitosamente',
                'data' => $detalle
            ], 201);
        } catch (Throwable $e) {
            Flight::json(['status' => 'error', 'message' => $e->getMessage()], 400);
        }
    }

    public function comentar(string $id): void
    {
        if (!AuthMiddleware::handle()) return;

        $currentUser = Flight::get('currentUser');
        $data = Flight::request()->data->getData();
        $comentario = (string)($data['comentario'] ?? '');

        try {
            $comentarios = $this->ticketService->agregarComentario($id, $currentUser, $comentario);
            Flight::json([
                'status' => 'success',
                'message' => 'Comentario publicado',
                'data' => $comentarios
            ], 201);
        } catch (Throwable $e) {
            Flight::json(['status' => 'error', 'message' => $e->getMessage()], 400);
        }
    }
    
    public function descargarPdf(string $id): void
    {
        if (!AuthMiddleware::handle()) return;

        $currentUser = Flight::get('currentUser');

        try {
            $detalle = $this->ticketService->obtenerDetalle($id, $currentUser);
            $pdfService = new TicketPdfService();
            $pdfBinary = $pdfService->generarHistorialPdf($detalle);
            $shortCode = 'HD-' . strtoupper(substr($id, 0, 6));

            header('Content-Type: application/pdf');
            header('Content-Disposition: attachment; filename="ticket-' . $shortCode . '-historial.pdf"');
            header('Content-Length: ' . strlen($pdfBinary));
            header('Cache-Control: private, max-age=0, must-revalidate');
            echo $pdfBinary;
            exit;
        } catch (Throwable $e) {
            $code = str_contains($e->getMessage(), 'permisos') ? 403 : 400;
            Flight::json(['status' => 'error', 'message' => $e->getMessage()], $code);
        }
    }
}
