-- Rol de administrador del sitio (distinto del dueño de un bebé) y última actividad de cada cuenta para las métricas.
-- is_admin solo se cambia directamente en la base de datos: ninguna ruta de la API lo escribe.
ALTER TABLE users ADD COLUMN is_admin TINYINT(1) NOT NULL DEFAULT 0, ADD COLUMN last_seen_at DATETIME NULL, ADD INDEX idx_users_created (created_at), ADD INDEX idx_users_seen (last_seen_at)
