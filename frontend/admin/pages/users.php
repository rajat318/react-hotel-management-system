<?php
$page_title = 'Manage Users';
include '../includes/header.php';

$msg = '';

// Toggle block/unblock
if (isset($_GET['toggle']) && is_numeric($_GET['toggle'])) {
    $uid = (int)$_GET['toggle'];
    $upd = $conn->prepare("UPDATE users SET status = IF(status='active','blocked','active') WHERE id=? AND role='user'");
    $upd->bind_param('i', $uid);
    $upd->execute();
    $msg = "User status updated.";
}

// Delete user
if (isset($_GET['delete']) && is_numeric($_GET['delete'])) {
    $uid = (int)$_GET['delete'];
    $del = $conn->prepare("DELETE FROM users WHERE id=? AND role='user'");
    $del->bind_param('i', $uid);
    $del->execute();
    $msg = "User deleted.";
}

$search = trim($_GET['search'] ?? '');
if ($search) {
    $like = "%$search%";
    $stmt = $conn->prepare("SELECT u.*, (SELECT COUNT(*) FROM bookings WHERE user_id=u.id) as booking_count FROM users u WHERE u.role='user' AND (u.name LIKE ? OR u.email LIKE ?) ORDER BY u.created_at DESC");
    $stmt->bind_param('ss', $like, $like);
} else {
    $stmt = $conn->prepare("SELECT u.*, (SELECT COUNT(*) FROM bookings WHERE user_id=u.id) as booking_count FROM users u WHERE u.role='user' ORDER BY u.created_at DESC");
}
$stmt->execute();
$users = $stmt->get_result();
?>

<?php if($msg): ?><div class="alert alert-success"><?= htmlspecialchars($msg) ?></div><?php endif; ?>

<div class="card" style="margin-bottom:20px;padding:18px 24px;">
    <form method="GET" style="display:flex;gap:14px;align-items:center;">
        <input type="text" name="search" value="<?= htmlspecialchars($search) ?>" placeholder="Search by name or email..." style="padding:9px 14px;border:1px solid #e8e4dc;border-radius:8px;font-family:'DM Sans',sans-serif;font-size:0.9rem;flex:1;outline:none;">
        <button type="submit" class="btn btn-gold btn-sm">Search</button>
        <a href="users.php" class="btn btn-outline btn-sm">Reset</a>
        <span style="color:#888;font-size:0.85rem;">Total: <strong style="color:#333"><?= $users->num_rows ?></strong></span>
    </form>
</div>

<div class="card">
    <div class="table-wrap">
        <table>
            <thead>
                <tr>
                    <th>#ID</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>Bookings</th>
                    <th>Joined</th>
                    <th>Status</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                <?php if($users->num_rows == 0): ?>
                <tr><td colspan="8" style="text-align:center;color:#aaa;padding:40px;">No users found.</td></tr>
                <?php else: while($u = $users->fetch_assoc()): ?>
                <tr>
                    <td><strong>#<?= $u['id'] ?></strong></td>
                    <td>
                        <div style="display:flex;align-items:center;gap:10px;">
                            <div style="width:34px;height:34px;background:var(--gold);border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:0.85rem;color:#1a1a2e;"><?= strtoupper(substr($u['name'],0,1)) ?></div>
                            <strong><?= htmlspecialchars($u['name']) ?></strong>
                        </div>
                    </td>
                    <td><?= htmlspecialchars($u['email']) ?></td>
                    <td><?= htmlspecialchars($u['phone'] ?? '—') ?></td>
                    <td><span class="badge badge-info"><?= $u['booking_count'] ?> booking(s)</span></td>
                    <td><?= date('d M Y', strtotime($u['created_at'])) ?></td>
                    <td>
                        <span class="badge <?= $u['status']=='active'?'badge-success':'badge-danger' ?>"><?= ucfirst($u['status']) ?></span>
                    </td>
                    <td style="white-space:nowrap;">
                        <a href="?toggle=<?= $u['id'] ?>" class="btn <?= $u['status']=='active'?'btn-danger':'btn-success' ?> btn-sm">
                            <?= $u['status']=='active' ? '🚫 Block' : '✓ Unblock' ?>
                        </a>
                        <a href="?delete=<?= $u['id'] ?>" class="btn btn-danger btn-sm" onclick="return confirm('Delete this user and all their data?')">Delete</a>
                    </td>
                </tr>
                <?php endwhile; endif; ?>
            </tbody>
        </table>
    </div>
</div>

<?php include '../includes/footer.php'; ?>
