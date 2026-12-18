# Diario de hitos del bebé

Registro de hitos, controles médicos y fotos de un bebé, con su historia (datos del nacimiento, familia y árbol genealógico), rutina de sueño en formato dashboard, blog con fotos y borradores, curvas de crecimiento (OMS), alertas por correo,
PDF del historial y una página pública opcional (con secciones a elección: nacimiento, familia, álbum, sueño y mensaje). El plan completo está en
[Plan diario de hitos del bebé.md](<Plan diario de hitos del bebé.md>).

## Stack
Node 24 + Express · MySQL/MariaDB · React + Vite + Tailwind · sharp (fotos) · nodemailer (correo).

## Levantar en local
1. MySQL corriendo y una base con su usuario:
   ```sql
   CREATE DATABASE bebe_diario CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'bebe'@'127.0.0.1' IDENTIFIED BY '...'; GRANT ALL ON bebe_diario.* TO 'bebe'@'127.0.0.1';
   ```
2. `cp server/.env.example server/.env` y completa los valores.
3. `cd server && npm i` y `cd ../client && npm i`.
4. (Opcional) buzón de correo local: `docker run -d --name bebe-mailpit -p 1025:1025 -p 8025:8025 axllent/mailpit` → http://localhost:8025
5. `./dev.sh` aplica las migraciones y arranca la API (3000), el cliente (5173) y el cron de alertas.

> `dev.sh` fija una ruta de Node por defecto; ajústala a tu instalación (`.nvmrc` indica Node 24).

## CI/CD
Pruebas y despliegue automático con GitHub Actions: [docs/CICD.md](docs/CICD.md).

## Publicar en cPanel
Guía paso a paso: [docs/DESPLIEGUE-CPANEL.md](docs/DESPLIEGUE-CPANEL.md). El paquete se genera con `./scripts/build-release.sh`.

## Alertas por correo en producción
Cron cada 15 minutos: `*/15 * * * * node /ruta/server/jobs/sendReminders.js`

## Estructura
`server/` API, migraciones (`db/migrations`), servicios y el job de alertas · `client/` PWA React ·
`storage/` fotos (fuera de lo público, ignorado por git) · `mockups/` diseños de referencia.
