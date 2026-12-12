<?php
declare(strict_types=1);

require_once __DIR__ . '/admin_staff.php';
require_once __DIR__ . '/admin_reports.php';

function adminDateValue(mixed $value, bool $optional = false): ?string
{
    if ($value === '' && $optional) return null;
    if (is_string($value) && preg_match('/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/D', $value)) {
        [$year, $month, $day] = array_map('intval', explode('-', $value));
        if ($year < 9999 && checkdate($month, $day, $year)) return $value;
    }
    throw new BookingFailure(422, 'INVALID_DATE', 'Enter a valid date.');
}

function adminMoneyValue(mixed $value, bool $positive = false): string
{
    if ((!is_string($value) && !is_int($value)) || !preg_match('/^(?:0|[1-9][0-9]{0,7})(?:\.[0-9]{1,2})?$/D', (string) $value)) {
        throw new BookingFailure(422, 'INVALID_AMOUNT', 'Enter an amount with up to eight whole digits and two decimal places.');
    }
    [$whole, $fraction] = array_pad(explode('.', (string) $value, 2), 2, '');
    $amount = $whole . '.' . str_pad($fraction, 2, '0');
    if ($positive && $amount === '0.00') throw new BookingFailure(422, 'INVALID_AMOUNT', 'Enter an amount greater than zero.');
    return $amount;
}

function adminContactPhone(mixed $value, int $max): string
{
    $phone = adminText($value, $max, 'phone number');
    if ($phone !== '' && (!preg_match('/^\+?[0-9(). -]+$/D', $phone)
        || !preg_match('/^[0-9]{7,15}$/D', preg_replace('/[^0-9]/', '', $phone)))) {
        throw new BookingFailure(422, 'INVALID_PHONE', 'Enter a valid phone number or leave it blank.');
    }
    return $phone;
}

function adminReviewList(mysqli $db): array
{
    $where = [];
    $params = [];
    if (($status = adminFilter('status', ['pending', 'approved', 'rejected'])) !== '') {
        $where[] = 'rv.status=?';
        $params[] = $status;
    }
    if (($term = adminSearch()) !== null) {
        $where[] = "(u.name LIKE ? ESCAPE '!' OR r.room_number LIKE ? ESCAPE '!' OR rv.comment LIKE ? ESCAPE '!')";
        array_push($params, $term, $term, $term);
    }
    return adminPage($db, 'rv.id, rv.booking_id, u.name AS customer_name, r.room_number,
        rv.rating, rv.comment, rv.status, rv.created_at',
        'reviews rv JOIN users u ON u.id=rv.user_id JOIN rooms r ON r.id=rv.room_id',
        $where, $params, 'rv.created_at DESC, rv.id DESC');
}

function adminModerateReview(mysqli $db, int $id, array $body): array
{
    adminFields($body, ['status']);
    $status = $body['status'] ?? null;
    if (!in_array($status, ['approved', 'rejected'], true)) {
        throw new BookingFailure(422, 'INVALID_STATUS', 'Choose approve or reject.');
    }
    return bookingTransaction($db, function () use ($db, $id, $status): array {
        if (!bookingQuery($db, 'SELECT id FROM reviews WHERE id=? FOR UPDATE', [$id])->fetch_row()) {
            throw new BookingFailure(404, 'REVIEW_NOT_FOUND', 'Review not found.');
        }
        bookingQuery($db, 'UPDATE reviews SET status=? WHERE id=?', [$status, $id]);
        return ['id' => $id, 'status' => $status];
    });
}

const HOTEL_ADMIN_SETTINGS = [
    'hotel_name' => 'Grand Azure Hotel', 'hotel_email' => '', 'hotel_phone' => '', 'hotel_address' => '', 'maintenance_mode' => '0',
];

function adminHotelSettings(mysqli $db): array
{
    $settings = HOTEL_ADMIN_SETTINGS;
    $rows = bookingQuery($db, 'SELECT setting_key, setting_value FROM settings WHERE setting_key IN (?,?,?,?,?)', array_keys($settings));
    foreach ($rows as $row) {
        $settings[$row['setting_key']] = (string) $row['setting_value'];
    }
    $settings['maintenance_mode'] = $settings['maintenance_mode'] === '1';
    return $settings;
}

function adminSaveHotelSettings(mysqli $db, array $body): array
{
    adminFields($body, array_keys(HOTEL_ADMIN_SETTINGS));
    $changes = [];
    foreach ($body as $key => $value) {
        $changes[$key] = match ($key) {
            'hotel_name' => adminText($value, 150, 'hotel name', true),
            'hotel_email' => adminText($value, 150, 'contact email'),
            'hotel_phone' => adminContactPhone($value, 32),
            'hotel_address' => adminText($value, 500, 'hotel address'),
            'maintenance_mode' => is_bool($value) ? ($value ? '1' : '0')
                : throw new BookingFailure(422, 'INVALID_SETTING', 'Choose a valid maintenance mode.'),
        };
    }
    if (isset($changes['hotel_email']) && $changes['hotel_email'] !== '' && !filter_var($changes['hotel_email'], FILTER_VALIDATE_EMAIL)) {
        throw new BookingFailure(422, 'INVALID_EMAIL', 'Enter a valid contact email address.');
    }
    // Stable lock order for concurrent updates to more than one key.
    ksort($changes);
    return bookingTransaction($db, function () use ($db, $changes): array {
        foreach ($changes as $key => $value) {
            bookingQuery($db, 'INSERT INTO settings (setting_key,setting_value) VALUES (?,?)
                ON DUPLICATE KEY UPDATE setting_value=?', [$key, $value, $value]);
        }
        return adminHotelSettings($db);
    });
}

function adminOperationsMethods(string $route): ?string
{
    return match (true) {
        $route === '/admin/staff' || (bool) preg_match('#^/admin/staff/[0-9]+/salary$#D', $route) => 'GET, POST',
        $route === '/admin/settings' || (bool) preg_match('#^/admin/staff/[0-9]+$#D', $route) => 'GET, PATCH',
        $route === '/admin/reviews' || $route === '/admin/reports' || $route === '/admin/reports/csv' => 'GET',
        (bool) preg_match('#^/admin/reviews/[0-9]+$#D', $route) => 'PATCH',
        default => null,
    };
}

function handleAdminOperations(mysqli $db, string $resource, int $id, string $action, string $method): void
{
    if ($resource === 'reports' && $action === 'csv') adminReportCsv($db);
    $status = 200;
    $data = match ($resource) {
        'staff' => match (true) {
            $action === 'salary' => $method === 'POST' ? adminSaveSalary($db, $id, adminJson()) : adminSalaryList($db, $id),
            $method === 'POST' => adminSaveStaff($db, null, adminJson()),
            $method === 'PATCH' => adminSaveStaff($db, $id, adminJson()),
            $id > 0 => adminStaffRecord($db, $id),
            default => adminStaffList($db),
        },
        'reviews' => $method === 'PATCH' ? adminModerateReview($db, $id, adminJson()) : adminReviewList($db),
        'settings' => $method === 'PATCH' ? adminSaveHotelSettings($db, adminJson()) : adminHotelSettings($db),
        'reports' => adminReport($db),
    };
    if ($resource === 'staff' && $method === 'POST' && $action === '') $status = 201;
    apiResponse($status, ['success' => true, 'data' => $data]);
}
