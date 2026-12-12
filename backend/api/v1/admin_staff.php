<?php
declare(strict_types=1);

function adminStaffList(mysqli $db): array
{
    $where = [];
    $params = [];
    if (($search = adminSearch()) !== null) {
        $where[] = "(s.name LIKE ? ESCAPE '!' OR s.email LIKE ? ESCAPE '!' OR s.role LIKE ? ESCAPE '!' OR s.department LIKE ? ESCAPE '!')";
        array_push($params, $search, $search, $search, $search);
    }
    if (($status = adminFilter('status', ['active', 'inactive'])) !== '') {
        $where[] = 's.status=?';
        $params[] = $status;
    }
    $department = adminText($_GET['department'] ?? '', 100, 'department');
    if ($department !== '') {
        $where[] = 's.department=?';
        $params[] = $department;
    }
    $summary = bookingQuery($db, "SELECT COUNT(*) AS total_staff,
        COUNT(CASE WHEN status='active' THEN 1 END) AS active_staff,
        COALESCE(SUM(CASE WHEN status='active' THEN monthly_salary END), 0.00) AS active_salary_load,
        (SELECT COALESCE(SUM(amount), 0.00) FROM salary_payments WHERE payment_status='paid') AS total_paid,
        (SELECT COALESCE(SUM(amount), 0.00) FROM salary_payments WHERE payment_status='pending') AS total_pending
        FROM staff")->fetch_assoc();

    return adminPage($db, 's.id, s.name, s.role, s.department, s.monthly_salary, s.join_date, s.status',
        'staff s', $where, $params, 's.name ASC, s.id ASC')
        + ['summary' => $summary, 'departments' => array_column(bookingQuery($db, "SELECT DISTINCT department
            FROM staff WHERE department IS NOT NULL AND department<>'' ORDER BY department")->fetch_all(MYSQLI_ASSOC), 'department')];
}

function adminStaffRecord(mysqli $db, int $id, bool $lock = false): array
{
    $record = bookingQuery($db, 'SELECT id, name, email, phone, role, department, monthly_salary, join_date, status
        FROM staff WHERE id=?' . ($lock ? ' FOR UPDATE' : ''), [$id])->fetch_assoc();
    if (!$record) throw new BookingFailure(404, 'STAFF_NOT_FOUND', 'Staff member not found.');
    return $record;
}

function adminSaveStaff(mysqli $db, ?int $id, array $body): array
{
    adminFields($body, ['name', 'email', 'phone', 'role', 'department', 'monthly_salary', 'join_date', 'status']);
    return bookingTransaction($db, function () use ($db, $id, $body): array {
        $existing = $id === null ? [] : adminStaffRecord($db, $id, true);
        $values = $body + $existing + ['status' => 'active', 'monthly_salary' => '0.00'];
        $name = adminText($values['name'] ?? '', 100, 'staff name', true);
        $role = adminText($values['role'] ?? '', 100, 'role', true);
        $department = adminText($values['department'] ?? '', 100, 'department');
        $email = adminText($values['email'] ?? '', 150, 'email');
        $phone = adminContactPhone($values['phone'] ?? '', 20);
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new BookingFailure(422, 'INVALID_EMAIL', 'Enter a valid staff email address.');
        }
        $salary = adminMoneyValue($values['monthly_salary']);
        $joined = adminDateValue($values['join_date'] ?? '', true);
        $status = $values['status'];
        if (!in_array($status, ['active', 'inactive'], true)) {
            throw new BookingFailure(422, 'INVALID_STATUS', 'Choose an active or inactive staff status.');
        }

        $args = [$name, $email === '' ? null : $email, $phone, $role, $department, $salary, $joined, $status];
        $result = $id === null
            ? $db->execute_query('INSERT INTO staff (name,email,phone,role,department,monthly_salary,join_date,status) VALUES (?,?,?,?,?,?,?,?)', $args)
            : $db->execute_query('UPDATE staff SET name=?,email=?,phone=?,role=?,department=?,monthly_salary=?,join_date=?,status=? WHERE id=?', [...$args, $id]);
        if ($result === false) {
            if ($db->errno === 1062) throw new BookingFailure(409, 'STAFF_EMAIL_EXISTS', 'That email is already assigned to a staff member.');
            throw new RuntimeException('Staff write failed.');
        }
        return adminStaffRecord($db, $id ?? (int) $db->insert_id);
    });
}

function adminSalaryList(mysqli $db, int $staffId): array
{
    adminStaffRecord($db, $staffId);
    return adminPage($db, 'id, salary_month, amount, payment_date, payment_status, notes', 'salary_payments',
        ['staff_id=?'], [$staffId], 'salary_month DESC, id DESC');
}

function adminSaveSalary(mysqli $db, int $staffId, array $body): array
{
    adminFields($body, ['salary_month', 'amount', 'payment_date', 'payment_status', 'notes']);
    $month = $body['salary_month'] ?? null;
    if (!is_string($month) || !preg_match('/^[1-9][0-9]{3}-(?:0[1-9]|1[0-2])$/D', $month)) {
        throw new BookingFailure(422, 'INVALID_MONTH', 'Choose a valid salary month.');
    }
    $amount = adminMoneyValue($body['amount'] ?? null, true);
    $date = adminDateValue($body['payment_date'] ?? null);
    $status = $body['payment_status'] ?? null;
    if (!in_array($status, ['pending', 'paid'], true) || ($status === 'paid' && $date > bookingToday())) {
        throw new BookingFailure(422, 'INVALID_PAYMENT', 'Choose a valid status. Paid records cannot have a future payment date.');
    }
    $notes = adminText($body['notes'] ?? '', 2000, 'payment notes');

    return bookingTransaction($db, function () use ($db, $staffId, $month, $amount, $date, $status, $notes): array {
        // Keep salary writes and staff edits serialized per staff member.
        adminStaffRecord($db, $staffId, true);
        $existing = bookingQuery($db, 'SELECT id, amount, payment_date, payment_status, notes FROM salary_payments
            WHERE staff_id=? AND salary_month=? FOR UPDATE', [$staffId, $month])->fetch_assoc();
        if ($existing && $existing['payment_status'] === 'paid') {
            if ($existing['amount'] !== $amount || $existing['payment_date'] !== $date
                || $status !== 'paid' || ($existing['notes'] ?? '') !== $notes) {
                throw new BookingFailure(409, 'SALARY_ALREADY_PAID', 'A recorded payment for this month cannot be changed.');
            }
            return ['id' => (int) $existing['id'], 'payment_status' => 'paid'];
        }
        if ($existing) {
            $id = (int) $existing['id'];
            bookingQuery($db, 'UPDATE salary_payments SET amount=?,payment_date=?,payment_status=?,notes=? WHERE id=?',
                [$amount, $date, $status, $notes, $id]);
        } else {
            bookingQuery($db, 'INSERT INTO salary_payments (staff_id,salary_month,amount,payment_date,payment_status,notes)
                VALUES (?,?,?,?,?,?)', [$staffId, $month, $amount, $date, $status, $notes]);
            $id = (int) $db->insert_id;
        }
        return ['id' => $id, 'payment_status' => $status];
    });
}
