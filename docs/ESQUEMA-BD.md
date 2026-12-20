# Esquema de la base de datos

![Diagrama de la base de datos](img/esquema-bd.png)

*Imagen: `docs/img/esquema-bd.png` (también en `.svg`, editable).*

MySQL 8. Migraciones `server/db/migrations/001…013`, aplicadas solas al arrancar la app (con candado para que no corran dos a la vez).

Todo cuelga de `babies`: al borrar un bebé se borran en cascada sus tablas hijas (los archivos de fotos los borra el servidor aparte).

## Relaciones

```
users ──< sessions
  │
  └──< memberships >── babies ──────────────────────────────────────────┐
         (owner/editor/viewer)  │                                         │
   ┌────────────────────────────┼───────────────────────────────┐         │
milestones ──< photos >── blog_posts    checkups ──< reminders ──< reminder_sends
                 │
                 └──── events ──< event_guests

babies ──< relatives            babies ──< sleep_sessions
babies ──1 public_pages         babies ──< unsubscribes
babies ──1 pregnancies          audit_log (sin FK: usuario, acción, IP)
babies ──< pregnancy_visits | _measures | _entries | _kicks | _contractions | _bag
```

`──<` uno a muchos · `──1` uno a uno.

## Cuentas y acceso

| Tabla | Campos principales |
|---|---|
| users | id, email (único), password_hash (nulo si entra solo con Google), google_sub (único), email_verified_at, created_at |
| sessions | id (token de 64), user_id → users, expires_at |
| memberships | user_id → users, baby_id → babies, role (`owner` / `editor` / `viewer`) |
| audit_log | id, user_id, action, entity, ip, created_at |

## Bebé y su historia

| Tabla | Campos principales |
|---|---|
| babies | id, name, birth_date, **born** (0 = aún no nace), sex, cover_photo_id, blog_cover_photo_id, datos de nacimiento (lugar, hora, peso g, talla, cabeza, semanas, notas) |
| milestones | id, baby_id, date, title, note, category, is_public |
| checkups | id, baby_id, date, time, weight_kg, height_cm, head_cm, notes, next_checkup_date |
| reminders | id, baby_id, checkup_id (opcional), title, due_date, due_time, notes, days_before ("7,1"), recipients, enabled, sent_at |
| reminder_sends | reminder_id → reminders, days_before, sent_at (evita enviar dos veces el mismo aviso) |
| unsubscribes | baby_id, email, created_at |
| relatives | id, baby_id, relation, name, sex, note, photo_file (árbol familiar) |
| sleep_sessions | id, baby_id, kind (`night` / `nap`), start_at, end_at (nulo = en curso), wakings, note, created_by |
| blog_posts | id, baby_id, title, body, post_date, status (`draft` / `published`), is_public, tags, cover_photo_id, created_by, created_at, updated_at |
| public_pages | baby_id (único), slug (único), sections (JSON), active |

## Fotos

`photos`: id, baby_id, file, thumb, featured, is_public. Cada foto pertenece a **una** de estas cosas, o a ninguna:

| Campo | Apunta a | Para qué |
|---|---|---|
| milestone_id | milestones (SET NULL) | foto de un hito |
| post_id | blog_posts (CASCADE) | foto de una entrada del blog |
| belly_date | fecha, sin FK | foto de la panza |
| event_id | events (CASCADE) | foto de un cumpleaños o baby shower |

## Embarazo

Todas llevan baby_id → babies.

| Tabla | Campos |
|---|---|
| pregnancies (1 por bebé) | due_date, lmp_date, pre_weight_kg |
| pregnancy_visits | date, time, kind, title, place, notes |
| pregnancy_measures | date, weight_kg, belly_cm, bp, notes |
| pregnancy_entries | date, mood, symptoms, note |
| pregnancy_kicks | started_at, minutes, count |
| pregnancy_contractions | start_at, seconds |
| pregnancy_bag | grp, item, done |

## Cumpleaños y baby shower

| Tabla | Campos |
|---|---|
| events | id, baby_id, **kind** (`cumpleanos` / `babyshower`), title, date, time, place, address, message, theme, rsvp_deadline, created_at |
| event_guests | id, event_id → events, name, email, **token** (único, el enlace de cada invitado), status (`pending` / `yes` / `maybe` / `no`), party_size, reply_note, invited_at, responded_at. Un correo no se repite dentro del mismo evento |

## Notas

- No hay tabla de configuración: claves y correo están en el `.env` del servidor.
- Las fechas se manejan como texto sin zona horaria (`dateStrings: true`); los horarios de sueño son «hora de pared».
- Un bebé que no ha nacido tiene `born = 0`, una fila en `pregnancies` y su `birth_date` guarda la fecha probable de parto hasta que nace.
