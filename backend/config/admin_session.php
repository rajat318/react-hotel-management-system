<?php
declare(strict_types=1);

const ADMIN_IDLE_SECONDS = 1800;
const ADMIN_SESSION_SECONDS = 28800;

function authenticatedProjectAdmin(mysqli $db): ?array
{
    $id = (int) ($_SESSION['admin_id'] ?? 0);
    $now = time();
    if (!$id || $now - (int) ($_SESSION['admin_last_seen'] ?? 0) >= ADMIN_IDLE_SECONDS
        || $now - (int) ($_SESSION['admin_issued_at'] ?? 0) >= ADMIN_SESSION_SECONDS) {
        if ($id) clearProjectAdminIdentity();
        return null;
    }

    $result = $db->execute_query("SELECT id, name, password_version FROM users
        WHERE id=? AND role='admin' AND status='active'", [$id]);
    if ($result === false) {
        throw new RuntimeException('Admin session could not be verified.');
    }

    $admin = $result->fetch_assoc();
    if (!$admin || (int) $admin['password_version'] !== (int) ($_SESSION['admin_password_version'] ?? -1)) {
        clearProjectAdminIdentity();
        return null;
    }

    $_SESSION['admin_last_seen'] = $now;
    $_SESSION['admin_name'] = $admin['name'];
    return ['id' => (int) $admin['id'], 'name' => (string) $admin['name']];
}

function clearProjectAdminIdentity(): void
{
    unset($_SESSION['admin_id'], $_SESSION['admin_name'], $_SESSION['admin_password_version'],
        $_SESSION['admin_issued_at'], $_SESSION['admin_last_seen'], $_SESSION['_booking_status_token']);
}

function endProjectAdminSession(): bool
{
    $_SESSION = [];
    return session_regenerate_id(true);
}
