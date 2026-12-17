#!/bin/bash
# Levanta API (3000), cliente Vite (5173) y el cron de alertas.
# Requiere MySQL (brew services start mysql) y, para ver correos, Mailpit: docker start bebe-mailpit  → http://localhost:8025
cd "$(dirname "$0")"
export PATH="$HOME/.nvm/versions/node/v24.24.0/bin:$PATH"
(cd server && node db/migrate.js)
trap 'kill 0' EXIT
(cd server && node --watch app.js) &
(cd client && node node_modules/vite/bin/vite.js) &
# Equivale al cron de cPanel: alertas por correo cada 15 minutos
(while true; do sleep 900; (cd server && node jobs/sendReminders.js); done) &
wait
