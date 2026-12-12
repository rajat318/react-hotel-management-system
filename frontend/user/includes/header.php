<?php
// user/includes/header.php
header('Content-Type: text/html; charset=UTF-8');
require_once __DIR__ . '/../../../backend/config/session.php';
startProjectSession();
require_once __DIR__ . '/../../../backend/config/db.php';

// Get hotel name from settings
$res = $conn->query("SELECT setting_value FROM settings WHERE setting_key='hotel_name'");
$hotel_name = ($res && $r = $res->fetch_assoc()) ? $r['setting_value'] : 'Grand Azure Hotel';
?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title><?= htmlspecialchars($hotel_name) ?></title>
<link rel="stylesheet" href="/react-hotel-management-system/frontend/assets/css/style.css?v=20260809-3">
</head>
<body>
<nav class="navbar">
    <div class="logo">Grand<span>Azure</span></div>
    <ul class="nav-links">
        <li><a href="/react-hotel-management-system/frontend/react/dist/" class="<?= basename($_SERVER['PHP_SELF'])=='index.php'?'active':'' ?>">Home</a></li>
        <li><a href="/react-hotel-management-system/frontend/react/dist/rooms" class="<?= basename($_SERVER['PHP_SELF'])=='rooms.php'?'active':'' ?>">Rooms</a></li>
        <li><a href="/react-hotel-management-system/frontend/react/dist/facilities" class="<?= basename($_SERVER['PHP_SELF'])=='facilities.php'?'active':'' ?>">Facilities</a></li>
        <li><a href="/react-hotel-management-system/frontend/react/dist/about" class="<?= basename($_SERVER['PHP_SELF'])=='about.php'?'active':'' ?>">About</a></li>
        <?php if(isset($_SESSION['user_id'])): ?>
        <li><a href="/react-hotel-management-system/frontend/user/pages/account.php">My Account</a></li>
        <li><a href="/react-hotel-management-system/frontend/react/dist/logout" class="btn btn-outline btn-sm">Logout</a></li>
        <?php else: ?>
        <li><a href="/react-hotel-management-system/frontend/react/dist/login" class="btn btn-outline btn-sm">Login</a></li>
        <li><a href="/react-hotel-management-system/frontend/react/dist/register" class="btn btn-gold btn-sm">Register</a></li>
        <?php endif; ?>
    </ul>
</nav>
