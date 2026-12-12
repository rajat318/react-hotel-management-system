<?php
declare(strict_types=1);

require_once __DIR__ . '/database.php';

function clearCustomerSession(): void
{
    unset($_SESSION['user_id'], $_SESSION['user_name'], $_SESSION['user_password_version']);
}

function validateCustomerSession(): void
{
    if (!isset($_SESSION['user_id']) || isset($_SESSION['admin_id'])) {
        return;
    }

    $db = apiDatabaseConnection();
    $result = $db->execute_query("SELECT name, password_version FROM users
        WHERE id=? AND role='user' AND status='active'", [(int) $_SESSION['user_id']]);
    if ($result === false) {
        apiError(503, 'SESSION_UNAVAILABLE', 'The customer session could not be verified.');
    }

    $customer = $result->fetch_assoc();
    // Sessions created before the migration have version zero.
    if (!$customer || (int) $customer['password_version'] !== (int) ($_SESSION['user_password_version'] ?? 0)) {
        clearCustomerSession();
        return;
    }

    $_SESSION['user_name'] = $customer['name'];
}

function customerPasswordIsStrong(string $password): bool
{
    // Bcrypt uses only the first 72 bytes. Keep the policy consistent for new credentials.
    return strlen($password) <= 72 && !str_contains($password, "\0")
        && mb_strlen($password, 'UTF-8') >= 15 && !preg_match('/^\s*$/u', $password);
}
