-- Bổ sung không xóa dữ liệu. Chuẩn MySQL 8.0+, an toàn chạy lại nhiều lần.
SET @sannha_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='pitches' AND COLUMN_NAME='edit_version')=0,
  'ALTER TABLE pitches ADD COLUMN edit_version INT UNSIGNED NOT NULL DEFAULT 1', 'SET @sannha_noop = 0');
PREPARE sannha_stmt FROM @sannha_sql; EXECUTE sannha_stmt; DEALLOCATE PREPARE sannha_stmt;

SET @sannha_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='pitches' AND COLUMN_NAME='admin_locked')=0,
  'ALTER TABLE pitches ADD COLUMN admin_locked TINYINT(1) NOT NULL DEFAULT 0', 'SET @sannha_noop = 0');
PREPARE sannha_stmt FROM @sannha_sql; EXECUTE sannha_stmt; DEALLOCATE PREPARE sannha_stmt;

SET @sannha_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='pitches' AND COLUMN_NAME='admin_lock_reason')=0,
  'ALTER TABLE pitches ADD COLUMN admin_lock_reason VARCHAR(500) NULL', 'SET @sannha_noop = 0');
PREPARE sannha_stmt FROM @sannha_sql; EXECUTE sannha_stmt; DEALLOCATE PREPARE sannha_stmt;

SET @sannha_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='bookings' AND COLUMN_NAME='checkin_token')=0,
  'ALTER TABLE bookings ADD COLUMN checkin_token CHAR(64) NULL', 'SET @sannha_noop = 0');
PREPARE sannha_stmt FROM @sannha_sql; EXECUTE sannha_stmt; DEALLOCATE PREPARE sannha_stmt;

SET @sannha_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='bookings' AND COLUMN_NAME='checked_in_at')=0,
  'ALTER TABLE bookings ADD COLUMN checked_in_at DATETIME NULL', 'SET @sannha_noop = 0');
PREPARE sannha_stmt FROM @sannha_sql; EXECUTE sannha_stmt; DEALLOCATE PREPARE sannha_stmt;

SET @sannha_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='bookings' AND COLUMN_NAME='checked_in_by')=0,
  'ALTER TABLE bookings ADD COLUMN checked_in_by INT UNSIGNED NULL', 'SET @sannha_noop = 0');
PREPARE sannha_stmt FROM @sannha_sql; EXECUTE sannha_stmt; DEALLOCATE PREPARE sannha_stmt;

SET @sannha_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='vouchers' AND COLUMN_NAME='owner_id')=0,
  'ALTER TABLE vouchers ADD COLUMN owner_id INT UNSIGNED NULL', 'SET @sannha_noop = 0');
PREPARE sannha_stmt FROM @sannha_sql; EXECUTE sannha_stmt; DEALLOCATE PREPARE sannha_stmt;
