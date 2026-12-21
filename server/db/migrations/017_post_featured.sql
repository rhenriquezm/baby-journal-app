-- Entradas destacadas: el dueño marca cuáles salen primero en la portada de la página pública (0 = sin marcar, no cambia lo actual)
ALTER TABLE blog_posts ADD COLUMN is_featured TINYINT(1) NOT NULL DEFAULT 0
