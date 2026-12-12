-- ============================================
-- HOTEL MANAGEMENT SYSTEM - DATABASE SCHEMA
-- ============================================

USE react_hotel_management_dev;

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
);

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
);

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
);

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
);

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
);

-- FACILITIES TABLE
CREATE TABLE IF NOT EXISTS facilities (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    icon VARCHAR(50),
    image VARCHAR(255),
    description TEXT
);

-- SETTINGS TABLE (for maintenance mode etc)
CREATE TABLE IF NOT EXISTS settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    setting_key VARCHAR(100) UNIQUE NOT NULL,
    setting_value TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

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
);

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
);

-- ============================================
-- SAMPLE DATA
-- ============================================

-- Room types
INSERT IGNORE INTO room_types (name, description) VALUES
('Standard', 'Comfortable standard room'),
('Deluxe', 'Spacious deluxe room with city view'),
('Suite', 'Luxury suite with premium amenities'),
('Family', 'Large room for families');

-- Sample rooms
INSERT IGNORE INTO rooms (room_number, type_id, price_per_night, capacity, description, amenities) VALUES
('101', 1, 2500.00, 2, 'Cozy standard room on ground floor', 'WiFi,TV,AC,Bathroom'),
('102', 1, 2500.00, 2, 'Standard room with garden view', 'WiFi,TV,AC,Bathroom'),
('201', 2, 4500.00, 2, 'Deluxe room with city skyline view', 'WiFi,TV,AC,Mini Bar,Balcony'),
('202', 2, 4500.00, 3, 'Spacious deluxe room', 'WiFi,TV,AC,Mini Bar,Sofa'),
('301', 3, 8000.00, 2, 'Premium suite with living area', 'WiFi,TV,AC,Mini Bar,Jacuzzi,Balcony,Room Service'),
('401', 4, 6000.00, 5, 'Large family room with extra beds', 'WiFi,TV,AC,Extra Beds,Kitchenette');

-- Facilities
INSERT IGNORE INTO facilities (name, icon, description) VALUES
('Swimming Pool', '🏊', 'Olympic-size outdoor swimming pool'),
('Spa & Wellness', '💆', 'Full-service spa with massages'),
('Restaurant', '🍽️', 'Multi-cuisine restaurant open 24/7'),
('Gym & Fitness', '💪', 'State-of-the-art fitness center'),
('Free WiFi', '📶', 'High-speed internet throughout'),
('Conference Hall', '🏛️', 'Modern conference facilities'),
('Parking', '🚗', 'Free secure parking for guests'),
('Room Service', '🛎️', '24/7 in-room dining service');

-- Default settings
INSERT IGNORE INTO settings (setting_key, setting_value) VALUES
('maintenance_mode', '0'),
('hotel_name', 'Grand Azure Hotel'),
('hotel_email', 'hotel@example.com'),
('hotel_phone', ''),
('hotel_address', '');
