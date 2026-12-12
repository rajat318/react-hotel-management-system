<?php
header('Content-Type: text/html; charset=UTF-8');
require_once __DIR__ . '/../../../backend/config/session.php';
startProjectSession();
require_once __DIR__ . '/../../../backend/config/db.php';

if (!isset($_SESSION['user_id'])) {
    header("Location: /react-hotel-management-system/frontend/react/dist/login");
    exit();
}

$user_id = $_SESSION['user_id'];
$booking_id = isset($_GET['booking_id']) ? (int) $_GET['booking_id'] : 0;

if ($booking_id <= 0) {
    die("Invalid booking request.");
}

$settings = [
    'hotel_name' => 'Grand Azure Hotel',
    'hotel_email' => 'info@grandazure.com',
    'hotel_phone' => '+91-9876543210',
    'hotel_address' => '123 MG Road, Kolkata, WB 700001'
];

$settingsResult = $conn->query("SELECT setting_key, setting_value FROM settings");
if ($settingsResult) {
    while ($row = $settingsResult->fetch_assoc()) {
        $settings[$row['setting_key']] = $row['setting_value'];
    }
}

$stmt = $conn->prepare("
    SELECT b.*, r.room_number, r.price_per_night, t.name AS type_name,
           u.name AS guest_name, u.email AS guest_email, u.phone AS guest_phone, u.address AS guest_address
    FROM bookings b
    JOIN rooms r ON b.room_id = r.id
    JOIN room_types t ON r.type_id = t.id
    JOIN users u ON b.user_id = u.id
    WHERE b.id = ? AND b.user_id = ?
");
$stmt->bind_param('ii', $booking_id, $user_id);
$stmt->execute();
$booking = $stmt->get_result()->fetch_assoc();

if (!$booking) {
    die("Invoice not found.");
}

$nights = max(1, (int) ((strtotime($booking['check_out']) - strtotime($booking['check_in'])) / 86400));
$invoice_number = 'INV-' . str_pad((string) $booking['id'], 6, '0', STR_PAD_LEFT);
$hotel_name = trim($settings['hotel_name'] ?: 'Grand Azure Hotel');
$emailStatus = $_SESSION['booking_email_status'][$booking_id] ?? null;
unset($_SESSION['booking_email_status'][$booking_id]);
$words = preg_split('/\s+/', $hotel_name);
$initials = '';
foreach ($words as $word) {
    if ($word !== '') {
        $initials .= strtoupper(substr($word, 0, 1));
    }
    if (strlen($initials) >= 2) {
        break;
    }
}
if ($initials === '') {
    $initials = 'GA';
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Invoice <?= htmlspecialchars($invoice_number) ?></title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=DM+Sans:wght@400;500;700&display=swap');

:root {
    --navy: #1a1f3a;
    --navy-soft: #273056;
    --gold: #c9a84c;
    --gold-soft: #efe2b7;
    --paper: #fffdf8;
    --ink: #222538;
    --muted: #697086;
    --line: #e8dfcf;
    --success: #1f9d63;
}

* { box-sizing: border-box; }

body {
    margin: 0;
    font-family: 'DM Sans', sans-serif;
    color: var(--ink);
    background:
        radial-gradient(circle at top right, rgba(201,168,76,0.16), transparent 22%),
        linear-gradient(135deg, #f6f0e3 0%, #eef1f7 45%, #f9f7f1 100%);
    min-height: 100vh;
    padding: 32px 16px;
}

.invoice-shell {
    max-width: 980px;
    margin: 0 auto;
}

.action-bar {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    align-items: center;
    margin-bottom: 18px;
    flex-wrap: wrap;
}

.success-note {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 12px 16px;
    border-radius: 999px;
    background: rgba(31, 157, 99, 0.1);
    color: var(--success);
    font-weight: 700;
}

.actions {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
}

.btn {
    display: inline-block;
    border: 0;
    border-radius: 999px;
    padding: 12px 18px;
    text-decoration: none;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
}

.btn-dark {
    background: var(--navy);
    color: #fff;
}

.btn-light {
    background: rgba(255,255,255,0.92);
    color: var(--navy);
    border: 1px solid rgba(26,31,58,0.08);
}

.invoice-card {
    background: var(--paper);
    border-radius: 28px;
    overflow: hidden;
    box-shadow: 0 22px 80px rgba(26, 31, 58, 0.15);
    border: 1px solid rgba(201, 168, 76, 0.18);
}

.invoice-top {
    background: linear-gradient(135deg, var(--navy) 0%, var(--navy-soft) 100%);
    color: #fff;
    padding: 36px;
    display: flex;
    justify-content: space-between;
    gap: 24px;
    flex-wrap: wrap;
}

.brand {
    display: flex;
    gap: 18px;
    align-items: center;
}

.brand-mark {
    width: 72px;
    height: 72px;
    border-radius: 22px;
    background: linear-gradient(135deg, var(--gold) 0%, #f3df9f 100%);
    color: var(--navy);
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: 'Playfair Display', serif;
    font-size: 1.65rem;
    font-weight: 700;
    letter-spacing: 1px;
    box-shadow: inset 0 1px 0 rgba(255,255,255,0.6);
}

.brand-text h1 {
    margin: 0 0 6px;
    font-family: 'Playfair Display', serif;
    font-size: clamp(2rem, 5vw, 3rem);
    line-height: 1;
}

.brand-text p {
    margin: 0;
    color: rgba(255,255,255,0.74);
    max-width: 420px;
}

.invoice-meta {
    min-width: 250px;
    text-align: right;
}

.invoice-meta .label {
    display: block;
    color: rgba(255,255,255,0.68);
    text-transform: uppercase;
    letter-spacing: 1.4px;
    font-size: 0.78rem;
    margin-bottom: 4px;
}

.invoice-meta .value {
    font-size: 1.1rem;
    font-weight: 700;
    margin-bottom: 14px;
}

.invoice-body {
    padding: 36px;
}

.summary-grid {
    display: grid;
    grid-template-columns: 1.1fr 0.9fr;
    gap: 26px;
    margin-bottom: 28px;
}

.panel {
    border: 1px solid var(--line);
    border-radius: 22px;
    padding: 24px;
    background: #fff;
}

.panel-title {
    margin: 0 0 14px;
    font-size: 0.82rem;
    text-transform: uppercase;
    letter-spacing: 1.2px;
    color: var(--muted);
}

.panel strong {
    display: block;
    font-size: 1.08rem;
    margin-bottom: 6px;
}

.panel p {
    margin: 0;
    color: var(--muted);
    line-height: 1.75;
}

.stay-card {
    background: linear-gradient(180deg, rgba(201,168,76,0.12), rgba(201,168,76,0.04));
}

.stay-hero {
    display: flex;
    justify-content: space-between;
    gap: 18px;
    flex-wrap: wrap;
    margin-bottom: 18px;
}

.stay-hero h2 {
    margin: 6px 0 0;
    font-family: 'Playfair Display', serif;
    font-size: 2rem;
}

.eyebrow {
    text-transform: uppercase;
    letter-spacing: 1.2px;
    font-size: 0.8rem;
    color: var(--gold);
    font-weight: 700;
}

.pill {
    align-self: flex-start;
    padding: 10px 14px;
    border-radius: 999px;
    background: #fff;
    border: 1px solid rgba(201,168,76,0.45);
    font-weight: 700;
    color: var(--navy);
}

.invoice-table {
    width: 100%;
    border-collapse: collapse;
}

.invoice-table th,
.invoice-table td {
    padding: 14px 0;
    border-bottom: 1px solid var(--line);
    text-align: left;
}

.invoice-table th {
    color: var(--muted);
    font-size: 0.82rem;
    text-transform: uppercase;
    letter-spacing: 1px;
}

.invoice-table td:last-child,
.invoice-table th:last-child {
    text-align: right;
}

.totals {
    margin-top: 22px;
    margin-left: auto;
    width: min(100%, 320px);
}

.totals-row {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 0;
    border-bottom: 1px solid var(--line);
    color: var(--muted);
}

.totals-row strong {
    color: var(--ink);
}

.totals-row.total {
    font-size: 1.2rem;
    font-weight: 700;
    color: var(--navy);
}

.totals-row.total strong {
    color: var(--gold);
}

.footer-note {
    margin-top: 26px;
    padding: 20px 24px;
    border-radius: 20px;
    background: #fcf8ef;
    color: #615945;
    border: 1px solid #efe2c4;
}

.footer-note p {
    margin: 0;
}

@media (max-width: 720px) {
    .invoice-top,
    .invoice-body {
        padding: 24px;
    }

    .summary-grid {
        grid-template-columns: 1fr;
    }

    .invoice-meta {
        text-align: left;
    }
}

@media print {
    body {
        background: #fff;
        padding: 0;
    }

    .action-bar {
        display: none;
    }

    .invoice-card {
        box-shadow: none;
        border: 0;
        border-radius: 0;
    }
}
</style>
</head>
<body>
    <div class="invoice-shell">
        <div class="action-bar">
            <div>
                <?php if (isset($_GET['new'])): ?>
                <div class="success-note">Booking confirmed. Your invoice is ready.<?php if ($emailStatus === false): ?> Confirmation email could not be sent.<?php elseif ($emailStatus === true): ?> A confirmation email has been sent.<?php endif; ?></div>
                <?php endif; ?>
            </div>
            <div class="actions">
                <a href="account.php" class="btn btn-light">Back to My Bookings</a>
                <button class="btn btn-dark" onclick="window.print()">Print Invoice</button>
            </div>
        </div>

        <div class="invoice-card">
            <div class="invoice-top">
                <div class="brand">
                    <div class="brand-mark"><?= htmlspecialchars($initials) ?></div>
                    <div class="brand-text">
                        <h1><?= htmlspecialchars($hotel_name) ?></h1>
                        <p>Premium stay invoice generated directly from your booking details and site information.</p>
                    </div>
                </div>

                <div class="invoice-meta">
                    <span class="label">Invoice Number</span>
                    <div class="value"><?= htmlspecialchars($invoice_number) ?></div>

                    <span class="label">Issued On</span>
                    <div class="value"><?= date('d M Y', strtotime($booking['created_at'])) ?></div>

                    <span class="label">Booking Status</span>
                    <div class="value"><?= htmlspecialchars(ucfirst($booking['booking_status'])) ?></div>
                </div>
            </div>

            <div class="invoice-body">
                <div class="summary-grid">
                    <div class="panel">
                        <div class="panel-title">Billed By</div>
                        <strong><?= htmlspecialchars($hotel_name) ?></strong>
                        <p>
                            <?= nl2br(htmlspecialchars($settings['hotel_address'])) ?><br>
                            <?= htmlspecialchars($settings['hotel_phone']) ?><br>
                            <?= htmlspecialchars($settings['hotel_email']) ?>
                        </p>
                    </div>

                    <div class="panel">
                        <div class="panel-title">Billed To</div>
                        <strong><?= htmlspecialchars($booking['guest_name']) ?></strong>
                        <p>
                            <?= htmlspecialchars($booking['guest_email']) ?><br>
                            <?= htmlspecialchars($booking['guest_phone'] ?: 'Phone not provided') ?><br>
                            <?= htmlspecialchars($booking['guest_address'] ?: 'Address not provided') ?>
                        </p>
                    </div>
                </div>

                <div class="panel stay-card">
                    <div class="stay-hero">
                        <div>
                            <div class="eyebrow"><?= htmlspecialchars($booking['type_name']) ?></div>
                            <h2>Room <?= htmlspecialchars($booking['room_number']) ?></h2>
                        </div>
                        <div class="pill"><?= $nights ?> Night<?= $nights > 1 ? 's' : '' ?> / <?= (int) $booking['guests'] ?> Guest<?= (int) $booking['guests'] > 1 ? 's' : '' ?></div>
                    </div>

                    <table class="invoice-table">
                        <thead>
                            <tr>
                                <th>Description</th>
                                <th>Amount</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td>
                                    <?= htmlspecialchars($booking['type_name']) ?> accommodation<br>
                                    <span style="color:var(--muted);font-size:0.92rem;">
                                        Check-in: <?= date('d M Y', strtotime($booking['check_in'])) ?> |
                                        Check-out: <?= date('d M Y', strtotime($booking['check_out'])) ?>
                                    </span>
                                </td>
                                <td>&#8377;<?= number_format((float) $booking['price_per_night'], 2) ?> x <?= $nights ?></td>
                            </tr>
                            <tr>
                                <td>Payment method</td>
                                <td><?= htmlspecialchars(strtoupper($booking['payment_method'])) ?></td>
                            </tr>
                            <tr>
                                <td>Payment status</td>
                                <td><?= htmlspecialchars(ucfirst($booking['payment_status'])) ?></td>
                            </tr>
                            <?php if (!empty($booking['special_requests'])): ?>
                            <tr>
                                <td>Special requests</td>
                                <td><?= htmlspecialchars($booking['special_requests']) ?></td>
                            </tr>
                            <?php endif; ?>
                        </tbody>
                    </table>

                    <div class="totals">
                        <div class="totals-row">
                            <span>Room charges</span>
                            <strong>&#8377;<?= number_format((float) $booking['total_price'], 2) ?></strong>
                        </div>
                        <div class="totals-row">
                            <span>Taxes and fees</span>
                            <strong>Included</strong>
                        </div>
                        <div class="totals-row total">
                            <span>Total billed</span>
                            <strong>&#8377;<?= number_format((float) $booking['total_price'], 2) ?></strong>
                        </div>
                    </div>
                </div>

                <div class="footer-note">
                    <p>
                        Thank you for choosing <?= htmlspecialchars($hotel_name) ?>. This invoice uses your site's business name and contact details directly from the system settings, with a branded logo badge generated from the hotel name.
                    </p>
                </div>
            </div>
        </div>
    </div>
</body>
</html>
