<?php
declare(strict_types=1);

require_once __DIR__ . '/bookings.php';

function accountStayState(array $booking, string $today): array
{
    $status = $booking['booking_status'];
    $pastStay = $booking['check_out'] <= $today;
    $group = 'upcoming';
    if ($status === 'cancelled') {
        $group = 'cancelled';
    } elseif ($status === 'completed' || $pastStay) {
        $group = 'completed';
    }

    return [
        'stay_group' => $group,
        'can_cancel' => $status === 'confirmed' && $booking['check_in'] > $today,
        'can_review' => $pastStay && in_array($status, ['confirmed', 'completed'], true),
    ];
}

function accountDashboard(mysqli $db, array $customer): array
{
    $today = bookingToday();
    $rows = bookingQuery($db, 'SELECT b.id, b.check_in, b.check_out, b.guests, b.total_price, b.payment_method, b.payment_status,
        b.booking_status, b.invoice_snapshot, r.room_number, t.name AS room_type, rv.status AS review_status
        FROM bookings b JOIN rooms r ON r.id=b.room_id LEFT JOIN room_types t ON t.id=r.type_id
        LEFT JOIN reviews rv ON rv.booking_id=b.id AND rv.user_id=b.user_id
        WHERE b.user_id=? ORDER BY b.check_in DESC, b.id DESC', [(int) $customer['id']]);
    $bookings = [];
    foreach ($rows as $row) {
        $snapshot = $row['invoice_snapshot'] === null ? null : json_decode($row['invoice_snapshot'], true, 512, JSON_THROW_ON_ERROR);
        $state = accountStayState($row, $today);
        $state['can_review'] = $state['can_review'] && $row['review_status'] === null;
        $bookings[] = [
            'id' => (int) $row['id'],
            'room' => $snapshot['room'] ?? ['number' => $row['room_number'], 'type' => $row['room_type']],
            'currency' => $snapshot['currency'] ?? 'INR',
            'check_in' => $row['check_in'],
            'check_out' => $row['check_out'],
            'guests' => (int) $row['guests'],
            'total' => $row['total_price'],
            'payment_status' => bookingDisplayPaymentStatus($row['payment_status'], $row['payment_method']),
            'booking_status' => $row['booking_status'],
            'review_status' => $row['review_status'],
        ] + $state;
    }
    return ['profile' => $customer, 'bookings' => $bookings];
}

function accountUpdateProfile(mysqli $db, int $userId, array $body): array
{
    if (!$body || array_diff(array_keys($body), ['name', 'phone', 'address'])) {
        throw new BookingFailure(422, 'INVALID_PROFILE', 'Only name, phone and address can be updated here.');
    }

    $fields = [];
    foreach ($body as $key => $value) {
        if (!is_string($value)) {
            throw new BookingFailure(422, 'INVALID_PROFILE', 'Profile fields must contain text.');
        }
        $fields[$key] = trim($value);
    }
    if (isset($fields['name']) && ($fields['name'] === '' || mb_strlen($fields['name']) > 100 || preg_match('/\p{Cc}/u', $fields['name']))) {
        throw new BookingFailure(422, 'INVALID_PROFILE', 'Enter a name between 1 and 100 characters.');
    }
    if (isset($fields['phone']) && $fields['phone'] !== '' && (!preg_match('/^\+?[0-9(). -]+$/D', $fields['phone'])
        || strlen($fields['phone']) > 20 || !preg_match('/^[0-9]{7,15}$/D', preg_replace('/[^0-9]/', '', $fields['phone'])))) {
        throw new BookingFailure(422, 'INVALID_PROFILE', 'Enter a valid phone number or leave it blank.');
    }
    if (isset($fields['address']) && mb_strlen($fields['address']) > 500) {
        throw new BookingFailure(422, 'INVALID_PROFILE', 'Enter an address of up to 500 characters.');
    }

    return bookingTransaction($db, function () use ($db, $userId, $fields): array {
        $updated = $fields + bookingCustomer($db, $userId, true);
        bookingQuery($db, 'UPDATE users SET name=?, phone=?, address=? WHERE id=?',
            [$updated['name'], $updated['phone'], $updated['address'], $userId]);
        return $updated;
    });
}


// Use the same lock order as booking creation: customer, room, then booking.
function accountLockBooking(mysqli $db, int $userId, int $bookingId): array
{
    bookingCustomer($db, $userId, true);
    $booking = bookingQuery($db, 'SELECT room_id FROM bookings WHERE id=? AND user_id=?', [$bookingId, $userId])->fetch_assoc();
    if (!$booking || !lockBookingRoom($db, (int) $booking['room_id'])) {
        throw new BookingFailure(404, 'BOOKING_NOT_FOUND', 'This booking could not be found.');
    }
    $booking = bookingQuery($db, 'SELECT room_id, booking_status, check_in, check_out FROM bookings
        WHERE id=? AND user_id=? FOR UPDATE', [$bookingId, $userId])->fetch_assoc();
    if (!$booking) {
        throw new BookingFailure(404, 'BOOKING_NOT_FOUND', 'This booking could not be found.');
    }
    return $booking;
}

function accountCancelBooking(mysqli $db, int $userId, int $bookingId): array
{
    return bookingTransaction($db, function () use ($db, $userId, $bookingId): array {
        $booking = accountLockBooking($db, $userId, $bookingId);
        if (!accountStayState($booking, bookingToday())['can_cancel']) {
            throw new BookingFailure(409, 'CANCELLATION_UNAVAILABLE', 'Only confirmed bookings before the check-in date can be cancelled.');
        }
        bookingQuery($db, "UPDATE bookings SET booking_status='cancelled' WHERE id=? AND user_id=?", [$bookingId, $userId]);
        return ['id' => $bookingId, 'booking_status' => 'cancelled', 'stay_group' => 'cancelled', 'can_cancel' => false, 'can_review' => false];
    });
}

function accountCreateReview(mysqli $db, int $userId, int $bookingId, array $body): array
{
    $rating = bookingPositiveInt($body['rating'] ?? null);
    $comment = is_string($body['comment'] ?? null) ? trim($body['comment']) : '';
    if ($rating < 1 || $rating > 5 || $comment === '' || mb_strlen($comment) > 1000) {
        throw new BookingFailure(422, 'INVALID_REVIEW', 'Choose a rating from 1 to 5 and write a review of up to 1,000 characters.');
    }

    return bookingTransaction($db, function () use ($db, $userId, $bookingId, $rating, $comment): array {
        $booking = accountLockBooking($db, $userId, $bookingId);
        if (!accountStayState($booking, bookingToday())['can_review']) {
            throw new BookingFailure(409, 'REVIEW_UNAVAILABLE', 'Reviews are available after checkout for stays that were not cancelled.');
        }
        $existing = bookingQuery($db, 'SELECT id FROM reviews WHERE booking_id=?', [$bookingId])->fetch_row();
        if ($existing) {
            throw new BookingFailure(409, 'REVIEW_EXISTS', 'A review has already been submitted for this booking.');
        }
        bookingQuery($db, "INSERT INTO reviews (user_id, room_id, booking_id, rating, comment, status)
            VALUES (?, ?, ?, ?, ?, 'pending')", [$userId, (int) $booking['room_id'], $bookingId, $rating, $comment]);
        return ['id' => $bookingId, 'review_status' => 'pending', 'can_review' => false];
    });
}

function handleAccountRoute(string $route, string $method): void
{
    $isProfile = $route === '/account/profile';
    $allowed = $route === '/account' ? 'GET' : ($isProfile ? 'PATCH' : 'POST');
    if ($method !== $allowed) {
        apiError(405, 'METHOD_NOT_ALLOWED', "This endpoint only accepts $allowed requests.", ['Allow' => $allowed]);
    }
    $userId = bookingSessionCustomerId();
    if (!$isProfile) session_write_close();
    if (!$userId) apiError(401, 'AUTH_REQUIRED', 'Sign in with a customer account to continue.');

    try {
        $db = apiDatabaseConnection();
        if ($route === '/account') {
            apiResponse(200, ['success' => true, 'data' => accountDashboard($db, bookingCustomer($db, $userId))]);
        }

        if ($isProfile) {
            $body = json_decode((string) file_get_contents('php://input'), true);
            if (!is_array($body)) apiError(400, 'INVALID_JSON', 'The request body must be valid JSON.');
            $profile = accountUpdateProfile($db, $userId, $body);
            $_SESSION['user_name'] = $profile['name'];
            apiResponse(200, ['success' => true, 'data' => $profile]);
        }

        preg_match('#^/bookings/([0-9]+)/(cancel|reviews)$#D', $route, $parts);
        $bookingId = bookingPositiveInt($parts[1]);
        if ($parts[2] === 'cancel') {
            apiResponse(200, ['success' => true, 'data' => accountCancelBooking($db, $userId, $bookingId)]);
        }

        $body = json_decode((string) file_get_contents('php://input'), true);
        if (!is_array($body)) apiError(400, 'INVALID_JSON', 'The request body must be valid JSON.');
        apiResponse(201, ['success' => true, 'data' => accountCreateReview($db, $userId, $bookingId, $body)]);
    } catch (BookingFailure $exception) {
        apiError($exception->status, $exception->errorCode, $exception->getMessage());
    } catch (Throwable $exception) {
        error_log('Customer account API operation failed: ' . get_class($exception));
        apiError(503, 'ACCOUNT_UNAVAILABLE', 'Customer account services are temporarily unavailable. Please try again.');
    }
}
