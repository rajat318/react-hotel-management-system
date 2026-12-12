<?php
// Preserve old bookmarks while routing all booking submissions through the React checkout.
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    http_response_code(405);
    exit();
}

$stay = array_intersect_key($_GET, array_flip(['room_id', 'check_in', 'check_out', 'guests']));
header('Location: /react-hotel-management-system/frontend/react/dist/checkout?' . http_build_query($stay));
exit();
