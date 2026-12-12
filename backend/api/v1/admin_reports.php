<?php
declare(strict_types=1);

function adminReportFilters(): array
{
    $from = adminDateValue($_GET['from'] ?? '', true);
    $to = adminDateValue($_GET['to'] ?? '', true);
    if ($from !== null && $to !== null && $from > $to) {
        throw new BookingFailure(422, 'INVALID_RANGE', 'The end date must be on or after the start date.');
    }
    $where = [];
    $params = [];
    if ($from !== null) {
        $where[] = 'b.created_at >= ?';
        $params[] = $from;
    }
    if ($to !== null) {
        $where[] = 'b.created_at < DATE_ADD(?, INTERVAL 1 DAY)';
        $params[] = $to;
    }
    if (($status = adminFilter('status', ['confirmed', 'completed', 'cancelled'])) !== '') {
        $where[] = 'b.booking_status=?';
        $params[] = $status;
    }
    return [$where, $params, $from, $to];
}

function adminReportOccupancy(mysqli $db, ?string $from, ?string $to): array
{
    $start = $from === null ? null : new DateTimeImmutable($from);
    $last = $to === null ? null : new DateTimeImmutable($to);
    $last ??= $start?->modify('+29 days') ?? new DateTimeImmutable(bookingToday());
    $start ??= $last->modify('-29 days');
    $end = $last->modify('+1 day');
    $fromDate = $start->format('Y-m-d');
    $endDate = $end->format('Y-m-d');

    $rooms = (int) bookingQuery($db, 'SELECT COUNT(*) FROM rooms')->fetch_row()[0];
    $stays = bookingQuery($db, "SELECT room_id, GREATEST(check_in, ?) AS first_night, LEAST(check_out, ?) AS after_last_night
        FROM bookings WHERE booking_status IN ('confirmed','completed') AND check_in < ? AND check_out > ?
        AND check_in < check_out ORDER BY room_id, first_night, after_last_night",
        [$fromDate, $endDate, $endDate, $fromDate]);

    // Count each room-night once even if older records overlap.
    $occupied = 0;
    $roomId = null;
    $previousEnd = null;
    foreach ($stays as $stay) {
        if ($roomId !== $stay['room_id']) {
            $roomId = $stay['room_id'];
            $previousEnd = null;
        }
        $first = max($stay['first_night'], $previousEnd ?? $stay['first_night']);
        $lastNight = $stay['after_last_night'];
        if ($first < $lastNight) {
            $occupied += (int) (new DateTimeImmutable($first))->diff(new DateTimeImmutable($lastNight))->days;
            $previousEnd = $lastNight;
        }
    }
    $roomNights = $rooms * (int) $start->diff($end)->days;
    return [
        'from' => $fromDate,
        'to' => $last->format('Y-m-d'),
        'occupied_nights' => $occupied,
        'room_nights' => $roomNights,
        'percent' => $roomNights ? round(100 * $occupied / $roomNights, 1) : null,
    ];
}

function adminReportRowsSql(bool $includeEmail = false): array
{
    $payment = adminPaymentStateSql();
    $email = $includeEmail ? ", COALESCE(JSON_UNQUOTE(JSON_EXTRACT(b.invoice_snapshot,'$.guest.email')), u.email) AS guest_email" : '';
    return ["b.id, COALESCE(JSON_UNQUOTE(JSON_EXTRACT(b.invoice_snapshot,'$.guest.name')), u.name) AS guest_name
        $email, COALESCE(JSON_UNQUOTE(JSON_EXTRACT(b.invoice_snapshot,'$.room.number')), r.room_number) AS room_number,
        COALESCE(JSON_UNQUOTE(JSON_EXTRACT(b.invoice_snapshot,'$.room.type')), t.name) AS room_type,
        b.check_in, b.check_out, b.total_price, $payment AS payment_status, b.booking_status, b.created_at",
        'bookings b JOIN users u ON u.id=b.user_id JOIN rooms r ON r.id=b.room_id LEFT JOIN room_types t ON t.id=r.type_id'];
}

function adminReport(mysqli $db): array
{
    [$where, $params, $from, $to] = adminReportFilters();
    $filter = $where ? ' WHERE ' . implode(' AND ', $where) : '';
    $recorded = adminRecordedPaymentSql();
    $summary = bookingQuery($db, "SELECT COUNT(*) AS total_bookings,
        COUNT(CASE WHEN b.booking_status='confirmed' THEN 1 END) AS confirmed,
        COUNT(CASE WHEN b.booking_status='completed' THEN 1 END) AS completed,
        COUNT(CASE WHEN b.booking_status='cancelled' THEN 1 END) AS cancelled,
        COALESCE(SUM(CASE WHEN b.booking_status IN ('confirmed','completed') THEN b.total_price END), 0.00) AS booked_value,
        COALESCE(SUM(CASE WHEN $recorded THEN b.total_price END), 0.00) AS recorded_payments,
        COALESCE(SUM(CASE WHEN b.payment_status='pending' AND b.booking_status IN ('confirmed','completed') THEN b.total_price END), 0.00) AS outstanding,
        COALESCE(SUM(CASE WHEN b.booking_status='completed' THEN b.total_price END), 0.00) AS completed_value
        FROM bookings b$filter", $params)->fetch_assoc();
    [$columns, $source] = adminReportRowsSql();

    return adminPage($db, $columns, $source, $where, $params, 'b.created_at DESC, b.id DESC')
        + ['summary' => $summary, 'occupancy' => adminReportOccupancy($db, $from, $to)];
}

function adminReportCsv(mysqli $db): void
{
    [$where, $params] = adminReportFilters();
    $filter = $where ? ' WHERE ' . implode(' AND ', $where) : '';
    [$columns, $source] = adminReportRowsSql(true);
    $rows = bookingQuery($db, "SELECT $columns FROM $source$filter ORDER BY b.created_at DESC, b.id DESC", $params);

    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="hotel-bookings-' . bookingToday() . '.csv"');
    $out = fopen('php://output', 'wb');
    fputcsv($out, ['Booking ID', 'Guest', 'Email', 'Room', 'Type', 'Check In', 'Check Out', 'Total', 'Payment Status', 'Booking Status', 'Created At'], ',', '"', '', "\r\n");
    foreach ($rows as $row) {
        $cells = array_map(static function ($value): string {
            $text = (string) $value;
            return preg_match('/^(?:[\x09\x0a\x0d]|\s*[=+@\x2d\x{ff1d}\x{ff0b}\x{ff0d}\x{ff20}])/u', $text) ? "'" . $text : $text;
        }, array_values($row));
        fputcsv($out, $cells, ',', '"', '', "\r\n");
    }
    fclose($out);
    exit;
}
