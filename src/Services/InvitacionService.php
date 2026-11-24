<?php
declare(strict_types=1);

namespace App\Services;

use App\Config\Env;
use App\Models\InvitacionModel;
use App\Models\UsuarioModel;
use InvalidArgumentException;
use RuntimeException;

final class InvitacionService
{
    private InvitacionModel $invitacionModel;
    private UsuarioModel $usuarioModel;

    public function __construct()
    {
        $this->invitacionModel = new InvitacionModel();
        $this->usuarioModel = new UsuarioModel();
    }

    /**
     * Emite una nueva invitación generada por un administrador (RN-01 a RN-04).
     */
    public function crearInvitacion(int $adminId, string $email, string $rol): array
    {
        $email = strtolower(trim($email));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new InvalidArgumentException('El correo electrónico no es válido.');
        }

        $rolesValidos = ['admin', 'agente', 'solicitante'];
        if (!in_array($rol, $rolesValidos, true)) {
            throw new InvalidArgumentException('Rol no válido. Debe ser admin, agente o solicitante.');
        }

        // Verificar que el usuario no exista previamente activo en el sistema
        $usuarioExistente = $this->usuarioModel->findByEmail($email);
        if ($usuarioExistente) {
            throw new InvalidArgumentException('Ya existe un usuario registrado con este correo electrónico.');
        }

        // Generar token aleatorio criptográficamente seguro
        $rawToken = bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $rawToken);

        $expirationHours = (int)Env::get('INVITATION_EXPIRATION_HOURS', '48');
        $fechaExpiracion = date('Y-m-d H:i:s', strtotime("+{$expirationHours} hours"));

        $idInvitacion = $this->invitacionModel->create($adminId, $email, $rol, $tokenHash, $fechaExpiracion);

        $appUrl = rtrim(Env::get('APP_URL', 'http://localhost:8080'), '/');
        $enlaceRegistro = "{$appUrl}/index.html?token={$rawToken}";

        return [
            'id_invitacion' => $idInvitacion,
            'email' => $email,
            'rol' => $rol,
            'token' => $rawToken,
            'fecha_expiracion' => $fechaExpiracion,
            'enlace_invitacion' => $enlaceRegistro
        ];
    }

    public function revocarInvitacion(int $idInvitacion): void
    {
        $exito = $this->invitacionModel->revoke($idInvitacion);
        if (!$exito) {
            throw new RuntimeException('No se pudo revocar la invitación. Puede que ya haya sido utilizada o no exista.');
        }
    }

    public function listarInvitaciones(): array
    {
        return $this->invitacionModel->findAll();
    }
}
