const fs = require('fs');
const path = require('path');
const db = require('../config/db');
(async () => {
  await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(190) PRIMARY KEY, applied_at DATETIME DEFAULT CURRENT_TIMESTAMP)');
  const [rows] = await db.query('SELECT name FROM schema_migrations');
  const done = new Set(rows.map(r => r.name));
  const dir = path.join(__dirname, 'migrations');
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
    if (done.has(f)) continue;
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const stmt of sql.split(/;\s*\n/).map(s => s.trim()).filter(Boolean)) await db.query(stmt);
    await db.query('INSERT INTO schema_migrations (name) VALUES (?)', [f]);
    console.log('aplicada', f);
  }
  await db.end();
})().catch(e => { console.error(e); process.exit(1); });
