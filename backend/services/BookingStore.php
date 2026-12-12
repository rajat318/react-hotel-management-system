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
    // A read after acquiring the room lock must see the previous writer's committed booking.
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

function updateBookingStatus(mysqli $db, int $bookingId, string $status): void
{
    bookingTransaction($db, function () use ($db, $bookingId, $status): array {
        $booking = bookingQuery($db, 'SELECT room_id, check_in, check_out FROM bookings WHERE id=?', [$bookingId])->fetch_assoc();
        if (!$booking || !lockBookingRoom($db, (int) $booking['room_id'])) {
            throw new BookingFailure(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
        }
        if ($status !== 'cancelled' && bookingOverlaps($db, (int) $booking['room_id'], $booking['check_in'], $booking['check_out'], $bookingId)) {
            throw new BookingFailure(409, 'ROOM_UNAVAILABLE', 'This booking overlaps another reservation.');
        }
        bookingQuery($db, 'UPDATE bookings SET booking_status=? WHERE id=?', [$status, $bookingId]);
        return [];
    });
}
