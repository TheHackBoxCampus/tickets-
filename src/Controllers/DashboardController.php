<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Middlewares\AuthMiddleware;
use App\Middlewares\RoleMiddleware;
use App\Services\DashboardService;
use Flight;
use Throwable;

final class DashboardController
{
    private DashboardService $dashboardService;

    public function __construct()
    {
        $this->dashboardService = new DashboardService();
    }

    public function metrics(): void
    {
        if (!AuthMiddleware::handle()) return;
        if (!RoleMiddleware::allow(['admin'])) return;

        try {
            $metricas = $this->dashboardService->getMetrics();
            Flight::json([
                'status' => 'success',
                'data' => $metricas
            ], 200);
        } catch (Throwable $e) {
            Flight::json(['status' => 'error', 'message' => $e->getMessage()], 500);
        }
    }
}
