// Uso:  node db/reset-password.js correo@ejemplo.com "NuevaContraseñaLarga"
// (mientras no exista "olvidé mi contraseña" en la app). Cierra las sesiones abiertas de esa cuenta.
const argon2 = require('@node-rs/argon2');
const db = require('../config/db');
(async () => {
  const [email, pass] = process.argv.slice(2);
  if (!email || !pass || pass.length < 10) { console.error('Uso: node db/reset-password.js correo "contraseña de 10+ caracteres"'); process.exit(1); }
  const hash = await argon2.hash(pass, { memoryCost: 65536, timeCost: 3 });
  const [r] = await db.query('UPDATE users SET password_hash = ? WHERE email = ?', [hash, email.toLowerCase()]);
  if (!r.affectedRows) { console.error('No existe esa cuenta'); process.exit(1); }
  await db.query('DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = ?)', [email.toLowerCase()]);
  console.log('Contraseña actualizada.'); await db.end();
})().catch(e => { console.error(e); process.exit(1); });
