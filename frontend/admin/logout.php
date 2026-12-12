<?php
require_once __DIR__ . '/../../backend/config/session.php';
startProjectSession();
session_destroy();
header("Location: /react-hotel-management-system/frontend/admin/login.php");
exit();
