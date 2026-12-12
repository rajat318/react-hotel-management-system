<?php
// user/pages/account.php
include '../includes/header.php';

if (!isset($_SESSION['user_id'])) { header("Location: /react-hotel-management-system/frontend/react/dist/login"); exit(); }
$user_id = $_SESSION['user_id'];
$today = date('Y-m-d');
$msg = '';

$stmt = $conn->prepare("SELECT * FROM users WHERE id=?");
$user = ['name' => $_SESSION['user_name'] ?? 'Guest', 'email' => '', 'phone' => '', 'address' => ''];
if (!$stmt) {
    $msg = "Database error: " . $conn->error;
} else {
    $stmt->bind_param('i', $user_id);
    $stmt->execute();
    $userResult = $stmt->get_result()->fetch_assoc();
    if ($userResult) {
        $user = $userResult;
    }
}

$bookings = $conn->prepare("SELECT b.*, r.room_number, t.name as type_name FROM bookings b JOIN rooms r ON b.room_id=r.id JOIN room_types t ON r.type_id=t.id WHERE b.user_id=? ORDER BY b.created_at DESC");
if (!$bookings) {
    $msg = "Database error: " . $conn->error;
    $bookings = false;
} else {
    $bookings->bind_param('i', $user_id);
    $bookings->execute();
    $bookings = $bookings->get_result();
}

if ($_SERVER['REQUEST_METHOD'] == 'POST' && isset($_POST['update_profile'])) {
    $name  = trim($_POST['name']);
    $phone = trim($_POST['phone']);
    $addr  = trim($_POST['address']);

    $upd = $conn->prepare("UPDATE users SET name=?, phone=?, address=? WHERE id=?");
    $upd->bind_param('sssi', $name, $phone, $addr, $user_id);
    if ($upd->execute()) {
        $msg = 'Profile updated successfully!';
        $_SESSION['user_name'] = $name;
    }
}

if ($_SERVER['REQUEST_METHOD'] == 'POST' && isset($_POST['submit_review'])) {
    $booking_id = (int) $_POST['booking_id'];
    $room_id2   = (int) $_POST['room_id'];
    $rating     = (int) $_POST['rating'];
    $comment    = trim($_POST['comment']);

    $check = $conn->prepare("
        SELECT b.id
        FROM bookings b
        LEFT JOIN reviews r ON r.booking_id = b.id AND r.user_id = b.user_id
        WHERE b.id=? AND b.user_id=? AND b.room_id=?
          AND b.booking_status IN ('confirmed','completed')
          AND b.check_out <= CURDATE()
          AND r.id IS NULL
        LIMIT 1
    ");
    $check->bind_param('iii', $booking_id, $user_id, $room_id2);
    $check->execute();

    if ($rating < 1 || $rating > 5) {
        $msg = 'Please select a valid rating.';
    } elseif ($comment === '') {
        $msg = 'Please write your review before submitting.';
    } elseif ($check->get_result()->num_rows == 0) {
        $msg = 'Review is available only after checkout, once per booking.';
    } else {
        $rev = $conn->prepare("INSERT INTO reviews (user_id, room_id, booking_id, rating, comment) VALUES (?,?,?,?,?)");
        $rev->bind_param('iiiss', $user_id, $room_id2, $booking_id, $rating, $comment);
        $rev->execute();
        $msg = 'Review submitted! It will appear after approval.';
    }
}

if (isset($_GET['cancel']) && is_numeric($_GET['cancel'])) {
    $bid = (int)$_GET['cancel'];
    $cancel = $conn->prepare("UPDATE bookings SET booking_status='cancelled' WHERE id=? AND user_id=? AND booking_status='confirmed' AND check_in > CURDATE()");
    $cancel->bind_param('ii', $bid, $user_id);
    $cancel->execute();
    header("Location: account.php?msg=cancelled"); exit();
}
?>

<div class="page-header">
    <h1>My Account</h1>
    <p>Welcome back, <?= htmlspecialchars($user['name']) ?></p>
</div>

<section class="section">
    <?php if($msg): ?><div class="alert alert-success"><?= htmlspecialchars($msg) ?></div><?php endif; ?>
    <?php if(isset($_GET['msg']) && $_GET['msg']=='cancelled'): ?><div class="alert alert-info">Booking cancelled.</div><?php endif; ?>

    <div style="display:grid;grid-template-columns:300px 1fr;gap:32px;align-items:start;">
        <div class="card">
            <h3 style="margin-bottom:20px;">Profile</h3>
            <form method="POST">
                <div class="form-group">
                    <label>Full Name</label>
                    <input type="text" name="name" value="<?= htmlspecialchars($user['name']) ?>" required>
                </div>
                <div class="form-group">
                    <label>Email</label>
                    <input type="email" value="<?= htmlspecialchars($user['email']) ?>" readonly style="background:#f5f5f5;">
                </div>
                <div class="form-group">
                    <label>Phone</label>
                    <input type="text" name="phone" value="<?= htmlspecialchars($user['phone']??'') ?>">
                </div>
                <div class="form-group">
                    <label>Address</label>
                    <textarea name="address" rows="3"><?= htmlspecialchars($user['address']??'') ?></textarea>
                </div>
                <button type="submit" name="update_profile" class="btn btn-gold" style="width:100%;justify-content:center;">Update Profile</button>
            </form>
            <div style="margin-top:16px;padding-top:16px;border-top:1px solid #f0ede6;text-align:center;">
                <a href="/react-hotel-management-system/frontend/react/dist/logout" class="btn btn-outline btn-sm">Logout</a>
            </div>
        </div>

        <div>
            <h2 style="margin-bottom:20px;">My Bookings</h2>
            <?php if(!$bookings || $bookings->num_rows == 0): ?>
            <div class="card" style="text-align:center;padding:50px;">
                <p style="color:#888;font-size:1.1rem;">No bookings yet.</p>
                <a href="/react-hotel-management-system/frontend/react/dist/rooms" class="btn btn-gold" style="margin-top:16px;">Browse Rooms</a>
            </div>
            <?php else: while($b = $bookings->fetch_assoc()): ?>
            <?php
                $existing_review = null;
                $reviewCheck = $conn->prepare("SELECT id, status FROM reviews WHERE booking_id=? AND user_id=? LIMIT 1");
                if ($reviewCheck) {
                    $reviewCheck->bind_param('ii', $b['id'], $user_id);
                    $reviewCheck->execute();
                    $existing_review = $reviewCheck->get_result()->fetch_assoc();
                }
                $can_review = !$existing_review
                    && in_array($b['booking_status'], ['confirmed', 'completed'], true)
                    && $b['check_out'] <= $today;
            ?>
            <div class="card" style="margin-bottom:16px;">
                <div style="display:flex;justify-content:space-between;align-items:start;flex-wrap:wrap;gap:12px;">
                    <div>
                        <div style="font-size:0.78rem;color:#c9a84c;text-transform:uppercase;font-weight:600;"><?= htmlspecialchars($b['type_name']) ?></div>
                        <h3>Room <?= htmlspecialchars($b['room_number']) ?></h3>
                        <p style="color:#888;font-size:0.88rem;margin-top:4px;">
                            <?= date('d M Y', strtotime($b['check_in'])) ?> to <?= date('d M Y', strtotime($b['check_out'])) ?> |
                            <?= $b['guests'] ?> guest(s) |
                            <?= ucfirst($b['payment_method']??'') ?>
                        </p>
                    </div>
                    <div style="text-align:right;">
                        <div style="font-size:1.3rem;font-weight:700;color:#1a1a2e;">&#8377;<?= number_format($b['total_price']) ?></div>
                        <?php
                        $status = $b['booking_status'];
                        $cls = $status=='confirmed'?'badge-success':($status=='cancelled'?'badge-danger':'badge-info');
                        ?>
                        <span class="badge <?= $cls ?>" style="margin-top:6px;display:inline-block;"><?= ucfirst($status) ?></span>
                        <?php if($existing_review): ?>
                        <div style="margin-top:8px;font-size:0.82rem;color:#666;">Review: <?= htmlspecialchars(ucfirst($existing_review['status'])) ?></div>
                        <?php endif; ?>
                    </div>
                </div>
                <div style="margin-top:14px;padding-top:14px;border-top:1px solid #f0ede6;display:flex;gap:10px;flex-wrap:wrap;">
                    <a href="invoice.php?booking_id=<?= $b['id'] ?>" class="btn btn-gold btn-sm">View Invoice</a>
                    <?php if($b['booking_status'] == 'confirmed' && $b['check_in'] > $today): ?>
                    <a href="?cancel=<?= $b['id'] ?>" class="btn btn-danger btn-sm" onclick="return confirm('Cancel this booking?')">Cancel Booking</a>
                    <?php endif; ?>
                    <?php if($can_review): ?>
                    <button type="button" class="btn btn-outline btn-sm" onclick="toggleReview(<?= $b['id'] ?>)">Write Review</button>
                    <?php endif; ?>
                </div>
                <?php if($can_review): ?>
                <div id="review-<?= $b['id'] ?>" style="display:none;margin-top:14px;">
                    <form method="POST">
                        <input type="hidden" name="booking_id" value="<?= $b['id'] ?>">
                        <input type="hidden" name="room_id" value="<?= $b['room_id'] ?>">
                        <div style="font-size:0.82rem;color:#888;text-transform:uppercase;letter-spacing:1px;margin-bottom:10px;">
                            Review your stay in Room <?= htmlspecialchars($b['room_number']) ?>
                        </div>
                        <div class="form-group">
                            <label>Rating</label>
                            <select name="rating" required>
                                <option value="">Select rating</option>
                                <option value="5">5 - Excellent</option>
                                <option value="4">4 - Very Good</option>
                                <option value="3">3 - Good</option>
                                <option value="2">2 - Fair</option>
                                <option value="1">1 - Poor</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Review</label>
                            <textarea name="comment" rows="3" placeholder="Share your experience in this room..." required></textarea>
                        </div>
                        <button type="submit" name="submit_review" class="btn btn-gold btn-sm">Submit Review</button>
                    </form>
                </div>
                <?php elseif(!$existing_review && $b['check_out'] > $today): ?>
                <div style="margin-top:12px;color:#888;font-size:0.86rem;">
                    Review will be available after checkout on <?= date('d M Y', strtotime($b['check_out'])) ?>.
                </div>
                <?php elseif($existing_review): ?>
                <div style="margin-top:12px;color:#888;font-size:0.86rem;">
                    Your review for this stay has already been submitted.
                </div>
                <?php endif; ?>
            </div>
            <?php endwhile; endif; ?>
        </div>
    </div>
</section>

<script>
function toggleReview(id) {
    const el = document.getElementById('review-' + id);
    if (el) {
        el.style.display = el.style.display === 'none' ? 'block' : 'none';
    }
}
</script>

<?php include '../includes/footer.php'; ?>
