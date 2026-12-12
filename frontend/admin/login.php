<?php
// admin/login.php
header('Content-Type: text/html; charset=UTF-8');
require_once __DIR__ . '/../../backend/config/session.php';
startProjectSession();
if (isset($_SESSION['admin_id'])) { header("Location: pages/dashboard.php"); exit(); }
require_once __DIR__ . '/../../backend/config/db.php';

$error = '';
if ($_SERVER['REQUEST_METHOD'] == 'POST') {
    $email    = trim($_POST['email']);
    $password = $_POST['password'];

    $stmt = $conn->prepare("SELECT * FROM users WHERE email=? AND role='admin'");
    $stmt->bind_param('s', $email);
    $stmt->execute();
    $admin = $stmt->get_result()->fetch_assoc();

    if ($admin && password_verify($password, $admin['password'])) {
        $_SESSION['admin_id']   = $admin['id'];
        $_SESSION['admin_name'] = $admin['name'];
        header("Location: pages/dashboard.php"); exit();
    } else {
        $error = "Invalid credentials.";
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Admin Login — Grand Azure</title>
<link rel="stylesheet" href="/react-hotel-management-system/frontend/assets/css/admin.css">
<style>
body { background: linear-gradient(135deg,#1a1a2e,#16213e); display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; }
.login-box { background:#fff; border-radius:16px; padding:48px 40px; width:100%; max-width:400px; box-shadow:0 24px 80px rgba(0,0,0,0.4); }
.logo { font-family:'Playfair Display',serif; font-size:1.5rem; color:var(--gold); text-align:center; margin-bottom:4px; }
.sub { text-align:center; color:#888; font-size:0.85rem; margin-bottom:28px; }
</style>
</head>
<body>
<div class="login-box">
    <div class="logo">Grand Azure</div>
    <div class="sub">Admin Panel — Secure Login</div>
    <?php if($error): ?><div class="alert alert-danger"><?= htmlspecialchars($error) ?></div><?php endif; ?>
    <form method="POST">
        <div class="form-group">
            <label>Admin Email</label>
            <input type="email" name="email" required autofocus placeholder="admin@hotel.com">
        </div>
        <div class="form-group">
            <label>Password</label>
            <input type="password" name="password" required placeholder="••••••••">
        </div>
        <button type="submit" class="btn btn-gold" style="width:100%;justify-content:center;padding:14px;margin-top:8px;">Login to Admin Panel</button>
    </form>
    <p style="text-align:center;margin-top:16px;font-size:0.82rem;">
        <a href="/react-hotel-management-system/frontend/react/dist/" style="color:#aaa;">← Back to Hotel Site</a>
    </p>
</div>
</body>
</html>
