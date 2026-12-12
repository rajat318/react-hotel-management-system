-- Apply once with a database administrator to the existing isolated development schema.
USE react_hotel_management_dev;

ALTER TABLE bookings
    ADD COLUMN request_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    ADD COLUMN request_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
    ADD COLUMN invoice_snapshot JSON NULL,
    ADD UNIQUE INDEX bookings_customer_request (user_id, request_key),
    ADD INDEX bookings_room_stay (room_id, booking_status, check_in, check_out);
