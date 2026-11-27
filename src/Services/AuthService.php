<?php
declare(strict_types=1);

namespace App\Services;

use App\Config\Env;
use App\Middlewares\CsrfMiddleware;
use App\Models\InvitacionModel;
use App\Models\UsuarioModel;
use Google_Client;
use InvalidArgumentException;
use RuntimeException;

final class AuthService
{
    private UsuarioModel $usuarioModel;
    private InvitacionModel $invitacionModel;

    public function __construct()
    {
        $this->usuarioModel = new UsuarioModel();
        $this->invitacionModel = new InvitacionModel();
    }

    /**
     * Inicia o retoma la sesión segura con los parámetros de configuración.
     */
    public static function startSession(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }

        $sessionName = Env::get('SESSION_NAME', 'helpdesk_sid');
        $lifetime = (int)Env::get('SESSION_LIFETIME', '28800');

        session_name($sessionName);
        session_set_cookie_params([
            'lifetime' => $lifetime,
            'path' => '/',
            'domain' => '',
            'secure' => false,
            'httponly' => true,
            'samesite' => 'Lax'
        ]);

        session_start();
        CsrfMiddleware::getToken();
    }

    private function getGoogleClient(): Google_Client
    {
        $clientId = Env::get('GOOGLE_CLIENT_ID');
        $clientSecret = Env::get('GOOGLE_CLIENT_SECRET');

        if (empty($clientId) || $clientId === 'tu-client-id.apps.googleusercontent.com' || empty($clientSecret) || $clientSecret === 'tu-client-secret') {
            throw new RuntimeException('GOOGLE_NOT_CONFIGURED: Google OAuth no está configurado. Debes ingresar tus credenciales reales de Google Cloud Console en el archivo .env.');
        }

        $redirectUri = Env::get('GOOGLE_REDIRECT_URI', 'http://localhost:8080/api/v1/auth/google-callback');

        $client = new Google_Client();
        $client->setClientId($clientId);
        $client->setClientSecret($clientSecret);
        $client->setRedirectUri($redirectUri);
        $client->addScope('openid');
        $client->addScope('email');
        $client->addScope('profile');
        $client->setPrompt('select_account');
        
        return $client;
    }

    /**
     * Genera la URL de autorización de Google para redirección OAuth 2.0 / OpenID Connect.
     */
    public function getGoogleAuthUrl(?string $rawInvitationToken = null): string
    {
        self::startSession();
        $client = $this->getGoogleClient();

        $stateData = [
            'nonce' => bin2hex(random_bytes(8))
        ];

        if (!empty($rawInvitationToken)) {
            $_SESSION['pending_invitation_token'] = trim($rawInvitationToken);
        } else {
            unset($_SESSION['pending_invitation_token']);
        }

        $client->setState(rtrim(strtr(base64_encode((string)json_encode($stateData)), '+/', '-_'), '='));

        return $client->createAuthUrl();
    }

    /**
     * Maneja el callback de Google tras el consentimiento del usuario.
     */
    public function handleGoogleCallback(string $code, ?string $rawState = null): array
    {
        self::startSession();

        $client = $this->getGoogleClient();
        $token = $client->fetchAccessTokenWithAuthCode($code);

        if (!empty($token['error'])) {
            throw new RuntimeException('Error de Google OAuth: ' . ($token['error_description'] ?? $token['error']));
        }

        $idToken = $token['id_token'] ?? null;
        if (empty($idToken)) {
            throw new RuntimeException('Google no retornó un id_token válido.');
        }

        $invitationToken = $_SESSION['pending_invitation_token'] ?? null;
        unset($_SESSION['pending_invitation_token']);

        if (empty($invitationToken) && !empty($rawState)) {
            $decodedJson = base64_decode(strtr($rawState, '-_', '+/'), true);
            if ($decodedJson !== false) {
                $decodedState = json_decode($decodedJson, true);
                if (is_array($decodedState) && !empty($decodedState['token'])) {
                    $invitationToken = (string)$decodedState['token'];
                }
            }
        }

        $payload = $client->verifyIdToken($idToken);
        if (!$payload) {
            throw new InvalidArgumentException('El token de Google no pudo ser verificado.');
        }

        return $this->processGooglePayload($payload, is_string($invitationToken) ? $invitationToken : null);
    }

    /**
     * Autenticación vía ID Token directo (API / GIS).
     */
    public function authenticateGoogle(string $idToken, ?string $rawInvitationToken = null): array
    {
        self::startSession();

        $client = $this->getGoogleClient();
        $payload = $client->verifyIdToken($idToken);

        if (!$payload) {
            throw new InvalidArgumentException('El token de Google es inválido o ha expirado.');
        }

        return $this->processGooglePayload($payload, $rawInvitationToken);
    }

    /**
     * Procesa los claims de Google y aplica reglas de negocio de acceso cerrado (RN-01 a RN-04).
     */
    private function processGooglePayload(array $payload, ?string $rawInvitationToken = null): array
    {
        $googleId = (string)$payload['sub'];
        $email = strtolower((string)$payload['email']);
        $name = (string)($payload['name'] ?? $email);

        // 1. Verificar si el usuario ya existe por google_id
        $user = $this->usuarioModel->findByGoogleId($googleId);

        // 2. Si no existe por google_id, verificar si existe por email (ej. creado por seed)
        if (!$user) {
            $userByEmail = $this->usuarioModel->findByEmail($email);
            if ($userByEmail) {
                $this->usuarioModel->updateGoogleId((int)$userByEmail['id_usuario'], $googleId);
                $user = $this->usuarioModel->findById((int)$userByEmail['id_usuario']);
            }
        }

        // 3. Si aún no existe, validar invitación obligatoria (RN-01)
        if (!$user) {
            if (empty($rawInvitationToken)) {
                throw new InvalidArgumentException('Acceso restringido (RN-01). Para registrarse en HelpDesk requiere un token de invitación válido.');
            }

            $tokenHash = hash('sha256', trim($rawInvitationToken));
            $invitacion = $this->invitacionModel->findValidPending($email, $tokenHash);

            if (!$invitacion) {
                throw new InvalidArgumentException('La invitación es inválida, ha expirado o no coincide con este correo de Google.');
            }

            // Crear el nuevo usuario con el rol preasignado
            $newUserId = $this->usuarioModel->create($name, $email, $googleId, $invitacion['rol'], 'activo');
            $this->invitacionModel->markAsUsed((int)$invitacion['id_invitacion']);
            $user = $this->usuarioModel->findById($newUserId);
        }

        // 4. Validar estado de cuenta (RN-08, RN-22)
        if (!$user || $user['estado_cuenta'] !== 'activo') {
            throw new RuntimeException('Su cuenta se encuentra inactiva. Contacte al administrador.');
        }

        $_SESSION['user'] = [
            'id_usuario' => (int)$user['id_usuario'],
            'nombre' => $user['nombre'],
            'email' => $user['email'],
            'rol' => $user['rol']
        ];

        return [
            'user' => $_SESSION['user'],
            'csrf_token' => $_SESSION['csrf_token'] ?? CsrfMiddleware::getToken()
        ];
    }

    /**
     * Autenticación para desarrollo/pruebas locales (solo activa si APP_ENV !== 'production').
     */
    public function devLogin(string $emailOrId): array
    {
        self::startSession();

        $appEnv = Env::get('APP_ENV', 'development');
        if ($appEnv === 'production') {
            throw new RuntimeException('El acceso directo de desarrollo está deshabilitado en producción.');
        }

        $user = is_numeric($emailOrId)
            ? $this->usuarioModel->findById((int)$emailOrId)
            : $this->usuarioModel->findByEmail($emailOrId);

        if (!$user) {
            throw new InvalidArgumentException('Usuario de prueba no encontrado.');
        }

        if ($user['estado_cuenta'] !== 'activo') {
            throw new RuntimeException('Cuenta inactiva.');
        }

        $_SESSION['user'] = [
            'id_usuario' => (int)$user['id_usuario'],
            'nombre' => $user['nombre'],
            'email' => $user['email'],
            'rol' => $user['rol']
        ];

        return [
            'user' => $_SESSION['user'],
            'csrf_token' => $_SESSION['csrf_token'] ?? CsrfMiddleware::getToken()
        ];
    }

    public function logout(): void
    {
        self::startSession();
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000,
                $params['path'], $params['domain'],
                $params['secure'], $params['httponly']
            );
        }
        session_destroy();
    }
}
