-- Hitos favoritos: el dueño marca cuáles destacan en la portada de la página pública (0 = sin marcar, no cambia lo actual)
ALTER TABLE milestones ADD COLUMN is_favorite TINYINT(1) NOT NULL DEFAULT 0
