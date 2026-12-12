<?php
$page_title = 'Dashboard';
include '../includes/header.php';

$total_rooms = $conn->query("SELECT COUNT(*) as c FROM rooms")->fetch_assoc()['c'];
$total_users = $conn->query("SELECT COUNT(*) as c FROM users WHERE role='user'")->fetch_assoc()['c'];
$total_bookings = $conn->query("SELECT COUNT(*) as c FROM bookings")->fetch_assoc()['c'];
$total_revenue = $conn->query("SELECT SUM(total_price) as c FROM bookings WHERE booking_status IN ('confirmed','completed')")->fetch_assoc()['c'];
$paid_revenue = $conn->query("SELECT SUM(total_price) as c FROM bookings WHERE payment_status='paid' AND booking_status IN ('confirmed','completed')")->fetch_assoc()['c'];
$pending_revenue = $conn->query("SELECT SUM(total_price) as c FROM bookings WHERE payment_status='pending' AND booking_status IN ('confirmed','completed')")->fetch_assoc()['c'];
$pending_reviews = $conn->query("SELECT COUNT(*) as c FROM reviews WHERE status='pending'")->fetch_assoc()['c'];
$staff_count = $conn->query("SELECT COUNT(*) as c FROM staff")->fetch_assoc()['c'];

$recent = $conn->query("
    SELECT b.*, u.name as user_name, r.room_number, t.name as type_name
    FROM bookings b
    JOIN users u ON b.user_id=u.id
    JOIN rooms r ON b.room_id=r.id
    JOIN room_types t ON r.type_id=t.id
    ORDER BY b.created_at DESC LIMIT 6
");
?>

<div class="stats-grid">
    <div class="stat-card">
        <div class="stat-icon bg-gold">RM</div>
        <div class="stat-info">
            <h3><?= $total_rooms ?></h3>
            <p>Total Rooms</p>
        </div>
    </div>
    <div class="stat-card">
        <div class="stat-icon bg-blue">US</div>
        <div class="stat-info">
            <h3><?= $total_users ?></h3>
            <p>Registered Users</p>
        </div>
    </div>
    <div class="stat-card">
        <div class="stat-icon bg-green">BK</div>
        <div class="stat-info">
            <h3><?= $total_bookings ?></h3>
            <p>Total Bookings</p>
        </div>
    </div>
    <div class="stat-card">
        <div class="stat-icon bg-purple">RV</div>
        <div class="stat-info">
            <h3>&#8377;<?= number_format($total_revenue ?? 0) ?></h3>
            <p>Total Revenue</p>
        </div>
    </div>
    <div class="stat-card">
        <div class="stat-icon bg-green">PD</div>
        <div class="stat-info">
            <h3>&#8377;<?= number_format($paid_revenue ?? 0) ?></h3>
            <p>Paid Revenue</p>
        </div>
    </div>
    <div class="stat-card">
        <div class="stat-icon bg-red">PN</div>
        <div class="stat-info">
            <h3>&#8377;<?= number_format($pending_revenue ?? 0) ?></h3>
            <p>Pending Revenue</p>
        </div>
    </div>
    <div class="stat-card">
        <div class="stat-icon bg-red">RW</div>
        <div class="stat-info">
            <h3><?= $pending_reviews ?></h3>
            <p>Pending Reviews</p>
        </div>
    </div>
    <div class="stat-card">
        <div class="stat-icon bg-blue">ST</div>
        <div class="stat-info">
            <h3><?= $staff_count ?></h3>
            <p>Staff Members</p>
        </div>
    </div>
</div>

<div class="card">
    <div class="card-header">
        <h3>Recent Bookings</h3>
        <a href="bookings.php" class="btn btn-outline btn-sm">View All</a>
    </div>
    <div class="table-wrap">
        <table>
            <thead>
                <tr>
                    <th>ID</th>
                    <th>Guest</th>
                    <th>Room</th>
                    <th>Check In</th>
                    <th>Check Out</th>
                    <th>Amount</th>
                    <th>Status</th>
                </tr>
            </thead>
            <tbody>
                <?php if($recent->num_rows == 0): ?>
                <tr><td colspan="7" style="text-align:center;color:#aaa;padding:30px;">No bookings yet.</td></tr>
                <?php else: while($b = $recent->fetch_assoc()): ?>
                <tr>
                    <td>#<?= $b['id'] ?></td>
                    <td><?= htmlspecialchars($b['user_name']) ?></td>
                    <td>Room <?= htmlspecialchars($b['room_number']) ?> <small style="color:#aaa;">(<?= htmlspecialchars($b['type_name']) ?>)</small></td>
                    <td><?= date('d M Y', strtotime($b['check_in'])) ?></td>
                    <td><?= date('d M Y', strtotime($b['check_out'])) ?></td>
                    <td><strong>&#8377;<?= number_format($b['total_price']) ?></strong></td>
                    <td>
                        <?php $cls = ['confirmed'=>'badge-success','cancelled'=>'badge-danger','completed'=>'badge-info'][$b['booking_status']] ?? 'badge-secondary'; ?>
                        <span class="badge <?= $cls ?>"><?= ucfirst($b['booking_status']) ?></span>
                    </td>
                </tr>
                <?php endwhile; endif; ?>
            </tbody>
        </table>
    </div>
</div>

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px;margin-top:8px;">
    <a href="rooms.php?action=add" class="card" style="text-align:center;padding:24px;transition:transform 0.3s;display:block;" onmouseover="this.style.transform='translateY(-3px)'" onmouseout="this.style.transform=''">
        <div style="font-size:2rem;margin-bottom:10px;">AR</div>
        <h3 style="font-size:0.95rem;">Add New Room</h3>
    </a>
    <a href="bookings.php" class="card" style="text-align:center;padding:24px;transition:transform 0.3s;display:block;" onmouseover="this.style.transform='translateY(-3px)'" onmouseout="this.style.transform=''">
        <div style="font-size:2rem;margin-bottom:10px;">MB</div>
        <h3 style="font-size:0.95rem;">Manage Bookings</h3>
    </a>
    <a href="reports.php" class="card" style="text-align:center;padding:24px;transition:transform 0.3s;display:block;" onmouseover="this.style.transform='translateY(-3px)'" onmouseout="this.style.transform=''">
        <div style="font-size:2rem;margin-bottom:10px;">RP</div>
        <h3 style="font-size:0.95rem;">Revenue Reports</h3>
    </a>
    <a href="staff.php" class="card" style="text-align:center;padding:24px;transition:transform 0.3s;display:block;" onmouseover="this.style.transform='translateY(-3px)'" onmouseout="this.style.transform=''">
        <div style="font-size:2rem;margin-bottom:10px;">ST</div>
        <h3 style="font-size:0.95rem;">Staff Management</h3>
    </a>
    <a href="reviews.php" class="card" style="text-align:center;padding:24px;transition:transform 0.3s;display:block;" onmouseover="this.style.transform='translateY(-3px)'" onmouseout="this.style.transform=''">
        <div style="font-size:2rem;margin-bottom:10px;">RW</div>
        <h3 style="font-size:0.95rem;">Approve Reviews</h3>
    </a>
    <a href="settings.php" class="card" style="text-align:center;padding:24px;transition:transform 0.3s;display:block;" onmouseover="this.style.transform='translateY(-3px)'" onmouseout="this.style.transform=''">
        <div style="font-size:2rem;margin-bottom:10px;">SE</div>
        <h3 style="font-size:0.95rem;">System Settings</h3>
    </a>
</div>

<?php include '../includes/footer.php'; ?>
