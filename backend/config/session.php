<?php
declare(strict_types=1);

function startProjectSession(): bool
{
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('ReactHotelManagementSession');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/react-hotel-management-system/',
        'secure' => !empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);

    return session_start();
}