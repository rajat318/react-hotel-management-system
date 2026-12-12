<?php
declare(strict_types=1);

function projectRequestIsHttps(): bool
{
    return in_array(strtolower((string) ($_SERVER['HTTPS'] ?? '')), ['on', '1'], true);
}

function startProjectSession(bool $admin = false): bool
{
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name($admin ? 'ReactHotelAdminSession' : 'ReactHotelManagementSession');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/react-hotel-management-system/',
        'secure' => projectRequestIsHttps(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);

    $started = session_start();
    if ($started && !$admin) {
        // Old PHP admin sessions used this cookie. Keep only the customer identity here.
        unset($_SESSION['admin_id'], $_SESSION['admin_name']);
    }
    return $started;
}
