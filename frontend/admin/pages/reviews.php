<?php
$page_title = 'Manage Reviews';
include '../includes/header.php';

$msg = '';

// Approve / Reject / Delete
if (isset($_GET['action']) && isset($_GET['id']) && is_numeric($_GET['id'])) {
    $rid    = (int)$_GET['id'];
    $action = $_GET['action'];

    if ($action === 'approve') {
        $upd = $conn->prepare("UPDATE reviews SET status='approved' WHERE id=?");
        $upd->bind_param('i', $rid);
        $upd->execute();
        $msg = "Review approved and published.";
    } elseif ($action === 'reject') {
        $upd = $conn->prepare("UPDATE reviews SET status='rejected' WHERE id=?");
        $upd->bind_param('i', $rid);
        $upd->execute();
        $msg = "Review rejected.";
    } elseif ($action === 'delete') {
        $del = $conn->prepare("DELETE FROM reviews WHERE id=?");
        $del->bind_param('i', $rid);
        $del->execute();
        $msg = "Review deleted.";
    }
}

$filter = $_GET['filter'] ?? 'pending';
$where  = $filter ? "WHERE rv.status='$filter'" : '';

$reviews = $conn->query("
    SELECT rv.*, u.name as user_name, r.room_number
    FROM reviews rv
    JOIN users u ON rv.user_id=u.id
    JOIN rooms r ON rv.room_id=r.id
    $where
    ORDER BY rv.created_at DESC
");
?>

<?php if($msg): ?><div class="alert alert-success"><?= htmlspecialchars($msg) ?></div><?php endif; ?>

<!-- Filter Tabs -->
<div style="display:flex;gap:10px;margin-bottom:20px;">
    <?php foreach(['pending'=>'⏳ Pending','approved'=>'✅ Approved','rejected'=>'❌ Rejected',''=>'All'] as $k=>$v): ?>
    <a href="?filter=<?= $k ?>" class="btn <?= $filter===$k?'btn-gold':'btn-outline' ?> btn-sm"><?= $v ?></a>
    <?php endforeach; ?>
</div>

<div class="card">
    <div class="table-wrap">
        <table>
            <thead>
                <tr>
                    <th>#ID</th>
                    <th>Guest</th>
                    <th>Room</th>
                    <th>Rating</th>
                    <th>Comment</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                <?php if($reviews->num_rows == 0): ?>
                <tr><td colspan="8" style="text-align:center;color:#aaa;padding:40px;">No reviews in this category.</td></tr>
                <?php else: while($rv = $reviews->fetch_assoc()): ?>
                <tr>
                    <td><strong>#<?= $rv['id'] ?></strong></td>
                    <td><?= htmlspecialchars($rv['user_name']) ?></td>
                    <td>Room <?= htmlspecialchars($rv['room_number']) ?></td>
                    <td>
                        <span class="stars"><?= str_repeat('★', $rv['rating']) ?><?= str_repeat('☆', 5-$rv['rating']) ?></span>
                        <small style="color:#888;">(<?= $rv['rating'] ?>/5)</small>
                    </td>
                    <td style="max-width:260px;font-size:0.88rem;"><?= htmlspecialchars(substr($rv['comment'],0,100)) ?><?= strlen($rv['comment'])>100?'...':'' ?></td>
                    <td><?= date('d M Y', strtotime($rv['created_at'])) ?></td>
                    <td>
                        <?php $sc = ['pending'=>'badge-warning','approved'=>'badge-success','rejected'=>'badge-danger'][$rv['status']] ?? 'badge-secondary'; ?>
                        <span class="badge <?= $sc ?>"><?= ucfirst($rv['status']) ?></span>
                    </td>
                    <td style="white-space:nowrap;">
                        <?php if($rv['status'] !== 'approved'): ?>
                        <a href="?action=approve&id=<?= $rv['id'] ?>&filter=<?= $filter ?>" class="btn btn-success btn-sm">Approve</a>
                        <?php endif; ?>
                        <?php if($rv['status'] !== 'rejected'): ?>
                        <a href="?action=reject&id=<?= $rv['id'] ?>&filter=<?= $filter ?>" class="btn btn-danger btn-sm">Reject</a>
                        <?php endif; ?>
                        <a href="?action=delete&id=<?= $rv['id'] ?>&filter=<?= $filter ?>" class="btn btn-dark btn-sm" onclick="return confirm('Delete this review?')">Delete</a>
                    </td>
                </tr>
                <?php endwhile; endif; ?>
            </tbody>
        </table>
    </div>
</div>

<?php include '../includes/footer.php'; ?>
