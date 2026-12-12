<?php
$page_title = 'Reports';
include '../includes/header.php';

$from = $_GET['from'] ?? '';
$to = $_GET['to'] ?? '';
$status = $_GET['status'] ?? '';
$export = $_GET['export'] ?? '';

$where = ['1=1'];
$params = [];
$types = '';

if ($from !== '') {
    $where[] = 'b.created_at >= ?';
    $params[] = $from . ' 00:00:00';
    $types .= 's';
}

if ($to !== '') {
    $where[] = 'b.created_at <= ?';
    $params[] = $to . ' 23:59:59';
    $types .= 's';
}

if ($status !== '') {
    $where[] = 'b.booking_status = ?';
    $params[] = $status;
    $types .= 's';
}

$whereSql = implode(' AND ', $where);

$summarySql = "
    SELECT
        COUNT(*) AS total_bookings,
        COALESCE(SUM(CASE WHEN b.booking_status IN ('confirmed','completed') THEN b.total_price ELSE 0 END), 0) AS gross_revenue,
        COALESCE(SUM(CASE WHEN b.payment_status='paid' THEN b.total_price ELSE 0 END), 0) AS paid_revenue,
        COALESCE(SUM(CASE WHEN b.payment_status='pending' AND b.booking_status IN ('confirmed','completed') THEN b.total_price ELSE 0 END), 0) AS pending_revenue,
        COALESCE(SUM(CASE WHEN b.booking_status='completed' THEN b.total_price ELSE 0 END), 0) AS completed_revenue
    FROM bookings b
    WHERE $whereSql
";

$summaryStmt = $conn->prepare($summarySql);
if ($params) {
    $summaryStmt->bind_param($types, ...$params);
}
$summaryStmt->execute();
$summary = $summaryStmt->get_result()->fetch_assoc();

$bookingsSql = "
    SELECT b.*, u.name AS user_name, u.email, r.room_number, t.name AS type_name
    FROM bookings b
    JOIN users u ON b.user_id = u.id
    JOIN rooms r ON b.room_id = r.id
    JOIN room_types t ON r.type_id = t.id
    WHERE $whereSql
    ORDER BY b.created_at DESC
";

$bookingsStmt = $conn->prepare($bookingsSql);
if ($params) {
    $bookingsStmt->bind_param($types, ...$params);
}
$bookingsStmt->execute();
$bookings = $bookingsStmt->get_result();

if ($export === 'csv') {
    header('Content-Type: text/csv');
    header('Content-Disposition: attachment; filename=hotel-report-' . date('Ymd-His') . '.csv');

    $out = fopen('php://output', 'w');
    fputcsv($out, ['Booking ID', 'Guest', 'Email', 'Room', 'Type', 'Check In', 'Check Out', 'Total', 'Payment Status', 'Booking Status', 'Created At']);
    while ($row = $bookings->fetch_assoc()) {
        fputcsv($out, [
            $row['id'],
            $row['user_name'],
            $row['email'],
            $row['room_number'],
            $row['type_name'],
            $row['check_in'],
            $row['check_out'],
            $row['total_price'],
            $row['payment_status'],
            $row['booking_status'],
            $row['created_at']
        ]);
    }
    fclose($out);
    exit();
}
?>

<div class="card" style="margin-bottom:20px;">
    <div class="card-header">
        <h3>Bookings and Revenue Report</h3>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <a href="reports.php?<?= http_build_query(array_filter(['from' => $from, 'to' => $to, 'status' => $status, 'export' => 'csv'])) ?>" class="btn btn-outline btn-sm">Export CSV</a>
            <button type="button" class="btn btn-gold btn-sm" onclick="window.print()">Print Report</button>
        </div>
    </div>
    <form method="GET" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px;align-items:end;">
        <div class="form-group" style="margin-bottom:0;">
            <label>From Date</label>
            <input type="date" name="from" value="<?= htmlspecialchars($from) ?>">
        </div>
        <div class="form-group" style="margin-bottom:0;">
            <label>To Date</label>
            <input type="date" name="to" value="<?= htmlspecialchars($to) ?>">
        </div>
        <div class="form-group" style="margin-bottom:0;">
            <label>Status</label>
            <select name="status">
                <option value="">All Statuses</option>
                <option value="confirmed" <?= $status === 'confirmed' ? 'selected' : '' ?>>Confirmed</option>
                <option value="completed" <?= $status === 'completed' ? 'selected' : '' ?>>Completed</option>
                <option value="cancelled" <?= $status === 'cancelled' ? 'selected' : '' ?>>Cancelled</option>
            </select>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button type="submit" class="btn btn-gold btn-sm">Apply Filters</button>
            <a href="reports.php" class="btn btn-outline btn-sm">Reset</a>
        </div>
    </form>
</div>

<div class="stats-grid">
    <div class="stat-card">
        <div class="stat-icon bg-blue">BK</div>
        <div class="stat-info">
            <h3><?= (int) ($summary['total_bookings'] ?? 0) ?></h3>
            <p>Total Bookings</p>
        </div>
    </div>
    <div class="stat-card">
        <div class="stat-icon bg-purple">GR</div>
        <div class="stat-info">
            <h3>&#8377;<?= number_format((float) ($summary['gross_revenue'] ?? 0), 0) ?></h3>
            <p>Gross Revenue</p>
        </div>
    </div>
    <div class="stat-card">
        <div class="stat-icon bg-green">PD</div>
        <div class="stat-info">
            <h3>&#8377;<?= number_format((float) ($summary['paid_revenue'] ?? 0), 0) ?></h3>
            <p>Paid Revenue</p>
        </div>
    </div>
    <div class="stat-card">
        <div class="stat-icon bg-red">PN</div>
        <div class="stat-info">
            <h3>&#8377;<?= number_format((float) ($summary['pending_revenue'] ?? 0), 0) ?></h3>
            <p>Pending Revenue</p>
        </div>
    </div>
    <div class="stat-card">
        <div class="stat-icon bg-gold">CM</div>
        <div class="stat-info">
            <h3>&#8377;<?= number_format((float) ($summary['completed_revenue'] ?? 0), 0) ?></h3>
            <p>Completed Stay Revenue</p>
        </div>
    </div>
</div>

<div class="card">
    <div class="card-header">
        <h3>Full Booking Report</h3>
        <span style="color:#888;font-size:0.86rem;">Rows: <?= $bookings->num_rows ?></span>
    </div>
    <div class="table-wrap">
        <table>
            <thead>
                <tr>
                    <th>ID</th>
                    <th>Guest</th>
                    <th>Room</th>
                    <th>Stay</th>
                    <th>Total</th>
                    <th>Payment</th>
                    <th>Status</th>
                    <th>Booked On</th>
                </tr>
            </thead>
            <tbody>
                <?php if ($bookings->num_rows === 0): ?>
                <tr><td colspan="8" style="text-align:center;color:#aaa;padding:40px;">No bookings found for this filter.</td></tr>
                <?php else: while ($row = $bookings->fetch_assoc()): ?>
                <tr>
                    <td>#<?= $row['id'] ?></td>
                    <td>
                        <strong><?= htmlspecialchars($row['user_name']) ?></strong>
                        <small style="display:block;color:#888;"><?= htmlspecialchars($row['email']) ?></small>
                    </td>
                    <td>
                        Room <?= htmlspecialchars($row['room_number']) ?>
                        <small style="display:block;color:#888;"><?= htmlspecialchars($row['type_name']) ?></small>
                    </td>
                    <td><?= date('d M Y', strtotime($row['check_in'])) ?> to <?= date('d M Y', strtotime($row['check_out'])) ?></td>
                    <td><strong>&#8377;<?= number_format((float) $row['total_price'], 0) ?></strong></td>
                    <td>
                        <span class="badge <?= $row['payment_status'] === 'paid' ? 'badge-success' : 'badge-warning' ?>"><?= ucfirst($row['payment_status']) ?></span>
                        <small style="display:block;color:#888;"><?= htmlspecialchars(ucfirst($row['payment_method'] ?? '')) ?></small>
                    </td>
                    <td>
                        <?php $cls = ['confirmed' => 'badge-success', 'completed' => 'badge-info', 'cancelled' => 'badge-danger'][$row['booking_status']] ?? 'badge-secondary'; ?>
                        <span class="badge <?= $cls ?>"><?= ucfirst($row['booking_status']) ?></span>
                    </td>
                    <td><?= date('d M Y', strtotime($row['created_at'])) ?></td>
                </tr>
                <?php endwhile; endif; ?>
            </tbody>
        </table>
    </div>
</div>

<?php include '../includes/footer.php'; ?>
