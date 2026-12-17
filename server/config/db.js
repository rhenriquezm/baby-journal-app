const mysql = require('mysql2/promise');
const env = require('./env');
module.exports = mysql.createPool({
  host: env.DB_HOST, port: +env.DB_PORT || 3306,
  user: env.DB_USER, password: env.DB_PASSWORD, database: env.DB_NAME,
  ssl: { rejectUnauthorized: false }, waitForConnections: true, connectionLimit: 5, dateStrings: true,
});
