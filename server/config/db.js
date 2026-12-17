const mysql = require('mysql2/promise');
const env = require('./env');
module.exports = mysql.createPool({
  host: env.DB_HOST, port: +env.DB_PORT || 3306,
  user: env.DB_USER, password: env.DB_PASSWORD, database: env.DB_NAME,
  // MySQL 9 local exige TLS (DB_SSL=true). En cPanel/MariaDB normalmente NO se usa.
  ssl: env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  // MySQL 8+ con usuarios caching_sha2_password y conexión local sin TLS: permite pedir la clave pública del servidor.
  allowPublicKeyRetrieval: env.DB_ALLOW_PUBLIC_KEY === 'true',
  waitForConnections: true, connectionLimit: 5, dateStrings: true,
});
