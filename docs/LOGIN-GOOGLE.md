# Login con Google

El botón «Continuar con Google» aparece solo si el servidor tiene `GOOGLE_CLIENT_ID`. Sin esa variable, la app funciona igual que antes (correo y contraseña).

## 1. Crear el ID de cliente (Google Cloud Console)

1. Crea un proyecto en <https://console.cloud.google.com/>. No hace falta activar facturación.
2. **APIs y servicios → Pantalla de consentimiento de OAuth**: tipo «Externo», nombre de la app y tu correo de contacto. Permisos: solo `openid`, `email` y `profile`.
3. **Credenciales → Crear credenciales → ID de cliente de OAuth**: tipo «Aplicación web».
   - **Orígenes autorizados de JavaScript**: `https://diario.saldev.cl`
   - No se necesita «URI de redireccionamiento».
4. Copia el **ID de cliente** (termina en `.apps.googleusercontent.com`). No hace falta el secreto.
5. Mientras la pantalla de consentimiento esté en «Pruebas», solo entran los correos que agregues como usuarios de prueba. Para que entre cualquiera, pásala a «En producción».

## 2. Activarlo en el servidor

En el `.env` del servidor (cPanel → archivo `.env` de la app) agrega:

```
GOOGLE_CLIENT_ID=tu-id.apps.googleusercontent.com
```

Luego **Restart** de la app Node. El ID de cliente no es un secreto (el navegador lo muestra), pero igual se deja solo en el `.env`.

## Cómo se comporta

- Si el correo de Google ya tiene cuenta, se vincula a ella (Google confirma que el correo es de la persona).
- Si no existe, se crea una cuenta, salvo que `ALLOW_REGISTRATION=false`.
- Las cuentas creadas con Google no tienen contraseña; «Cambiar contraseña» les avisa de eso.
- El servidor verifica la firma del token con las claves públicas de Google y comprueba emisor, aplicación, vencimiento y correo verificado. Necesita poder salir por HTTPS a `www.googleapis.com`.
