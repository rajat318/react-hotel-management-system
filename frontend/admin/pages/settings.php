<?php
$page_title = 'System Settings';
include '../includes/header.php';

$msg = '';

// Save settings
if ($_SERVER['REQUEST_METHOD'] == 'POST') {
    $keys = ['hotel_name','hotel_email','hotel_phone','hotel_address','maintenance_mode'];
    foreach ($keys as $key) {
        $val = trim($_POST[$key] ?? '');
        $upd = $conn->prepare("INSERT INTO settings (setting_key, setting_value) VALUES (?,?) ON DUPLICATE KEY UPDATE setting_value=?");
        $upd->bind_param('sss', $key, $val, $val);
        $upd->execute();
    }
    $msg = "Settings saved successfully!";
}

// Fetch all settings
$settings = [];
$res = $conn->query("SELECT setting_key, setting_value FROM settings");
while ($row = $res->fetch_assoc()) {
    $settings[$row['setting_key']] = $row['setting_value'];
}
$maintenance = $settings['maintenance_mode'] ?? '0';
?>

<?php if($msg): ?><div class="alert alert-success"><?= htmlspecialchars($msg) ?></div><?php endif; ?>

<?php if($maintenance == '1'): ?>
<div class="alert alert-warning">⚠️ <strong>Maintenance Mode is ON.</strong> The hotel website is currently hidden from guests.</div>
<?php endif; ?>

<div style="display:grid;grid-template-columns:1fr 340px;gap:24px;align-items:start;">

    <form method="POST">
        <!-- Hotel Info -->
        <div class="card" style="margin-bottom:20px;">
            <h3 style="margin-bottom:20px;">Hotel Information</h3>
            <div class="form-group">
                <label>Hotel Name</label>
                <input type="text" name="hotel_name" value="<?= htmlspecialchars($settings['hotel_name'] ?? '') ?>" required>
            </div>
            <div class="form-group">
                <label>Contact Email</label>
                <input type="email" name="hotel_email" value="<?= htmlspecialchars($settings['hotel_email'] ?? '') ?>">
            </div>
            <div class="form-group">
                <label>Phone Number</label>
                <input type="text" name="hotel_phone" value="<?= htmlspecialchars($settings['hotel_phone'] ?? '') ?>">
            </div>
            <div class="form-group">
                <label>Address</label>
                <textarea name="hotel_address" rows="3"><?= htmlspecialchars($settings['hotel_address'] ?? '') ?></textarea>
            </div>
        </div>

        <!-- Maintenance -->
        <div class="card" style="margin-bottom:20px;">
            <h3 style="margin-bottom:16px;">Maintenance Mode</h3>
            <p style="color:#666;font-size:0.9rem;margin-bottom:16px;">When ON, the hotel website shows a maintenance page to guests. Admin panel remains accessible.</p>
            <div style="display:flex;gap:16px;align-items:center;">
                <label style="display:flex;align-items:center;gap:10px;cursor:pointer;padding:14px 20px;border:2px solid <?= $maintenance=='0'?'#2ecc71':'#e8e4dc' ?>;border-radius:10px;flex:1;transition:all 0.3s;">
                    <input type="radio" name="maintenance_mode" value="0" <?= $maintenance=='0'?'checked':'' ?> style="width:18px;height:18px;accent-color:#2ecc71;">
                    <div>
                        <div style="font-weight:600;color:#2ecc71;">🟢 Website Live</div>
                        <div style="font-size:0.8rem;color:#888;">Hotel site is publicly accessible</div>
                    </div>
                </label>
                <label style="display:flex;align-items:center;gap:10px;cursor:pointer;padding:14px 20px;border:2px solid <?= $maintenance=='1'?'#e74c3c':'#e8e4dc' ?>;border-radius:10px;flex:1;transition:all 0.3s;">
                    <input type="radio" name="maintenance_mode" value="1" <?= $maintenance=='1'?'checked':'' ?> style="width:18px;height:18px;accent-color:#e74c3c;">
                    <div>
                        <div style="font-weight:600;color:#e74c3c;">🔴 Maintenance Mode</div>
                        <div style="font-size:0.8rem;color:#888;">Hide site from guests</div>
                    </div>
                </label>
            </div>
        </div>

        <button type="submit" class="btn btn-gold" style="padding:13px 32px;">💾 Save All Settings</button>
    </form>

    <!-- QUICK INFO PANEL -->
    <div>
        <div class="card" style="margin-bottom:20px;">
            <h3 style="margin-bottom:16px;">System Info</h3>
            <?php
            $stats = [
                ['Total Rooms',    $conn->query("SELECT COUNT(*) as c FROM rooms")->fetch_assoc()['c']],
                ['Active Bookings',$conn->query("SELECT COUNT(*) as c FROM bookings WHERE booking_status='confirmed'")->fetch_assoc()['c']],
                ['Total Users',    $conn->query("SELECT COUNT(*) as c FROM users WHERE role='user'")->fetch_assoc()['c']],
                ['Pending Reviews',$conn->query("SELECT COUNT(*) as c FROM reviews WHERE status='pending'")->fetch_assoc()['c']],
            ];
            foreach ($stats as $s): ?>
            <div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #f0ede6;font-size:0.9rem;">
                <span style="color:#666;"><?= $s[0] ?></span>
                <strong><?= $s[1] ?></strong>
            </div>
            <?php endforeach; ?>
            <div style="padding-top:12px;font-size:0.82rem;color:#aaa;">PHP <?= phpversion() ?> | MySQL</div>
        </div>

        <div class="card">
            <h3 style="margin-bottom:16px;">Quick Links</h3>
            <div style="display:flex;flex-direction:column;gap:10px;">
                <a href="/react-hotel-management-system/frontend/react/dist/admin/rooms?new=1" class="btn btn-outline btn-sm" style="justify-content:center;">+ Add New Room</a>
                <a href="/react-hotel-management-system/frontend/react/dist/admin/bookings" class="btn btn-outline btn-sm" style="justify-content:center;">📋 All Bookings</a>
                <a href="reviews.php?filter=pending" class="btn btn-outline btn-sm" style="justify-content:center;">⭐ Pending Reviews</a>
                <a href="/react-hotel-management-system/frontend/react/dist/" target="_blank" class="btn btn-outline btn-sm" style="justify-content:center;">🌐 View Hotel Site</a>
            </div>
        </div>
    </div>
</div>

<?php include '../includes/footer.php'; ?>
