<?php
// user/pages/checkout.php
// The shared header outputs markup; buffer it so auth and post-booking redirects work
// even when PHP output_buffering is disabled in the active XAMPP configuration.
ob_start();
include '../includes/header.php';

// Must be logged in
if (!isset($_SESSION['user_id'])) {
    header("Location: /react-hotel-management-system/frontend/react/dist/login"); exit();
}

$user_id   = $_SESSION['user_id'];
$room_id   = isset($_GET['room_id'])   ? (int)$_GET['room_id']   : 0;
$check_in  = isset($_GET['check_in'])  ? $_GET['check_in']  : '';
$check_out = isset($_GET['check_out']) ? $_GET['check_out'] : '';
$guests    = isset($_GET['guests'])    ? (int)$_GET['guests'] : 1;

if (!$room_id || !$check_in || !$check_out) {
    echo "<div class='alert alert-danger' style='margin:40px'>Missing booking details.</div>";
    exit();
}

// Validate dates
if ($check_out <= $check_in) {
    echo "<div class='alert alert-danger' style='margin:40px'>Check-out must be after check-in.</div>";
    exit();
}

// Fetch room
$stmt = $conn->prepare("SELECT r.*, t.name as type_name FROM rooms r JOIN room_types t ON r.type_id=t.id WHERE r.id=? AND r.status='available'");
$stmt->bind_param('i', $room_id);
$stmt->execute();
$room = $stmt->get_result()->fetch_assoc();
if (!$room) { echo "<div class='alert alert-danger' style='margin:40px'>Room not found.</div>"; exit(); }

// CHECK AVAILABILITY (prevent overbooking)
$avail = $conn->prepare("SELECT COUNT(*) as cnt FROM bookings WHERE room_id=? AND booking_status='confirmed' AND check_in < ? AND check_out > ?");
$avail->bind_param('iss', $room_id, $check_out, $check_in);
$avail->execute();
$avail = $avail->get_result()->fetch_assoc();
if ($avail['cnt'] > 0) {
    echo "<div class='alert alert-danger' style='margin:40px'>⚠️ Sorry, this room is already booked for the selected dates. <a href='/react-hotel-management-system/frontend/react/dist/rooms'>Browse other rooms</a>.</div>";
    exit();
}

// Calculate total
$nights = (int)((strtotime($check_out) - strtotime($check_in)) / 86400);
$total  = $nights * $room['price_per_night'];

// Fetch user info
$usr = $conn->prepare("SELECT * FROM users WHERE id=?");
$usr->bind_param('i', $user_id);
$usr->execute();
$user = $usr->get_result()->fetch_assoc();

// Handle BOOKING FORM SUBMIT
$success_msg = '';
$error_msg   = '';

if ($_SERVER['REQUEST_METHOD'] == 'POST') {
    $guest_name     = trim($_POST['guest_name'] ?? '');
    $guest_email    = trim($_POST['guest_email'] ?? '');
    $guest_phone    = trim($_POST['guest_phone'] ?? '');
    $guests         = isset($_POST['guests']) ? (int) $_POST['guests'] : $guests;
    $payment_method = $_POST['payment_method'] ?? 'cash';
    $special_req    = trim($_POST['special_requests'] ?? '');
    $payment_status = ($payment_method === 'cash') ? 'pending' : 'paid';

    if ($guest_name === '' || $guest_email === '') {
        $error_msg = "Name and email are required.";
    } elseif (!filter_var($guest_email, FILTER_VALIDATE_EMAIL)) {
        $error_msg = "Enter a valid email address.";
    } elseif ($guests < 1) {
        $error_msg = "Guests must be at least 1.";
    } else {
        $updateUser = $conn->prepare("UPDATE users SET name=?, email=?, phone=? WHERE id=?");
        if ($updateUser) {
            $updateUser->bind_param('sssi', $guest_name, $guest_email, $guest_phone, $user_id);
            $updateUser->execute();
        }

        $user['name'] = $guest_name;
        $user['email'] = $guest_email;
        $user['phone'] = $guest_phone;
        $_SESSION['user_name'] = $guest_name;
    }

    if ($error_msg === '') {
        // Re-check availability before inserting
        $avail2 = $conn->prepare("SELECT COUNT(*) as cnt FROM bookings WHERE room_id=? AND booking_status='confirmed' AND check_in < ? AND check_out > ?");
        $avail2->bind_param('iss', $room_id, $check_out, $check_in);
        $avail2->execute();
        $avail2 = $avail2->get_result()->fetch_assoc();

        if ($avail2['cnt'] > 0) {
            $error_msg = "Room just got booked. Please choose different dates.";
        } else {
            $insert = $conn->prepare("INSERT INTO bookings (user_id, room_id, check_in, check_out, guests, total_price, payment_method, payment_status, special_requests) VALUES (?,?,?,?,?,?,?,?,?)");
            $insert->bind_param('iissiisss', $user_id, $room_id, $check_in, $check_out, $guests, $total, $payment_method, $payment_status, $special_req);
            
            if ($insert->execute()) {
                $booking_id = $conn->insert_id;
                $emailSent = false;
                try {
                    require_once __DIR__ . '/../../../backend/services/BrevoMailService.php';
                    $hotelResult = $conn->query("SELECT setting_value FROM settings WHERE setting_key='hotel_name'");
                    $hotelSetting = $hotelResult ? $hotelResult->fetch_assoc() : null;
                    $emailSent = (new BrevoMailService())->sendBookingConfirmation([
                        'id' => $booking_id,
                        'name' => $guest_name,
                        'email' => $guest_email,
                        'room' => $room['type_name'] . ' - ' . $room['room_number'],
                        'check_in' => $check_in,
                        'check_out' => $check_out,
                        'guests' => $guests,
                        'total_price' => $total,
                        'hotel_name' => $hotelSetting['setting_value'] ?? 'Hotel Management System',
                    ]);
                } catch (Throwable $emailError) {
                    // Keep the committed booking and report only a generic status on the invoice.
                    $emailSent = false;
                }
                $_SESSION['booking_email_status'][$booking_id] = $emailSent;
                header("Location: invoice.php?booking_id=" . $booking_id . "&new=1");
                exit();
            } else {
                $error_msg = "Booking failed. Please try again.";
            }
        }
    }
}
?>

<div class="page-header">
    <div class="breadcrumb"><a href="/react-hotel-management-system/frontend/react/dist/">Home</a> <span>›</span> Checkout</div>
    <h1>Confirm Your Booking</h1>
</div>

<section class="section">
    <?php if($success_msg): ?>
    <div class="alert alert-success" style="font-size:1rem;">
        ✅ <?= htmlspecialchars($success_msg) ?><br>
        <a href="/react-hotel-management-system/frontend/user/pages/account.php" style="color:#155724;font-weight:600;">View My Bookings →</a>
    </div>
    <?php else: ?>

    <?php if($error_msg): ?>
    <div class="alert alert-danger"><?= htmlspecialchars($error_msg) ?></div>
    <?php endif; ?>

    <div style="display:grid;grid-template-columns:1fr 360px;gap:32px;align-items:start;">
        <!-- BOOKING FORM -->
        <form method="POST">
            <div class="card" style="margin-bottom:20px;">
                <h2 style="margin-bottom:20px;">Guest Information</h2>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
                    <div class="form-group">
                        <label>Full Name</label>
                        <input type="text" name="guest_name" value="<?= htmlspecialchars($user['name']) ?>" required>
                    </div>
                    <div class="form-group">
                        <label>Email</label>
                        <input type="email" name="guest_email" value="<?= htmlspecialchars($user['email']) ?>" required>
                    </div>
                    <div class="form-group">
                        <label>Phone</label>
                        <input type="text" name="guest_phone" value="<?= htmlspecialchars($user['phone']??'') ?>">
                    </div>
                    <div class="form-group">
                        <label>Guests</label>
                        <input type="number" name="guests" value="<?= (int) $guests ?>" min="1" required>
                    </div>
                </div>
                <div class="form-group">
                    <label>Special Requests (optional)</label>
                    <textarea name="special_requests" rows="3" placeholder="Any special requirements..."></textarea>
                </div>
            </div>

            <div class="card">
                <h2 style="margin-bottom:20px;">Payment Method</h2>
                <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;">
                    <?php
                    $methods = [
                        ['cash','💵','Pay at Hotel','Pay on arrival'],
                        ['card','💳','Credit/Debit Card','Secure online payment'],
                        ['upi', '📱','UPI / QR','Instant payment']
                    ];
                    foreach($methods as $m): ?>
                    <label style="cursor:pointer;border:2px solid #e8e4dc;border-radius:10px;padding:16px;text-align:center;transition:all 0.3s;" 
                           onmouseover="this.style.borderColor='#c9a84c'" onmouseout="this.style.borderColor='#e8e4dc'">
                        <input type="radio" name="payment_method" value="<?= $m[0] ?>" <?= $m[0]==='cash'?'checked':'' ?> style="display:none;">
                        <div style="font-size:2rem;"><?= $m[1] ?></div>
                        <div style="font-weight:600;font-size:0.9rem;margin-top:6px;"><?= $m[2] ?></div>
                        <div style="font-size:0.78rem;color:#888;"><?= $m[3] ?></div>
                    </label>
                    <?php endforeach; ?>
                </div>
                <button type="submit" class="btn btn-gold" style="width:100%;justify-content:center;padding:16px;margin-top:24px;font-size:1rem;">
                    ✅ Confirm Booking — ₹<?= number_format($total) ?>
                </button>
            </div>
        </form>

        <!-- BOOKING SUMMARY -->
        <div style="position:sticky;top:90px;">
            <div class="card">
                <h3 style="margin-bottom:16px;">Booking Summary</h3>
                <div style="background:#f8f6f0;border-radius:10px;padding:16px;margin-bottom:16px;">
                    <div style="font-size:0.78rem;color:#888;text-transform:uppercase;letter-spacing:1px;"><?= htmlspecialchars($room['type_name']) ?></div>
                    <div style="font-size:1.1rem;font-weight:600;margin:4px 0;">Room <?= htmlspecialchars($room['room_number']) ?></div>
                </div>
                <div style="font-size:0.9rem;">
                    <div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #f0ede6;">
                        <span style="color:#888;">Check-in</span>
                        <strong><?= date('d M Y', strtotime($check_in)) ?></strong>
                    </div>
                    <div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #f0ede6;">
                        <span style="color:#888;">Check-out</span>
                        <strong><?= date('d M Y', strtotime($check_out)) ?></strong>
                    </div>
                    <div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #f0ede6;">
                        <span style="color:#888;">Duration</span>
                        <strong><?= $nights ?> Night(s)</strong>
                    </div>
                    <div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #f0ede6;">
                        <span style="color:#888;">Rate</span>
                        <strong>₹<?= number_format($room['price_per_night']) ?>/night</strong>
                    </div>
                    <div style="display:flex;justify-content:space-between;padding:14px 0;font-size:1.1rem;font-weight:700;">
                        <span>Total</span>
                        <span style="color:#c9a84c;">₹<?= number_format($total) ?></span>
                    </div>
                </div>
            </div>
        </div>
    </div>
    <?php endif; ?>
</section>

<script>
// Highlight selected payment method
document.querySelectorAll('input[name="payment_method"]').forEach(radio => {
    radio.addEventListener('change', function() {
        document.querySelectorAll('label').forEach(l => l.style.borderColor = '#e8e4dc');
        this.parentElement.style.borderColor = '#c9a84c';
    });
});
// Set initial
document.querySelector('input[name="payment_method"]:checked')?.parentElement && 
    (document.querySelector('input[name="payment_method"]:checked').parentElement.style.borderColor = '#c9a84c');
</script>

<?php include '../includes/footer.php'; ?>
