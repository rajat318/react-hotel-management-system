<?php
declare(strict_types=1);

final class BookingFailure extends RuntimeException
{
    public function __construct(public readonly int $status, public readonly string $errorCode, string $message)
    {
        parent::__construct($message);
    }
}

function bookingToday(): string
{
    return (new DateTimeImmutable('today', new DateTimeZone('Asia/Kolkata')))->format('Y-m-d');
}

function bookingDisplayPaymentStatus(?string $status, ?string $method): ?string
{
    return $status === 'paid' && !in_array($method, ['cash', 'pay_at_hotel'], true) ? 'unverified' : $status;
}

function bookingQuery(mysqli $db, string $sql, array $parameters = []): mysqli_result|bool
{
    $result = $db->execute_query($sql, $parameters);
    if ($result === false) {
        throw new RuntimeException('Booking database operation failed.');
    }
    return $result;
}

function bookingTransaction(mysqli $db, callable $work): array
{
    // Reads after taking row locks must see changes committed by prior transactions.
    bookingQuery($db, 'SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    if (!$db->begin_transaction()) {
        throw new RuntimeException('Could not start booking transaction.');
    }
    try {
        $result = $work();
        if (!$db->commit()) {
            throw new RuntimeException('Could not commit booking transaction.');
        }
        return $result;
    } catch (Throwable $exception) {
        $db->rollback();
        throw $exception;
    }
}

function lockBookingRoom(mysqli $db, int $roomId): bool
{
    return (bool) bookingQuery($db, 'SELECT id FROM rooms WHERE id=? FOR UPDATE', [$roomId])->fetch_row();
}

function bookingOverlaps(mysqli $db, int $roomId, string $checkIn, string $checkOut, int $exceptId = 0): bool
{
    return (bool) bookingQuery($db, "SELECT id FROM bookings
        WHERE room_id=? AND booking_status IN ('confirmed','completed')
          AND check_in < ? AND check_out > ? AND id <> ? LIMIT 1",
        [$roomId, $checkOut, $checkIn, $exceptId])->fetch_row();
}

function allowedBookingTransitions(array $booking): array
{
    $today = bookingToday();
    return match ($booking['booking_status']) {
        'confirmed' => $booking['check_out'] <= $today ? ['completed']
            : ($booking['check_in'] > $today ? ['cancelled'] : []),
        'cancelled' => $booking['check_in'] >= $today ? ['confirmed'] : [],
        default => [],
    };
}

function updateBookingStatus(mysqli $db, int $bookingId, string $status): void
{
    bookingTransaction($db, function () use ($db, $bookingId, $status): array {
        $reference = bookingQuery($db, 'SELECT room_id FROM bookings WHERE id=?', [$bookingId])->fetch_assoc();
        if (!$reference || !lockBookingRoom($db, (int) $reference['room_id'])) {
            throw new BookingFailure(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
        }
        $booking = bookingQuery($db, 'SELECT room_id, check_in, check_out, guests, booking_status
            FROM bookings WHERE id=? FOR UPDATE', [$bookingId])->fetch_assoc();
        if (!$booking) throw new BookingFailure(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
        if (!in_array($status, allowedBookingTransitions($booking), true)) {
            throw new BookingFailure(409, 'INVALID_TRANSITION', 'That booking status change is not allowed for this stay.');
        }
        if ($status === 'confirmed') {
            $room = bookingQuery($db, 'SELECT status, capacity FROM rooms WHERE id=?', [(int) $booking['room_id']])->fetch_assoc();
            if ($room['status'] !== 'available' || (int) $room['capacity'] < (int) $booking['guests']
                || bookingOverlaps($db, (int) $booking['room_id'], $booking['check_in'], $booking['check_out'], $bookingId)) {
                throw new BookingFailure(409, 'ROOM_UNAVAILABLE', 'The room cannot accommodate this reservation on the selected dates.');
            }
        }
        bookingQuery($db, 'UPDATE bookings SET booking_status=? WHERE id=?', [$status, $bookingId]);
        return [];
    });
}
