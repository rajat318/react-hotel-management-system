<?php
declare(strict_types=1);

require_once __DIR__ . '/database.php';
require_once __DIR__ . '/../../config/admin_session.php';
require_once __DIR__ . '/../../services/RequestLimiter.php';
require_once __DIR__ . '/admin_management.php';

function adminLogin(mysqli $db): void
{
    $raw = file_get_contents('php://input', false, null, 0, 4097);
    $body = is_string($raw) && strlen($raw) <= 4096 ? json_decode($raw, true) : null;
    if (!is_array($body)) {
        apiError(400, 'INVALID_JSON', 'The request body must be valid JSON within the size limit.');
    }

    $email = is_string($body['email'] ?? null) ? trim($body['email']) : '';
    $password = $body['password'] ?? null;
    if (strlen($email) > 150 || !filter_var($email, FILTER_VALIDATE_EMAIL)
        || !is_string($password) || $password === '' || strlen($password) > 72 || str_contains($password, "\0")) {
        apiError(422, 'VALIDATION_ERROR', 'Enter a valid email address and password.');
    }

    pruneExpiredRequestLimits($db);
    $allowed = bookingTransaction($db, fn() => [
        takeRequestAttempt($db, 'admin-login-ip', requestClientAddress(), 15, 900)
        && takeRequestAttempt($db, 'admin-login-email', strtolower($email), 5, 900),
    ])[0];
    if (!$allowed) {
        apiError(429, 'ADMIN_LOGIN_RATE_LIMIT', 'Too many sign-in attempts. Try again in 15 minutes.', ['Retry-After' => '900']);
    }

    $admin = bookingQuery($db, "SELECT id, name, password, password_version FROM users
        WHERE email=? AND role='admin' AND status='active'", [$email])->fetch_assoc();
    if (!$admin) {
        // Perform comparable hash work for a missing, customer, or inactive account.
        password_hash($password, PASSWORD_DEFAULT);
    }
    if (!$admin || !password_verify($password, $admin['password'])) {
        apiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    $nextCsrf = bin2hex(random_bytes(32));
    if (!session_regenerate_id(true)) {
        apiError(500, 'ADMIN_LOGIN_FAILED', 'Could not safely start the admin session.');
    }

    $now = time();
    $_SESSION = [
        'admin_id' => (int) $admin['id'],
        'admin_name' => (string) $admin['name'],
        'admin_password_version' => (int) $admin['password_version'],
        'admin_issued_at' => $now,
        'admin_last_seen' => $now,
        '_api_csrf_token' => $nextCsrf,
    ];
    apiResponse(200, ['success' => true, 'data' => [
        'user' => ['id' => (int) $admin['id'], 'name' => (string) $admin['name']],
    ]]);
}

function adminDashboard(mysqli $db): array
{
    $summary = bookingQuery($db, "SELECT
        (SELECT COUNT(*) FROM rooms) AS total_rooms,
        (SELECT COUNT(*) FROM users WHERE role='user' AND status='active') AS active_customers,
        COUNT(*) AS total_bookings,
        COUNT(CASE WHEN payment_status='pending' AND booking_status IN ('confirmed','completed') THEN 1 END) AS pending_bookings,
        COALESCE(SUM(CASE WHEN payment_status='paid' AND payment_method IN ('cash','pay_at_hotel') THEN total_price END), 0.00) AS collected,
        COALESCE(SUM(CASE WHEN payment_status='pending' AND booking_status IN ('confirmed','completed') THEN total_price END), 0.00) AS outstanding
        FROM bookings")->fetch_assoc();

    $rows = bookingQuery($db, "SELECT b.id, b.check_in, b.check_out, b.total_price, b.booking_status,
        CASE WHEN b.payment_status='paid' AND COALESCE(b.payment_method,'') NOT IN ('cash','pay_at_hotel')
            THEN 'unverified' ELSE b.payment_status END AS payment_status,
        r.room_number, COALESCE(JSON_UNQUOTE(JSON_EXTRACT(b.invoice_snapshot,'$.guest.name')), u.name) AS guest_name
        FROM bookings b JOIN rooms r ON r.id=b.room_id JOIN users u ON u.id=b.user_id
        ORDER BY b.created_at DESC, b.id DESC LIMIT 8")->fetch_all(MYSQLI_ASSOC);

    return [
        'summary' => [
            'total_rooms' => (int) $summary['total_rooms'],
            'total_bookings' => (int) $summary['total_bookings'],
            'active_customers' => (int) $summary['active_customers'],
            'pending_bookings' => (int) $summary['pending_bookings'],
            'collected' => $summary['collected'],
            'outstanding' => $summary['outstanding'],
            'currency' => 'INR',
        ],
        'recent_bookings' => $rows,
    ];
}

function handleAdminRoute(string $route, string $method): void
{
    $allowed = match ($route) {
        '/admin/auth/login', '/admin/auth/logout' => 'POST',
        '/admin/auth/session', '/admin/dashboard' => 'GET',
        default => adminManagementMethods($route),
    };
    if ($allowed === null) apiError(404, 'NOT_FOUND', 'Admin endpoint not found.');
    if (!in_array($method, explode(', ', $allowed), true)) {
        apiError(405, 'METHOD_NOT_ALLOWED', "Allowed methods: $allowed.", ['Allow' => $allowed]);
    }

    try {
        if ($route === '/admin/auth/login') adminLogin(apiDatabaseConnection());

        $admin = isset($_SESSION['admin_id']) ? authenticatedProjectAdmin(apiDatabaseConnection()) : null;
        if ($route === '/admin/auth/session') {
            apiResponse(200, ['success' => true, 'data' => ['authenticated' => $admin !== null, 'user' => $admin]]);
        }
        if (!$admin) apiError(401, 'ADMIN_AUTH_REQUIRED', 'Sign in with an active administrator account.');

        if ($route === '/admin/auth/logout') {
            if (!endProjectAdminSession()) {
                apiError(500, 'ADMIN_LOGOUT_FAILED', 'Could not safely end the admin session.');
            }
            apiResponse(200, ['success' => true, 'data' => ['message' => 'You have been signed out.']]);
        }

        session_write_close();
        $db = apiDatabaseConnection();
        if ($route === '/admin/dashboard') {
            apiResponse(200, ['success' => true, 'data' => adminDashboard($db)]);
        }
        handleAdminManagement($db, $route, $method);
    } catch (BookingFailure $error) {
        apiError($error->status, $error->errorCode, $error->getMessage());
    } catch (Throwable $error) {
        error_log('Admin API operation failed.');
        apiError(503, 'ADMIN_UNAVAILABLE', 'The admin service is temporarily unavailable. Try again later.');
    }
}
