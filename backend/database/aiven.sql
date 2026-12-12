-- ============================================
-- HOTEL MANAGEMENT SYSTEM - DATABASE SCHEMA
-- ============================================

SET NAMES utf8mb4;

-- USERS TABLE
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    password_version INT UNSIGNED NOT NULL DEFAULT 0,
    phone VARCHAR(20),
    address TEXT,
    role ENUM('user','admin') DEFAULT 'user',
    status ENUM('active','blocked') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- CUSTOMER PASSWORD RECOVERY
CREATE TABLE IF NOT EXISTS password_resets (
    user_id INT PRIMARY KEY,
    token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    consumed_at DATETIME NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS password_recovery_limits (
    scope_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    attempts SMALLINT UNSIGNED NOT NULL,
    window_end DATETIME NOT NULL,
    KEY password_recovery_limit_expiry (window_end)
) ENGINE=InnoDB;

-- ROOM TYPES TABLE
CREATE TABLE IF NOT EXISTS room_types (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ROOMS TABLE
CREATE TABLE IF NOT EXISTS rooms (
    id INT AUTO_INCREMENT PRIMARY KEY,
    room_number VARCHAR(20) UNIQUE NOT NULL,
    type_id INT,
    price_per_night DECIMAL(10,2) NOT NULL,
    capacity INT DEFAULT 2,
    description TEXT,
    image VARCHAR(255),
    amenities TEXT,
    status ENUM('available','maintenance') DEFAULT 'available',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (type_id) REFERENCES room_types(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- BOOKINGS TABLE
CREATE TABLE IF NOT EXISTS bookings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    room_id INT NOT NULL,
    check_in DATE NOT NULL,
    check_out DATE NOT NULL,
    guests INT DEFAULT 1,
    total_price DECIMAL(10,2) NOT NULL,
    payment_method VARCHAR(50),
    payment_status ENUM('pending','paid') DEFAULT 'pending',
    booking_status ENUM('confirmed','cancelled','completed') DEFAULT 'confirmed',
    special_requests TEXT,
    request_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    request_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
    invoice_snapshot JSON NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY bookings_customer_request (user_id, request_key),
    KEY bookings_room_stay (room_id, booking_status, check_in, check_out),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (room_id) REFERENCES rooms(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- REVIEWS TABLE
CREATE TABLE IF NOT EXISTS reviews (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    room_id INT NOT NULL,
    booking_id INT NOT NULL,
    rating INT CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    status ENUM('pending','approved','rejected') DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY reviews_one_per_booking (booking_id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (room_id) REFERENCES rooms(id),
    FOREIGN KEY (booking_id) REFERENCES bookings(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- FACILITIES TABLE
CREATE TABLE IF NOT EXISTS facilities (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    icon VARCHAR(50),
    image VARCHAR(255),
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- SETTINGS TABLE (for maintenance mode etc)
CREATE TABLE IF NOT EXISTS settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    setting_key VARCHAR(100) UNIQUE NOT NULL,
    setting_value TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- STAFF TABLE
CREATE TABLE IF NOT EXISTS staff (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE,
    phone VARCHAR(20),
    role VARCHAR(100) NOT NULL,
    department VARCHAR(100),
    monthly_salary DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    join_date DATE,
    status ENUM('active','inactive') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- SALARY PAYMENTS TABLE
CREATE TABLE IF NOT EXISTS salary_payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    staff_id INT NOT NULL,
    salary_month VARCHAR(7) NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    payment_date DATE NOT NULL,
    payment_status ENUM('paid','pending') DEFAULT 'paid',
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_staff_month (staff_id, salary_month),
    FOREIGN KEY (staff_id) REFERENCES staff(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================
-- SAMPLE DATA
-- ============================================

-- Room types
INSERT INTO room_types (name, description) VALUES
('Standard', 'Comfortable standard room'),
('Deluxe', 'Spacious deluxe room with city view'),
('Suite', 'Luxury suite with premium amenities'),
('Family', 'Large room for families');

-- Sample rooms
INSERT INTO rooms (room_number, type_id, price_per_night, capacity, description, amenities) VALUES
('101', 1, 2500.00, 2, 'Cozy standard room on ground floor', 'WiFi,TV,AC,Bathroom'),
('102', 1, 2500.00, 2, 'Standard room with garden view', 'WiFi,TV,AC,Bathroom'),
('201', 2, 4500.00, 2, 'Deluxe room with city skyline view', 'WiFi,TV,AC,Mini Bar,Balcony'),
('202', 2, 4500.00, 3, 'Spacious deluxe room', 'WiFi,TV,AC,Mini Bar,Sofa'),
('301', 3, 8000.00, 2, 'Premium suite with living area', 'WiFi,TV,AC,Mini Bar,Jacuzzi,Balcony,Room Service'),
('401', 4, 6000.00, 5, 'Large family room with extra beds', 'WiFi,TV,AC,Extra Beds,Kitchenette');

-- Facilities
INSERT INTO facilities (name, icon, description) VALUES
('Swimming Pool', '🏊', 'Olympic-size outdoor swimming pool'),
('Spa & Wellness', '💆', 'Full-service spa with massages'),
('Restaurant', '🍽️', 'Multi-cuisine restaurant open 24/7'),
('Gym & Fitness', '💪', 'State-of-the-art fitness center'),
('Free WiFi', '📶', 'High-speed internet throughout'),
('Conference Hall', '🏛️', 'Modern conference facilities'),
('Parking', '🚗', 'Free secure parking for guests'),
('Room Service', '🛎️', '24/7 in-room dining service');

-- Default settings
INSERT INTO settings (setting_key, setting_value) VALUES
('maintenance_mode', '0'),
('hotel_name', 'Grand Azure Hotel'),
('hotel_email', 'hotel@example.com'),
('hotel_phone', ''),
('hotel_address', '');

CREATE TABLE room_images (room_id INT PRIMARY KEY, filename VARCHAR(64) UNIQUE NOT NULL, content MEDIUMBLOB NOT NULL, FOREIGN KEY(room_id) REFERENCES rooms(id) ON DELETE CASCADE) ENGINE=InnoDB;
UPDATE rooms SET image='room_1775927827_5210.jpg' WHERE room_number='101';
UPDATE rooms SET image='room_1775927827_5210.jpg' WHERE room_number='102';
UPDATE rooms SET image='room_1775937790_7389.jpeg' WHERE room_number='201';
UPDATE rooms SET image='room_1775937790_7389.jpeg' WHERE room_number='202';
UPDATE rooms SET image='room_1775937800_1086.jpeg' WHERE room_number='301';
UPDATE rooms SET image='room_1775937817_8067.jpeg' WHERE room_number='401';
UPDATE facilities SET image='swimming-pool.jpg' WHERE id=1;
UPDATE facilities SET image='spa-wellness.jpg' WHERE id=2;
UPDATE facilities SET image='restaurant.jpg' WHERE id=3;
UPDATE facilities SET image='gym-fitness.jpg' WHERE id=4;
UPDATE facilities SET image='free-wifi.jpg' WHERE id=5;
UPDATE facilities SET image='conference-hall.jpg' WHERE id=6;
UPDATE facilities SET image='parking.jpg' WHERE id=7;
UPDATE facilities SET image='room-service.jpg' WHERE id=8;
