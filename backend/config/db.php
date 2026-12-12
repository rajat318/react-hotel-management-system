<?php
require_once __DIR__ . '/environment.php';

mysqli_report(MYSQLI_REPORT_OFF);
try {
    [$host, $user, $password, $database, $port] = projectDatabaseSettings();
} catch (RuntimeException $exception) {
    http_response_code(503);
    exit($exception->getMessage());
}

$conn = @new mysqli($host, $user, $password, $database, $port);
if ($conn->connect_errno || !$conn->set_charset('utf8mb4')) {
    http_response_code(503);
    exit('The isolated hotel database is unavailable.');
}

$result = $conn->query("SELECT setting_value FROM settings WHERE setting_key='maintenance_mode'");
if (!$result) {
    http_response_code(503);
    exit('Import the schema into the isolated hotel database before using the application.');
}

$setting = $result->fetch_assoc();
$path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
$isAdminPage = is_string($path) && str_starts_with($path, '/react-hotel-management-system/frontend/admin/');
if (($setting['setting_value'] ?? '') === '1' && !isset($_SESSION['admin_id']) && !$isAdminPage) {
    header('Location: /react-hotel-management-system/frontend/react/dist/maintenance');
    exit();
}