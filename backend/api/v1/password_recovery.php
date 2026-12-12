<?php
declare(strict_types=1);

require_once __DIR__ . '/database.php';
require_once __DIR__ . '/customer_session.php';
require_once __DIR__ . '/../../services/BookingStore.php';
require_once __DIR__ . '/../../services/BrevoMailService.php';

const RECOVERY_LINK_MINUTES = 30;

// Called within a transaction so concurrent requests cannot exceed a limit.
function takeRecoveryAttempt(mysqli $db, string $scope, string $value, int $limit, int $seconds): bool
{
    $scopeHash = hash('sha256', $scope . ':' . $value);
    bookingQuery($db, 'INSERT INTO password_recovery_limits (scope_hash, attempts, window_end)
        VALUES (?, 0, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND))
        ON DUPLICATE KEY UPDATE scope_hash=scope_hash', [$scopeHash, $seconds]);
    $row = bookingQuery($db, 'SELECT attempts, window_end <= UTC_TIMESTAMP() AS expired
        FROM password_recovery_limits WHERE scope_hash=? FOR UPDATE', [$scopeHash])->fetch_assoc();
    if ((int) $row['expired'] === 1) {
        bookingQuery($db, 'UPDATE password_recovery_limits SET attempts=1,
            window_end=DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND) WHERE scope_hash=?', [$seconds, $scopeHash]);
        return true;
    }
    if ((int) $row['attempts'] >= $limit) {
        return false;
    }

    bookingQuery($db, 'UPDATE password_recovery_limits SET attempts=attempts+1 WHERE scope_hash=?', [$scopeHash]);
    return true;
}

function recoveryNetworkAllowed(mysqli $db, bool $forgot): bool
{
    // Use the peer address supplied by the server, rather than a request header.
    $address = $_SERVER['REMOTE_ADDR'] ?? '';
    $ip = filter_var($address, FILTER_VALIDATE_IP) ? inet_ntop(inet_pton($address)) : 'unknown';
    bookingQuery($db, 'DELETE FROM password_recovery_limits WHERE window_end <= UTC_TIMESTAMP()
        ORDER BY window_end LIMIT 50');
    return bookingTransaction($db, fn() => [
        takeRecoveryAttempt($db, $forgot ? 'forgot-ip' : 'reset-ip', $ip, $forgot ? 15 : 20, 900),
    ])[0];
}

function configuredResetPage(): ?string
{
    $url = projectEnv('PASSWORD_RESET_PAGE_URL');
    $parts = parse_url($url);
    if (!is_array($parts) || !filter_var($url, FILTER_VALIDATE_URL)) {
        return null;
    }
    $scheme = $parts['scheme'] ?? '';
    $host = strtolower($parts['host'] ?? '');
    $local = in_array($host, ['localhost', '127.0.0.1', '[::1]'], true);
    if (!($scheme === 'https' || ($scheme === 'http' && $local))
        || array_intersect(['user', 'pass', 'query', 'fragment'], array_keys($parts))
        || !str_ends_with($parts['path'] ?? '', '/reset-password')) {
        return null;
    }
    return $url;
}

function sendRecoveryLink(mysqli $db, string $email): void
{
    $issued = bookingTransaction($db, function () use ($db, $email): array {
        $customer = bookingQuery($db, "SELECT id, email FROM users WHERE email=? AND role='user' AND status='active' FOR UPDATE",
            [$email])->fetch_assoc();
        if (!$customer || !takeRecoveryAttempt($db, 'forgot-user', (string) $customer['id'], 3, 1800)) {
            return [];
        }

        $token = bin2hex(random_bytes(32));
        $userId = (int) $customer['id'];
        bookingQuery($db, 'DELETE FROM password_resets WHERE user_id=?', [$userId]);
        bookingQuery($db, 'INSERT INTO password_resets (user_id, token_hash, expires_at)
            VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE))',
            [$userId, hash('sha256', $token), RECOVERY_LINK_MINUTES]);

        // The raw token exists only in memory until it is handed to the email transport.
        return ['email' => $customer['email'], 'token' => $token];
    });

    if ($issued) {
        $page = configuredResetPage();
        if ($page === null) {
            error_log('Password recovery email skipped because the reset page URL is not configured.');
            return;
        }
        (new BrevoMailService())->sendPasswordReset($issued['email'], $page . '#token=' . $issued['token'], RECOVERY_LINK_MINUTES);
    }
}

function recoveryPassword(array $body): string
{
    $password = $body['password'] ?? null;
    $confirm = $body['confirm_password'] ?? null;
    if (!is_string($password) || !is_string($confirm) || $password !== $confirm) {
        apiError(422, 'PASSWORD_MISMATCH', 'The passwords must match.');
    }

    // PHP 8.2 PASSWORD_DEFAULT is bcrypt, which only uses the first 72 bytes.
    if (strlen($password) > 72 || str_contains($password, "\0")
        || mb_strlen($password, 'UTF-8') < 15 || preg_match('/^\s*$/u', $password)) {
        apiError(422, 'WEAK_PASSWORD', 'Use at least 15 characters and at most 72 bytes, with some non-space characters.');
    }
    return $password;
}

function redeemRecoveryToken(mysqli $db, string $token, string $password): ?int
{
    $hash = hash('sha256', $token);
    $candidate = bookingQuery($db, 'SELECT user_id FROM password_resets
        WHERE token_hash=? AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP()', [$hash])->fetch_assoc();
    if (!$candidate) {
        return null;
    }

    $userId = (int) $candidate['user_id'];
    $result = bookingTransaction($db, function () use ($db, $userId, $hash, $password): array {
        // Issuance and redemption both lock the customer before writing the reset row.
        $customer = bookingQuery($db, "SELECT id FROM users WHERE id=? AND role='user' AND status='active' FOR UPDATE",
            [$userId])->fetch_assoc();
        if (!$customer) {
            return [];
        }

        bookingQuery($db, 'UPDATE password_resets SET consumed_at=UTC_TIMESTAMP()
            WHERE user_id=? AND token_hash=? AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP()', [$userId, $hash]);
        if ($db->affected_rows !== 1) {
            return [];
        }

        bookingQuery($db, 'UPDATE users SET password=?, password_version=password_version+1 WHERE id=?',
            [password_hash($password, PASSWORD_DEFAULT), $userId]);
        return [$userId];
    });
    return $result[0] ?? null;
}

function handlePasswordRecovery(string $route, string $method): void
{
    if ($method !== 'POST') {
        apiError(405, 'METHOD_NOT_ALLOWED', 'This endpoint only accepts POST requests.', ['Allow' => 'POST']);
    }

    $forgot = $route === '/auth/forgot-password';
    if ($forgot) session_write_close();
    $db = apiDatabaseConnection();
    $generic = ['success' => true, 'data' => [
        'message' => 'If an eligible account exists for that email, a password reset link will be sent.',
    ]];

    try {
        if (!recoveryNetworkAllowed($db, $forgot)) {
            if ($forgot) apiResponse(202, $generic);
            apiError(429, 'RECOVERY_RATE_LIMIT', 'Too many reset attempts. Try again in 15 minutes.', ['Retry-After' => '900']);
        }

        $input = (string) file_get_contents('php://input', false, null, 0, 4097);
        $body = strlen($input) <= 4096 ? json_decode($input, true) : null;
        if (!is_array($body)) apiError(400, 'INVALID_JSON', 'The request body must be valid JSON within the size limit.');

        if ($forgot) {
            $email = is_string($body['email'] ?? null) ? trim($body['email']) : '';
            if (strlen($email) > 150 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
                apiError(422, 'INVALID_EMAIL', 'Enter a valid email address.');
            }

            // Finish responding before any account lookup or email transport.
            apiResponse(202, $generic, [], fn() => sendRecoveryLink($db, $email));
        }

        $password = recoveryPassword($body);
        $token = $body['token'] ?? null;
        $userId = is_string($token) && preg_match('/^[0-9a-f]{64}$/D', $token)
            ? redeemRecoveryToken($db, $token, $password) : null;
        if ($userId === null) {
            apiError(422, 'INVALID_RESET_TOKEN', 'This reset link is invalid, expired, or already used. Request a new link.');
        }
        if ((int) ($_SESSION['user_id'] ?? 0) === $userId) {
            clearCustomerSession();
        }

        apiResponse(200, ['success' => true, 'data' => ['message' => 'Password updated. Sign in with your new password.']]);
    } catch (Throwable $error) {
        error_log('Password recovery operation failed.');
        apiError(503, 'RECOVERY_UNAVAILABLE', 'Password recovery is temporarily unavailable. Try again later.');
    }
}
