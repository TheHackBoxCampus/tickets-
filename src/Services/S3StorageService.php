<?php
declare(strict_types=1);

namespace App\Services;

use App\Config\Env;
use Aws\S3\S3Client;
use InvalidArgumentException;
use Ramsey\Uuid\Uuid;
use RuntimeException;
use Throwable;

final class S3StorageService
{
    private const MAX_BYTES = 5242880; // 5 MB
    private const ALLOWED_MIMES = [
        'image/jpeg' => 'jpg',
        'image/png'  => 'png',
        'image/webp' => 'webp',
        'image/gif'  => 'gif',
    ];

    private ?S3Client $client = null;
    private string $bucket;
    private string $region;
    private string $publicKey;
    private string $secretKey;

    public function __construct()
    {
        Env::load();
        $this->bucket = trim((string)Env::get('AWS_BUCKET_NAME', ''));
        $this->region = trim((string)Env::get('AWS_BUCKET_REGION', 'us-east-1'));
        $this->publicKey = trim((string)Env::get('AWS_PUBLIC_KEY', ''));
        $this->secretKey = trim((string)Env::get('AWS_SECRET_KEY', ''));
    }

    private function getClient(): S3Client
    {
        if ($this->client !== null) {
            return $this->client;
        }

        if ($this->bucket === '' || $this->region === '' || $this->publicKey === '' || $this->secretKey === '') {
            throw new RuntimeException('Configuración de AWS S3 incompleta en .env (AWS_BUCKET_NAME, AWS_BUCKET_REGION, AWS_PUBLIC_KEY, AWS_SECRET_KEY).');
        }

        $this->client = new S3Client([
            'version'     => 'latest',
            'region'      => $this->region,
            'credentials' => [
                'key'    => $this->publicKey,
                'secret' => $this->secretKey,
            ],
        ]);

        return $this->client;
    }

    /**
     * Valida y sube una imagen desde $_FILES['imagen'] a S3.
     * Retorna la key almacenada (ej. tickets/2026/11/uuid.png) o null si no se envió archivo.
     */
    public function uploadTicketImage(?array $file): ?string
    {
        if ($file === null || !isset($file['error']) || (int)$file['error'] === UPLOAD_ERR_NO_FILE) {
            return null;
        }

        if ((int)$file['error'] !== UPLOAD_ERR_OK) {
            throw new InvalidArgumentException('Error al recibir la imagen adjunta (código ' . (int)$file['error'] . ').');
        }

        $tmpPath = (string)($file['tmp_name'] ?? '');
        if ($tmpPath === '' || !is_uploaded_file($tmpPath)) {
            throw new InvalidArgumentException('Archivo de imagen inválido.');
        }

        $size = (int)($file['size'] ?? 0);
        if ($size <= 0 || $size > self::MAX_BYTES) {
            throw new InvalidArgumentException('La imagen debe pesar máximo 5 MB.');
        }

        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mime = $finfo !== false ? (string)finfo_file($finfo, $tmpPath) : '';
        if ($finfo !== false) {
            finfo_close($finfo);
        }

        if (!isset(self::ALLOWED_MIMES[$mime])) {
            throw new InvalidArgumentException('Formato no permitido. Solo se aceptan imágenes JPG, PNG, WEBP o GIF.');
        }

        $ext = self::ALLOWED_MIMES[$mime];
        $key = 'tickets/' . date('Y/m/') . Uuid::uuid4()->toString() . '.' . $ext;

        try {
            $this->getClient()->putObject([
                'Bucket'      => $this->bucket,
                'Key'         => $key,
                'SourceFile'  => $tmpPath,
                'ContentType' => $mime,
            ]);
        } catch (Throwable $e) {
            throw new RuntimeException('No se pudo subir la imagen a AWS S3: ' . $e->getMessage(), 0, $e);
        }

        return $key;
    }

    /**
     * Genera una URL firmada temporal para visualizar el objeto incluso en buckets privados.
     */
    public function getPresignedUrl(?string $key, int $ttlMinutes = 60): ?string
    {
        if ($key === null || trim($key) === '') {
            return null;
        }

        if (str_starts_with($key, 'http://') || str_starts_with($key, 'https://')) {
            return $key;
        }

        $client = $this->getClient();
        $cmd = $client->getCommand('GetObject', [
            'Bucket' => $this->bucket,
            'Key'    => $key,
        ]);

        return (string)$client->createPresignedRequest($cmd, "+{$ttlMinutes} minutes")->getUri();
    }

    /**
     * Limpieza preventiva en S3 si falla la transacción en base de datos.
     */
    public function deleteObject(?string $key): void
    {
        if ($key === null || trim($key) === '') {
            return;
        }

        try {
            $this->getClient()->deleteObject([
                'Bucket' => $this->bucket,
                'Key'    => $key,
            ]);
        } catch (Throwable) {
            // Ignorar error de limpieza secundaria
        }
    }
}