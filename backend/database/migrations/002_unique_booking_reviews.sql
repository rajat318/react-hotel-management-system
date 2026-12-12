-- Apply once to an existing isolated development database.
-- Existing duplicate booking IDs must be resolved before applying this constraint.
USE react_hotel_management_dev;

ALTER TABLE reviews ADD UNIQUE KEY reviews_one_per_booking (booking_id);
