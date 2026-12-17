# CI/CD: pruebas y despliegue automático

Cada vez que subes cambios a GitHub (`git push` a `main`):

1. **Pruebas** (siempre, también en pull requests): instala, revisa la sintaxis, compila el cliente y ejecuta
   `scripts/ci-smoke.sh` (42 comprobaciones de la API) contra un **MySQL 8** real.
2. **Despliegue por FTP** (solo en `main` y solo si las pruebas pasan): sube `server/` y `client/dist/` a tu hosting,
   fuerza el reinicio de la app y verifica que `/api/health` responda.

> Si el despliegue no está configurado, ese paso se **omite** con un aviso; las pruebas igual corren.

La configuración real (`.env`, base de datos, claves de correo) **vive solo en el servidor**: el pipeline no la lee,
no la sube y no la reemplaza. Las pruebas usan una base temporal y claves de mentira.

## Cómo funciona el despliegue (y sus límites)

El FTP solo copia archivos: no puede ejecutar comandos. Por eso:

| Necesidad | Cómo se resuelve |
|---|---|
| Tablas nuevas (migraciones) | La app las aplica **sola al arrancar** si el `.env` del servidor tiene `AUTO_MIGRATE=true` (con bloqueo, para que no se pisen varios procesos). |
| Reiniciar la app | Cada despliegue sube `server/tmp/restart.txt` con contenido nuevo; Passenger reinicia al detectarlo. |
| Instalar dependencias | **Manual**: solo cuando cambian `server/package.json` / `package-lock.json`. El pipeline lo avisa en rojo/amarillo; entra a cPanel → *Setup Node.js App* → **Run NPM Install** → **Restart**. Es poco frecuente. |
| Respaldo previo de la base | **No se hace** por FTP. Mantén los respaldos diarios de la guía de cPanel (sección 12). |

## Configuración, una sola vez

### 1. Cuenta FTP dedicada (importante)
**No uses la cuenta principal de cPanel** (su contraseña suele ser la misma del panel). Crea una exclusiva:

cPanel → **FTP Accounts** → *Add FTP Account*
- Usuario: `deploy` (quedará `deploy@saldev.cl`)
- Contraseña: generada y larga
- **Directory:** `bebe_diario` (así solo puede tocar esa carpeta; ya no necesita nada más)

### 2. Secretos en GitHub
Repo → *Settings* → *Secrets and variables* → *Actions* → *New repository secret*:

| Secreto | Valor |
|---|---|
| `FTP_SERVER` | `saldev.cl` (o el host alternativo del hosting) |
| `FTP_USERNAME` | `deploy@saldev.cl` |
| `FTP_PASSWORD` | la contraseña de esa cuenta |
| `FTP_SERVER_DIR` | `/` si la cuenta quedó restringida a `bebe_diario`; `/bebe_diario/` si usas una cuenta con acceso a todo el home |
| `DEPLOY_URL` | `https://diario.saldev.cl` (para verificar que la app responde) |
| `FTP_PORT` | opcional, por defecto `21` |

También por consola: `gh secret set FTP_PASSWORD` (te pide el valor sin mostrarlo).

### 3. Cifrado del FTP
El pipeline usa **FTPS** (cifrado) por defecto. Si el servidor no lo soporta, el despliegue falla **antes** de enviar
la contraseña. Tu servidor responde `504` a `AUTH TLS` (el FTP no tiene TLS activo). Opciones:

- **Recomendado:** pedir a soporte del hosting que **active TLS en Pure-FTPd** (es un ajuste del servidor).
- Mientras tanto, y solo con la cuenta dedicada y restringida de arriba, puedes aceptar el riesgo definiendo la
  *variable* (Settings → Secrets and variables → Actions → **Variables**) `FTP_PROTOCOL` = `ftp`.
  Así la contraseña de esa cuenta viaja **sin cifrar**; por eso debe ser una cuenta que solo toque `bebe_diario`,
  con una contraseña que no uses en ningún otro lado.
- Si el certificado del FTP no coincide con el host: variable `FTP_SECURITY` = `loose`.

### 4. En el servidor (una vez)
Edita `bebe_diario/server/.env` y agrega:
```ini
AUTO_MIGRATE=true
```
Si al arrancar aparece `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` (MySQL 8 con usuario `caching_sha2_password` y sin TLS), agrega también
`DB_ALLOW_PUBLIC_KEY=true` (o `DB_SSL=true` si tu MySQL tiene TLS).

### 5. Primer despliegue
Haz un push (o *Actions → CI/CD → Run workflow*). Revisa la pestaña **Actions**: verás *Pruebas* y *Despliegue por FTP*.

## Día a día
```bash
git add -A && git commit -m "Descripción del cambio" && git push
```
En 2–4 minutos: pruebas → subida → reinicio → verificación. Si algo falla, el despliegue **no** se hace (las pruebas van antes).

**Volver atrás:** `git revert <commit>` y `git push` (se vuelve a desplegar la versión anterior). Las migraciones no se revierten solas.

## Mejoras posibles
- Proteger `main` y exigir pruebas verdes antes de mezclar pull requests (Settings → Branches).
- Aprobación manual antes de desplegar (Settings → Environments → `production` → *Required reviewers*).
- Pasar a despliegue por **SSH + rsync** (el puerto 22 de tu hosting responde): permitiría instalar dependencias y respaldar la base antes de cada despliegue, todo automático.
