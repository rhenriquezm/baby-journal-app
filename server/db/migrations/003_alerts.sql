CREATE TABLE reminder_sends (
  reminder_id INT UNSIGNED NOT NULL,
  days_before INT NOT NULL,
  sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (reminder_id, days_before),
  FOREIGN KEY (reminder_id) REFERENCES reminders(id) ON DELETE CASCADE
);
CREATE TABLE unsubscribes (
  baby_id INT UNSIGNED NOT NULL,
  email VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (baby_id, email),
  FOREIGN KEY (baby_id) REFERENCES babies(id) ON DELETE CASCADE
)
