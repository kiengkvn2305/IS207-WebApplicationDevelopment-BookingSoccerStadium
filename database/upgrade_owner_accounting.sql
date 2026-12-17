-- Nâng cấp không xóa dữ liệu. Chuẩn MySQL 8.0+, an toàn chạy lại nhiều lần.
ALTER TABLE payments MODIFY method ENUM('vietqr','cash','bank_transfer') NOT NULL DEFAULT 'vietqr';

SET @sannha_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='payments' AND COLUMN_NAME='cash_received')=0,
  'ALTER TABLE payments ADD COLUMN cash_received INT UNSIGNED NULL', 'SET @sannha_noop = 0');
PREPARE sannha_stmt FROM @sannha_sql; EXECUTE sannha_stmt; DEALLOCATE PREPARE sannha_stmt;

SET @sannha_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='payments' AND COLUMN_NAME='cash_change')=0,
  'ALTER TABLE payments ADD COLUMN cash_change INT UNSIGNED NULL', 'SET @sannha_noop = 0');
PREPARE sannha_stmt FROM @sannha_sql; EXECUTE sannha_stmt; DEALLOCATE PREPARE sannha_stmt;

SET @sannha_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='payments' AND COLUMN_NAME='reference')=0,
  'ALTER TABLE payments ADD COLUMN reference VARCHAR(100) NULL', 'SET @sannha_noop = 0');
PREPARE sannha_stmt FROM @sannha_sql; EXECUTE sannha_stmt; DEALLOCATE PREPARE sannha_stmt;

SET @sannha_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='bookings' AND COLUMN_NAME='refunded_at')=0,
  'ALTER TABLE bookings ADD COLUMN refunded_at DATETIME NULL', 'SET @sannha_noop = 0');
PREPARE sannha_stmt FROM @sannha_sql; EXECUTE sannha_stmt; DEALLOCATE PREPARE sannha_stmt;

CREATE TABLE IF NOT EXISTS booking_refunds (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id INT UNSIGNED NOT NULL,
  amount INT UNSIGNED NOT NULL,
  confirmed_by INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  FOREIGN KEY (confirmed_by) REFERENCES users(id),
  INDEX idx_refund_booking_date (booking_id,created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS owner_kpi_targets (
  owner_id INT UNSIGNED NOT NULL,
  year SMALLINT UNSIGNED NOT NULL,
  month TINYINT UNSIGNED NOT NULL DEFAULT 0,
  revenue_target BIGINT UNSIGNED NOT NULL DEFAULT 0,
  bookings_target INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (owner_id,year,month),
  FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
