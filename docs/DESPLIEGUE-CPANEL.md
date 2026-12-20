# Despliegue en cPanel — paso a paso

Guía para publicar el diario en un hosting con **cPanel + Node.js** (CloudLinux "Setup Node.js App" / Passenger).
Tiempo estimado: **1,5 a 3 horas** la primera vez (sin contar que el DNS del correo puede tardar en propagarse).

> **Convenciones.** Reemplaza `USUARIO` por tu usuario de cPanel y `diario.tudominio.cl` por tu dominio o subdominio.
> Todo lo que va en `código` se copia tal cual.
>
> **Ojo con la ruta de tu carpeta personal.** En esta guía aparece como `/home/USUARIO/`, pero en muchos hostings es
> `/home2/…`, `/home4/…`, etc. Míralo en cPanel → *File Manager* (o en el aviso de "Remove the domain", que muestra la ruta
> completa, p. ej. `/home4/SU_USUARIO/public_html/…`) y úsala en **todas** las rutas, incluidos el cron y los respaldos.

## Índice

0. [Antes de empezar: verificaciones](#0-antes-de-empezar-verificaciones)
1. [Generar el paquete (en tu computador)](#1-generar-el-paquete-en-tu-computador)
2. [Dominio y HTTPS](#2-dominio-y-https)
3. [Base de datos](#3-base-de-datos)
4. [Subir los archivos](#4-subir-los-archivos)
5. [Configuración (`.env`)](#5-configuración-env)
6. [Crear la aplicación Node.js](#6-crear-la-aplicación-nodejs)
7. [Instalar dependencias y crear las tablas](#7-instalar-dependencias-y-crear-las-tablas)
8. [Primer arranque y prueba](#8-primer-arranque-y-prueba)
9. [Crear las cuentas de la familia y cerrar el registro](#9-crear-las-cuentas-de-la-familia-y-cerrar-el-registro)
10. [Correo (SMTP) para las alertas](#10-correo-smtp-para-las-alertas)
11. [Tarea programada (cron) de alertas](#11-tarea-programada-cron-de-alertas)
12. [Respaldos y prueba de restauración](#12-respaldos-y-prueba-de-restauración)
13. [Cómo actualizar en el futuro](#13-cómo-actualizar-en-el-futuro)
14. [Problemas frecuentes](#14-problemas-frecuentes)
15. [Lo que falta antes de abrirlo a más gente](#15-lo-que-falta-antes-de-abrirlo-a-más-gente)
16. [Plan B si el hosting no da la talla](#16-plan-b-si-el-hosting-no-da-la-talla)

---

## 0. Antes de empezar: verificaciones

Hazlas **antes** de subir nada; cada una puede cambiar el plan. Si algo falla, ve a la sección 16.

| # | Verificación | Dónde | Qué necesitas |
|---|---|---|---|
| 0.1 | **Node.js ≥ 20.9** disponible | cPanel → *Setup Node.js App* → *Create Application* → lista "Node.js version" | Elegir 20, 22 o 24. Si solo hay 18 o menos, el proyecto no corre (lo exige `sharp`). |
| 0.2 | **Acceso por terminal** | cPanel → *Terminal* (o SSH) | Necesario para instalar dependencias y crear tablas. Sin terminal es posible pero incómodo (ver 7.4). |
| 0.3 | **Sistema operativo reciente (glibc ≥ 2.28 recomendada)** | En el terminal: `ldd --version \| head -1` y `cat /etc/os-release` | `sharp` (fotos) y `argon2` (contraseñas) usan binarios nativos. En servidores muy viejos (CentOS/CloudLinux 7, glibc 2.17) suelen **no instalar**; AlmaLinux/CloudLinux 8 o superior es lo esperado. Se confirma de verdad en el paso 7.3. |
| 0.4 | **Base de datos MySQL/MariaDB** | cPanel → *MySQL® Databases* | MySQL 8 (probado) o MariaDB 10.4+. |
| 0.5 | **Memoria / procesos** | Pregunta a soporte o mira *Resource Usage* | Mínimo ~512 MB de RAM por proceso. Procesar fotos con `sharp` usa memoria. |
| 0.6 | **Cron jobs** | cPanel → *Cron Jobs* | Debe existir (lo usan las alertas). |
| 0.7 | **Proveedor de correo transaccional** | Brevo, Resend o Mailgun | Cuenta gratuita sirve. El correo del hosting cae en spam. |

Anota: versión de Node elegida (`NODE_VER`, p. ej. `22`), tu `USUARIO` y el dominio.

---

## 1. Generar el paquete (en tu computador)

El cliente (React) se compila **localmente**; el hosting no necesita Vite ni compilar nada.

```bash
cd baby-journal-app
./scripts/build-release.sh
```

Resultado: `release/bebe-diario.zip` (~150 KB) con `server/` (sin `node_modules` ni `.env`) y `client/dist/`.

> El script usa la ruta de Node 24 de nvm; si la tuya es otra, edita la línea `export PATH=...` del script.
> Compilar el cliente requiere Node 20.19+ o 22.12+ en tu computador.

---

## 2. Dominio y HTTPS

Recomendado: un **subdominio** dedicado (`diario.tudominio.cl`), así no se mezcla con otro sitio.

1. cPanel → **Domains** → *Create A New Domain* → escribe `diario.tudominio.cl`.
   Desmarca "Share document root" y deja la carpeta por defecto. Según tu cPanel será `/home/USUARIO/diario.tudominio.cl`
   o, en versiones donde no se puede elegir, `/home/USUARIO/public_html/diario.tudominio.cl`. **Ambas sirven**: esa carpeta
   solo contendrá el `.htaccess` que crea Passenger al montar la app; el código, el `.env` y las fotos van en otra parte
   (sección 4). No cambies nada en la pantalla "Manage the domain" ni pulses *Remove Domain*.
2. cPanel → **SSL/TLS Status** → selecciona el subdominio → **Run AutoSSL**. Espera a que muestre el candado verde.
3. Prueba que `https://diario.tudominio.cl` responda (verás una página vacía o de cPanel: es normal por ahora).

✅ La aplicación redirige HTTP→HTTPS y envía HSTS por sí misma en producción.

---

## 3. Base de datos

1. cPanel → **MySQL® Databases**.
2. *Create New Database*: nombre `bebe_diario` → cPanel la crea como `USUARIO_bebe_diario`.
3. *MySQL Users → Add New User*: usuario `bebe` → `USUARIO_bebe`, con **contraseña generada** (guárdala en tu gestor de contraseñas).
4. *Add User To Database*: usuario `USUARIO_bebe` + base `USUARIO_bebe_diario` → marca **ALL PRIVILEGES**.

Anota:

```
DB_NAME=USUARIO_bebe_diario
DB_USER=USUARIO_bebe
DB_PASSWORD=<la que generaste>
```

---

## 4. Subir los archivos

> ⚠️ Todo va **fuera de `public_html`**. Nunca pongas el código, el `.env` ni las fotos en una carpeta pública.

1. cPanel → **File Manager** → entra a `/home/USUARIO/` (la raíz de tu cuenta, no `public_html`).
2. *Upload* → sube `bebe-diario.zip`.
3. Clic derecho sobre el zip → **Extract** (extrae en `/home/USUARIO/`). Quedará:

```
/home/USUARIO/bebe-diario/
├── server/          ← "Application root" de Node
└── client/dist/     ← el frontend compilado (lo sirve el servidor)
```

4. Crea la carpeta de fotos: dentro de `bebe-diario/` → *+ Folder* → `storage` (el servidor crea `photos/` y `thumbs/` solo).
5. Borra el zip del servidor (queda una copia en tu computador).

> *Alternativa:* cPanel → **Git™ Version Control** puede clonar el repo de GitHub, pero **no sirve solo**, porque
> `client/dist` no está en git (se compila). Usa el zip.

---

## 5. Configuración (`.env`)

Crea el archivo `/home/USUARIO/bebe-diario/server/.env` (File Manager → *+ File* → `.env` → *Edit*).
**Puedes usar el archivo `.env` o las "Environment variables" del panel.** Si usas las del panel, el cron de alertas no las ve: en ese caso usa la variante por HTTP de la sección 11.1.

```ini
NODE_ENV=production
TZ=America/Santiago
PORT=3000

DB_HOST=localhost
DB_PORT=3306
DB_USER=USUARIO_bebe
DB_PASSWORD=<contraseña de la sección 3>
DB_NAME=USUARIO_bebe_diario

SESSION_DAYS=30
APP_URL=https://diario.tudominio.cl
APP_SECRET=<genera uno: 48 caracteres hex>
STORAGE_DIR=../storage

# Mientras creas las cuentas de la familia déjalo abierto; luego pásalo a false (sección 9)
ALLOW_REGISTRATION=true

# Correo (sección 10). Puedes dejarlo así y completarlo después.
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
MAIL_FROM=Diario de mi bebé <avisos@diario.tudominio.cl>
```

- **No** pongas `DB_SSL`: MariaDB de cPanel no usa TLS local y la conexión fallaría.
- Para generar `APP_SECRET` sin herramientas: en el terminal de cPanel `openssl rand -hex 24`.
- **Permisos:** clic derecho sobre `.env` → *Change Permissions* → `600`.
- `APP_SECRET` firma los enlaces de "darse de baja": si lo cambias después, los correos ya enviados dejan de funcionar.

---

## 6. Crear la aplicación Node.js

cPanel → **Setup Node.js App** → **Create Application**:

| Campo | Valor |
|---|---|
| Node.js version | la elegida (≥ 20.9; ideal 22 o 24) |
| Application mode | **Production** |
| Application root | `bebe-diario/server` |
| Application URL | `diario.tudominio.cl` (y deja el campo de ruta vacío) |
| Application startup file | `app.js` |

Pulsa **Create**. No agregues variables de entorno (están en el `.env`).

En la pantalla de la app verás un comando tipo:
`source /home/USUARIO/nodevenv/bebe-diario/server/22/bin/activate && cd /home/USUARIO/bebe-diario/server`
→ **cópialo**: lo usarás en el terminal (sección 7) y en el cron (sección 11).

---

## 7. Instalar dependencias y crear las tablas

### 7.1 Instalar
Recomendado, por **Terminal**: ejecuta el comando de activación copiado en la sección 6 y luego

```bash
rm -rf node_modules   # solo si quedó una instalación fallida a medias
npm ci --omit=dev --ignore-scripts
```

(El botón **Run NPM Install** de la app también sirve: el paquete incluye `server/.npmrc` con `ignore-scripts=true`.)

> **Por qué `--ignore-scripts`:** `@node-rs/argon2` y `sharp` traen sus binarios ya compilados para Linux; el script de instalación
> evitan compilar nada; en algunos hostings los scripts de instalación fallan con
> `cross-env: Permiso denegado` (código 126). Omitirlo es seguro: lo comprobarás en 7.3.

> Si ves errores con `sharp` o `argon2`, ve a [Problemas frecuentes](#14-problemas-frecuentes).

### 7.2 Crear las tablas
Abre **Terminal** y ejecuta el comando de activación copiado y luego:

```bash
npm run migrate
```

Debe imprimir `aplicada 001_init.sql`, `002_ui.sql`, `003_alerts.sql`.

### 7.3 Verificar
```bash
node -e "require('sharp'); require('@node-rs/argon2'); console.log('módulos nativos OK')"
```

### 7.4 Si no tienes terminal
Importa en **phpMyAdmin** (base `USUARIO_bebe_diario` → *Importar*) los 3 archivos de `server/db/migrations/` **en orden**, y luego ejecuta en la pestaña SQL:

```sql
CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(190) PRIMARY KEY, applied_at DATETIME DEFAULT CURRENT_TIMESTAMP);
INSERT INTO schema_migrations (name) VALUES ('001_init.sql'), ('002_ui.sql'), ('003_alerts.sql');
```
(así futuras migraciones no vuelven a correr las antiguas).

---

## 8. Primer arranque y prueba

1. En *Setup Node.js App* pulsa **Restart**.
2. Abre `https://diario.tudominio.cl/api/health` → debe responder `{"ok":true}`.
3. Abre `https://diario.tudominio.cl` → pantalla de ingreso.
4. Si algo falla, el log está en `/home/USUARIO/bebe-diario/server/stderr.log` (o *Logs* de la app).

---

## 9. Crear las cuentas de la familia y cerrar el registro

Por ahora **no hay "invitar por correo"**: cada persona debe registrarse y luego el dueño le da acceso en *Familia*.

1. Regístrate tú primero (será la dueña/dueño del bebé). Crea el bebé.
2. Haz que tu pareja y familiares se registren en la misma URL (el registro aún está abierto).
3. En **Familia**, dales acceso como *Editor* o *Lector*.
4. **Cierra el registro**: edita `.env` → `ALLOW_REGISTRATION=false` → **Restart** de la app.
   Cualquiera que visite el sitio ya no puede crear cuentas.
5. Verifica: intentar registrarse debe decir "El registro está cerrado".

**Si alguien olvida su contraseña** (aún no existe "olvidé mi contraseña"), por terminal:

```bash
node db/reset-password.js correo@ejemplo.com "UnaContraseñaNuevaLarga"
```

---

## 10. Correo (SMTP) para las alertas

Sin esto, los avisos no salen (los botones y el cron funcionan, pero falla el envío).

1. Crea cuenta en **Brevo** (o Resend / Mailgun) y **verifica tu dominio** `tudominio.cl`: te darán registros DNS.
2. cPanel → **Zone Editor** → agrega los registros **TXT/CNAME** que indique el proveedor:
   **SPF**, **DKIM** y (recomendado) **DMARC**. Espera la verificación (minutos a horas).
3. Crea una **clave SMTP** en el proveedor y completa en `.env` (valores típicos de Brevo; confirma los tuyos en su panel):
   ```ini
   SMTP_HOST=smtp-relay.brevo.com
   SMTP_PORT=587
   SMTP_USER=<tu usuario SMTP>
   SMTP_PASS=<tu clave SMTP>
   MAIL_FROM=Diario de mi bebé <avisos@tudominio.cl>
   ```
   `MAIL_FROM` debe ser un remitente **verificado** en el proveedor.
4. **Restart** de la app.
5. Prueba: en la app → *Controles* → programa un próximo control → *Editar alerta* → **Enviarme un correo de prueba**.
   Revisa bandeja **y spam**. Si cae en spam, revisa SPF/DKIM/DMARC.

---

## 11. Tarea programada (cron) de alertas

> **Si usas variables de entorno del panel en vez de `.env`** (o simplemente no puedes probar el cron en un terminal), usa la variante por HTTP de abajo (11.1): el cron no necesita ver ninguna credencial.

El script revisa cada 15 minutos si toca avisar. Sin cron **no se envía ninguna alerta**.

1. cPanel → **Cron Jobs** → *Add New Cron Job*.
2. Frecuencia: `*/15 * * * *` (cada 15 minutos).
3. Comando (usa la ruta de Node de **tu** entorno virtual: `…/nodevenv/bebe-diario/server/<NODE_VER>/bin/node`):

```bash
cd /home/USUARIO/bebe-diario/server && /home/USUARIO/nodevenv/bebe-diario/server/22/bin/node jobs/sendReminders.js >> /home/USUARIO/bebe-diario/alertas.log 2>&1
```

4. Pruébalo a mano en el terminal (con el entorno activado): `node jobs/sendReminders.js` → imprime `enviados: N`.
5. Revisa `alertas.log` tras 15 minutos: debe haber una línea nueva `[alertas] … enviados: 0` (o más).

> El script no duplica envíos y cierra el aviso cuando pasa la fecha. La hora usa `TZ=America/Santiago` del `.env`.

### 11.1 Variante por HTTP (recomendada si usas las variables del panel)

El cron solo llama a la app con un token; la app (que sí ve sus variables) revisa y envía los avisos.

1. Genera un token de al menos 24 caracteres (por ejemplo en el terminal: `openssl rand -hex 24`).
2. Agrégalo como variable `CRON_TOKEN` (en el panel de Node.js o en el `.env`) y reinicia la app.
3. En **Cron Jobs**, frecuencia `*/15 * * * *`, comando (reemplaza TOKEN y el dominio):

```bash
curl -fsS -X POST -H "Content-Type: application/json" -H "Authorization: Bearer TOKEN" -d '{}' https://TU-DOMINIO/api/jobs/reminders >> /home/USUARIO/alertas.log 2>&1
```

4. Prueba: pon la frecuencia en cada minuto, espera, y mira `alertas.log`: debe aparecer `{"ok":true,"sent":0}`. Luego vuelve a `*/15`.
5. El token solo permite ejecutar la revisión de avisos (no da acceso a datos). Si crees que se filtró, cámbialo y reinicia.

---

## 12. Respaldos y prueba de restauración

El plan lo exige: **un respaldo no probado no cuenta**. Se respalda la **base de datos** y las **fotos**.

### 12.1 Respaldo diario automático
1. Crea el archivo `/home/USUARIO/.my.cnf` con permisos `600`:
   ```ini
   [client]
   user=USUARIO_bebe
   password=<contraseña de la BD>
   ```
2. Crea la carpeta `/home/USUARIO/respaldos/`.
3. Dos cron jobs diarios (`0 3 * * *`):
   ```bash
   mysqldump --single-transaction USUARIO_bebe_diario | gzip > /home/USUARIO/respaldos/bd-$(date +\%F).sql.gz
   tar czf /home/USUARIO/respaldos/fotos-$(date +\%F).tgz -C /home/USUARIO/bebe-diario storage
   ```
   y uno de limpieza (`30 3 * * *`): `find /home/USUARIO/respaldos -type f -mtime +14 -delete`

   > En cron, el `%` hay que escribirlo como `\%` (ya está así arriba).

### 12.2 Copia **fuera** del servidor (importante)
Un respaldo en el mismo hosting no te salva si el hosting falla. Una vez por semana, descarga la carpeta `respaldos/`
(File Manager / SFTP) o configura `rclone` hacia Google Drive.

### 12.3 Prueba de restauración (hazla una vez, hoy)
1. Crea una base temporal `USUARIO_bebe_prueba` y súbele el último respaldo: `gunzip -c bd-FECHA.sql.gz | mysql USUARIO_bebe_prueba`.
2. Comprueba que existan las tablas y filas: `mysql USUARIO_bebe_prueba -e "SELECT COUNT(*) FROM milestones"`.
3. Descomprime un respaldo de fotos en una carpeta temporal y abre una imagen.
4. Borra la base y carpeta temporales.

---

## 13. Cómo actualizar en el futuro

> **Automático:** si configuras el despliegue por FTP de [CICD.md](CICD.md), cada `git push` a `main` actualiza el sitio solo. Lo de abajo es el método manual.

1. En tu computador: `./scripts/build-release.sh` → nuevo `release/bebe-diario.zip`.
2. **Respalda** antes (sección 12) y guarda el zip anterior por si hay que volver atrás.
3. Sube el zip a `/home/USUARIO/` y extrae **sobrescribiendo** (File Manager → *Extract*, o `unzip -o bebe-diario.zip`).
   Esto **no toca** `.env` ni `storage/` (el zip no los incluye).
4. Si cambió `package.json`: **Run NPM Install**.
5. Terminal: `npm run migrate` (solo aplica migraciones nuevas).
6. **Restart**. Prueba `/api/health` y entra a la app.

**Volver atrás:** extrae el zip anterior encima y **Restart**. (Las migraciones no se revierten solas: por eso el respaldo previo.)

---

## 14. Problemas frecuentes

| Síntoma | Causa probable | Solución |
|---|---|---|
| Página de error de Passenger / 503 | La app no arrancó | Mira `stderr.log` en `bebe-diario/server/`. Casi siempre es `.env` incompleto o dependencias sin instalar. |
| `Cannot find module '@img/sharp-linux-x64'` o `GLIBC_2.xx not found` | Servidor con librerías viejas | Pide a soporte un servidor con AlmaLinux/CloudLinux 8+ o Node más reciente; si no, sección 16. |
| `npm error … cross-env: Permiso denegado` (código 126) | Era el script de instalación del paquete `argon2`, que ya no se usa | Actualiza a la última versión (el despliegue por CI la sube) y vuelve a instalar. |
| `@node-rs/argon2` o `sharp` no cargan | Falta el binario precompilado de tu plataforma | Reinstala con `npm install --omit=dev --ignore-scripts` y verifica con 7.3. Si persiste, avísame con el error. |
| `Server does not support secure connection` | Está definido `DB_SSL=true` | Quita `DB_SSL` del `.env`. |
| `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` | MySQL 8 con usuario `caching_sha2_password` y conexión sin TLS | Agrega `DB_ALLOW_PUBLIC_KEY=true` al `.env` (o `DB_SSL=true` si tu MySQL tiene TLS) y reinicia. |
| `ER_ACCESS_DENIED_ERROR` | Usuario/base sin el prefijo de cPanel, o sin privilegios | Usa `USUARIO_bebe` y `USUARIO_bebe_diario`; revisa *Add User To Database*. |
| Inicias sesión y se "pierde" al recargar | Cookie `Secure` sin HTTPS | Asegura HTTPS activo (sección 2) y `NODE_ENV=production`. |
| Todas las IPs iguales / límites raros | Falta `trust proxy` | Ya está activo con `NODE_ENV=production`; verifica que esa variable esté en el `.env`. |
| Subir fotos da error 413 / se corta | Límite de tamaño del servidor web | La app comprime en el navegador (≈ 1 MB). Si persiste, pide a soporte subir `LimitRequestBody`. |
| Alertas no llegan | Falta cron, o SMTP sin configurar | Revisa `alertas.log`; ejecuta el script a mano; prueba el botón de correo de prueba. |
| Correos en spam | SPF/DKIM/DMARC sin configurar | Sección 10, paso 2. |
| Hora de los avisos corrida | Zona horaria del servidor | Confirma `TZ=America/Santiago` en `.env`. |
| `/b/…` (página pública) da 404 | Enlace pausado o mal copiado | Revisa en *Público* que esté activa. |

---

## 15. Lo que falta antes de abrirlo a más gente

Para **uso familiar con el registro cerrado**, lo actual es razonable. Pero el plan (sección 5) lista pendientes
que conviene resolver **antes de abrirlo a terceros** o guardar datos muy sensibles:

- [ ] **Token CSRF** (hoy se usa cookie `SameSite=Lax` + exigir JSON; la subida de fotos acepta `multipart`).
- [ ] **Verificación de correo** al registrarse.
- [ ] **"Olvidé mi contraseña"** (hoy: script por terminal).
- [ ] **2FA** opcional.
- [ ] **Política de privacidad y términos**, y consentimiento explícito (revisar Ley 21.719 si se abre a terceros).
- [ ] **Exportar / eliminar** todos los datos de un bebé o cuenta desde la app.
- [ ] **Limpieza de sesiones expiradas** (se acumulan en la tabla `sessions`).
- [ ] Revisar y confirmar con tablas oficiales los **percentiles OMS** (hoy son aproximaciones).
- [ ] **PDF generado en el servidor** (hoy es la hoja imprimible del navegador).

---

## 16. Plan B si el hosting no da la talla

Si 0.1 / 0.3 fallan (Node viejo, glibc antigua, poca memoria) o `sharp` no instala:

1. **Pedir a soporte** un servidor/Node más nuevo (suele resolverse con un mensaje).
2. **VPS pequeño** (1 vCPU / 1–2 GB RAM): Node 22 + MariaDB + Caddy o Nginx con HTTPS automático.
   Es el camino que el plan ya contempla; el código no cambia (solo `.env`).
3. **Fotos a almacenamiento tipo S3/R2** cuando crezcan: la lógica está aislada en `server/services/storage.js`.
