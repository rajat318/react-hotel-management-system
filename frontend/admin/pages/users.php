<?php
if ($_SERVER['REQUEST_METHOD'] !== 'GET' && $_SERVER['REQUEST_METHOD'] !== 'HEAD') {
    header('Allow: GET, HEAD');
    http_response_code(405);
    exit();
}

$query = '';
header('Location: /react-hotel-management-system/frontend/react/dist/admin/customers' . $query);
exit();
