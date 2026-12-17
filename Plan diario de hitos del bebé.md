# Plan: diario de hitos del bebé

> Plataforma web para registrar hitos, controles médicos y fotos destacadas de un bebé, ver su progreso en el tiempo, generar un PDF del historial, recibir alertas por correo y, si se desea, compartir una página pública.
>
> **Última actualización:** 2026-12-17 · **Restricción de hosting:** cPanel con Node.js para el backend.

## Índice

1. [Alcance y principios](#1-alcance-y-principios)
2. [Arquitectura y stack](#2-arquitectura-y-stack)
3. [Modelo de datos](#3-modelo-de-datos)
4. [Funcionalidades](#4-funcionalidades)
5. [Seguridad y privacidad](#5-seguridad-y-privacidad)
6. [Estructura del proyecto](#6-estructura-del-proyecto)
7. [Fases y checklist](#7-fases-y-checklist)
8. [Riesgos del hosting y plan de salida](#8-riesgos-del-hosting-y-plan-de-salida)
9. [Decisiones pendientes](#9-decisiones-pendientes)

---

## 1. Alcance y principios

**Qué hace (MVP):**

- Línea de tiempo de **hitos** con fotos (primera sonrisa, se sentó, primer diente…).
- Registro de **controles**: peso, talla, perímetro cefálico, notas y próximo control.
- **Fotos destacadas** por hito y portada del bebé.
- **Curvas de crecimiento** con percentiles de la OMS.
- **PDF** del historial con rango de fechas elegible.
- **Alertas por correo** editables para controles y vacunas.
- **Página pública** con lo que el usuario decide mostrar.

**Principios de diseño:**

| Principio | Qué significa en la práctica |
|---|---|
| Multi-familia desde el día 1 | Un usuario puede tener varios bebés; un bebé puede tener varios adultos con roles. |
| Privado por defecto | Nada es público hasta que el dueño lo activa explícitamente. |
| Móvil primero | Se usa desde el celular: PWA instalable, subida de fotos fácil. |
| Liviano | Dependencias mínimas, sin procesos permanentes, apto para hosting compartido. |
| Migrable | Almacenamiento y correo detrás de interfaces simples para cambiar de proveedor sin reescribir. |

---

## 2. Arquitectura y stack

```mermaid
flowchart LR
    U[Navegador / PWA] -->|HTTPS| P[Passenger en cPanel]
    P --> A[Express API + páginas públicas EJS]
    A --> DB[(MySQL / MariaDB)]
    A --> F[(Disco privado: fotos)]
    C[Cron cada 15 min] --> J[Script de alertas Node]
    J --> DB
    J --> M[SMTP transaccional]
    A --> M
```

| Capa | Elección | Motivo |
|---|---|---|
| Backend | Node + **Express** (o Fastify) | Funciona con "Setup Node.js App" de cPanel (Passenger). |
| Base de datos | **MySQL/MariaDB** de cPanel | Incluida, con respaldos; mejor que SQLite en hosting compartido. |
| Frontend | **React + Vite + Tailwind**, como **PWA** | Moderno, rápido, instalable en el celular. |
| Página pública | HTML en servidor con **EJS** | Previsualización al compartir (Open Graph) y carga rápida. |
| Fotos | Disco **fuera de `public_html`** + miniaturas con `sharp` | Si `sharp` falla en el hosting, redimensionar en el navegador antes de subir. |
| PDF | **pdf-lib** o **pdfkit** | Livianos. No usar Puppeteer: consume demasiada RAM. |
| Correo | SMTP transaccional (Brevo, Resend o Mailgun) | Mejor entrega que el correo del hosting. |
| Alertas | **Cron de cPanel** → script Node | En hosting compartido no se pueden dejar procesos permanentes. |
| Validación | **zod** | Una sola fuente de verdad para entradas. |
| Seguridad HTTP | **helmet**, **express-rate-limit**, **argon2** | Cabeceras, límites de intentos, hash de contraseñas. |

---

## 3. Modelo de datos

```mermaid
erDiagram
    USERS ||--o{ MEMBERSHIPS : tiene
    BABIES ||--o{ MEMBERSHIPS : tiene
    BABIES ||--o{ MILESTONES : registra
    BABIES ||--o{ CHECKUPS : registra
    BABIES ||--o{ REMINDERS : programa
    BABIES ||--o| PUBLIC_PAGES : publica
    MILESTONES ||--o{ PHOTOS : contiene
    CHECKUPS ||--o{ REMINDERS : origina
```

| Tabla | Campos principales |
|---|---|
| `users` | id, email, password_hash, email_verified_at, created_at |
| `babies` | id, name, birth_date, cover_photo_id |
| `memberships` | user_id, baby_id, role (`owner` / `editor` / `viewer`) |
| `milestones` | id, baby_id, date, title, note, category |
| `photos` | id, baby_id, milestone_id?, file, thumb, featured, is_public |
| `checkups` | id, baby_id, date, weight_kg, height_cm, head_cm, notes, next_checkup_date |
| `reminders` | id, baby_id, checkup_id?, title, due_date, days_before, recipients, sent_at |
| `public_pages` | id, baby_id, slug, sections (JSON), active |
| `audit_log` | id, user_id, action, entity, ip, created_at |

---

## 4. Funcionalidades

### 4.1 Línea de tiempo
- Orden por fecha, mostrando también la **edad** ("5 meses y 3 días").
- Filtros por categoría y por año/mes.
- Subida múltiple de fotos con compresión en el cliente.

### 4.2 Controles y crecimiento
- Plantilla precargada de controles y vacunas según el calendario del Minsal, editable.
- Gráficos de peso, talla y perímetro cefálico con **percentiles OMS**.
- Cada control puede tener su propio recordatorio.

### 4.3 Alertas por correo
- Editables por el usuario: fecha, anticipación (p. ej. 7 y 1 días antes), destinatarios y repetición.
- Cron cada 15 minutos busca recordatorios vencidos y no enviados; marca `sent_at` para no duplicar.
- Enlace de **darse de baja** en cada correo.

### 4.4 PDF del historial
- Portada con foto destacada, resumen de crecimiento (gráficos), hitos y fotos.
- Rango de fechas y secciones seleccionables.
- Se genera bajo demanda y se descarga; no se guarda en disco.

### 4.5 Página pública
- URL larga e imposible de adivinar (`/b/<slug>`), con `noindex`.
- El dueño elige qué hitos y fotos se muestran, y puede pausarla o eliminarla.
- Fotos públicas sin metadatos EXIF (incluye GPS).

---

## 5. Seguridad y privacidad

Son datos de un menor: se parte por lo más estricto.

### Checklist técnico

- [ ] Contraseñas con **argon2id**; política mínima de longitud; verificación de correo.
- [ ] Recuperación de contraseña con token de un solo uso y expiración corta.
- [ ] Sesión con cookie `HttpOnly`, `Secure`, `SameSite=Lax` + protección **CSRF**.
- [ ] **Rate limiting** en login, registro, recuperación y subidas.
- [ ] Validación de toda entrada con **zod**; consultas **parametrizadas**.
- [ ] **helmet** + CSP estricta; HTTPS forzado (HSTS).
- [ ] **Autorización por membresía en cada consulta** (nadie ve datos de un bebé al que no pertenece).
- [ ] Subidas: validar tipo real (magic bytes), tamaño máximo, nombre aleatorio, reprocesar imagen.
- [ ] Fotos privadas servidas solo por el backend con permiso comprobado.
- [ ] Quitar EXIF en toda foto pública.
- [ ] Registro de auditoría de accesos y cambios sensibles.
- [ ] Respaldos automáticos de BD y fotos, con **restauración probada**.
- [ ] Secretos en variables de entorno, nunca en el repositorio.
- [ ] 2FA opcional (fase posterior).

### Privacidad y legal

- [ ] Política de privacidad y términos claros.
- [ ] Consentimiento explícito para compartir públicamente.
- [ ] Exportar y eliminar todos los datos de un bebé o de una cuenta.
- [ ] Revisar obligaciones de la nueva ley chilena de protección de datos personales (Ley 21.719, vigente desde fines de 2026; confirmar con fuente oficial), sobre todo si se abre a terceros.

---

## 6. Estructura del proyecto

```text
bebe-diario/
├── server/
│   ├── app.js                # Express + middlewares de seguridad
│   ├── config/               # env, db, mail
│   ├── routes/               # auth, babies, milestones, checkups, photos, public
│   ├── services/             # storage, mailer, pdf, growth (OMS)
│   ├── middleware/           # auth, membership, rateLimit, csrf
│   ├── views/                # EJS de la página pública
│   ├── jobs/sendReminders.js # lo ejecuta el cron
│   └── db/migrations/        # SQL versionado
├── client/                   # React + Vite + Tailwind (PWA)
│   └── src/
├── storage/                  # fuera de public_html
│   ├── photos/
│   └── thumbs/
└── docs/
```

---

## 7. Fases y checklist

Estimación: **8–10 semanas** en ratos libres.

### Fase 1 · Base (semanas 1–2)
- [ ] Repositorio, estructura y migraciones.
- [ ] Registro, login, verificación de correo, recuperación.
- [ ] Crear bebé, membresías y roles.
- [ ] Primer despliegue de prueba en cPanel.

### Fase 2 · Núcleo (semanas 3–4)
- [ ] CRUD de hitos.
- [ ] Subida de fotos con miniaturas y marca de destacada.
- [ ] Línea de tiempo con edad del bebé.

### Fase 3 · Controles (semana 5)
- [ ] Registro de medidas.
- [ ] Curvas de crecimiento OMS.
- [ ] Plantilla de controles y vacunas.

### Fase 4 · Alertas (semana 6)
- [ ] Recordatorios editables.
- [ ] Cron + script de envío + plantilla de correo.
- [ ] Baja de notificaciones.

### Fase 5 · PDF (semana 7)
- [ ] Generación con portada, gráficos, hitos y fotos.
- [ ] Selector de rango de fechas.

### Fase 6 · Página pública (semana 8)
- [ ] Selector de contenido público.
- [ ] Render EJS con Open Graph y `noindex`.
- [ ] Revocar o pausar enlace.

### Fase 7 · Endurecimiento y lanzamiento (semanas 9–10)
- [ ] Pruebas de seguridad (autorización, subidas, rate limits).
- [ ] Respaldos y prueba de restauración.
- [ ] Rendimiento, PWA y accesibilidad.
- [ ] Política de privacidad y términos.

---

## 8. Riesgos del hosting y plan de salida

| Riesgo en cPanel | Mitigación |
|---|---|
| Poca RAM / procesos que se reinician | Evitar tareas pesadas; PDF y miniaturas bajo demanda. |
| Sin procesos permanentes | Cron para alertas. |
| Límite de tamaño de subida | Comprimir fotos en el cliente antes de subir. |
| `sharp` no instala | Redimensionar en el navegador. |
| Correo del hosting cae en spam | SMTP transaccional con SPF/DKIM. |
| Disco limitado | Medir uso; migrar fotos a almacenamiento tipo S3/R2 cuando crezca. |

**Cuándo migrar:** al crecer en fotos o usuarios, pasar a un VPS pequeño con almacenamiento de objetos (S3/R2) y, si hace falta, Postgres. Aislar almacenamiento y correo detrás de interfaces simples desde el inicio hace que ese salto sea barato.

---

## 9. Decisiones pendientes

- [ ] ¿Solo para la familia o producto abierto a otras personas? (cambia esfuerzo legal, soporte y costos)
- [ ] Proveedor y versión de Node del cPanel (CloudLinux Node.js Selector).
- [ ] Proveedor de correo transaccional.
- [ ] Nombre y dominio del proyecto.
- [ ] Idioma inicial (español) y si habrá otros.
