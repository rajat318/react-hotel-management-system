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

    $value = getenv($key);
    return $value !== false ? $value : (string) ($_ENV[$key] ?? $default);
}

function projectDatabaseSettings(): array
{
    $database = projectEnv('DB_NAME', 'react_hotel_management_dev');
    $user = projectEnv('DB_USER', 'react_hotel_app');
    $password = projectEnv('DB_PASS');
    if ($database !== 'react_hotel_management_dev' || $user !== 'react_hotel_app' || $password === '') {
        throw new RuntimeException('Configure the isolated development database and its restricted account.');
    }

    return [
        projectEnv('DB_HOST', '127.0.0.1'),
        $user,
        $password,
        $database,
        (int) projectEnv('DB_PORT', '3306'),
    ];
}