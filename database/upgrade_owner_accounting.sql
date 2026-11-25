-- Nâng cấp không xóa dữ liệu. Chạy trên database hiện tại, không import lại schema.sql.
ALTER TABLE payments MODIFY method ENUM('vietqr','cash','bank_transfer') NOT NULL DEFAULT 'vietqr',
  ADD COLUMN IF NOT EXISTS cash_received INT UNSIGNED NULL,
  ADD COLUMN IF NOT EXISTS cash_change INT UNSIGNED NULL,
  ADD COLUMN IF NOT EXISTS reference VARCHAR(100) NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS refunded_at DATETIME NULL;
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
