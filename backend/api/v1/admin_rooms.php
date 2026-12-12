<?php
declare(strict_types=1);

require_once __DIR__ . '/../../services/RoomImages.php';

function adminRoomTypes(mysqli $db): array
{
    return bookingQuery($db, 'SELECT id, name, description FROM room_types ORDER BY name, id')->fetch_all(MYSQLI_ASSOC);
}

function adminRooms(mysqli $db): array
{
    $where = [];
    $params = [];
    if (($search = adminSearch()) !== null) {
        $where[] = "(r.room_number LIKE ? ESCAPE '!' OR t.name LIKE ? ESCAPE '!')";
        array_push($params, $search, $search);
    }
    if (($status = adminFilter('status', ['available', 'maintenance'])) !== '') {
        $where[] = 'r.status=?';
        $params[] = $status;
    }
    if (isset($_GET['type_id']) && $_GET['type_id'] !== '') {
        $type = bookingPositiveInt($_GET['type_id']);
        if (!$type) throw new BookingFailure(422, 'INVALID_FILTER', 'Select a valid room type.');
        $where[] = 'r.type_id=?';
        $params[] = $type;
    }

    return adminPage($db, 'r.id, r.room_number, r.type_id, t.name AS type_name, r.price_per_night, r.capacity,
        r.description, r.amenities, r.image, r.status,
        EXISTS(SELECT 1 FROM bookings b WHERE b.room_id=r.id) AS has_bookings',
        'rooms r LEFT JOIN room_types t ON t.id=r.type_id', $where, $params, 'r.room_number ASC, r.id ASC')
        + ['room_types' => adminRoomTypes($db)];
}

function adminRoom(mysqli $db, int $id, bool $lock = false): array
{
    $room = bookingQuery($db, 'SELECT id, room_number, type_id, price_per_night, capacity, description, amenities, image, status
        FROM rooms WHERE id=?' . ($lock ? ' FOR UPDATE' : ''), [$id])->fetch_assoc();
    if (!$room) throw new BookingFailure(404, 'ROOM_NOT_FOUND', 'Room not found.');
    return $room;
}

function adminSaveRoom(mysqli $db, ?int $id, array $body): array
{
    adminFields($body, ['room_number', 'type_id', 'price_per_night', 'capacity', 'description', 'amenities', 'status']);
    return bookingTransaction($db, function () use ($db, $id, $body): array {
        $existing = $id === null ? [] : adminRoom($db, $id, true);
        $values = $body + $existing + ['description' => '', 'amenities' => '', 'status' => 'available'];
        $number = adminText($values['room_number'] ?? '', 20, 'room number', true);
        $type = bookingPositiveInt($values['type_id'] ?? null);
        $capacity = bookingPositiveInt($values['capacity'] ?? null);
        $rate = $values['price_per_night'] ?? '';
        $status = $values['status'];
        if ((!is_string($rate) && !is_int($rate)) || !preg_match('/^(?:0|[1-9][0-9]{0,7})(?:\.[0-9]{1,2})?$/D', (string) $rate)) {
            throw new BookingFailure(422, 'INVALID_PRICE', 'Enter a nightly rate with up to eight digits and two decimal places.');
        }
        if (!$capacity || $capacity > 100 || !in_array($status, ['available', 'maintenance'], true)) {
            throw new BookingFailure(422, 'INVALID_ROOM', 'Choose a valid status and capacity of 1 to 100 guests.');
        }
        if (($id === null || array_key_exists('type_id', $body) || $type)
            && (!$type || !bookingQuery($db, 'SELECT id FROM room_types WHERE id=?', [$type])->fetch_row())) {
            throw new BookingFailure(422, 'INVALID_ROOM_TYPE', 'Select an existing room type.');
        }
        $type = $type ?: null;
        $description = adminText($values['description'] ?? '', 2000, 'description');
        $amenities = adminText($values['amenities'] ?? '', 1000, 'amenities');

        if ($existing) {
            $reservation = bookingQuery($db, "SELECT MAX(guests) AS largest_stay FROM bookings
                WHERE room_id=? AND booking_status IN ('confirmed','completed') AND check_out > ?", [$id, bookingToday()])->fetch_assoc();
            if ($reservation['largest_stay'] !== null && (
                ($status === 'maintenance' && $existing['status'] !== 'maintenance')
                || $number !== $existing['room_number'] || $type !== ($existing['type_id'] === null ? null : (int) $existing['type_id'])
                || $capacity < (int) $reservation['largest_stay']
            )) {
                throw new BookingFailure(409, 'ROOM_HAS_RESERVATIONS', 'Resolve upcoming or in-progress reservations before making this change.');
            }
        }

        $args = [$number, $type, (string) $rate, $capacity, $description, $amenities, $status];
        $result = $id === null
            ? $db->execute_query('INSERT INTO rooms (room_number,type_id,price_per_night,capacity,description,amenities,status) VALUES (?,?,?,?,?,?,?)', $args)
            : $db->execute_query('UPDATE rooms SET room_number=?,type_id=?,price_per_night=?,capacity=?,description=?,amenities=?,status=? WHERE id=?', [...$args, $id]);
        if ($result === false) {
            if ($db->errno === 1062) throw new BookingFailure(409, 'ROOM_NUMBER_EXISTS', 'That room number is already in use.');
            throw new RuntimeException('Room write failed.');
        }
        return adminRoom($db, $id ?? (int) $db->insert_id);
    });
}

function adminEditRoomType(mysqli $db, int $id, array $body): array
{
    adminFields($body, ['name', 'description']);
    return bookingTransaction($db, function () use ($db, $id, $body): array {
        $type = bookingQuery($db, 'SELECT id, name, description FROM room_types WHERE id=? FOR UPDATE', [$id])->fetch_assoc();
        if (!$type) throw new BookingFailure(404, 'ROOM_TYPE_NOT_FOUND', 'Room type not found.');
        $values = $body + $type;
        $name = adminText($values['name'], 100, 'room type name', true);
        $description = adminText($values['description'] ?? '', 2000, 'description');
        bookingQuery($db, 'UPDATE room_types SET name=?, description=? WHERE id=?', [$name, $description, $id]);
        return ['id' => $id, 'name' => $name, 'description' => $description];
    });
}

function adminDeleteRoom(mysqli $db, int $id): void
{
    $room = bookingTransaction($db, function () use ($db, $id): array {
        $room = adminRoom($db, $id, true);
        $dependent = bookingQuery($db, 'SELECT 1 FROM bookings WHERE room_id=? UNION ALL SELECT 1 FROM reviews WHERE room_id=? LIMIT 1',
            [$id, $id])->fetch_row();
        if ($dependent) throw new BookingFailure(409, 'ROOM_IN_USE', 'Rooms with booking or review history cannot be deleted.');
        bookingQuery($db, 'DELETE FROM rooms WHERE id=?', [$id]);
        return $room;
    });
    removeManagedRoomImage($room['image']);
}

function adminUploadRoomImage(mysqli $db, int $id): array
{
    $upload = $_FILES['image'] ?? [];
    if (!is_array($upload)) throw new BookingFailure(422, 'INVALID_IMAGE', 'Choose one room image.');
    $filename = null;
    try {
        $previous = bookingTransaction($db, function () use ($db, $id, $upload, &$filename): array {
            $room = adminRoom($db, $id, true);
            $filename = storeRoomImage($upload);
            bookingQuery($db, 'UPDATE rooms SET image=? WHERE id=?', [$filename, $id]);
            return $room;
        });
    } catch (Throwable $error) {
        removeManagedRoomImage($filename);
        throw $error;
    }

    removeManagedRoomImage($previous['image']);
    return ['image' => $filename];
}
