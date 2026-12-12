<?php
$page_title = 'Staff Management';
include '../includes/header.php';

$msg = '';
$error = '';

if (isset($_GET['delete']) && is_numeric($_GET['delete'])) {
    $staffId = (int) $_GET['delete'];
    $del = $conn->prepare("DELETE FROM staff WHERE id=?");
    $del->bind_param('i', $staffId);
    if ($del->execute()) {
        header('Location: staff.php?msg=' . urlencode('Staff member deleted successfully.'));
        exit();
    }
    $error = 'Unable to delete this staff member.';
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['save_staff'])) {
    $staffId = (int) ($_POST['staff_id'] ?? 0);
    $name = trim($_POST['name'] ?? '');
    $email = trim($_POST['email'] ?? '');
    $phone = trim($_POST['phone'] ?? '');
    $role = trim($_POST['role'] ?? '');
    $department = trim($_POST['department'] ?? '');
    $monthlySalary = (float) ($_POST['monthly_salary'] ?? 0);
    $joinDate = $_POST['join_date'] ?? null;
    $status = in_array($_POST['status'] ?? 'active', ['active', 'inactive'], true) ? $_POST['status'] : 'active';

    if ($name === '' || $role === '') {
        $error = 'Name and role are required.';
    } elseif ($staffId > 0) {
        $upd = $conn->prepare("UPDATE staff SET name=?, email=?, phone=?, role=?, department=?, monthly_salary=?, join_date=?, status=? WHERE id=?");
        $upd->bind_param('sssssdssi', $name, $email, $phone, $role, $department, $monthlySalary, $joinDate, $status, $staffId);
        if ($upd->execute()) {
            header('Location: staff.php?msg=' . urlencode('Staff member updated successfully.'));
            exit();
        }
        $error = 'Unable to update staff member.';
    } else {
        $ins = $conn->prepare("INSERT INTO staff (name, email, phone, role, department, monthly_salary, join_date, status) VALUES (?,?,?,?,?,?,?,?)");
        $ins->bind_param('sssssdss', $name, $email, $phone, $role, $department, $monthlySalary, $joinDate, $status);
        if ($ins->execute()) {
            header('Location: staff.php?msg=' . urlencode('Staff member added successfully.'));
            exit();
        }
        $error = 'Unable to add staff member.';
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['pay_salary'])) {
    $staffId = (int) ($_POST['salary_staff_id'] ?? 0);
    $salaryMonth = trim($_POST['salary_month'] ?? '');
    $amount = (float) ($_POST['amount'] ?? 0);
    $paymentDate = $_POST['payment_date'] ?? date('Y-m-d');
    $paymentStatus = in_array($_POST['payment_status'] ?? 'paid', ['paid', 'pending'], true) ? $_POST['payment_status'] : 'paid';
    $notes = trim($_POST['notes'] ?? '');

    if ($staffId <= 0 || $salaryMonth === '' || $amount <= 0) {
        $error = 'Staff, salary month, and amount are required for salary entry.';
    } else {
        $salary = $conn->prepare("
            INSERT INTO salary_payments (staff_id, salary_month, amount, payment_date, payment_status, notes)
            VALUES (?,?,?,?,?,?)
            ON DUPLICATE KEY UPDATE amount=VALUES(amount), payment_date=VALUES(payment_date), payment_status=VALUES(payment_status), notes=VALUES(notes)
        ");
        $salary->bind_param('isdsss', $staffId, $salaryMonth, $amount, $paymentDate, $paymentStatus, $notes);
        if ($salary->execute()) {
            header('Location: staff.php?msg=' . urlencode('Salary record saved successfully.'));
            exit();
        }
        $error = 'Unable to save salary record.';
    }
}

$msg = $_GET['msg'] ?? $msg;

$editStaff = null;
if (isset($_GET['edit']) && is_numeric($_GET['edit'])) {
    $editId = (int) $_GET['edit'];
    $editStmt = $conn->prepare("SELECT * FROM staff WHERE id=?");
    $editStmt->bind_param('i', $editId);
    $editStmt->execute();
    $editStaff = $editStmt->get_result()->fetch_assoc();
}

$staffSummary = $conn->query("
    SELECT
        COUNT(*) AS total_staff,
        COALESCE(SUM(CASE WHEN status='active' THEN monthly_salary ELSE 0 END), 0) AS active_salary_load,
        COALESCE(SUM(CASE WHEN status='active' THEN 1 ELSE 0 END), 0) AS active_staff
    FROM staff
")->fetch_assoc();

$salarySummary = $conn->query("
    SELECT
        COALESCE(SUM(CASE WHEN payment_status='paid' THEN amount ELSE 0 END), 0) AS total_paid,
        COALESCE(SUM(CASE WHEN payment_status='pending' THEN amount ELSE 0 END), 0) AS total_pending
    FROM salary_payments
")->fetch_assoc();

$staffRows = $conn->query("SELECT * FROM staff ORDER BY created_at DESC");
$salaryRows = $conn->query("
    SELECT sp.*, s.name AS staff_name, s.role
    FROM salary_payments sp
    JOIN staff s ON sp.staff_id = s.id
    ORDER BY sp.salary_month DESC, sp.payment_date DESC
");
?>

<?php if($msg): ?><div class="alert alert-success"><?= htmlspecialchars($msg) ?></div><?php endif; ?>
<?php if($error): ?><div class="alert alert-danger"><?= htmlspecialchars($error) ?></div><?php endif; ?>

<div class="stats-grid">
    <div class="stat-card">
        <div class="stat-icon bg-blue">ST</div>
        <div class="stat-info">
            <h3><?= (int) ($staffSummary['total_staff'] ?? 0) ?></h3>
            <p>Total Staff</p>
        </div>
    </div>
    <div class="stat-card">
        <div class="stat-icon bg-green">AC</div>
        <div class="stat-info">
            <h3><?= (int) ($staffSummary['active_staff'] ?? 0) ?></h3>
            <p>Active Staff</p>
        </div>
    </div>
    <div class="stat-card">
        <div class="stat-icon bg-purple">SL</div>
        <div class="stat-info">
            <h3>&#8377;<?= number_format((float) ($staffSummary['active_salary_load'] ?? 0), 0) ?></h3>
            <p>Monthly Salary Load</p>
        </div>
    </div>
    <div class="stat-card">
        <div class="stat-icon bg-gold">PD</div>
        <div class="stat-info">
            <h3>&#8377;<?= number_format((float) ($salarySummary['total_paid'] ?? 0), 0) ?></h3>
            <p>Total Salaries Paid</p>
        </div>
    </div>
    <div class="stat-card">
        <div class="stat-icon bg-red">PN</div>
        <div class="stat-info">
            <h3>&#8377;<?= number_format((float) ($salarySummary['total_pending'] ?? 0), 0) ?></h3>
            <p>Pending Salaries</p>
        </div>
    </div>
</div>

<div class="card">
    <div class="card-header">
        <h3><?= $editStaff ? 'Edit Staff Member' : 'Add Staff Member' ?></h3>
        <?php if($editStaff): ?><a href="staff.php" class="btn btn-outline btn-sm">Cancel Edit</a><?php endif; ?>
    </div>
    <form method="POST" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;">
        <input type="hidden" name="staff_id" value="<?= (int) ($editStaff['id'] ?? 0) ?>">
        <div class="form-group" style="margin-bottom:0;">
            <label>Name</label>
            <input type="text" name="name" value="<?= htmlspecialchars($editStaff['name'] ?? '') ?>" required>
        </div>
        <div class="form-group" style="margin-bottom:0;">
            <label>Email</label>
            <input type="email" name="email" value="<?= htmlspecialchars($editStaff['email'] ?? '') ?>">
        </div>
        <div class="form-group" style="margin-bottom:0;">
            <label>Phone</label>
            <input type="text" name="phone" value="<?= htmlspecialchars($editStaff['phone'] ?? '') ?>">
        </div>
        <div class="form-group" style="margin-bottom:0;">
            <label>Role</label>
            <input type="text" name="role" value="<?= htmlspecialchars($editStaff['role'] ?? '') ?>" required>
        </div>
        <div class="form-group" style="margin-bottom:0;">
            <label>Department</label>
            <input type="text" name="department" value="<?= htmlspecialchars($editStaff['department'] ?? '') ?>">
        </div>
        <div class="form-group" style="margin-bottom:0;">
            <label>Monthly Salary</label>
            <input type="number" step="0.01" min="0" name="monthly_salary" value="<?= htmlspecialchars($editStaff['monthly_salary'] ?? '0') ?>" required>
        </div>
        <div class="form-group" style="margin-bottom:0;">
            <label>Join Date</label>
            <input type="date" name="join_date" value="<?= htmlspecialchars($editStaff['join_date'] ?? '') ?>">
        </div>
        <div class="form-group" style="margin-bottom:0;">
            <label>Status</label>
            <select name="status">
                <option value="active" <?= ($editStaff['status'] ?? 'active') === 'active' ? 'selected' : '' ?>>Active</option>
                <option value="inactive" <?= ($editStaff['status'] ?? '') === 'inactive' ? 'selected' : '' ?>>Inactive</option>
            </select>
        </div>
        <div style="display:flex;align-items:end;">
            <button type="submit" name="save_staff" class="btn btn-gold">Save Staff</button>
        </div>
    </form>
</div>

<div class="card">
    <div class="card-header">
        <h3>Record Salary Payment</h3>
    </div>
    <form method="POST" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:16px;">
        <div class="form-group" style="margin-bottom:0;">
            <label>Staff Member</label>
            <select name="salary_staff_id" required>
                <option value="">Select staff</option>
                <?php
                $staffList = $conn->query("SELECT id, name, role, monthly_salary FROM staff ORDER BY name ASC");
                while ($staff = $staffList->fetch_assoc()):
                ?>
                <option value="<?= $staff['id'] ?>"><?= htmlspecialchars($staff['name']) ?> - <?= htmlspecialchars($staff['role']) ?> (&#8377;<?= number_format((float) $staff['monthly_salary'], 0) ?>)</option>
                <?php endwhile; ?>
            </select>
        </div>
        <div class="form-group" style="margin-bottom:0;">
            <label>Salary Month</label>
            <input type="month" name="salary_month" value="<?= date('Y-m') ?>" required>
        </div>
        <div class="form-group" style="margin-bottom:0;">
            <label>Amount</label>
            <input type="number" step="0.01" min="0" name="amount" required>
        </div>
        <div class="form-group" style="margin-bottom:0;">
            <label>Payment Date</label>
            <input type="date" name="payment_date" value="<?= date('Y-m-d') ?>" required>
        </div>
        <div class="form-group" style="margin-bottom:0;">
            <label>Status</label>
            <select name="payment_status">
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
            </select>
        </div>
        <div class="form-group" style="margin-bottom:0;">
            <label>Notes</label>
            <input type="text" name="notes" placeholder="Optional note">
        </div>
        <div style="display:flex;align-items:end;">
            <button type="submit" name="pay_salary" class="btn btn-gold">Save Salary</button>
        </div>
    </form>
</div>

<div class="card">
    <div class="card-header">
        <h3>Staff Directory</h3>
    </div>
    <div class="table-wrap">
        <table>
            <thead>
                <tr>
                    <th>Name</th>
                    <th>Role</th>
                    <th>Department</th>
                    <th>Contact</th>
                    <th>Salary</th>
                    <th>Status</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                <?php if ($staffRows->num_rows === 0): ?>
                <tr><td colspan="7" style="text-align:center;color:#aaa;padding:40px;">No staff members added yet.</td></tr>
                <?php else: while ($row = $staffRows->fetch_assoc()): ?>
                <tr>
                    <td><strong><?= htmlspecialchars($row['name']) ?></strong></td>
                    <td><?= htmlspecialchars($row['role']) ?></td>
                    <td><?= htmlspecialchars($row['department']) ?></td>
                    <td>
                        <?= htmlspecialchars($row['phone']) ?>
                        <small style="display:block;color:#888;"><?= htmlspecialchars($row['email']) ?></small>
                    </td>
                    <td>&#8377;<?= number_format((float) $row['monthly_salary'], 0) ?></td>
                    <td><span class="badge <?= $row['status'] === 'active' ? 'badge-success' : 'badge-secondary' ?>"><?= ucfirst($row['status']) ?></span></td>
                    <td>
                        <a href="staff.php?edit=<?= $row['id'] ?>" class="btn btn-info btn-sm">Edit</a>
                        <a href="staff.php?delete=<?= $row['id'] ?>" class="btn btn-danger btn-sm" onclick="return confirm('Delete this staff member?')">Delete</a>
                    </td>
                </tr>
                <?php endwhile; endif; ?>
            </tbody>
        </table>
    </div>
</div>

<div class="card">
    <div class="card-header">
        <h3>Salary History</h3>
    </div>
    <div class="table-wrap">
        <table>
            <thead>
                <tr>
                    <th>Staff</th>
                    <th>Role</th>
                    <th>Month</th>
                    <th>Amount</th>
                    <th>Payment Date</th>
                    <th>Status</th>
                    <th>Notes</th>
                </tr>
            </thead>
            <tbody>
                <?php if ($salaryRows->num_rows === 0): ?>
                <tr><td colspan="7" style="text-align:center;color:#aaa;padding:40px;">No salary records yet.</td></tr>
                <?php else: while ($salary = $salaryRows->fetch_assoc()): ?>
                <tr>
                    <td><strong><?= htmlspecialchars($salary['staff_name']) ?></strong></td>
                    <td><?= htmlspecialchars($salary['role']) ?></td>
                    <td><?= htmlspecialchars($salary['salary_month']) ?></td>
                    <td>&#8377;<?= number_format((float) $salary['amount'], 0) ?></td>
                    <td><?= date('d M Y', strtotime($salary['payment_date'])) ?></td>
                    <td><span class="badge <?= $salary['payment_status'] === 'paid' ? 'badge-success' : 'badge-warning' ?>"><?= ucfirst($salary['payment_status']) ?></span></td>
                    <td><?= htmlspecialchars($salary['notes']) ?></td>
                </tr>
                <?php endwhile; endif; ?>
            </tbody>
        </table>
    </div>
</div>

<?php include '../includes/footer.php'; ?>
