<?php
declare(strict_types=1);

require_once __DIR__ . '/bookings.php';
require_once __DIR__ . '/admin_rooms.php';
require_once __DIR__ . '/admin_operations.php';

function adminJson(): array
{
    $raw = file_get_contents('php://input', false, null, 0, 16385);
    $body = is_string($raw) && strlen($raw) <= 16384 ? json_decode($raw, true) : null;
    if (!is_array($body)) {
        throw new BookingFailure(400, 'INVALID_JSON', 'The request must contain valid JSON within the size limit.');
    }
    return $body;
}

function adminFields(array $body, array $fields): void
{
    if (!$body || array_diff(array_keys($body), $fields)) {
        throw new BookingFailure(422, 'INVALID_FIELDS', 'The request contains missing or unsupported fields.');
    }
}

function adminText(mixed $value, int $max, string $field, bool $required = false): string
{
    if (!is_string($value) || mb_strlen(trim($value)) > $max || ($required && trim($value) === '')) {
        throw new BookingFailure(422, 'INVALID_FIELDS', "Enter a valid $field (maximum $max characters).");
    }
    return trim($value);
}

function adminSearch(): ?string
{
    $term = adminText($_GET['q'] ?? '', 100, 'search term');
    return $term === '' ? null : '%' . strtr($term, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
}

function adminFilter(string $field, array $options): string
{
    $value = $_GET[$field] ?? '';
    if ($value !== '' && !in_array($value, $options, true)) {
        throw new BookingFailure(422, 'INVALID_FILTER', 'Select a valid filter.');
    }
    return $value;
}

// SQL fragments are supplied by the application. Search and filter values stay bound.
function adminPage(mysqli $db, string $columns, string $from, array $where, array $params, string $order): array
{
    $page = bookingPositiveInt($_GET['page'] ?? '1');
    $size = bookingPositiveInt($_GET['per_page'] ?? '12');
    if (!$page || !$size || $size > 50) throw new BookingFailure(422, 'INVALID_PAGE', 'Choose a valid page and page size of up to 50.');
    $clause = $where ? ' WHERE ' . implode(' AND ', $where) : '';
    $total = (int) bookingQuery($db, "SELECT COUNT(*) FROM $from$clause", $params)->fetch_row()[0];
    $pages = max(1, (int) ceil($total / $size));
    $page = min($page, $pages);
    $rows = bookingQuery($db, "SELECT $columns FROM $from$clause ORDER BY $order LIMIT ? OFFSET ?",
        [...$params, $size, ($page - 1) * $size])->fetch_all(MYSQLI_ASSOC);
    return ['items' => $rows, 'page' => $page, 'pages' => $pages, 'total' => $total];
}

function adminRecordedPaymentSql(): string
{
    return "b.payment_status='paid' AND COALESCE(b.payment_method,'') IN ('cash','pay_at_hotel')";
}

function adminPaymentStateSql(): string
{
    $recorded = adminRecordedPaymentSql();
    return "CASE WHEN b.payment_status='paid' AND NOT ($recorded) THEN 'unverified' ELSE b.payment_status END";
}

function adminBookings(mysqli $db): array
{
    $where = [];
    $params = [];
    $guestName = "COALESCE(JSON_UNQUOTE(JSON_EXTRACT(b.invoice_snapshot,'$.guest.name')), u.name)";
    if (($search = adminSearch()) !== null) {
        $where[] = "(CAST(b.id AS CHAR) LIKE ? ESCAPE '!' OR $guestName LIKE ? ESCAPE '!' OR r.room_number LIKE ? ESCAPE '!')";
        array_push($params, $search, $search, $search);
    }
    if (($status = adminFilter('status', ['confirmed', 'cancelled', 'completed'])) !== '') {
        $where[] = 'b.booking_status=?';
        $params[] = $status;
    }
    if (isset($_GET['customer_id']) && $_GET['customer_id'] !== '') {
        $customer = bookingPositiveInt($_GET['customer_id']);
        if (!$customer) throw new BookingFailure(422, 'INVALID_FILTER', 'Select a valid customer.');
        $where[] = 'b.user_id=?';
        $params[] = $customer;
    }

    $payment = adminPaymentStateSql();
    return adminPage($db, "b.id, $guestName AS guest_name,
        COALESCE(JSON_UNQUOTE(JSON_EXTRACT(b.invoice_snapshot,'$.room.number')), r.room_number) AS room_number,
        b.check_in, b.check_out, b.total_price, b.booking_status,
        $payment AS payment_status",
        'bookings b JOIN rooms r ON r.id=b.room_id JOIN users u ON u.id=b.user_id',
        $where, $params, 'b.created_at DESC, b.id DESC');
}

function adminBookingDetail(mysqli $db, int $id): array
{
    $booking = bookingQuery($db, 'SELECT user_id, check_in, check_out, booking_status FROM bookings WHERE id=?', [$id])->fetch_assoc();
    if (!$booking) throw new BookingFailure(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
    // The caller has already passed the admin gate. Customer invoice lookup still enforces ownership.
    $data = bookingInvoice($db, (int) $booking['user_id'], $id);
    if ($data['payment_status'] === 'paid' && !in_array($data['payment_method'], ['cash', 'pay_at_hotel'], true)) {
        $data['payment_status'] = 'unverified';
    }
    return $data + ['customer_id' => (int) $booking['user_id'], 'allowed_statuses' => allowedBookingTransitions($booking)];
}

function adminCustomers(mysqli $db): array
{
    $where = ["u.role='user'"];
    $params = [];
    if (($search = adminSearch()) !== null) {
        $where[] = "(u.name LIKE ? ESCAPE '!' OR u.email LIKE ? ESCAPE '!')";
        array_push($params, $search, $search);
    }
    if (($status = adminFilter('status', ['active', 'blocked'])) !== '') {
        $where[] = 'u.status=?';
        $params[] = $status;
    }
    return adminPage($db, 'u.id, u.name, u.email, u.status, u.created_at,
        (SELECT COUNT(*) FROM bookings b WHERE b.user_id=u.id) AS booking_count',
        'users u', $where, $params, 'u.created_at DESC, u.id DESC');
}

function adminCustomer(mysqli $db, int $id, bool $lock = false): array
{
    $row = bookingQuery($db, "SELECT id, name, email, phone, address, status, created_at,
        (SELECT COUNT(*) FROM bookings b WHERE b.user_id=users.id) AS booking_count
        FROM users WHERE id=? AND role='user'" . ($lock ? ' FOR UPDATE' : ''), [$id])->fetch_assoc();
    if (!$row) throw new BookingFailure(404, 'CUSTOMER_NOT_FOUND', 'Customer not found.');
    return $row;
}

function adminChangeCustomerStatus(mysqli $db, int $id, array $body): array
{
    adminFields($body, ['status']);
    $status = $body['status'] ?? null;
    if (!in_array($status, ['active', 'blocked'], true)) {
        throw new BookingFailure(422, 'INVALID_STATUS', 'Choose an active or disabled account status.');
    }
    return bookingTransaction($db, function () use ($db, $id, $status): array {
        $customer = adminCustomer($db, $id, true);
        if ($customer['status'] !== $status) {
            $disable = $status === 'blocked';
            bookingQuery($db, "UPDATE users SET status=?, password_version=password_version+? WHERE id=? AND role='user'",
                [$status, (int) $disable, $id]);
            if ($disable) bookingQuery($db, 'DELETE FROM password_resets WHERE user_id=?', [$id]);
        }
        $customer['status'] = $status;
        return $customer;
    });
}

function adminManagementMethods(string $route): ?string
{
    return match (true) {
        $route === '/admin/rooms' => 'GET, POST',
        $route === '/admin/bookings' || $route === '/admin/customers' => 'GET',
        (bool) preg_match('#^/admin/rooms/[0-9]+/image$#D', $route) => 'POST',
        (bool) preg_match('#^/admin/rooms/[0-9]+$#D', $route) => 'GET, PATCH, DELETE',
        (bool) preg_match('#^/admin/room-types/[0-9]+$#D', $route) => 'PATCH',
        (bool) preg_match('#^/admin/bookings/[0-9]+/invoice$#D', $route) => 'GET',
        (bool) preg_match('#^/admin/(?:bookings|customers)/[0-9]+$#D', $route) => 'GET, PATCH',
        default => adminOperationsMethods($route),
    };
}

function handleAdminManagement(mysqli $db, string $route, string $method): void
{
    $segments = explode('/', trim($route, '/'));
    $resource = $segments[1];
    $id = bookingPositiveInt($segments[2] ?? null);
    $action = $segments[3] ?? '';
    $status = 200;
    if (isset($segments[2]) && $segments[2] !== 'csv' && !$id) {
        throw new BookingFailure(404, 'NOT_FOUND', 'This record could not be found.');
    }
    if (in_array($resource, ['staff', 'reviews', 'reports', 'settings'], true)) {
        handleAdminOperations($db, $resource, $id, $resource === 'reports' ? ($segments[2] ?? '') : $action, $method);
    }

    if ($resource === 'rooms') {
        if (!isset($segments[2])) {
            $status = $method === 'POST' ? 201 : 200;
            $data = $method === 'POST' ? adminSaveRoom($db, null, adminJson()) : adminRooms($db);
        } elseif ($action === 'image') {
            $data = adminUploadRoomImage($db, $id);
        } elseif ($method === 'DELETE') {
            adminDeleteRoom($db, $id);
            $data = ['id' => $id];
        } else {
            $data = $method === 'PATCH' ? adminSaveRoom($db, $id, adminJson()) : adminRoom($db, $id);
        }
    } elseif ($resource === 'room-types') {
        $data = adminEditRoomType($db, $id, adminJson());
    } elseif ($resource === 'bookings') {
        if ($method === 'PATCH') {
            $body = adminJson();
            adminFields($body, ['status']);
            $newStatus = $body['status'] ?? '';
            if (!is_string($newStatus)) throw new BookingFailure(422, 'INVALID_STATUS', 'Choose a booking status.');
            updateBookingStatus($db, $id, $newStatus);
        }
        $data = isset($segments[2]) ? adminBookingDetail($db, $id) : adminBookings($db);
    } else {
        $data = match (true) {
            $method === 'PATCH' => adminChangeCustomerStatus($db, $id, adminJson()),
            isset($segments[2]) => adminCustomer($db, $id),
            default => adminCustomers($db),
        };
    }
    apiResponse($status, ['success' => true, 'data' => $data]);
}
