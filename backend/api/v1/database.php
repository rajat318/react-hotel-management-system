<?php
declare(strict_types=1);

require_once __DIR__ . '/../../config/environment.php';

function apiDatabaseConnection(): mysqli
{
    static $connection = null;
    if ($connection instanceof mysqli) {
        return $connection;
    }

    mysqli_report(MYSQLI_REPORT_OFF);

    try {
        [$host, $user, $password, $database, $port] = projectDatabaseSettings();
    } catch (RuntimeException $exception) {
        apiError(503, 'DATABASE_UNAVAILABLE', $exception->getMessage());
    }

    $connection = @new mysqli($host, $user, $password, $database, $port > 0 ? $port : 3306);
    if ($connection->connect_errno) {
        apiError(503, 'DATABASE_UNAVAILABLE', 'Hotel data is temporarily unavailable.');
    }

    if (!$connection->set_charset('utf8mb4')) {
        apiError(503, 'DATABASE_UNAVAILABLE', 'Hotel data is temporarily unavailable.');
    }

    return $connection;
}
