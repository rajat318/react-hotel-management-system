<?php
// admin/includes/header.php
header('Content-Type: text/html; charset=UTF-8');
require_once __DIR__ . '/../../../backend/config/session.php';
startProjectSession();
require_once __DIR__ . '/../../../backend/config/db.php';

if (!isset($_SESSION['admin_id']) && basename($_SERVER['PHP_SELF']) !== 'login.php') {
    header('Location: /react-hotel-management-system/frontend/admin/login.php');
    exit();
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
        <a href="/react-hotel-management-system/frontend/admin/pages/dashboard.php" class="<?= basename($_SERVER['PHP_SELF'])=='dashboard.php'?'active':'' ?>">
            <span class="icon">DB</span> Dashboard
        </a>
        <div class="nav-group-label">Manage</div>
        <a href="/react-hotel-management-system/frontend/admin/pages/rooms.php" class="<?= basename($_SERVER['PHP_SELF'])=='rooms.php'?'active':'' ?>">
            <span class="icon">RM</span> Rooms
        </a>
        <a href="/react-hotel-management-system/frontend/admin/pages/bookings.php" class="<?= basename($_SERVER['PHP_SELF'])=='bookings.php'?'active':'' ?>">
            <span class="icon">BK</span> Bookings
        </a>
        <a href="/react-hotel-management-system/frontend/admin/pages/staff.php" class="<?= basename($_SERVER['PHP_SELF'])=='staff.php'?'active':'' ?>">
            <span class="icon">ST</span> Staff
        </a>
        <a href="/react-hotel-management-system/frontend/admin/pages/users.php" class="<?= basename($_SERVER['PHP_SELF'])=='users.php'?'active':'' ?>">
            <span class="icon">US</span> Users
        </a>
        <a href="/react-hotel-management-system/frontend/admin/pages/reviews.php" class="<?= basename($_SERVER['PHP_SELF'])=='reviews.php'?'active':'' ?>">
            <span class="icon">RV</span> Reviews
        </a>
        <div class="nav-group-label">System</div>
        <a href="/react-hotel-management-system/frontend/admin/pages/settings.php" class="<?= basename($_SERVER['PHP_SELF'])=='settings.php'?'active':'' ?>">
            <span class="icon">SE</span> Settings
        </a>
        <a href="/react-hotel-management-system/frontend/admin/pages/reports.php" class="<?= basename($_SERVER['PHP_SELF'])=='reports.php'?'active':'' ?>">
            <span class="icon">RP</span> Reports
        </a>
        <a href="/react-hotel-management-system/frontend/react/dist/" target="_blank">
            <span class="icon">VS</span> View Site
        </a>
    </nav>
    <div class="sidebar-bottom">
        <a href="/react-hotel-management-system/frontend/admin/logout.php">
            <span>LG</span> Logout
        </a>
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
