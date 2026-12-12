<?php
$page_title = 'Manage Bookings';
include '../includes/header.php';

require_once __DIR__ . '/../../../backend/services/BookingStore.php';

$msg = '';
$error = '';
$_SESSION['_booking_status_token'] ??= bin2hex(random_bytes(32));
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $token = $_POST['status_token'] ?? '';
    $id = filter_input(INPUT_POST, 'id', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $status = $_POST['status'] ?? '';
    if (!is_string($token) || !hash_equals($_SESSION['_booking_status_token'], $token)
        || !$id || !in_array($status, ['confirmed', 'cancelled', 'completed'], true)) {
        $error = 'The booking status request was invalid.';
    } else {
        try {
            updateBookingStatus($conn, $id, $status);
            $msg = "Booking #$id status updated to $status.";
        } catch (BookingFailure $exception) {
            $error = $exception->getMessage();
        } catch (Throwable $exception) {
            $error = 'Booking status could not be updated. Please try again.';
        }
    }
}

// Filter
$filter_status = $_GET['filter'] ?? '';
$search        = trim($_GET['search'] ?? '');

$where = ['1=1'];
$params = [];
$types  = '';

if ($filter_status) {
    $where[] = "b.booking_status=?";
    $params[] = $filter_status;
    $types .= 's';
}
if ($search) {
    $like = "%$search%";
    $where[] = "(u.name LIKE ? OR r.room_number LIKE ? OR b.id LIKE ?)";
    $params[] = $like; $params[] = $like; $params[] = $like;
    $types .= 'sss';
}

$sql = "SELECT b.*, u.name as user_name, u.email, u.phone,
               r.room_number, t.name as type_name
        FROM bookings b
        JOIN users u ON b.user_id=u.id
        JOIN rooms r ON b.room_id=r.id
        JOIN room_types t ON r.type_id=t.id
        WHERE " . implode(' AND ', $where) . "
        ORDER BY b.created_at DESC";

$stmt = $conn->prepare($sql);
if (!empty($params)) $stmt->bind_param($types, ...$params);
$stmt->execute();
$bookings = $stmt->get_result();
?>

<?php if($msg): ?><div class="alert alert-success"><?= htmlspecialchars($msg) ?></div><?php endif; ?>
<?php if($error): ?><div class="alert alert-danger"><?= htmlspecialchars($error) ?></div><?php endif; ?>

<!-- FILTER BAR -->
<div class="card" style="margin-bottom:20px;padding:18px 24px;">
    <form method="GET" style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;">
        <input type="text" name="search" value="<?= htmlspecialchars($search) ?>" placeholder="Search guest, room..." style="padding:9px 14px;border:1px solid #e8e4dc;border-radius:8px;font-family:'DM Sans',sans-serif;font-size:0.9rem;flex:1;min-width:200px;outline:none;">
        <select name="filter" style="padding:9px 14px;border:1px solid #e8e4dc;border-radius:8px;font-family:'DM Sans',sans-serif;font-size:0.9rem;outline:none;">
            <option value="">All Statuses</option>
            <option value="confirmed"  <?= $filter_status=='confirmed'  ?'selected':'' ?>>Confirmed</option>
            <option value="cancelled"  <?= $filter_status=='cancelled'  ?'selected':'' ?>>Cancelled</option>
            <option value="completed"  <?= $filter_status=='completed'  ?'selected':'' ?>>Completed</option>
        </select>
        <button type="submit" class="btn btn-gold btn-sm">Filter</button>
        <a href="bookings.php" class="btn btn-outline btn-sm">Reset</a>
        <span style="color:#888;font-size:0.85rem;">Total: <strong style="color:#333"><?= $bookings->num_rows ?></strong></span>
    </form>
</div>

<!-- BOOKINGS TABLE -->
<div class="card">
    <div class="table-wrap">
        <table>
            <thead>
                <tr>
                    <th>#ID</th>
                    <th>Guest</th>
                    <th>Room</th>
                    <th>Check-in</th>
                    <th>Check-out</th>
                    <th>Guests</th>
                    <th>Total</th>
                    <th>Payment</th>
                    <th>Status</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                <?php if($bookings->num_rows == 0): ?>
                <tr><td colspan="10" style="text-align:center;color:#aaa;padding:40px;">No bookings found.</td></tr>
                <?php else: while($b = $bookings->fetch_assoc()): ?>
                <tr>
                    <td><strong>#<?= $b['id'] ?></strong></td>
                    <td>
                        <div style="font-weight:600;"><?= htmlspecialchars($b['user_name']) ?></div>
                        <small style="color:#aaa;"><?= htmlspecialchars($b['email']) ?></small>
                    </td>
                    <td>
                        <strong>Room <?= htmlspecialchars($b['room_number']) ?></strong>
                        <small style="display:block;color:#aaa;"><?= htmlspecialchars($b['type_name']) ?></small>
                    </td>
                    <td><?= date('d M Y', strtotime($b['check_in'])) ?></td>
                    <td><?= date('d M Y', strtotime($b['check_out'])) ?></td>
                    <td><?= $b['guests'] ?></td>
                    <td><strong>₹<?= number_format($b['total_price']) ?></strong></td>
                    <td>
                        <?php $pc = $b['payment_status']=='paid'?'badge-success':'badge-warning'; ?>
                        <span class="badge <?= $pc ?>"><?= ucfirst($b['payment_status']) ?></span>
                        <small style="display:block;color:#aaa;margin-top:2px;"><?= ucfirst($b['payment_method']??'') ?></small>
                    </td>
                    <td>
                        <?php $sc = ['confirmed'=>'badge-success','cancelled'=>'badge-danger','completed'=>'badge-info'][$b['booking_status']] ?? 'badge-secondary'; ?>
                        <span class="badge <?= $sc ?>"><?= ucfirst($b['booking_status']) ?></span>
                    </td>
                    <td style="white-space:nowrap;">
                        <?php if($b['booking_status'] !== 'completed'): ?>
                            <form method="POST">
                                <input type="hidden" name="status_token" value="<?= htmlspecialchars($_SESSION['_booking_status_token']) ?>">
                                <input type="hidden" name="id" value="<?= (int) $b['id'] ?>">
                                <?php if($b['booking_status'] === 'confirmed'): ?>
                                    <button type="submit" name="status" value="completed" class="btn btn-success btn-sm" onclick="return confirm('Mark as completed?')">Done</button>
                                    <button type="submit" name="status" value="cancelled" class="btn btn-danger btn-sm" onclick="return confirm('Cancel booking?')">Cancel</button>
                                <?php else: ?>
                                    <button type="submit" name="status" value="confirmed" class="btn btn-info btn-sm">Restore</button>
                                <?php endif; ?>
                            </form>
                        <?php else: ?>
                            <span style="color:#aaa;font-size:0.82rem;">Completed</span>
                        <?php endif; ?>
                    </td>
                </tr>
                <?php endwhile; endif; ?>
            </tbody>
        </table>
    </div>
</div>

<?php include '../includes/footer.php'; ?>
