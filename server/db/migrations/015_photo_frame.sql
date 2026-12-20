-- Encuadre de las fotos de portada: punto de enfoque (0-100 %) y zoom (100-300 %). La foto original no se modifica.
ALTER TABLE photos ADD COLUMN focus_x TINYINT UNSIGNED NOT NULL DEFAULT 50, ADD COLUMN focus_y TINYINT UNSIGNED NOT NULL DEFAULT 50, ADD COLUMN zoom SMALLINT UNSIGNED NOT NULL DEFAULT 100;
-- Portada propia del blog (una foto sin hito ni entrada, igual que la portada de la página pública)
ALTER TABLE babies ADD COLUMN blog_cover_photo_id INT UNSIGNED NULL
