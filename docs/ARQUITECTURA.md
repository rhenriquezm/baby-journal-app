# Arquitectura de «Diario de mi bebé»

![Diagrama de arquitectura](img/arquitectura.png)

*Imagen: `docs/img/arquitectura.png` (también en `.svg`, editable).*

Aplicación web para llevar el diario de mi bebé (o de un embarazo) en familia: hitos con fotos, controles, sueño, blog, árbol familiar, página pública, embarazo y fiestas con invitaciones por correo.

## Vista general

```
                    Navegador (móvil / escritorio)
                      React 19 + Vite + Tailwind 4
                                  │  HTTPS (cookie de sesión «sid»)
                                  ▼
 ┌──────────────────────────  Hosting cPanel  ─────────────────────────────┐
 │  Apache + .htaccess  (HTTPS, cabeceras)                                  │
 │        │                                                                 │
 │        ▼  Passenger                                                      │
 │  Node 24 · Express 5   ──►  sirve el cliente compilado (client/dist)    │
 │        │                    y la API en /api/*                           │
 │        ├──► MySQL 8        (mysql2, migraciones automáticas al arrancar) │
 │        ├──► Disco: storage/ (fotos y miniaturas, FUERA de la carpeta web)│
 │        └──► SMTP           (nodemailer: avisos de controles, invitaciones)│
 │                                                                          │
 │  Cron cada 15 min:  node server/jobs/sendReminders.js                    │
 └──────────────────────────────────────────────────────────────────────────┘
                                  ▲
             GitHub Actions: pruebas ─► compilar ─► FTP ─► reinicio
```

La configuración (base de datos, SMTP, claves) vive solo en el `.env` del servidor. El despliegue nunca lo lee, lo sube ni lo reemplaza.

## Tecnologías

| Capa | Qué se usa |
|---|---|
| Cliente | React 19, Vite 8, Tailwind 4 (colores en `client/src/index.css`), react-router-dom 7 |
| Servidor | Node 24, Express 5, zod (validación), helmet (cabeceras y CSP), express-rate-limit, multer (subidas) |
| Base de datos | MySQL 8 con mysql2 (`dateStrings: true`: las fechas viajan como texto) |
| Contraseñas | argon2 (`@node-rs/argon2`) |
| Imágenes | sharp: valida, rota según EXIF, quita metadatos (GPS incluido), genera miniatura |
| Correo | nodemailer |
| Login | Correo y contraseña, o Google (verificación del token en el servidor) |

## Estructura del repositorio

```
client/src/
  App.jsx            rutas y guardas (bebé que aún no nace → Embarazo)
  pages/             una por sección: Home, Sueno, Controles, Historia, Blog,
                     Embarazo, Cumpleanos, Familia, Publico, Alerta, PublicView,
                     PublicBlog, PublicRsvp, Auth, NewBaby…
  components/        Layout (menús), ui (botones, modales, íconos), gráficos de sueño,
                     árbol familiar, resumen del inicio, pregnancy/…
  lib/               api.js (fetch + subida de fotos), store.jsx (estado global),
                     dates, sleep, pregnancy, growth, events (lógica pura)
server/
  app.js             middlewares, montaje de rutas, estáticos, manejo de errores
  routes/            auth, babies, photos, sleep, blog, pregnancy, events, rsvp,
                     public, relativePhotos
  services/          mailer, storage (fotos), googleAuth, publicPayload, blogText
  middleware/auth.js sesión (loadUser), requireAuth, requireMembership(roles)
  jobs/              sendReminders.js (cron)
  db/migrations/     001…013 (SQL, se aplican solas al arrancar)
  test/              pruebas unitarias (node --test)
scripts/             ci-smoke.sh (prueba de humo de la API), build-release.sh
docs/                guías: despliegue cPanel, CI/CD, login con Google, esta
.github/workflows/   ci-cd.yml
```

## Cómo se organiza la API

Todo está bajo `/api`. La mayoría de los recursos cuelgan del bebé: `/api/babies/:babyId/…`.

| Ruta | Contenido |
|---|---|
| `/auth` | registro, login, Google, sesión, cambio de contraseña |
| `/babies` | bebés, miembros y roles, hitos, controles, avisos programados, árbol familiar, página pública, eliminar bebé |
| `/babies/:id/photos` | subir, listar, servir (miniatura y original), destacar, eliminar |
| `/babies/:id/sleep` | sesiones de sueño |
| `/babies/:id/blog` | entradas del blog |
| `/babies/:id/pregnancy` | embarazo y sus herramientas (controles, peso, diario, pataditas, contracciones, bolso) |
| `/babies/:id/events` | cumpleaños y baby shower, invitados, envío de invitaciones |
| `/public/:slug` | página pública de solo lectura (sin login) |
| `/rsvp/:token` | confirmación de asistencia de un invitado (sin login) |
| `/health` | estado del servicio |

## Seguridad

- **Sesión:** cookie `sid` (el token se guarda en la tabla `sessions`). Todo lo que cambia datos exige JSON o multipart, como defensa contra CSRF.
- **Roles por bebé:** `owner`, `editor` y `viewer`. Cada ruta declara qué roles permite. Quien no pertenece a un bebé recibe 404.
- **Fotos fuera de la carpeta web:** solo se sirven por la API, comprobando que el usuario pertenezca al bebé. Los nombres son aleatorios y se protegen contra salidas de la carpeta.
- **Límites de intentos (en memoria):** login y registro 30 por 15 min por IP, cambio de contraseña 10 por 15 min, página pública 60 por minuto, confirmaciones 60 por 10 min, envío de invitaciones 15 por 10 min, subida de fotos 120 por 10 min.
- **Enlaces sin login** (página pública e invitaciones): el enlace es la llave. El de cada invitado es un token aleatorio de 32 caracteres, y la página pública puede pausarse.
- **Cabeceras:** helmet con CSP; solo se abre a Google cuando el login con Google está activado. HTTPS forzado en producción.
- **Auditoría:** `audit_log` registra acciones sensibles con usuario e IP.

## Flujos importantes

**Foto:** el navegador la reduce → `POST /photos` (multer) → sharp la valida y re-codifica (original 1800 px + miniatura 640 px) → se guarda en `storage/` → una fila en `photos`, ligada a un hito, entrada del blog, foto de panza o evento.

**Avisos de controles:** el cron cada 15 min ejecuta `sendReminders.js`. Para cada aviso activo calcula qué «días antes» toca, evita repetir con `reminder_sends`, y envía el correo (con las notas para la consulta). Cada correo trae su enlace de baja (`unsubscribes`).

**Invitación a una fiesta:** se crea el evento → se agregan invitados (cada uno recibe un token) → «Enviar» manda un correo por invitado con su enlace `/rsvp/:token` → el invitado responde Sí, Quizás o No, sin cuenta → el organizador ve las respuestas en tiempo real. El «responder a» del correo es el del organizador.

**Bebé que aún no nace:** `babies.born = 0` y una fila en `pregnancies`. El inicio y el menú muestran Embarazo. Al pulsar «¡Ya nació!» pasa a `born = 1` con la fecha real y se habilitan las demás secciones.

## Despliegue (CI/CD)

En cada `push` a `main`, GitHub Actions:

1. Instala dependencias, revisa la sintaxis y corre las pruebas unitarias.
2. Compila el cliente.
3. Levanta la API contra un MySQL 8 real y corre `ci-smoke.sh` (más de 350 comprobaciones).
4. Si todo pasa, sube por FTP el cliente compilado y el servidor (sin `.env`, sin `node_modules`, sin fotos).
5. Toca `tmp/restart.txt`, con lo que Passenger reinicia la app. Al arrancar, aplica las migraciones pendientes.

Después se verifica con `GET /api/health`. Detalles y secretos necesarios: `docs/CICD.md` y `docs/DESPLIEGUE-CPANEL.md`.

## Decisiones y límites conocidos

- Los límites de intentos viven en memoria: se reinician al reiniciar la app.
- Las fechas y horas son «hora de pared» sin zona horaria, a propósito, para que lo registrado se vea igual en cualquier dispositivo.
- El almacenamiento de fotos tiene una interfaz simple (`services/storage.js`) para poder migrar a S3 o R2 más adelante.
- El correo depende del SMTP del hosting; la entrega real no se prueba en CI.
- Los cronómetros en marcha (pataditas, contracciones) se guardan solo en el navegador hasta que se registran.
