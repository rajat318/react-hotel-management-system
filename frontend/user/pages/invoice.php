<?php
// Existing booking links open the ownership-checked React invoice.
$bookingId = filter_input(INPUT_GET, 'booking_id', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
if (!$bookingId) {
    http_response_code(404);
    exit();
}

header('Location: /react-hotel-management-system/frontend/react/dist/invoice/' . $bookingId);
exit();
