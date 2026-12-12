-- Apply once to an existing isolated development database after Phase 5.
USE react_hotel_management_dev;

ALTER TABLE users ADD COLUMN password_version INT UNSIGNED NOT NULL DEFAULT 0 AFTER password;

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
