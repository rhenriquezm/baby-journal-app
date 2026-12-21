-- «Me gusta» anónimos en las entradas públicas del blog. Se guarda solo el hash SHA-256 de un token aleatorio del visitante (nunca IP ni datos personales); un visitante = un like por entrada.
CREATE TABLE blog_post_likes (
  post_id INT UNSIGNED NOT NULL,
  visitor CHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (post_id, visitor),
  CONSTRAINT fk_likes_post FOREIGN KEY (post_id) REFERENCES blog_posts(id) ON DELETE CASCADE
)
