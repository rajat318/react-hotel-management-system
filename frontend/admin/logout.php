<?php
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    http_response_code(405);
    exit();
}

require_once __DIR__ . '/../../backend/config/session.php';
require_once __DIR__ . '/../../backend/config/admin_session.php';
if (!startProjectSession(admin: true)) {
    http_response_code(503);
    exit('The admin session could not be started.');
}
$expected = $_SESSION['_api_csrf_token'] ?? '';
$submitted = $_POST['csrf_token'] ?? '';
if (!is_string($submitted) || $expected === '' || !hash_equals($expected, $submitted)) {
    http_response_code(403);
    exit('The sign-out request could not be validated.');
}
if (!endProjectAdminSession()) {
    http_response_code(503);
    exit('The admin session could not be closed.');
}

header('Location: /react-hotel-management-system/frontend/react/dist/admin/login', true, 303);
exit();
