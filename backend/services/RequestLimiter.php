<?php
declare(strict_types=1);

require_once __DIR__ . '/BookingStore.php';

function requestClientAddress(): string
{
    // Only trust the address resolved by the web server.
    $address = $_SERVER['REMOTE_ADDR'] ?? '';
    return filter_var($address, FILTER_VALIDATE_IP) ? inet_ntop(inet_pton($address)) : 'unknown';
}

function pruneExpiredRequestLimits(mysqli $db): void
{
    bookingQuery($db, 'DELETE FROM password_recovery_limits WHERE window_end <= UTC_TIMESTAMP()
        ORDER BY window_end LIMIT 50');
}

// Called within a transaction so concurrent requests cannot exceed a limit.
function takeRequestAttempt(mysqli $db, string $scope, string $value, int $limit, int $seconds): bool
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
