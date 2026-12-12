<?php
declare(strict_types=1);

require_once __DIR__ . '/database.php';
require_once __DIR__ . '/../../services/BookingStore.php';

function bookingCustomer(mysqli $db, int $userId, bool $lock = false): array
{
    $sql = "SELECT id, name, email, phone, address FROM users WHERE id=? AND role='user' AND status='active'";
    $customer = bookingQuery($db, $sql . ($lock ? ' FOR UPDATE' : ''), [$userId])->fetch_assoc();
    if (!$customer) {
        throw new BookingFailure(401, 'AUTH_REQUIRED', 'Sign in with an active customer account to continue.');
    }
    return $customer;
}

function bookingPositiveInt(mixed $value): int
{
    if (!is_string($value) && !is_int($value)) return 0;
    return filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 2147483647]]) ?: 0;
}

function bookingStay(array $values): array
{
    $zone = new DateTimeZone('Asia/Kolkata');
    $checkIn = $values['check_in'] ?? null;
    $checkOut = $values['check_out'] ?? null;
    $guests = bookingPositiveInt($values['guests'] ?? null);
    $dates = [];
    foreach ([$checkIn, $checkOut] as $value) {
        $date = is_string($value) && preg_match('/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/D', $value)
            ? DateTimeImmutable::createFromFormat('!Y-m-d', $value, $zone) : false;
        if (!$date || $date->format('Y-m-d') !== $value) {
            throw new BookingFailure(422, 'INVALID_DATES', 'Enter valid check-in and check-out dates.');
        }
        $dates[] = $date;
    }
    if ($dates[1] <= $dates[0]) {
        throw new BookingFailure(422, 'INVALID_DATES', 'Check-out must be after check-in.');
    }
    if (!$guests) {
        throw new BookingFailure(422, 'INVALID_GUESTS', 'Enter a valid guest count.');
    }
    return ['check_in' => $checkIn, 'check_out' => $checkOut, 'guests' => $guests, 'nights' => (int) $dates[0]->diff($dates[1])->days];
}

function bookingKey(mixed $value): string
{
    if (!is_string($value) || !preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/D', $value)) {
        throw new BookingFailure(422, 'INVALID_REQUEST_KEY', 'Start a new checkout to submit this booking.');
    }
    return $value;
}

function bookingText(array $body, string $field, int $limit, bool $required = false): string
{
    $value = $body[$field] ?? '';
    if (!is_string($value) || mb_strlen(trim($value)) > $limit || ($required && trim($value) === '')) {
        throw new BookingFailure(422, 'INVALID_GUEST_DETAILS', 'Check the guest details and field lengths.');
    }
    return trim($value);
}

function bookingQuote(mysqli $db, int $roomId, array $stay): array
{
    if ($stay['check_in'] < bookingToday()) {
        throw new BookingFailure(422, 'INVALID_DATES', 'Check-in cannot be in the past.');
    }
    $room = bookingQuery($db, 'SELECT r.id, r.room_number, r.price_per_night, r.capacity, r.status, t.name AS type_name
        FROM rooms r JOIN room_types t ON t.id=r.type_id WHERE r.id=?', [$roomId])->fetch_assoc();
    if (!$room) {
        throw new BookingFailure(404, 'ROOM_NOT_FOUND', 'This room does not exist.');
    }
    if ($stay['guests'] > (int) $room['capacity']) {
        throw new BookingFailure(422, 'INVALID_GUESTS', 'The guest count exceeds the room capacity.');
    }
    $rate = $room['price_per_night'];
    if (!preg_match('/^[0-9]{1,8}\.[0-9]{2}$/D', $rate)) {
        throw new BookingFailure(422, 'INVALID_PRICE', 'This room cannot be booked at its current rate.');
    }
    $totalPaise = (int) str_replace('.', '', $rate) * $stay['nights'];
    if ($totalPaise > 9999999999) {
        throw new BookingFailure(422, 'INVALID_PRICE', 'The total exceeds the amount allowed for one booking.');
    }
    $available = $room['status'] === 'available' && !bookingOverlaps($db, $roomId, $stay['check_in'], $stay['check_out']);
    return [
        'room' => ['id' => (int) $room['id'], 'number' => $room['room_number'], 'type' => $room['type_name'], 'capacity' => (int) $room['capacity']],
        'stay' => $stay,
        'nightly_rate' => $rate,
        'total' => sprintf('%d.%02d', intdiv($totalPaise, 100), $totalPaise % 100),
        'available' => $available,
    ];
}

function bookingByRequest(mysqli $db, int $userId, string $key): ?array
{
    return bookingQuery($db, 'SELECT id, request_hash FROM bookings WHERE user_id=? AND request_key=?', [$userId, $key])->fetch_assoc();
}

function bookingCreate(mysqli $db, int $userId, array $body, ?BrevoMailService $mailer = null): array
{
    $roomId = bookingPositiveInt($body['room_id'] ?? null);
    if (!$roomId) throw new BookingFailure(422, 'INVALID_ROOM', 'Select a valid room.');
    $key = bookingKey($body['request_key'] ?? null);
    $stay = bookingStay($body);
    $rate = $body['nightly_rate'] ?? null;
    if (!is_string($rate) || !preg_match('/^[0-9]{1,8}\.[0-9]{2}$/D', $rate)) {
        throw new BookingFailure(422, 'INVALID_PRICE', 'Refresh the checkout to get the current rate.');
    }
    if (($body['payment_method'] ?? null) !== 'pay_at_hotel') {
        throw new BookingFailure(422, 'INVALID_PAYMENT_METHOD', 'Pay at the hotel is the available payment option.');
    }
    $guest = [
        'name' => bookingText($body, 'name', 100, true),
        'email' => bookingText($body, 'email', 150, true),
        'phone' => bookingText($body, 'phone', 20),
        'address' => bookingText($body, 'address', 500),
    ];
    if (!filter_var($guest['email'], FILTER_VALIDATE_EMAIL)) {
        throw new BookingFailure(422, 'INVALID_GUEST_DETAILS', 'Enter a valid guest email address.');
    }
    $requests = bookingText($body, 'special_requests', 1000);
    $requestHash = hash('sha256', json_encode([$roomId, $stay, $rate, $guest, $requests], JSON_THROW_ON_ERROR));

    $result = bookingTransaction($db, function () use ($db, $userId, $roomId, $key, $stay, $rate, $guest, $requests, $requestHash): array {
        bookingCustomer($db, $userId, true);
        $existing = bookingByRequest($db, $userId, $key);
        if ($existing) {
            if (!hash_equals($existing['request_hash'], $requestHash)) {
                throw new BookingFailure(409, 'REQUEST_KEY_REUSED', 'This checkout was already submitted with different details.');
            }
            return ['id' => (int) $existing['id'], 'created' => false];
        }
        if (!lockBookingRoom($db, $roomId)) {
            throw new BookingFailure(404, 'ROOM_NOT_FOUND', 'This room does not exist.');
        }
        $quote = bookingQuote($db, $roomId, $stay);
        if (!$quote['available']) {
            throw new BookingFailure(409, 'ROOM_UNAVAILABLE', 'This room is no longer available for the selected dates.');
        }
        if ($rate !== $quote['nightly_rate']) {
            throw new BookingFailure(409, 'PRICE_CHANGED', 'The nightly rate has changed. Refresh to review the new total.');
        }
        $snapshot = [
            'guest' => $guest,
            'room' => $quote['room'],
            'nightly_rate' => $quote['nightly_rate'],
            'nights' => $stay['nights'],
            'currency' => 'INR',
            'hotel' => bookingHotel($db),
        ];
        bookingQuery($db, "INSERT INTO bookings
            (user_id, room_id, check_in, check_out, guests, total_price, payment_method, payment_status,
             booking_status, special_requests, request_key, request_hash, invoice_snapshot)
             VALUES (?, ?, ?, ?, ?, ?, 'pay_at_hotel', 'pending', 'confirmed', ?, ?, ?, ?)",
            [$userId, $roomId, $stay['check_in'], $stay['check_out'], $stay['guests'], $quote['total'],
             $requests, $key, $requestHash, json_encode($snapshot, JSON_THROW_ON_ERROR)]);
        return ['id' => (int) $db->insert_id, 'created' => true, 'snapshot' => $snapshot, 'total' => $quote['total']];
    });

    if ($result['created']) {
        $snapshot = $result['snapshot'];
        try {
            require_once __DIR__ . '/../../services/BrevoMailService.php';
            ($mailer ?? new BrevoMailService())->sendBookingConfirmation([
                'id' => $result['id'],
                'name' => $guest['name'],
                'email' => $guest['email'],
                'hotel_name' => $snapshot['hotel']['name'],
                'room' => $snapshot['room']['number'] . ' - ' . $snapshot['room']['type'],
                'check_in' => $stay['check_in'],
                'check_out' => $stay['check_out'],
                'guests' => $stay['guests'],
                'total_price' => $result['total'],
            ]);
        } catch (Throwable $exception) {
            error_log('Booking confirmation email could not be submitted.');
        }
    }
    return ['id' => $result['id'], 'created' => $result['created']];
}

function bookingHotel(mysqli $db): array
{
    $hotel = ['name' => 'Grand Azure Hotel', 'email' => '', 'phone' => '', 'address' => ''];
    $settings = bookingQuery($db, "SELECT setting_key, setting_value FROM settings
        WHERE setting_key IN ('hotel_name','hotel_email','hotel_phone','hotel_address')");
    foreach ($settings as $setting) {
        $hotel[substr($setting['setting_key'], 6)] = $setting['setting_value'];
    }
    return $hotel;
}

function bookingInvoice(mysqli $db, int $userId, int $bookingId): array
{
    $booking = bookingQuery($db, 'SELECT b.id, b.check_in, b.check_out, b.guests, b.total_price,
        b.payment_method, b.payment_status, b.booking_status, b.special_requests, b.created_at, b.invoice_snapshot,
        u.name, u.email, u.phone, u.address, r.room_number, t.name AS room_type
        FROM bookings b INNER JOIN users u ON u.id=b.user_id
        INNER JOIN rooms r ON r.id=b.room_id LEFT JOIN room_types t ON t.id=r.type_id
        WHERE b.id=? AND b.user_id=?', [$bookingId, $userId])->fetch_assoc();
    if (!$booking) {
        throw new BookingFailure(404, 'BOOKING_NOT_FOUND', 'This booking could not be found.');
    }
    $legacy = $booking['invoice_snapshot'] === null;
    $snapshot = $legacy ? [
        'guest' => array_intersect_key($booking, array_flip(['name', 'email', 'phone', 'address'])),
        'room' => ['number' => $booking['room_number'], 'type' => $booking['room_type']],
        'nightly_rate' => null,
        'nights' => (int) (new DateTimeImmutable($booking['check_in']))->diff(new DateTimeImmutable($booking['check_out']))->days,
        'currency' => 'INR',
        'hotel' => bookingHotel($db),
    ] : json_decode($booking['invoice_snapshot'], true, 512, JSON_THROW_ON_ERROR);
    return $snapshot + [
        'id' => (int) $booking['id'],
        'invoice_number' => 'INV-' . str_pad((string) $booking['id'], 6, '0', STR_PAD_LEFT),
        'check_in' => $booking['check_in'],
        'check_out' => $booking['check_out'],
        'guests' => (int) $booking['guests'],
        'total' => $booking['total_price'],
        'payment_method' => $booking['payment_method'],
        'payment_status' => bookingDisplayPaymentStatus($booking['payment_status'], $booking['payment_method']),
        'booking_status' => $booking['booking_status'],
        'special_requests' => $booking['special_requests'],
        'created_at' => $booking['created_at'],
        'legacy_details' => $legacy,
    ];
}

function bookingSessionCustomerId(): int
{
    return isset($_SESSION['admin_id']) ? 0 : (int) ($_SESSION['user_id'] ?? 0);
}

function handleBookingRoute(string $route, string $method): void
{
    $availability = preg_match('#^/rooms/([0-9]+)/availability$#D', $route, $roomMatch);
    $invoice = preg_match('#^/bookings/([0-9]+)(?:/invoice)?$#D', $route, $bookingMatch);
    $allowed = $route === '/bookings' ? 'POST' : 'GET';
    if ($method !== $allowed) {
        apiError(405, 'METHOD_NOT_ALLOWED', "This endpoint only accepts $allowed requests.", ['Allow' => $allowed]);
    }
    $userId = bookingSessionCustomerId();
    session_write_close();
    if (!$userId) apiError(401, 'AUTH_REQUIRED', 'Sign in with a customer account to continue.');

    try {
        $db = apiDatabaseConnection();
        if ($allowed === 'POST') {
            $body = json_decode((string) file_get_contents('php://input'), true);
            if (!is_array($body)) apiError(400, 'INVALID_JSON', 'The request body must be valid JSON.');
            $booking = bookingCreate($db, $userId, $body);
            apiResponse($booking['created'] ? 201 : 200, ['success' => true, 'data' => $booking]);
        }
        $customer = bookingCustomer($db, $userId);
        if ($availability) {
            $roomId = bookingPositiveInt($roomMatch[1]);
            if (!$roomId) throw new BookingFailure(404, 'ROOM_NOT_FOUND', 'This room does not exist.');
            if (isset($_GET['request_key'])) {
                $existing = bookingByRequest($db, $userId, bookingKey($_GET['request_key']));
                if ($existing) apiResponse(200, ['success' => true, 'data' => ['booking_id' => (int) $existing['id']]]);
            }
            $quote = bookingQuote($db, $roomId, bookingStay($_GET));
            unset($customer['id']);
            apiResponse(200, ['success' => true, 'data' => $quote + ['guest' => $customer]]);
        }
        if ($invoice) {
            $invoiceData = bookingInvoice($db, $userId, bookingPositiveInt($bookingMatch[1]));
            apiResponse(200, ['success' => true, 'data' => $invoiceData]);
        }
    } catch (BookingFailure $exception) {
        apiError($exception->status, $exception->errorCode, $exception->getMessage());
    } catch (Throwable $exception) {
        error_log('Booking API operation failed: ' . get_class($exception));
        apiError(503, 'BOOKING_UNAVAILABLE', 'Booking is temporarily unavailable. Please try again.');
    }
}
