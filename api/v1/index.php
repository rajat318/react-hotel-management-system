<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('zend.exception_ignore_args', '1');
header_remove('X-Powered-By');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');

function apiResponse(int $status, array $body, array $headers = [], ?callable $afterResponse = null): void
{
    http_response_code($status);
    foreach ($headers as $name => $value) {
        header($name . ': ' . $value);
    }

    try {
        $encoded = json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    } catch (JsonException $exception) {
        http_response_code(500);
        echo '{"success":false,"error":{"code":"INTERNAL_ERROR","message":"The request could not be completed."}}';
        exit;
    }

    if ($afterResponse === null) {
        echo $encoded;
        exit;
    }

    // Delimit and flush the response before doing recovery work that could reveal account timing.
    ignore_user_abort(true);
    if (function_exists('apache_setenv')) apache_setenv('no-gzip', '1');
    header('Content-Length: ' . strlen($encoded));
    echo $encoded;
    if (function_exists('fastcgi_finish_request')) {
        fastcgi_finish_request();
    } else {
        if (ob_get_level() > 0) ob_flush();
        flush();
    }

    try {
        $afterResponse();
    } catch (Throwable $error) {
        error_log('Deferred API work failed.');
    }
    exit;
}

function apiError(int $status, string $code, string $message, array $headers = []): void
{
    apiResponse($status, [
        'success' => false,
        'error' => ['code' => $code, 'message' => $message],
    ], $headers);
}

set_exception_handler(static function (Throwable $error): void {
    error_log('Unhandled API failure: ' . get_class($error));
    if (!headers_sent()) apiError(500, 'INTERNAL_ERROR', 'The request could not be completed.');
});

require_once dirname(__DIR__, 2) . '/backend/config/environment.php';
require_once dirname(__DIR__, 2) . '/backend/config/session.php';
$localMode = projectEnv('APP_ENV', 'production') === 'local';
$loopback = in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
if (!projectRequestIsHttps() && !($localMode && $loopback)) {
    apiError(426, 'HTTPS_REQUIRED', 'Connect over HTTPS to use this service.');
}
if (!$localMode) header('Strict-Transport-Security: max-age=31536000');

$requestPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$requestPath = is_string($requestPath) ? $requestPath : '/';
$apiPrefix = '/api/v1';
$prefixPosition = strpos($requestPath, $apiPrefix);
$route = $prefixPosition === false
    ? ''
    : '/' . ltrim(substr($requestPath, $prefixPosition + strlen($apiPrefix)), '/');
$route = $route === '/' ? '/' : rtrim($route, '/');
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

$isBookingRoute = $route === '/bookings'
    || preg_match('#^/(?:rooms/[0-9]+/availability|bookings/[0-9]+(?:/invoice)?)$#D', $route);
$isAccountRoute = in_array($route, ['/account', '/account/profile'], true)
    || preg_match('#^/bookings/[0-9]+/(?:cancel|reviews)$#D', $route);
if (preg_match('#^/room-images/([^/]+)$#D', $route, $imageRoute)) {
    require_once dirname(__DIR__, 2) . '/backend/services/RoomImages.php';
    serveRoomImage($imageRoute[1], $method);
}

$isAdminRoute = str_starts_with($route, '/admin/');
$needsSession = $isAdminRoute || $isBookingRoute || $isAccountRoute || in_array($route, ['/auth/csrf', '/auth/session'], true)
    || !in_array($method, ['GET', 'HEAD', 'OPTIONS'], true);
if ($needsSession) {
    if (!startProjectSession(admin: $isAdminRoute)) {
        apiError(500, 'SESSION_UNAVAILABLE', 'The session could not be started.');
    }
}

if (!in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
    $expectedToken = $_SESSION['_api_csrf_token'] ?? '';
    $submittedToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($expectedToken) || $expectedToken === '' || !is_string($submittedToken) || !hash_equals($expectedToken, $submittedToken)) {
        apiError(403, 'CSRF_INVALID', 'The request token is missing or invalid.');
    }
}

require_once dirname(__DIR__, 2) . '/backend/api/v1/customer_session.php';
if ($isAccountRoute || $isBookingRoute || $route === '/auth/session') {
    validateCustomerSession();
}

if (in_array($route, ['/auth/forgot-password', '/auth/reset-password'], true)) {
    require_once dirname(__DIR__, 2) . '/backend/api/v1/password_recovery.php';
    handlePasswordRecovery($route, $method);
}

if ($isAccountRoute) {
    require_once dirname(__DIR__, 2) . '/backend/api/v1/account.php';
    handleAccountRoute($route, $method);
}

if ($isBookingRoute) {
    require_once dirname(__DIR__, 2) . '/backend/api/v1/bookings.php';
    handleBookingRoute($route, $method);
}

if ($isAdminRoute && $route !== '/admin/auth/csrf') {
    require_once dirname(__DIR__, 2) . '/backend/api/v1/admin.php';
    handleAdminRoute($route, $method);
}

if ($route === '/auth/csrf' || $route === '/admin/auth/csrf') {
    if ($method !== 'GET') {
        apiError(405, 'METHOD_NOT_ALLOWED', 'This endpoint only accepts GET requests.', ['Allow' => 'GET']);
    }

    if (!isset($_SESSION['_api_csrf_token']) || !is_string($_SESSION['_api_csrf_token'])) {
        try {
            $_SESSION['_api_csrf_token'] = bin2hex(random_bytes(32));
        } catch (Throwable $exception) {
            apiError(500, 'CSRF_UNAVAILABLE', 'A request token could not be created.');
        }
    }

    apiResponse(200, [
        'success' => true,
        'data' => ['csrfToken' => $_SESSION['_api_csrf_token']],
    ]);
}

if ($route === '/auth/session') {
    if ($method !== 'GET') {
        apiError(405, 'METHOD_NOT_ALLOWED', 'This endpoint only accepts GET requests.', ['Allow' => 'GET']);
    }

    $user = null;
    $role = null;

    if (isset($_SESSION['user_id'])) {
        $role = 'user';
        $user = [
            'id' => (int) $_SESSION['user_id'],
            'name' => (string) ($_SESSION['user_name'] ?? 'Guest'),
        ];
    }

    apiResponse(200, [
        'success' => true,
        'data' => [
            'authenticated' => $user !== null,
            'role' => $role,
            'user' => $user,
        ],
    ]);
}

if (in_array($route, ['/auth/login', '/auth/register', '/auth/logout'], true)) {
    if ($method !== 'POST') {
        apiError(405, 'METHOD_NOT_ALLOWED', 'This endpoint only accepts POST requests.', ['Allow' => 'POST']);
    }

    if ($route === '/auth/logout') {
        clearCustomerSession();
        if (!session_regenerate_id(true)) {
            apiError(500, 'LOGOUT_FAILED', 'Could not safely end the customer session.');
        }
        apiResponse(200, ['success' => true, 'data' => ['message' => 'You have been signed out.']]);
    }

    $raw = file_get_contents('php://input', false, null, 0, 16385);
    $requestBody = is_string($raw) && strlen($raw) <= 16384 ? json_decode($raw, true) : null;
    if (!is_array($requestBody)) {
        apiError(400, 'INVALID_JSON', 'The request body must be valid JSON within the size limit.');
    }

    require_once dirname(__DIR__, 2) . '/backend/services/RequestLimiter.php';
    $connection = apiDatabaseConnection();
    $email = is_string($requestBody['email'] ?? null) ? trim($requestBody['email']) : '';
    $password = $requestBody['password'] ?? null;
    if (strlen($email) > 150 || !filter_var($email, FILTER_VALIDATE_EMAIL)
        || !is_string($password) || $password === '' || str_contains($password, "\0")) {
        apiError(422, 'VALIDATION_ERROR', 'Enter a valid email address and password.');
    }

    pruneExpiredRequestLimits($connection);
    $isLogin = $route === '/auth/login';
    $ip = requestClientAddress();
    $allowed = bookingTransaction($connection, fn() => [
        $isLogin
            ? takeRequestAttempt($connection, 'customer-login-ip', $ip, 25, 900)
                && takeRequestAttempt($connection, 'customer-login-email', strtolower($email), 8, 900)
            : takeRequestAttempt($connection, 'customer-register-ip', $ip, 10, 900),
    ])[0];
    if (!$allowed) {
        apiError(429, 'AUTH_RATE_LIMIT', 'Too many attempts. Try again in 15 minutes.', ['Retry-After' => '900']);
    }

    if ($isLogin) {

        $statement = $connection->prepare("SELECT id, name, password, password_version FROM users WHERE email=? AND role='user' AND status='active' LIMIT 1");
        if (!$statement) apiError(503, 'AUTH_UNAVAILABLE', 'Sign-in is temporarily unavailable.');
        $statement->bind_param('s', $email);
        if (!$statement->execute()) apiError(503, 'AUTH_UNAVAILABLE', 'Sign-in is temporarily unavailable.');
        $user = $statement->get_result()->fetch_assoc();
        if (!$user) password_hash($password, PASSWORD_DEFAULT);
        if (!$user || !password_verify($password, $user['password'])) {
            apiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
        }
        if (!session_regenerate_id(true)) apiError(500, 'LOGIN_FAILED', 'Could not safely start your customer session.');
        $_SESSION['user_id'] = (int) $user['id'];
        $_SESSION['user_name'] = (string) $user['name'];
        $_SESSION['user_password_version'] = (int) $user['password_version'];
        apiResponse(200, ['success' => true, 'data' => [
            'message' => 'Sign-in successful.',
            'user' => ['id' => (int) $user['id'], 'name' => (string) $user['name']],
        ]]);
    }

    $name = is_string($requestBody['name'] ?? null) ? trim($requestBody['name']) : '';
    $phone = $requestBody['phone'] ?? '';
    if ($name === '' || mb_strlen($name) > 100 || !is_string($phone) || strlen(trim($phone)) > 20) {
        apiError(422, 'VALIDATION_ERROR', 'Complete the name and phone fields within their limits.');
    }
    $phone = trim($phone);
    $confirmPassword = $requestBody['confirm_password'] ?? null;
    if ($password !== $confirmPassword) apiError(422, 'PASSWORD_MISMATCH', 'Passwords do not match.');
    if (!customerPasswordIsStrong($password)) {
        apiError(422, 'WEAK_PASSWORD', 'Use at least 15 characters and at most 72 bytes, with some non-space characters.');
    }

    $check = $connection->prepare('SELECT id FROM users WHERE email=? LIMIT 1');
    if (!$check) apiError(503, 'REGISTRATION_UNAVAILABLE', 'Registration is temporarily unavailable.');
    $check->bind_param('s', $email);
    if (!$check->execute()) apiError(503, 'REGISTRATION_UNAVAILABLE', 'Registration is temporarily unavailable.');
    if ($check->get_result()->num_rows > 0) apiError(409, 'EMAIL_EXISTS', 'Email already registered.');

    $hashedPassword = password_hash($password, PASSWORD_DEFAULT);
    if (!is_string($hashedPassword)) apiError(500, 'REGISTRATION_FAILED', 'Could not create the account. Please try again.');
    $insert = $connection->prepare('INSERT INTO users (name, email, phone, password) VALUES (?,?,?,?)');
    if (!$insert) apiError(503, 'REGISTRATION_UNAVAILABLE', 'Registration is temporarily unavailable.');
    $insert->bind_param('ssss', $name, $email, $phone, $hashedPassword);
    if (!$insert->execute()) {
        if ($connection->errno === 1062) apiError(409, 'EMAIL_EXISTS', 'Email already registered.');
        apiError(500, 'REGISTRATION_FAILED', 'Registration failed. Try again.');
    }
    apiResponse(201, ['success' => true, 'data' => ['message' => 'Account created successfully. You can now sign in.']]);
}

if ($route === '/settings/public') {
    if ($method !== 'GET') {
        apiError(405, 'METHOD_NOT_ALLOWED', 'This endpoint only accepts GET requests.', ['Allow' => 'GET']);
    }

    require_once dirname(__DIR__, 2) . '/backend/api/v1/database.php';
    $connection = apiDatabaseConnection();
    $keys = ['hotel_name', 'hotel_email', 'hotel_phone', 'hotel_address', 'maintenance_mode'];
    $placeholders = implode(',', array_fill(0, count($keys), '?'));
    $statement = $connection->prepare("SELECT setting_key, setting_value FROM settings WHERE setting_key IN ($placeholders)");
    if (!$statement) {
        apiError(500, 'DATA_UNAVAILABLE', 'Hotel settings could not be loaded.');
    }
    [$nameKey, $emailKey, $phoneKey, $addressKey, $maintenanceKey] = $keys;
    $statement->bind_param('sssss', $nameKey, $emailKey, $phoneKey, $addressKey, $maintenanceKey);
    if (!$statement->execute()) {
        apiError(500, 'DATA_UNAVAILABLE', 'Hotel settings could not be loaded.');
    }

    $settings = [
        'hotel_name' => 'Grand Azure Hotel',
        'hotel_email' => 'info@grandazure.com',
        'hotel_phone' => '+91-9876543210',
        'hotel_address' => '123 MG Road, Kolkata, WB 700001',
        'maintenance_mode' => '0',
    ];
    $result = $statement->get_result();
    while ($row = $result->fetch_assoc()) {
        $settings[$row['setting_key']] = $row['setting_value'];
    }

    apiResponse(200, [
        'success' => true,
        'data' => [
            'hotel' => [
                'name' => $settings['hotel_name'],
                'email' => $settings['hotel_email'],
                'phone' => $settings['hotel_phone'],
                'address' => $settings['hotel_address'],
            ],
            'maintenanceMode' => $settings['maintenance_mode'] === '1',
        ],
    ]);
}

if ($route === '/rooms') {
    if ($method !== 'GET') {
        apiError(405, 'METHOD_NOT_ALLOWED', 'This endpoint only accepts GET requests.', ['Allow' => 'GET']);
    }
    require_once dirname(__DIR__, 2) . '/backend/api/v1/database.php';
    $connection = apiDatabaseConnection();
    if (!in_array($_GET['featured'] ?? '', ['1', 'true'], true)) {
        $checkIn = trim((string) ($_GET['check_in'] ?? ''));
        $checkOut = trim((string) ($_GET['check_out'] ?? ''));
        $typeId = filter_var($_GET['type'] ?? '', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        $maxPrice = filter_var($_GET['max_price'] ?? '', FILTER_VALIDATE_FLOAT, ['options' => ['min_range' => 0]]);
        $guests = filter_var($_GET['guests'] ?? '', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 100]]);
        foreach (['check_in' => $checkIn, 'check_out' => $checkOut] as $dateField => $dateValue) {
            if ($dateValue !== '' && (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateValue) || DateTime::createFromFormat('!Y-m-d', $dateValue)?->format('Y-m-d') !== $dateValue)) {
                apiError(400, 'INVALID_QUERY', "The $dateField value must be a valid YYYY-MM-DD date.");
            }
        }
        if (($checkIn === '') !== ($checkOut === '') || ($checkIn !== '' && $checkOut <= $checkIn)) {
            apiError(400, 'INVALID_QUERY', 'Provide both dates, with check-out after check-in.');
        }
        if (isset($_GET['type']) && $_GET['type'] !== '' && $typeId === false) apiError(400, 'INVALID_QUERY', 'Room type must be a positive integer.');
        if (isset($_GET['max_price']) && $_GET['max_price'] !== '' && $maxPrice === false) apiError(400, 'INVALID_QUERY', 'Maximum price must be a non-negative number.');
        if (isset($_GET['guests']) && $_GET['guests'] !== '' && $guests === false) apiError(400, 'INVALID_QUERY', 'Guests must be a positive integer.');

        $conditions = ["r.status = 'available'"];
        $types = '';
        $params = [];
        if ($typeId !== false) { $conditions[] = 'r.type_id = ?'; $types .= 'i'; $params[] = (int) $typeId; }
        if ($maxPrice !== false) { $conditions[] = 'r.price_per_night <= ?'; $types .= 'd'; $params[] = (float) $maxPrice; }
        if ($guests !== false) { $conditions[] = 'r.capacity >= ?'; $types .= 'i'; $params[] = (int) $guests; }
        if ($checkIn !== '') {
            $conditions[] = "r.id NOT IN (SELECT room_id FROM bookings WHERE booking_status IN ('confirmed','completed') AND check_in < ? AND check_out > ?)";
            $types .= 'ss'; $params[] = $checkOut; $params[] = $checkIn;
        }
        $roomStatement = $connection->prepare(
            'SELECT r.id, r.room_number, r.type_id, r.price_per_night, r.capacity, r.description, r.image, r.amenities, t.name AS type_name FROM rooms r JOIN room_types t ON r.type_id=t.id WHERE ' . implode(' AND ', $conditions) . ' ORDER BY r.id'
        );
        if (!$roomStatement) apiError(500, 'DATA_UNAVAILABLE', 'Rooms could not be loaded.');
        if ($params) {
            $bind = [$types];
            foreach ($params as $index => $value) { $bind[] = &$params[$index]; }
            call_user_func_array([$roomStatement, 'bind_param'], $bind);
        }
        if (!$roomStatement->execute()) apiError(500, 'DATA_UNAVAILABLE', 'Rooms could not be loaded.');
        $rooms = $roomStatement->get_result()->fetch_all(MYSQLI_ASSOC);
        $typeStatement = $connection->prepare('SELECT id, name FROM room_types ORDER BY id');
        if (!$typeStatement || !$typeStatement->execute()) apiError(500, 'DATA_UNAVAILABLE', 'Room types could not be loaded.');
        $roomTypes = $typeStatement->get_result()->fetch_all(MYSQLI_ASSOC);
        apiResponse(200, ['success' => true, 'data' => ['rooms' => $rooms, 'roomTypes' => $roomTypes, 'total' => count($rooms)]]);
    }
    if (!in_array($_GET['featured'] ?? '', ['1', 'true'], true)) {
        apiError(400, 'INVALID_QUERY', 'The featured=1 query parameter must be 1 or true.');
    }
    $roomStatement = $connection->prepare(
        "SELECT r.id, r.room_number, r.type_id, r.price_per_night, r.capacity, r.description, r.image, r.amenities, t.name AS type_name
         FROM rooms r
         JOIN room_types t ON r.type_id = t.id
         WHERE r.status = 'available'
         LIMIT 3"
    );
    if (!$roomStatement || !$roomStatement->execute()) {
        apiError(500, 'DATA_UNAVAILABLE', 'Featured rooms could not be loaded.');
    }
    $rooms = $roomStatement->get_result()->fetch_all(MYSQLI_ASSOC);

    $typeStatement = $connection->prepare('SELECT id, name FROM room_types ORDER BY id');
    if (!$typeStatement || !$typeStatement->execute()) {
        apiError(500, 'DATA_UNAVAILABLE', 'Room types could not be loaded.');
    }
    $roomTypes = $typeStatement->get_result()->fetch_all(MYSQLI_ASSOC);

    apiResponse(200, [
        'success' => true,
        'data' => ['rooms' => $rooms, 'roomTypes' => $roomTypes],
    ]);
}

if (preg_match('#^/rooms/(\d+)$#', $route, $roomRoute)) {
    if ($method !== 'GET') apiError(405, 'METHOD_NOT_ALLOWED', 'This endpoint only accepts GET requests.', ['Allow' => 'GET']);
    require_once dirname(__DIR__, 2) . '/backend/api/v1/database.php';
    $connection = apiDatabaseConnection();
    $roomId = (int) $roomRoute[1];
    $roomStatement = $connection->prepare('SELECT r.id, r.room_number, r.type_id, r.price_per_night, r.capacity, r.description, r.image, r.amenities, r.status, t.name AS type_name FROM rooms r JOIN room_types t ON r.type_id=t.id WHERE r.id=?');
    if (!$roomStatement) apiError(500, 'DATA_UNAVAILABLE', 'Room details could not be loaded.');
    $roomStatement->bind_param('i', $roomId);
    if (!$roomStatement->execute()) apiError(500, 'DATA_UNAVAILABLE', 'Room details could not be loaded.');
    $room = $roomStatement->get_result()->fetch_assoc();
    if (!$room) apiError(404, 'ROOM_NOT_FOUND', 'The requested room was not found.');

    $reviewStatement = $connection->prepare("SELECT rv.id, rv.rating, rv.comment, rv.created_at, u.name AS user_name FROM reviews rv JOIN users u ON rv.user_id=u.id WHERE rv.room_id=? AND rv.status='approved' ORDER BY rv.created_at DESC");
    $averageStatement = $connection->prepare("SELECT AVG(rating) AS average_rating, COUNT(*) AS total FROM reviews WHERE room_id=? AND status='approved'");
    if (!$reviewStatement || !$averageStatement) apiError(500, 'DATA_UNAVAILABLE', 'Room reviews could not be loaded.');
    $reviewStatement->bind_param('i', $roomId);
    $averageStatement->bind_param('i', $roomId);
    if (!$reviewStatement->execute()) apiError(500, 'DATA_UNAVAILABLE', 'Room reviews could not be loaded.');
    $reviews = $reviewStatement->get_result()->fetch_all(MYSQLI_ASSOC);
    if (!$averageStatement->execute()) apiError(500, 'DATA_UNAVAILABLE', 'Room reviews could not be loaded.');
    $rating = $averageStatement->get_result()->fetch_assoc();
    apiResponse(200, ['success' => true, 'data' => [
        'room' => $room,
        'reviews' => $reviews,
        'averageRating' => $rating['average_rating'] !== null ? (float) $rating['average_rating'] : null,
        'totalReviews' => (int) $rating['total'],
    ]]);
}

if ($route === '/facilities') {
    if ($method !== 'GET') {
        apiError(405, 'METHOD_NOT_ALLOWED', 'This endpoint only accepts GET requests.', ['Allow' => 'GET']);
    }

    require_once dirname(__DIR__, 2) . '/backend/api/v1/database.php';
    $connection = apiDatabaseConnection();
    $limit = null;
    if (isset($_GET['limit'])) {
        $limitValue = filter_var($_GET['limit'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 100]]);
        if ($limitValue === false) {
            apiError(400, 'INVALID_QUERY', 'The limit must be an integer from 1 to 100.');
        }
        $limit = (int) $limitValue;
    }

    if ($limit === null) {
        $facilityStatement = $connection->prepare('SELECT id, name, icon, image, description FROM facilities');
    } else {
        $facilityStatement = $connection->prepare('SELECT id, name, icon, image, description FROM facilities LIMIT ?');
        if ($facilityStatement) {
            $facilityStatement->bind_param('i', $limit);
        }
    }
    if (!$facilityStatement || !$facilityStatement->execute()) {
        apiError(500, 'DATA_UNAVAILABLE', 'Hotel facilities could not be loaded.');
    }
    $facilities = $facilityStatement->get_result()->fetch_all(MYSQLI_ASSOC);

    apiResponse(200, [
        'success' => true,
        'data' => ['facilities' => $facilities],
    ]);
}

apiError(404, 'NOT_FOUND', 'The requested API endpoint was not found.');
