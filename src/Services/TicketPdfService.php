<?php
declare(strict_types=1);

namespace App\Services;

use Dompdf\Dompdf;
use Dompdf\Options;

final class TicketPdfService
{
    private function esc(mixed $value): string
    {
        return htmlspecialchars((string)($value ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    public function generarHistorialPdf(array $detalle): string
    {
        $ticket = $detalle['ticket'] ?? [];
        $historial = $detalle['historial'] ?? [];
        $intervenciones = $detalle['intervenciones'] ?? [];

        $shortCode = 'HD-' . strtoupper(substr((string)($ticket['id_ticket'] ?? '000000'), 0, 6));
        $generadoEn = date('d/m/Y H:i:s');

        $filasHistorial = '';
        if (empty($historial)) {
            $filasHistorial = '<tr><td colspan="5" style="text-align:center;color:#64748b;">Sin registros en el historial.</td></tr>';
        } else {
            foreach ($historial as $idx => $h) {
                $fecha = $this->esc($h['fecha_cambio'] ?? '');
                $anterior = $this->esc($h['estado_anterior_nombre'] ?? 'Inicio');
                $nuevo = $this->esc($h['estado_nuevo_nombre'] ?? '');
                $usuario = $this->esc($h['usuario_nombre'] ?? 'Sistema');
                $obs = $this->esc($h['observacion'] ?? '—');

                $filasHistorial .= "
                    <tr>
                        <td>" . ($idx + 1) . "</td>
                        <td>{$fecha}</td>
                        <td>{$anterior}</td>
                        <td><strong>{$nuevo}</strong></td>
                        <td>{$usuario}<br><span style=\"color:#64748b;font-size:10px;\">{$obs}</span></td>
                    </tr>
                ";
            }
        }

        $bloqueIntervenciones = '';
        if (!empty($intervenciones)) {
            $itemsInt = '';
            foreach ($intervenciones as $i) {
                $tipo = $this->esc(ucfirst((string)($i['tipo'] ?? 'avance')));
                $encargado = $this->esc($i['encargado_nombre'] ?? '');
                $fechaInt = $this->esc($i['fecha_intervencion'] ?? '');
                $descInt = nl2br($this->esc($i['descripcion'] ?? ''));
                $tagSol = ((int)($i['es_solucion'] ?? 0) === 1) ? ' [SOLUCIÓN DEFINITIVA]' : '';

                $itemsInt .= "
                    <div class=\"box\">
                        <div class=\"meta\">{$tipo}{$tagSol} · {$encargado} · {$fechaInt}</div>
                        <div class=\"text\">{$descInt}</div>
                    </div>
                ";
            }

            $bloqueIntervenciones = "
                <h2>Intervenciones Técnicas (" . count($intervenciones) . ")</h2>
                {$itemsInt}
            ";
        }

        $html = '<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<style>
  body { font-family: "DejaVu Sans", sans-serif; font-size: 11px; color: #1e293b; line-height: 1.45; }
  .header { border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 16px; }
  .header h1 { margin: 0; font-size: 16px; color: #0f172a; }
  .header p { margin: 3px 0 0; font-size: 10px; color: #64748b; }
  h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.4px; color: #334155; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin: 18px 0 8px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background-color: #f1f5f9; font-weight: bold; font-size: 10px; color: #334155; }
  .grid-label { width: 22%; background-color: #f8fafc; font-weight: bold; color: #475569; }
  .box { border: 1px solid #cbd5e1; background: #f8fafc; padding: 8px 10px; border-radius: 4px; margin-bottom: 8px; }
  .meta { font-size: 10px; font-weight: bold; color: #475569; margin-bottom: 4px; }
  .text { font-size: 11px; color: #1e293b; }
  .footer { margin-top: 24px; font-size: 9px; color: #94a3b8; text-align: right; border-top: 1px solid #e2e8f0; padding-top: 6px; }
</style>
</head>
<body>
  <div class="header">
    <h1>HelpDesk Soporte — Historial de Ticket ' . $this->esc($shortCode) . '</h1>
    <p>UUID: ' . $this->esc($ticket['id_ticket'] ?? '') . ' · Generado el ' . $this->esc($generadoEn) . '</p>
  </div>

  <h2>Información General del Ticket</h2>
  <table>
    <tr>
      <td class="grid-label">Título</td>
      <td colspan="3"><strong>' . $this->esc($ticket['titulo'] ?? '') . '</strong></td>
    </tr>
    <tr>
      <td class="grid-label">Estado Actual</td>
      <td>' . $this->esc($ticket['estado_nombre'] ?? '') . '</td>
      <td class="grid-label">Prioridad</td>
      <td>' . $this->esc(ucfirst((string)($ticket['prioridad'] ?? ''))) . '</td>
    </tr>
    <tr>
      <td class="grid-label">Categoría</td>
      <td>' . $this->esc($ticket['categoria_nombre'] ?? '') . '</td>
      <td class="grid-label">Fecha Creación</td>
      <td>' . $this->esc($ticket['fecha_creacion'] ?? '') . '</td>
    </tr>
    <tr>
      <td class="grid-label">Solicitante</td>
      <td>' . $this->esc($ticket['solicitante_nombre'] ?? '') . '</td>
      <td class="grid-label">Agente Asignado</td>
      <td>' . $this->esc($ticket['encargado_nombre'] ?? 'Sin asignar') . '</td>
    </tr>
  </table>

  <div class="box">
    <div class="meta">Descripción del incidente</div>
    <div class="text">' . nl2br($this->esc($ticket['descripcion'] ?? '')) . '</div>
  </div>

  <h2>Historial de Estados y Auditoría</h2>
  <table>
    <thead>
      <tr>
        <th style="width:5%;">#</th>
        <th style="width:19%;">Fecha / Hora</th>
        <th style="width:18%;">Estado Anterior</th>
        <th style="width:18%;">Estado Nuevo</th>
        <th style="width:40%;">Responsable y Observación</th>
      </tr>
    </thead>
    <tbody>
      ' . $filasHistorial . '
    </tbody>
  </table>

  ' . $bloqueIntervenciones . '

  <div class="footer">Documento generado automáticamente por HelpDesk Soporte</div>
</body>
</html>';

        $options = new Options();
        $options->set('defaultFont', 'DejaVu Sans');
        $options->set('isRemoteEnabled', false);

        $dompdf = new Dompdf($options);
        $dompdf->loadHtml($html, 'UTF-8');
        $dompdf->setPaper('A4', 'portrait');
        $dompdf->render();

        return $dompdf->output();
    }
}