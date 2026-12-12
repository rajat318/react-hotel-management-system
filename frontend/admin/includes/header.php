<?php
// admin/includes/header.php
// Retain the legacy files as entry points while routing management through the React APIs.
$legacyModule = strtolower(pathinfo($_SERVER['SCRIPT_FILENAME'] ?? '', PATHINFO_FILENAME));
if (in_array($legacyModule, ['staff', 'reviews', 'reports', 'settings'], true)) {
    header('Location: /react-hotel-management-system/frontend/react/dist/admin/' . $legacyModule, true, 303);
    exit();
}
header('Content-Type: text/html; charset=UTF-8');
header('Cache-Control: no-store, private');
require_once __DIR__ . '/../../../backend/config/session.php';
require_once __DIR__ . '/../../../backend/config/admin_session.php';
if (!startProjectSession(admin: true)) {
    http_response_code(503);
    exit('The admin session could not be started.');
}
if (!isset($_SESSION['admin_id'])) {
    header('Location: /react-hotel-management-system/frontend/react/dist/admin/login');
    exit();
}
require_once __DIR__ . '/../../../backend/config/db.php';
try {
    if (!authenticatedProjectAdmin($conn)) {
        header('Location: /react-hotel-management-system/frontend/react/dist/admin/login');
        exit();
    }
    $_SESSION['_api_csrf_token'] ??= bin2hex(random_bytes(32));
} catch (Throwable $error) {
    http_response_code(503);
    exit('The admin session could not be verified.');
}

$page_title = $page_title ?? 'Dashboard';
?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title><?= htmlspecialchars($page_title) ?> - Admin Panel</title>
<link rel="stylesheet" href="/react-hotel-management-system/frontend/assets/css/admin.css">
</head>
<body>

<aside class="sidebar">
    <div class="sidebar-logo">
        Grand Azure
        <small>Admin Panel</small>
    </div>
    <nav class="sidebar-nav">
        <div class="nav-group-label">Main</div>
        <a href="/react-hotel-management-system/frontend/react/dist/admin/dashboard">
            <span class="icon">DB</span> Dashboard
        </a>
        <div class="nav-group-label">Manage</div>
        <a href="/react-hotel-management-system/frontend/react/dist/admin/rooms" class="<?= basename($_SERVER['PHP_SELF'])=='rooms.php'?'active':'' ?>">
            <span class="icon">RM</span> Rooms
        </a>
        <a href="/react-hotel-management-system/frontend/react/dist/admin/bookings" class="<?= basename($_SERVER['PHP_SELF'])=='bookings.php'?'active':'' ?>">
            <span class="icon">BK</span> Bookings
        </a>
        <a href="/react-hotel-management-system/frontend/react/dist/admin/staff" class="<?= basename($_SERVER['PHP_SELF'])=='staff.php'?'active':'' ?>">
            <span class="icon">ST</span> Staff
        </a>
        <a href="/react-hotel-management-system/frontend/react/dist/admin/customers" class="<?= basename($_SERVER['PHP_SELF'])=='users.php'?'active':'' ?>">
            <span class="icon">US</span> Customers
        </a>
        <a href="/react-hotel-management-system/frontend/react/dist/admin/reviews" class="<?= basename($_SERVER['PHP_SELF'])=='reviews.php'?'active':'' ?>">
            <span class="icon">RV</span> Reviews
        </a>
        <div class="nav-group-label">System</div>
        <a href="/react-hotel-management-system/frontend/react/dist/admin/settings" class="<?= basename($_SERVER['PHP_SELF'])=='settings.php'?'active':'' ?>">
            <span class="icon">SE</span> Settings
        </a>
        <a href="/react-hotel-management-system/frontend/react/dist/admin/reports" class="<?= basename($_SERVER['PHP_SELF'])=='reports.php'?'active':'' ?>">
            <span class="icon">RP</span> Reports
        </a>
        <a href="/react-hotel-management-system/frontend/react/dist/" target="_blank">
            <span class="icon">VS</span> View Site
        </a>
    </nav>
    <div class="sidebar-bottom">
        <form method="POST" action="/react-hotel-management-system/frontend/admin/logout.php">
            <input type="hidden" name="csrf_token" value="<?= htmlspecialchars($_SESSION['_api_csrf_token'], ENT_QUOTES) ?>">
            <button type="submit">Sign out</button>
        </form>
    </div>
</aside>

<div class="main-content">
    <div class="topbar">
        <h2><?= htmlspecialchars($page_title) ?></h2>
        <div class="admin-info">
            <span style="font-size:0.88rem;color:#888;">Welcome, <?= htmlspecialchars($_SESSION['admin_name'] ?? 'Admin') ?></span>
            <div class="avatar"><?= strtoupper(substr($_SESSION['admin_name'] ?? 'A', 0, 1)) ?></div>
        </div>
    </div>
    <div class="content-area">
