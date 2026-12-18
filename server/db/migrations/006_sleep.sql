CREATE TABLE sleep_sessions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  baby_id INT UNSIGNED NOT NULL,
  kind ENUM('night','nap') NOT NULL,
  start_at DATETIME NOT NULL,
  end_at DATETIME NULL,
  wakings TINYINT UNSIGNED NULL,
  note VARCHAR(500) NULL,
  created_by INT UNSIGNED NULL,
  FOREIGN KEY (baby_id) REFERENCES babies(id) ON DELETE CASCADE,
  INDEX idx_sleep_baby_start (baby_id, start_at)
)
