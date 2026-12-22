-- Nombre para mostrar de la cuenta (opcional). Si es NULL, la interfaz usa la parte local del correo.
ALTER TABLE users ADD COLUMN display_name VARCHAR(60) NULL
