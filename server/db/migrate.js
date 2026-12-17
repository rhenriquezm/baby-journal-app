const fs = require('fs');
const path = require('path');
const db = require('../config/db');

// Aplica las migraciones pendientes. Usa un bloqueo de MySQL para que, si arrancan varios procesos a la vez
// (Passenger), solo uno migre y los demás esperen.
async function migrate({ log = console.log } = {}) {
  const conn = await db.getConnection();
  try {
    const [[lock]] = await conn.query("SELECT GET_LOCK('bebe_migrate', 60) AS ok");
    if (!lock.ok) throw new Error('No se pudo obtener el bloqueo de migraciones');
    await conn.query('CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(190) PRIMARY KEY, applied_at DATETIME DEFAULT CURRENT_TIMESTAMP)');
    const [rows] = await conn.query('SELECT name FROM schema_migrations');
    const done = new Set(rows.map(r => r.name));
    const dir = path.join(__dirname, 'migrations');
    let applied = 0;
    for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
      if (done.has(f)) continue;
      const sql = fs.readFileSync(path.join(dir, f), 'utf8');
      for (const stmt of sql.split(/;\s*\n/).map(s => s.trim()).filter(Boolean)) await conn.query(stmt);
      await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [f]);
      log('aplicada', f); applied++;
    }
    await conn.query("SELECT RELEASE_LOCK('bebe_migrate')");
    return applied;
  } finally { conn.release(); }
}
module.exports = { migrate };

if (require.main === module) {
  migrate().then(() => db.end()).catch(e => { console.error(e); process.exit(1); });
}
