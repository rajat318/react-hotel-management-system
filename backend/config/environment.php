<?php
declare(strict_types=1);

function projectEnv(string $key, string $default = ''): string
{
    static $loaded = false;
    if (!$loaded) {
        $loaded = true;
        $root = dirname(__DIR__, 2);
        if (is_file($root . '/vendor/autoload.php')) {
            require_once $root . '/vendor/autoload.php';
            Dotenv\Dotenv::createImmutable($root)->safeLoad();
        }
    }

    $value = function_exists('getenv') ? getenv($key) : false;
    return $value !== false ? $value : (string) ($_ENV[$key] ?? $default);
}

function projectDatabaseSettings(): array
{
    $database = projectEnv('DB_NAME', 'react_hotel_management_dev');
    $user = projectEnv('DB_USER', 'react_hotel_app');
    $password = projectEnv('DB_PASS');
    $host = projectEnv('DB_HOST', '127.0.0.1');
    $port = projectEnv('DB_PORT', '3306');
    $mode = projectEnv('APP_ENV', 'production');

    // Allow only the two known targets. Never accept hotel_db or arbitrary prefixed schemas.
    $local = $mode === 'local'
        && in_array($host, ['127.0.0.1', 'localhost', '::1'], true)
        && $database === 'react_hotel_management_dev'
        && $user === 'react_hotel_app';
    $hosted = $mode === 'production'
        && $host === 'sql207.byetcluster.com'
        && $port === '3306'
        && $database === 'if0_43680520_hotel'
        && $database === $user . '_hotel';

    if ((!$local && !$hosted) || !ctype_digit($port) || (int) $port < 1 || (int) $port > 65535
        || trim($password) === '' || $password === 'REPLACE_WITH_DATABASE_PASSWORD') {
        throw new RuntimeException('Hotel data is temporarily unavailable.');
    }

    return [
        $host,
        $user,
        $password,
        $database,
        (int) $port,
    ];
}
