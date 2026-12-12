<?php
// Old account links open the protected React dashboard. State changes go through its JSON APIs.
if ($_SERVER['REQUEST_METHOD'] !== 'GET' && $_SERVER['REQUEST_METHOD'] !== 'HEAD') {
    header('Allow: GET, HEAD');
    http_response_code(405);
    exit();
}

header('Location: /react-hotel-management-system/frontend/react/dist/account');
exit();
