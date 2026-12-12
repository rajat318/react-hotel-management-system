<?php
if ($_SERVER['REQUEST_METHOD'] !== 'GET' && $_SERVER['REQUEST_METHOD'] !== 'HEAD') {
    header('Allow: GET, HEAD');
    http_response_code(405);
    exit();
}

$query = ($_GET['action'] ?? '') === 'add' ? '?new=1' : '';
header('Location: /react-hotel-management-system/frontend/react/dist/admin/rooms' . $query);
exit();
