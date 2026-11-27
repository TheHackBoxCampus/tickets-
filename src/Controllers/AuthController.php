<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Middlewares\CsrfMiddleware;
use App\Services\AuthService;
use Flight;
use Throwable;

final class AuthController
{
    private AuthService $authService;

    public function __construct()
    {
        $this->authService = new AuthService();
    }

    public function me(): void
    {
        AuthService::startSession();
        $user = $_SESSION['user'] ?? null;

        if (!$user) {
            Flight::json([
                'status' => 'error',
                'authenticated' => false,
                'message' => 'No hay sesión activa'
            ], 401);
            return;
        }

        Flight::json([
            'status' => 'success',
            'authenticated' => true,
            'user' => $user,
            'csrf_token' => CsrfMiddleware::getToken()
        ], 200);
    }

    public function csrf(): void
    {
        AuthService::startSession();
        Flight::json([
            'status' => 'success',
            'csrf_token' => CsrfMiddleware::getToken()
        ], 200);
    }

    /**
     * Extrae el token de invitación desde la cabecera Authorization: Bearer <token>.
     */
    private function extractBearerToken(): ?string
    {
        $headers = function_exists('getallheaders') ? getallheaders() : [];
        $authHeader = $headers['Authorization']
            ?? $headers['authorization']
            ?? ($_SERVER['HTTP_AUTHORIZATION'] ?? null)
            ?? ($_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null);

        if (!is_string($authHeader)) {
            return null;
        }

        if (preg_match('/^\s*Bearer\s+(\S+)\s*$/i', $authHeader, $matches) === 1) {
            return trim($matches[1]);
        }

        return null;
    }

    /**
     * Retorna la URL de Google OAuth para que el cliente redirija.
     */
    public function googleUrl(): void
    {
        $bearerToken = $this->extractBearerToken();
        $queryToken = Flight::request()->query['token'] ?? null;
        $token = $bearerToken ?: ($queryToken ? trim((string)$queryToken) : null);

        try {
            $url = $this->authService->getGoogleAuthUrl($token);
            Flight::json([
                'status' => 'success',
                'url' => $url
            ], 200);
        } catch (Throwable $e) {
            $isNotConfigured = str_contains($e->getMessage(), 'GOOGLE_NOT_CONFIGURED');
            Flight::json([
                'status' => 'error',
                'code' => $isNotConfigured ? 'GOOGLE_NOT_CONFIGURED' : 'AUTH_ERROR',
                'message' => $e->getMessage()
            ], $isNotConfigured ? 200 : 400);
        }
    }

    /**
     * Redirige directamente al flujo de consentimiento de Google.
     */
    public function googleRedirect(): void
    {
        $token = Flight::request()->query['token'] ?? null;

        try {
            $url = $this->authService->getGoogleAuthUrl($token ? (string)$token : null);
            Flight::redirect($url, 302);
        } catch (Throwable $e) {
            Flight::redirect('/index.html?error=' . urlencode($e->getMessage()), 302);
        }
    }

    /**
     * Recibe la redirección de Google con el código de autorización.
     */
    public function googleCallback(): void
    {
        $query = Flight::request()->query;
        $code = (string)($query['code'] ?? '');
        $state = (string)($query['state'] ?? '');
        $error = (string)($query['error'] ?? '');

        if (!empty($error)) {
            Flight::redirect('/index.html?error=' . urlencode("Google OAuth denegado: {$error}"), 302);
            return;
        }

        if (empty($code)) {
            Flight::redirect('/index.html?error=' . urlencode('Código de autorización de Google no recibido.'), 302);
            return;
        }

        try {
            $this->authService->handleGoogleCallback($code, !empty($state) ? $state : null);
            Flight::redirect('/dashboard.html', 302);
        } catch (Throwable $e) {
            Flight::redirect('/index.html?error=' . urlencode($e->getMessage()), 302);
        }
    }

    public function googleLogin(): void
    {
        $data = Flight::request()->data->getData();
        $idToken = trim((string)($data['credential'] ?? ''));
        $bearerToken = $this->extractBearerToken();
        $bodyToken = !empty($data['invitation_token']) ? trim((string)$data['invitation_token']) : null;
        $invitationToken = $bearerToken ?: $bodyToken;

        if (empty($idToken)) {
            Flight::json([
                'status' => 'error',
                'message' => 'Token de credencial de Google requerido'
            ], 400);
            return;
        }

        try {
            $result = $this->authService->authenticateGoogle($idToken, $invitationToken);
            Flight::json([
                'status' => 'success',
                'message' => 'Autenticación exitosa',
                'data' => $result
            ], 200);
        } catch (Throwable $e) {
            $code = $e->getCode() >= 400 && $e->getCode() < 600 ? (int)$e->getCode() : 400;
            Flight::json([
                'status' => 'error',
                'message' => $e->getMessage()
            ], $code);
        }
    }

    public function devLogin(): void
    {
        $data = Flight::request()->data->getData();
        $identifier = trim((string)($data['identifier'] ?? 'admin@helpdesk.local'));

        if (empty($identifier)) {
            Flight::json([
                'status' => 'error',
                'message' => 'Identificador requerido'
            ], 400);
            return;
        }

        try {
            $result = $this->authService->devLogin($identifier);
            Flight::json([
                'status' => 'success',
                'message' => 'Inicio de sesión de desarrollo exitoso',
                'data' => $result
            ], 200);
        } catch (Throwable $e) {
            Flight::json([
                'status' => 'error',
                'message' => $e->getMessage()
            ], 400);
        }
    }

    public function logout(): void
    {
        $this->authService->logout();
        Flight::json([
            'status' => 'success',
            'message' => 'Sesión finalizada exitosamente'
        ], 200);
    }
}
