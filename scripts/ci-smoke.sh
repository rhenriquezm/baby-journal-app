#!/bin/bash
# Prueba de humo de la API contra un servidor ya levantado (BASE_URL, por defecto http://localhost:3000).
# Recorre el flujo principal: registro, sesión, bebés, hitos, controles, alertas, fotos, permisos, página pública y borrado.
set -uo pipefail
B="${BASE_URL:-http://localhost:3000}"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
J='Content-Type: application/json'
FAILS=0
EMAIL="ci-$RANDOM$RANDOM@example.com"; PASS="clave-segura-123"; EMAIL2="otro-$RANDOM$RANDOM@example.com"

# call NOMBRE CODIGO_ESPERADO curl-args...   → deja el cuerpo en $TMP/body
call() {
  local name="$1" want="$2"; shift 2
  local got; got=$(curl -s -o "$TMP/body" -w '%{http_code}' "$@")
  if [ "$got" = "$want" ]; then echo "  ✔ $name"; else echo "  ✘ $name (esperaba $want, recibí $got): $(head -c 200 "$TMP/body")"; FAILS=$((FAILS+1)); fi
}
field() { python3 -c "import json,sys; d=json.load(open('$TMP/body')); print(d$1)"; }
has() { grep -q "$1" "$TMP/body" && echo "  ✔ $2" || { echo "  ✘ $2"; FAILS=$((FAILS+1)); }; }
pj() { python3 -c "import json; d=json.load(open('$TMP/body')); $1" && echo "  ✔ $2" || { echo "  ✘ $2"; FAILS=$((FAILS+1)); }; }

echo "Servidor y frontend"
call "health" 200 "$B/api/health"
call "SPA servida en /" 200 "$B/"; has 'id="root"' "index.html del cliente compilado"

echo "Cuentas y sesión"
call "registro" 201 -c "$TMP/a" -H "$J" -d "{\"email\":\"$EMAIL\",\"password\":\"$PASS\"}" "$B/api/auth/register"
call "registro duplicado → 409" 409 -H "$J" -d "{\"email\":\"$EMAIL\",\"password\":\"$PASS\"}" "$B/api/auth/register"
call "login con clave mala → 401" 401 -H "$J" -d "{\"email\":\"$EMAIL\",\"password\":\"incorrecta-123\"}" "$B/api/auth/login"
call "login" 200 -c "$TMP/a" -H "$J" -d "{\"email\":\"$EMAIL\",\"password\":\"$PASS\"}" "$B/api/auth/login"
call "mutación sin JSON → 415" 415 -b "$TMP/a" -X POST -d 'x=1' "$B/api/babies"
call "sin sesión → 401" 401 "$B/api/babies"

echo "Bebé, hitos y controles"
call "crear bebé" 201 -b "$TMP/a" -H "$J" -d '{"name":"Test","birth_date":"2026-07-12","sex":"f"}' "$B/api/babies"; BID=$(field "['id']")
call "crear hito" 201 -b "$TMP/a" -H "$J" -d '{"date":"2026-12-03","title":"Primera sonrisa","note":"Sonrió a mamá"}' "$B/api/babies/$BID/milestones"; MID=$(field "['id']")
call "editar hito" 200 -b "$TMP/a" -H "$J" -X PATCH -d '{"title":"Primera sonrisa ✔","note":"nota"}' "$B/api/babies/$BID/milestones/$MID"
call "listar hitos" 200 -b "$TMP/a" "$B/api/babies/$BID/milestones"; has 'Primera sonrisa ✔' "el hito editado aparece"
call "crear control + próximo control" 201 -b "$TMP/a" -H "$J" -d '{"date":"2026-11-12","weight_kg":6.4,"height_cm":63,"head_cm":41,"next_checkup_date":"2027-01-20","next_title":"Control 6 meses"}' "$B/api/babies/$BID/checkups"; CID=$(field "['id']")
call "alerta creada desde el control" 200 -b "$TMP/a" "$B/api/babies/$BID/reminders"; has '2027-01-20' "fecha de la alerta"
call "editar control" 200 -b "$TMP/a" -H "$J" -X PATCH -d '{"weight_kg":6.5,"next_checkup_date":"2027-01-27"}' "$B/api/babies/$BID/checkups/$CID"
call "la alerta sigue al control" 200 -b "$TMP/a" "$B/api/babies/$BID/reminders"; has '2027-01-27' "alerta movida a 27 de enero"
rcount() { python3 -c "import json; print(len(json.load(open('$TMP/body'))))"; }
[ "$(rcount)" = "1" ] && echo "  ✔ sigue habiendo una sola alerta" || { echo "  ✘ se duplicó la alerta"; FAILS=$((FAILS+1)); }
call "control sin medidas → 400" 400 -b "$TMP/a" -H "$J" -X PATCH -d '{"weight_kg":null,"height_cm":null,"head_cm":null}' "$B/api/babies/$BID/checkups/$CID"

echo "Fotos"
python3 - "$TMP/f.png" <<'PY'
import base64, sys
open(sys.argv[1], 'wb').write(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='))
PY
echo 'no soy una imagen' > "$TMP/falso.jpg"
call "subir foto" 201 -b "$TMP/a" -F "file=@$TMP/f.png" -F "milestone_id=$MID" "$B/api/babies/$BID/photos"; PID=$(field "['id']")
call "archivo falso rechazado → 400" 400 -b "$TMP/a" -F "file=@$TMP/falso.jpg" "$B/api/babies/$BID/photos"
call "miniatura con sesión" 200 -b "$TMP/a" "$B/api/babies/$BID/photos/$PID/thumb"
call "miniatura sin sesión → 401" 401 "$B/api/babies/$BID/photos/$PID/thumb"

echo "Administración"
call "métricas sin sesión → 401" 401 "$B/api/admin/metrics"
call "métricas con usuario normal → 403" 403 -b "$TMP/a" "$B/api/admin/metrics"
call "/auth/me trae is_admin falso" 200 -b "$TMP/a" "$B/api/auth/me"; pj "assert d['is_admin'] is False and 'password_hash' not in d" "usuario normal sin rol admin"
call "no se puede volver admin por la API" 400 -b "$TMP/a" -H "$J" -X POST -d '{"current":"x","next":"y","is_admin":true}' "$B/api/auth/password"

echo "Permisos entre cuentas"
call "registro 2ª cuenta" 201 -c "$TMP/b" -H "$J" -d "{\"email\":\"$EMAIL2\",\"password\":\"$PASS\"}" "$B/api/auth/register"
call "otra cuenta no ve hitos → 404" 404 -b "$TMP/b" "$B/api/babies/$BID/milestones"
call "otra cuenta no ve fotos → 404" 404 -b "$TMP/b" "$B/api/babies/$BID/photos/$PID/thumb"
call "otra cuenta no edita → 404" 404 -b "$TMP/b" -H "$J" -X PATCH -d '{"title":"x"}' "$B/api/babies/$BID/milestones/$MID"
call "otra cuenta no borra → 404" 404 -b "$TMP/b" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/milestones/$MID"

echo "Página pública"
call "activar página" 200 -b "$TMP/a" -H "$J" -X PUT -d '{"active":true,"sections":{"growth":true}}' "$B/api/babies/$BID/public"; SLUG=$(field "['slug']")
call "pública sin hitos marcados" 200 "$B/api/public/$SLUG"
call "marcar hito público" 200 -b "$TMP/a" -H "$J" -X PATCH -d '{"is_public":true}' "$B/api/babies/$BID/milestones/$MID"
call "pública muestra el hito" 200 "$B/api/public/$SLUG"; has 'Primera sonrisa' "hito visible públicamente"
call "foto pública del hito" 200 "$B/api/public/$SLUG/photo/$PID"
call "pausar página" 200 -b "$TMP/a" -H "$J" -X PUT -d '{"active":false,"sections":{"growth":true}}' "$B/api/babies/$BID/public"
call "pausada → 404" 404 "$B/api/public/$SLUG"

echo "Varios controles a futuro"
call "programar 2º control" 201 -b "$TMP/a" -H "$J" -d '{"enabled":true,"title":"Control 9 meses","due_date":"2027-04-20","days_before":[7,1],"recipients":["ci@example.com"]}' "$B/api/babies/$BID/reminders"; R2=$(field "['id']")
call "programar 3er control" 201 -b "$TMP/a" -H "$J" -d '{"enabled":false,"title":"Control 12 meses","due_date":"2027-07-20","days_before":[14],"recipients":["ci@example.com"]}' "$B/api/babies/$BID/reminders"; R3=$(field "['id']")
call "listar controles programados" 200 -b "$TMP/a" "$B/api/babies/$BID/reminders"
python3 -c "import json; r=json.load(open('$TMP/body')); d=[x['due_date'] for x in r]; assert len(r)==3 and d==sorted(d), r" && echo "  ✔ 3 controles, ordenados por fecha" || { echo "  ✘ lista de controles"; FAILS=$((FAILS+1)); }
call "mover fecha de un control" 200 -b "$TMP/a" -H "$J" -X PUT -d '{"enabled":true,"title":"Control 9 meses","due_date":"2027-05-04","days_before":[3],"recipients":["ci@example.com"]}' "$B/api/babies/$BID/reminders/$R2"; has '2027-05-04' "fecha movida"
call "sin anticipación válida → 400" 400 -b "$TMP/a" -H "$J" -d '{"enabled":true,"title":"x","due_date":"2027-01-01","days_before":[999],"recipients":["ci@example.com"]}' "$B/api/babies/$BID/reminders"
call "correo inválido → 400" 400 -b "$TMP/a" -H "$J" -d '{"enabled":true,"title":"x","due_date":"2027-01-01","days_before":[1],"recipients":["no-es-correo"]}' "$B/api/babies/$BID/reminders"
call "otra cuenta no ve los controles → 404" 404 -b "$TMP/b" "$B/api/babies/$BID/reminders"
call "otra cuenta no borra → 404" 404 -b "$TMP/b" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/reminders/$R2"
call "borrar un control programado" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/reminders/$R3"
call "borrar inexistente → 404" 404 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/reminders/$R3"
call "quitar la fecha del control quita su alerta" 200 -b "$TMP/a" -H "$J" -X PATCH -d '{"next_checkup_date":null}' "$B/api/babies/$BID/checkups/$CID"
call "quedan las programadas a mano" 200 -b "$TMP/a" "$B/api/babies/$BID/reminders"; [ "$(rcount)" = "1" ] && echo "  ✔ solo queda el control de 9 meses" || { echo "  ✘ cantidad de alertas"; FAILS=$((FAILS+1)); }

echo "Mi historia (nacimiento y familia)"
call "historia vacía" 200 -b "$TMP/a" "$B/api/babies/$BID/story"; has '"relatives":\[\]' "sin familiares al inicio"
call "guardar datos de nacimiento" 200 -b "$TMP/a" -H "$J" -X PUT -d '{"birth_place":"Hospital Test","birth_time":"08:45","birth_weight_g":3450,"birth_length_cm":50.5,"birth_head_cm":34,"birth_gestation_weeks":39,"birth_notes":"Un martes"}' "$B/api/babies/$BID/birth"
call "peso fuera de rango → 400" 400 -b "$TMP/a" -H "$J" -X PUT -d '{"birth_weight_g":99999}' "$B/api/babies/$BID/birth"
call "agregar abuela" 201 -b "$TMP/a" -H "$J" -d '{"relation":"abuela_materna","name":"Rosa","note":"Cocina rico"}' "$B/api/babies/$BID/relatives"; RID=$(field "['id']")
call "agregar madre" 201 -b "$TMP/a" -H "$J" -d '{"relation":"madre","name":"Camila"}' "$B/api/babies/$BID/relatives"
call "parentesco inválido → 400" 400 -b "$TMP/a" -H "$J" -d '{"relation":"vecino","name":"x"}' "$B/api/babies/$BID/relatives"
call "historia completa" 200 -b "$TMP/a" "$B/api/babies/$BID/story"; has '"birth_weight_g":3450' "peso guardado"; has '"birth_time":"08:45"' "hora guardada"
python3 -c "import json; r=json.load(open('$TMP/body'))['relatives']; assert [x['relation'] for x in r]==['madre','abuela_materna'], r" && echo "  ✔ familiares ordenados (madre antes que abuela)" || { echo "  ✘ orden de familiares"; FAILS=$((FAILS+1)); }
call "editar familiar" 200 -b "$TMP/a" -H "$J" -X PATCH -d '{"relation":"abuela_paterna","name":"Rosa M.","note":null}' "$B/api/babies/$BID/relatives/$RID"
call "agregar familiar con género" 201 -b "$TMP/a" -H "$J" -d '{"relation":"hermano","name":"Mateo","sex":"m"}' "$B/api/babies/$BID/relatives"; RID2=$(field "['id']")
call "género inválido → 400" 400 -b "$TMP/a" -H "$J" -d '{"relation":"hermano","name":"X","sex":"z"}' "$B/api/babies/$BID/relatives"
call "foto de familiar" 201 -b "$TMP/a" -F "file=@$TMP/f.png" "$B/api/babies/$BID/relatives/$RID/photo"; has '"photo_v"' "devuelve versión de la foto"
call "foto sin sesión → 401" 401 "$B/api/babies/$BID/relatives/$RID/photo"
call "foto con sesión" 200 -b "$TMP/a" "$B/api/babies/$BID/relatives/$RID/photo"
call "archivo falso como foto → 400" 400 -b "$TMP/a" -F "file=@$TMP/falso.jpg" "$B/api/babies/$BID/relatives/$RID/photo"
call "historia muestra foto y género" 200 -b "$TMP/a" "$B/api/babies/$BID/story"; has '"sex":"m"' "género guardado"; has '"photo_v":"' "familiar con foto"
call "otra cuenta no ve la foto → 404" 404 -b "$TMP/b" "$B/api/babies/$BID/relatives/$RID/photo"
call "otra cuenta no sube foto → 404" 404 -b "$TMP/b" -F "file=@$TMP/f.png" "$B/api/babies/$BID/relatives/$RID/photo"
call "foto de familiar inexistente → 404" 404 -b "$TMP/a" -F "file=@$TMP/f.png" "$B/api/babies/$BID/relatives/999999/photo"
call "quitar foto" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/relatives/$RID/photo"
call "sin foto → 404" 404 -b "$TMP/a" "$B/api/babies/$BID/relatives/$RID/photo"
call "foto y luego borrar al familiar" 201 -b "$TMP/a" -F "file=@$TMP/f.png" "$B/api/babies/$BID/relatives/$RID2/photo"
call "borrar familiar con foto" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/relatives/$RID2"
call "otra cuenta no ve la historia → 404" 404 -b "$TMP/b" "$B/api/babies/$BID/story"
call "otra cuenta no edita nacimiento → 404" 404 -b "$TMP/b" -H "$J" -X PUT -d '{"birth_place":"x"}' "$B/api/babies/$BID/birth"
call "otra cuenta no borra familiar → 404" 404 -b "$TMP/b" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/relatives/$RID"
call "borrar familiar" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/relatives/$RID"

echo "Cambio de contraseña"
call "segunda sesión de la misma cuenta" 200 -c "$TMP/a2" -H "$J" -d "{\"email\":\"$EMAIL\",\"password\":\"$PASS\"}" "$B/api/auth/login"
call "sin sesión → 401" 401 -H "$J" -d '{"current":"x","next":"otraClaveLarga1"}' "$B/api/auth/password"
call "contraseña actual incorrecta → 403" 403 -b "$TMP/a" -H "$J" -d '{"current":"incorrecta-123","next":"otraClaveLarga1"}' "$B/api/auth/password"
call "nueva muy corta → 400" 400 -b "$TMP/a" -H "$J" -d "{\"current\":\"$PASS\",\"next\":\"corta\"}" "$B/api/auth/password"
call "nueva igual a la actual → 400" 400 -b "$TMP/a" -H "$J" -d "{\"current\":\"$PASS\",\"next\":\"$PASS\"}" "$B/api/auth/password"
call "cambiar contraseña" 200 -b "$TMP/a" -H "$J" -d "{\"current\":\"$PASS\",\"next\":\"NuevaClave-Larga-77\"}" "$B/api/auth/password"
call "la sesión actual sigue activa" 200 -b "$TMP/a" "$B/api/auth/me"
call "la otra sesión se cerró → 401" 401 -b "$TMP/a2" "$B/api/auth/me"
call "la clave anterior ya no sirve → 401" 401 -H "$J" -d "{\"email\":\"$EMAIL\",\"password\":\"$PASS\"}" "$B/api/auth/login"
call "entra con la nueva" 200 -H "$J" -d "{\"email\":\"$EMAIL\",\"password\":\"NuevaClave-Larga-77\"}" "$B/api/auth/login"
PASS="NuevaClave-Larga-77"

echo "Mi cuenta (nombre y sesiones)"
call "/auth/me trae el nombre por defecto" 200 -b "$TMP/a" "$B/api/auth/me"; pj "assert d['name']==d['email'].split('@')[0] and d['display_name'] is None and d['has_password'] is True and 'password_hash' not in d" "nombre = parte local del correo, sin datos sensibles"
call "perfil sin sesión → 401" 401 -H "$J" -X PATCH -d '{"name":"Ana"}' "$B/api/auth/profile"
call "cambiar nombre" 200 -b "$TMP/a" -H "$J" -X PATCH -d '{"name":"  Ana Pérez  "}' "$B/api/auth/profile"; pj "assert d['name']=='Ana Pérez'" "nombre recortado"
call "/auth/me trae el nombre nuevo" 200 -b "$TMP/a" "$B/api/auth/me"; pj "assert d['name']=='Ana Pérez' and d['display_name']=='Ana Pérez'" "nombre persistido"
call "nombre con HTML → 400" 400 -b "$TMP/a" -H "$J" -X PATCH -d '{"name":"<b>x</b>"}' "$B/api/auth/profile"
call "nombre muy largo → 400" 400 -b "$TMP/a" -H "$J" -X PATCH -d "{\"name\":\"$(printf 'x%.0s' $(seq 1 61))\"}" "$B/api/auth/profile"
call "no se puede escribir is_admin ni correo → 400" 400 -b "$TMP/a" -H "$J" -X PATCH -d '{"name":"Ana","is_admin":true,"email":"x@example.com"}' "$B/api/auth/profile"
call "sigue sin ser admin" 200 -b "$TMP/a" "$B/api/auth/me"; pj "assert d['is_admin'] is False" "is_admin intacto"
call "quitar el nombre" 200 -b "$TMP/a" -H "$J" -X PATCH -d '{"name":null}' "$B/api/auth/profile"; pj "assert d['display_name'] is None" "vuelve al nombre por defecto"
call "otra sesión de la cuenta" 200 -c "$TMP/a3" -H "$J" -d "{\"email\":\"$EMAIL\",\"password\":\"$PASS\"}" "$B/api/auth/login"
call "cerrar otras sesiones sin sesión → 401" 401 -H "$J" -d '{}' "$B/api/auth/sessions/revoke-others"
call "cerrar sesión en los demás dispositivos" 200 -b "$TMP/a" -H "$J" -d '{}' "$B/api/auth/sessions/revoke-others"; pj "assert d['closed']>=1" "cerró al menos una sesión"
call "la sesión actual sigue activa" 200 -b "$TMP/a" "$B/api/auth/me"
call "la otra sesión ya no sirve → 401" 401 -b "$TMP/a3" "$B/api/auth/me"

echo "Rutina de sueño"
call "registrar noche" 201 -b "$TMP/a" -H "$J" -d '{"kind":"night","start":"2026-12-01T20:30","end":"2026-12-02T06:45","wakings":2,"note":"Tranquila"}' "$B/api/babies/$BID/sleep"; SID1=$(field "['id']"); has '"end":"2026-12-02T06:45"' "hora de despertar guardada"
call "registrar siesta" 201 -b "$TMP/a" -H "$J" -d '{"kind":"nap","start":"2026-12-02T13:00","end":"2026-12-02T14:15"}' "$B/api/babies/$BID/sleep"
call "empezar sueño en curso" 201 -b "$TMP/a" -H "$J" -d '{"kind":"nap","start":"2026-12-02T16:00"}' "$B/api/babies/$BID/sleep"; SID3=$(field "['id']")
call "solo uno en curso → 409" 409 -b "$TMP/a" -H "$J" -d '{"kind":"nap","start":"2026-12-02T17:00"}' "$B/api/babies/$BID/sleep"
call "despertar antes de dormirse → 400" 400 -b "$TMP/a" -H "$J" -d '{"kind":"nap","start":"2026-12-03T10:00","end":"2026-12-03T09:00"}' "$B/api/babies/$BID/sleep"
call "más de 24 h → 400" 400 -b "$TMP/a" -H "$J" -d '{"kind":"night","start":"2026-12-03T10:00","end":"2026-12-05T10:00"}' "$B/api/babies/$BID/sleep"
call "tipo inválido → 400" 400 -b "$TMP/a" -H "$J" -d '{"kind":"otro","start":"2026-12-03T10:00"}' "$B/api/babies/$BID/sleep"
call "hora inválida → 400" 400 -b "$TMP/a" -H "$J" -d '{"kind":"nap","start":"2026-12-03T25:00"}' "$B/api/babies/$BID/sleep"
call "terminar el sueño en curso" 200 -b "$TMP/a" -H "$J" -X PATCH -d '{"kind":"nap","start":"2026-12-02T16:00","end":"2026-12-02T17:10"}' "$B/api/babies/$BID/sleep/$SID3"
call "listar sueño" 200 -b "$TMP/a" "$B/api/babies/$BID/sleep?from=2026-11-30"
python3 -c "import json; r=json.load(open('$TMP/body')); assert len(r)==3 and r[0]['start']>=r[1]['start']>=r[2]['start'] and all(x['end'] for x in r), r" && echo "  ✔ 3 registros, del más reciente al más antiguo" || { echo "  ✘ lista de sueño"; FAILS=$((FAILS+1)); }
call "filtrar por fecha" 200 -b "$TMP/a" "$B/api/babies/$BID/sleep?from=2026-12-03"
python3 -c "import json; assert json.load(open('$TMP/body'))==[]" && echo "  ✔ nada después del 3 de diciembre" || { echo "  ✘ filtro por fecha"; FAILS=$((FAILS+1)); }
call "filtrar por rango (from y to)" 200 -b "$TMP/a" "$B/api/babies/$BID/sleep?from=2026-12-02&to=2026-12-02"
python3 -c "import json; r=json.load(open('$TMP/body')); assert len(r)==3 and not any(x['start']>='2026-12-03' for x in r), r" && echo "  ✔ la noche que cruza el día y las 2 siestas del 2 de diciembre" || { echo "  ✘ rango de sueño"; FAILS=$((FAILS+1)); }
call "otra cuenta no ve el sueño → 404" 404 -b "$TMP/b" "$B/api/babies/$BID/sleep"
call "otra cuenta no registra → 404" 404 -b "$TMP/b" -H "$J" -d '{"kind":"nap","start":"2026-12-03T10:00","end":"2026-12-03T11:00"}' "$B/api/babies/$BID/sleep"
call "otra cuenta no borra → 404" 404 -b "$TMP/b" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/sleep/$SID1"
call "sin sesión → 401" 401 "$B/api/babies/$BID/sleep"
call "borrar registro de sueño" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/sleep/$SID1"
call "borrar inexistente → 404" 404 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/sleep/$SID1"

echo "Página pública: secciones opcionales"
hasnt() { grep -q "$1" "$TMP/body" && { echo "  ✘ $2"; FAILS=$((FAILS+1)); } || echo "  ✔ $2"; }
Y1=$(python3 -c "import datetime;print((datetime.date.today()-datetime.timedelta(days=1)).isoformat())"); Y2=$(python3 -c "import datetime;print((datetime.date.today()-datetime.timedelta(days=2)).isoformat())")
call "sueño reciente (noche)" 201 -b "$TMP/a" -H "$J" -d "{\"kind\":\"night\",\"start\":\"${Y2}T21:00\",\"end\":\"${Y1}T07:00\"}" "$B/api/babies/$BID/sleep"; PSL1=$(field "['id']")
call "sueño reciente (siesta)" 201 -b "$TMP/a" -H "$J" -d "{\"kind\":\"nap\",\"start\":\"${Y1}T13:00\",\"end\":\"${Y1}T14:00\"}" "$B/api/babies/$BID/sleep"; PSL2=$(field "['id']")
call "familiar con nota privada" 201 -b "$TMP/a" -H "$J" -d '{"relation":"tio","name":"Tía Lupe","note":"nota-privada-xyz","sex":"f"}' "$B/api/babies/$BID/relatives"; PR=$(field "['id']")
call "foto del familiar" 201 -b "$TMP/a" -F "file=@$TMP/f.png" "$B/api/babies/$BID/relatives/$PR/photo"
call "segunda foto del hito" 201 -b "$TMP/a" -F "file=@$TMP/f.png" -F "milestone_id=$MID" "$B/api/babies/$BID/photos"; PID2=$(field "['id']")
call "solo growth: sin extras" 200 -b "$TMP/a" -H "$J" -X PUT -d '{"active":true,"sections":{"growth":true}}' "$B/api/babies/$BID/public"
call "pública solo con growth" 200 "$B/api/public/$SLUG"; hasnt 'Tía Lupe' "la familia no se ve sin activarla"; has '"birth":null' "nacimiento oculto"; has '"sleep":null' "sueño oculto"
call "otra foto de un hito público se ve aunque no haya álbum" 200 "$B/api/public/$SLUG/photo/$PID2"
call "foto de un hito privado sigue oculta" 201 -b "$TMP/a" -H "$J" -d '{"date":"2026-12-01","title":"Privado","category":"Otro"}' "$B/api/babies/$BID/milestones"; PMV=$(field "['id']")
call "subir foto al hito privado" 201 -b "$TMP/a" -F "file=@$TMP/f.png" -F "milestone_id=$PMV" "$B/api/babies/$BID/photos"; PPV=$(field "['id']")
call "→ 404 en público" 404 "$B/api/public/$SLUG/photo/$PPV"
call "borrar hito privado de prueba" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/milestones/$PMV"
call "foto de familiar oculta sin sección → 404" 404 "$B/api/public/$SLUG/relative/$PR/photo"
call "activar todas las secciones" 200 -b "$TMP/a" -H "$J" -X PUT -d '{"active":true,"sections":{"growth":true,"birth":true,"family":true,"sleep":true,"gallery":true,"message":"Hola a todos"}}' "$B/api/babies/$BID/public"
call "pública con secciones" 200 "$B/api/public/$SLUG"
has '"message":"Hola a todos"' "mensaje de la familia"; has '"weight_g":3450' "peso al nacer"; has 'Tía Lupe' "familiar visible"; has '"gallery":\[{' "álbum con fotos"; has '"sleep":{"days":2' "resumen de sueño de 2 días"
hasnt 'nota-privada-xyz' "la nota del familiar no se publica"; hasnt 'Hospital Test' "el lugar del parto no se publica"; hasnt 'birth_notes' "las notas del parto no se publican"; hasnt '"start"' "sin horarios de sueño"
call "foto no destacada visible con álbum" 200 "$B/api/public/$SLUG/photo/$PID2"
call "foto de familiar visible" 200 "$B/api/public/$SLUG/relative/$PR/photo"
call "familiar inexistente → 404" 404 "$B/api/public/$SLUG/relative/999999/photo"
call "mensaje muy largo → 400" 400 -b "$TMP/a" -H "$J" -X PUT -d "{\"active\":true,\"sections\":{\"growth\":true,\"message\":\"$(python3 -c 'print("x"*501)')\"}}" "$B/api/babies/$BID/public"
call "sección desconocida → 400" 400 -b "$TMP/a" -H "$J" -X PUT -d '{"active":true,"sections":{"growth":true,"hackeo":true}}' "$B/api/babies/$BID/public"
call "vista previa del dueño" 200 -b "$TMP/a" "$B/api/babies/$BID/public/preview"; has 'Tía Lupe' "la vista previa incluye lo activado"
pj "s=d['stats']; assert s['relatives']>=1 and s['checkups']>=1 and s['birth_fields']==5 and s['sleep_days']==2 and s['gallery_photos']>=2 and s['milestones_public']>=1, s" "la vista previa informa qué hay disponible"
pj "m=d['milestones'][0]; assert m['note'] and len(m['photos'])>=2 and m['photo_id']==m['photos'][0], m" "los hitos públicos traen nota y todas sus fotos"
call "vista previa ajena → 404" 404 -b "$TMP/b" "$B/api/babies/$BID/public/preview"
call "solo el dueño cambia secciones (otra cuenta → 404)" 404 -b "$TMP/b" -H "$J" -X PUT -d '{"active":true,"sections":{"growth":true}}' "$B/api/babies/$BID/public"
call "pausar página" 200 -b "$TMP/a" -H "$J" -X PUT -d '{"active":false,"sections":{"growth":true,"family":true}}' "$B/api/babies/$BID/public"
call "pausada oculta fotos de familiares" 404 "$B/api/public/$SLUG/relative/$PR/photo"
call "limpieza" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/photos/$PID2"
call "limpieza familiar" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/relatives/$PR"

echo "Blog"
BLOG="$B/api/babies/$BID/blog"
call "no miembro no ve el blog → 404" 404 -b "$TMP/b" "$BLOG"
call "sin sesión → 401" 401 "$BLOG"
call "entrada sin título → 400" 400 -b "$TMP/a" -H "$J" -d '{"title":"  ","body":"x","post_date":"2026-12-01","status":"draft"}' "$BLOG"
call "fecha inválida → 400" 400 -b "$TMP/a" -H "$J" -d '{"title":"A","body":"x","post_date":"2026-13-45","status":"draft"}' "$BLOG"
call "demasiadas etiquetas → 400" 400 -b "$TMP/a" -H "$J" -d '{"title":"A","body":"x","post_date":"2026-12-01","status":"draft","tags":["1","2","3","4","5","6","7","8","9"]}' "$BLOG"
call "campo desconocido → 400" 400 -b "$TMP/a" -H "$J" -d '{"title":"A","body":"x","post_date":"2026-12-01","status":"draft","admin":true}' "$BLOG"
call "crear borrador" 201 -b "$TMP/a" -H "$J" -d '{"title":"Nuestro primer paseo","body":"Fuimos al parque.","post_date":"2026-12-05","status":"draft","tags":["Paseos"]}' "$BLOG"; BP1=$(field "['id']")
pj "assert d['status']=='draft' and d['is_public'] is False and d['tags']==['Paseos']" "queda como borrador privado"
call "foto en la entrada" 201 -b "$TMP/a" -F "file=@$TMP/f.png" -F "post_id=$BP1" "$B/api/babies/$BID/photos"; BPH=$(field "['id']"); has '"post_id"' "la foto queda ligada a la entrada"
call "foto con hito y entrada a la vez → 400" 400 -b "$TMP/a" -F "file=@$TMP/f.png" -F "post_id=$BP1" -F "milestone_id=$MID" "$B/api/babies/$BID/photos"
call "foto en entrada inexistente → 404" 404 -b "$TMP/a" -F "file=@$TMP/f.png" -F "post_id=999999" "$B/api/babies/$BID/photos"
call "las fotos del blog no cuentan como fotos de hitos" 200 -b "$TMP/a" "$B/api/babies/$BID/photos"
pj "assert all(x['id']!=$BPH for x in d['photos'])" "no aparece en la lista general de fotos"
call "publicar con foto en el texto" 200 -b "$TMP/a" -H "$J" -X PATCH -d "{\"title\":\"Nuestro primer paseo\",\"body\":\"## El parque\\n\\nFuimos **juntos**.\\n\\n![Al sol](photo:$BPH)\",\"post_date\":\"2026-12-05\",\"status\":\"published\",\"is_public\":true,\"tags\":[\"Paseos\",\"paseos\",\"Familia\"],\"cover_photo_id\":$BPH}" "$BLOG/$BP1"
pj "assert d['status']=='published' and d['is_public'] is True and d['tags']==['Paseos','Familia'] and d['cover_photo_id']==$BPH and d['photos']==[$BPH]" "publicada, etiquetas sin repetir y portada"
call "portada ajena a la entrada → 400" 400 -b "$TMP/a" -H "$J" -X PATCH -d "{\"title\":\"x\",\"body\":\"\",\"post_date\":\"2026-12-05\",\"status\":\"published\",\"cover_photo_id\":$PID}" "$BLOG/$BP1"
call "leer entrada" 200 -b "$TMP/a" "$BLOG/$BP1"; has 'Fuimos \*\*juntos\*\*' "cuerpo guardado tal cual"
call "entrada inexistente → 404" 404 -b "$TMP/a" "$BLOG/999999"
for i in 1 2 3; do call "entrada $i para paginar" 201 -b "$TMP/a" -H "$J" -d "{\"title\":\"Día $i del bebé\",\"body\":\"Texto $i con receta de papilla\",\"post_date\":\"2026-11-0$i\",\"status\":\"published\",\"tags\":[\"Comida\"]}" "$BLOG"; done
call "lista paginada (2 por página)" 200 -b "$TMP/a" "$BLOG?per=2&page=1"
pj "assert d['total']==4 and d['pages']==2 and len(d['items'])==2 and d['items'][0]['id']==$BP1" "página 1: 2 de 4, la más reciente primero"
pj "assert 'photo:' not in d['items'][0]['excerpt'] and d['items'][0]['cover_id']==$BPH and d['items'][0]['excerpt'].startswith('El parque')" "resumen sin formato y con portada"
call "página 2" 200 -b "$TMP/a" "$BLOG?per=2&page=2"; pj "assert len(d['items'])==2" "página 2 con 2 entradas"
call "buscar texto" 200 -b "$TMP/a" "$BLOG?q=papilla"; pj "assert d['total']==3" "la búsqueda encuentra 3"
call "buscar con comodín no es patrón" 200 -b "$TMP/a" "$BLOG?q=%25"; pj "assert d['total']==0" "el % se busca literal"
call "filtrar por etiqueta" 200 -b "$TMP/a" "$BLOG?tag=Comida"; pj "assert d['total']==3 and {t['name'] for t in d['tags']}=={'Paseos','Familia','Comida'}" "etiqueta y lista de etiquetas"
call "filtrar por estado" 200 -b "$TMP/a" "$BLOG?status=draft"; pj "assert d['total']==0" "ya no hay borradores"
call "borrador aparte" 201 -b "$TMP/a" -H "$J" -d '{"title":"Idea sin terminar","body":"...","post_date":"2026-12-10","status":"draft"}' "$BLOG"; BP2=$(field "['id']")
call "invitar a la otra cuenta como lector" 201 -b "$TMP/a" -H "$J" -d "{\"email\":\"$EMAIL2\",\"role\":\"viewer\"}" "$B/api/babies/$BID/members"
call "lector ve solo lo publicado" 200 -b "$TMP/b" "$BLOG"; pj "assert d['total']==4 and all(x['status']=='published' for x in d['items'])" "sin borradores"
call "lector no abre un borrador → 404" 404 -b "$TMP/b" "$BLOG/$BP2"
call "lector abre una publicada" 200 -b "$TMP/b" "$BLOG/$BP1"
call "lector no puede escribir → 404" 404 -b "$TMP/b" -H "$J" -d '{"title":"x","body":"","post_date":"2026-12-01","status":"draft"}' "$BLOG"
call "lector no borra → 404" 404 -b "$TMP/b" -H "$J" -X DELETE -d '{}' "$BLOG/$BP1"
call "lector no sube fotos → 404" 404 -b "$TMP/b" -F "file=@$TMP/f.png" -F "post_id=$BP1" "$B/api/babies/$BID/photos"
call "pasar a editor" 201 -b "$TMP/a" -H "$J" -d "{\"email\":\"$EMAIL2\",\"role\":\"editor\"}" "$B/api/babies/$BID/members"
call "editor crea y pide hacerla pública" 201 -b "$TMP/b" -H "$J" -d '{"title":"Del editor","body":"hola","post_date":"2026-12-11","status":"published","is_public":true}' "$BLOG"; BP3=$(field "['id']")
pj "assert d['is_public'] is False" "solo el dueño publica en la web pública"
call "editor no la hace pública al editar" 200 -b "$TMP/b" -H "$J" -X PATCH -d '{"title":"Del editor 2","body":"hola","post_date":"2026-12-11","status":"published","is_public":true}' "$BLOG/$BP3"; pj "assert d['is_public'] is False" "sigue privada"
call "editor ve borradores" 200 -b "$TMP/b" "$BLOG/$BP2"
call "página pública con blog desactivado" 200 -b "$TMP/a" -H "$J" -X PUT -d '{"active":true,"sections":{"growth":true}}' "$B/api/babies/$BID/public"
call "blog público oculto → 404" 404 "$B/api/public/$SLUG/blog"
call "entrada pública oculta → 404" 404 "$B/api/public/$SLUG/blog/$BP1"
call "foto del blog oculta → 404" 404 "$B/api/public/$SLUG/photo/$BPH"
call "activar el blog público" 200 -b "$TMP/a" -H "$J" -X PUT -d '{"active":true,"sections":{"growth":true,"blog":true}}' "$B/api/babies/$BID/public"
call "página pública trae el blog" 200 "$B/api/public/$SLUG"; pj "assert d['extras']['blog']['total']==1 and d['extras']['blog']['items'][0]['title']=='Nuestro primer paseo'" "solo la entrada publicada y pública"
call "lista pública" 200 "$B/api/public/$SLUG/blog"; pj "assert d['total']==1" "una entrada pública"
call "entrada pública" 200 "$B/api/public/$SLUG/blog/$BP1"; has 'Fuimos' "cuerpo visible"
call "publicada pero privada → 404" 404 "$B/api/public/$SLUG/blog/$BP3"
call "borrador → 404" 404 "$B/api/public/$SLUG/blog/$BP2"
call "foto de entrada pública visible" 200 "$B/api/public/$SLUG/photo/$BPH"
call "foto de entrada privada oculta" 201 -b "$TMP/a" -F "file=@$TMP/f.png" -F "post_id=$BP3" "$B/api/babies/$BID/photos"; BPH3=$(field "['id']")
call "→ 404 en público" 404 "$B/api/public/$SLUG/photo/$BPH3"
call "despublicar la entrada" 200 -b "$TMP/a" -H "$J" -X PATCH -d '{"title":"Nuestro primer paseo","body":"x","post_date":"2026-12-05","status":"draft","is_public":true}' "$BLOG/$BP1"; pj "assert d['is_public'] is False" "un borrador nunca es público"
call "ya no está en público → 404" 404 "$B/api/public/$SLUG/blog/$BP1"
call "foto ya no es pública → 404" 404 "$B/api/public/$SLUG/photo/$BPH"
call "borrar entrada con fotos" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$BLOG/$BP3"; has '"photos_deleted":1' "se borró 1 foto"
call "su foto ya no existe → 404" 404 -b "$TMP/a" "$B/api/babies/$BID/photos/$BPH3/thumb"
call "borrar entrada inexistente → 404" 404 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$BLOG/$BP3"

echo "Hora del control"
call "control con hora" 201 -b "$TMP/a" -H "$J" -d '{"date":"2026-12-01","time":"09:30","weight_kg":6}' "$B/api/babies/$BID/checkups"; CT=$(field "['id']")
call "hora inválida → 400" 400 -b "$TMP/a" -H "$J" -d '{"date":"2026-12-01","time":"25:61","weight_kg":6}' "$B/api/babies/$BID/checkups"
call "la hora vuelve en la lista" 200 -b "$TMP/a" "$B/api/babies/$BID/checkups"; pj "assert any(c['id']==$CT and c['time']=='09:30' for c in d) and any(c['time'] is None for c in d)" "hora guardada; sin hora = null"
call "quitar la hora" 200 -b "$TMP/a" -H "$J" -X PATCH -d '{"time":null}' "$B/api/babies/$BID/checkups/$CT"
call "sin hora" 200 -b "$TMP/a" "$B/api/babies/$BID/checkups"; pj "assert all(c['time'] is None for c in d if c['id']==$CT)" "hora quitada"
call "borrar control con hora" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/checkups/$CT"

echo "Hora del control programado"
call "programar con hora" 201 -b "$TMP/a" -H "$J" -d '{"enabled":true,"title":"Control con hora","due_date":"2027-06-10","due_time":"15:45","days_before":[1],"recipients":["ci@example.com"]}' "$B/api/babies/$BID/reminders"; RT=$(field "['id']"); pj "assert d['due_time']=='15:45'" "devuelve la hora"
call "hora inválida → 400" 400 -b "$TMP/a" -H "$J" -d '{"enabled":true,"title":"x","due_date":"2027-06-10","due_time":"99:99","days_before":[1],"recipients":["ci@example.com"]}' "$B/api/babies/$BID/reminders"
call "cambiar y quitar la hora" 200 -b "$TMP/a" -H "$J" -X PUT -d '{"enabled":true,"title":"Control con hora","due_date":"2027-06-10","due_time":null,"days_before":[1],"recipients":["ci@example.com"]}' "$B/api/babies/$BID/reminders/$RT"; pj "assert d['due_time'] is None" "sin hora"
call "borrar el aviso con hora" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/reminders/$RT"

echo "Notas del control programado"
call "control programado con notas" 201 -b "$TMP/a" -H "$J" -d '{"enabled":false,"title":"Pediatra","due_date":"2027-03-01","notes":"¿Sólidos?\nPreguntar por el sueño","days_before":[1],"recipients":["a@example.com"]}' "$B/api/babies/$BID/reminders"; RN=$(field "['id']"); has 'Preguntar por el sueño' "devuelve las notas"
call "listar con notas" 200 -b "$TMP/a" "$B/api/babies/$BID/reminders"; has 'Sólidos' "las notas se listan"
call "editar y quitar notas" 200 -b "$TMP/a" -H "$J" -X PUT -d '{"enabled":false,"title":"Pediatra","due_date":"2027-03-01","notes":"","days_before":[1],"recipients":["a@example.com"]}' "$B/api/babies/$BID/reminders/$RN"; has '"notes":""' "notas vacías"
call "borrar control con notas" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/reminders/$RN"

echo "Cumpleaños e invitaciones"
call "registro de una cuenta ajena" 201 -c "$TMP/c" -H "$J" -d "{\"email\":\"ajena-$RANDOM$RANDOM@example.com\",\"password\":\"$PASS\"}" "$B/api/auth/register"
call "evento sin título → 400" 400 -b "$TMP/a" -H "$J" -d '{"title":"","date":"2027-03-10"}' "$B/api/babies/$BID/events"
call "crear evento" 201 -b "$TMP/a" -H "$J" -d '{"title":"Primer añito","date":"2099-03-10","time":"16:00","place":"Casa","message":"Vengan!\nHabrá torta","theme":"mint","rsvp_deadline":"2099-03-01"}' "$B/api/babies/$BID/events"; EV=$(field "['id']")
call "invitado sin correo válido → 400" 400 -b "$TMP/a" -H "$J" -d '{"guests":[{"name":"X","email":"no"}]}' "$B/api/babies/$BID/events/$EV/guests"
call "agregar invitados" 201 -b "$TMP/a" -H "$J" -d '{"guests":[{"name":"Ana Pérez","email":"ana@example.com"},{"name":"Juan","email":"juan@example.com"}]}' "$B/api/babies/$BID/events/$EV/guests"; has '"added":2' "2 agregados"
call "correo repetido no se duplica" 201 -b "$TMP/a" -H "$J" -d '{"guests":[{"name":"Ana","email":"ANA@example.com"}]}' "$B/api/babies/$BID/events/$EV/guests"; has '"duplicated":1' "duplicado detectado"
call "detalle del evento" 200 -b "$TMP/a" "$B/api/babies/$BID/events/$EV"; GID=$(python3 -c "import json;print(json.load(open('$TMP/body'))['guests'][0]['id'])"); has 'Ana Pérez' "lista de invitados"
call "otra cuenta no ve el evento → 404" 404 -b "$TMP/c" "$B/api/babies/$BID/events/$EV"
call "enlace personal del invitado" 200 -b "$TMP/a" "$B/api/babies/$BID/events/$EV/guests/$GID/link"; TK=$(field "['url'].split('/')[-1]")
call "invitación pública" 200 "$B/api/rsvp/$TK"; has '"theme":"mint"' "devuelve el tema"; has 'Ana Pérez' "saluda al invitado"
call "token inválido → 404" 404 "$B/api/rsvp/00000000000000000000000000000000"
call "responder sin estado válido → 400" 400 -H "$J" -d '{"status":"tal vez"}' "$B/api/rsvp/$TK"
call "confirmar asistencia (3 personas)" 200 -H "$J" -d '{"status":"yes","party_size":3,"note":"Llevo postre"}' "$B/api/rsvp/$TK"
call "la respuesta llega al organizador" 200 -b "$TMP/a" "$B/api/babies/$BID/events/$EV"; pj "g=[x for x in d['guests'] if x['name']=='Ana Pérez'][0]; assert g['status']=='yes' and g['party_size']==3 and g['reply_note']=='Llevo postre'" "estado, personas y nota"
call "cambiar la respuesta a no" 200 -H "$J" -d '{"status":"no"}' "$B/api/rsvp/$TK"
call "resumen en la lista de eventos" 200 -b "$TMP/a" "$B/api/babies/$BID/events"; pj "e=d[0]; assert e['guests']==2 and e['yes']==0 and e['pending']==1" "contadores"
call "enviar invitaciones (sin SMTP en CI: no se cae)" 200 -b "$TMP/a" -H "$J" -d '{}' "$B/api/babies/$BID/events/$EV/invite"; has '"failed"' "informa los envíos fallidos"
call "notificaciones: contador y hora de referencia" 200 -b "$TMP/a" "$B/api/babies/$BID/notifications/poll"; LASTN=$(field "['last_id']"); has '"items":\[\]' "sin novedades en la primera consulta"
call "otra cuenta no ve las notificaciones → 404" 404 -b "$TMP/c" "$B/api/babies/$BID/notifications"
call "nueva respuesta de un invitado" 200 -H "$J" -d '{"status":"yes","party_size":2,"note":"Ahí estaremos"}' "$B/api/rsvp/$TK"
call "la consulta trae la notificación nueva" 200 -b "$TMP/a" "$B/api/babies/$BID/notifications/poll?after=$LASTN"; pj "assert len(d['items'])==1 and d['items'][0]['kind']=='rsvp' and 'Ana' in d['items'][0]['title'] and d['unread']>=1 and d['items'][0]['link'].startswith('/cumpleanos/')" "notificación de la respuesta"
call "historial" 200 -b "$TMP/a" "$B/api/babies/$BID/notifications"; pj "assert d['items'][0]['kind']=='rsvp' and d['items'][0]['unread'] and d['unread']>=1" "la más nueva primero y sin leer"
call "marcar como leído" 200 -b "$TMP/a" -H "$J" -d '{}' "$B/api/babies/$BID/notifications/read"
call "ya no hay sin leer" 200 -b "$TMP/a" "$B/api/babies/$BID/notifications/poll"; pj "assert d['unread']==0" "contador en 0"
call "lo leído por uno no se marca para otro (la otra cuenta del bebé)" 200 -b "$TMP/b" "$B/api/babies/$BID/notifications/poll"; pj "assert d['unread']>=1" "sigue sin leer para la otra persona"
call "otra cuenta ajena no puede marcar → 404" 404 -b "$TMP/c" -H "$J" -d '{}' "$B/api/babies/$BID/notifications/read"
call "responder lo mismo no repite la notificación" 200 -H "$J" -d '{"status":"yes","party_size":2,"note":"Ahí estaremos"}' "$B/api/rsvp/$TK"
call "sin duplicado" 200 -b "$TMP/a" "$B/api/babies/$BID/notifications/poll?after=$LASTN"; pj "assert len(d['items'])==1" "solo la primera respuesta"
call "mover la fiesta al pasado (plazo vencido)" 200 -b "$TMP/a" -H "$J" -X PATCH -d '{"title":"Primer añito","date":"2020-03-10","rsvp_deadline":"2020-03-01"}' "$B/api/babies/$BID/events/$EV"
call "responder fuera de plazo → 409" 409 -H "$J" -d '{"status":"yes"}' "$B/api/rsvp/$TK"
call "foto del evento" 201 -b "$TMP/a" -F "file=@$TMP/f.png" -F "event_id=$EV" "$B/api/babies/$BID/photos"; EPH=$(field "['id']")
call "foto en evento ajeno → 404" 404 -b "$TMP/c" -F "file=@$TMP/f.png" -F "event_id=$EV" "$B/api/babies/$BID/photos"
call "la foto está en el evento" 200 -b "$TMP/a" "$B/api/babies/$BID/events/$EV"; pj "assert len(d['photos'])==1" "1 foto"
call "la foto se sirve a la familia" 200 -b "$TMP/a" "$B/api/babies/$BID/photos/$EPH/thumb"
call "quitar invitado" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/events/$EV/guests/$GID"
call "el enlace del invitado quitado ya no sirve → 404" 404 "$B/api/rsvp/$TK"
call "eliminar evento (con fotos)" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/events/$EV"; has '"photos_deleted":1' "borró su foto"
call "la foto ya no existe → 404" 404 -b "$TMP/a" "$B/api/babies/$BID/photos/$EPH/thumb"

echo "Baby shower (embarazo)"
call "crear baby shower" 201 -b "$TMP/a" -H "$J" -d '{"kind":"babyshower","title":"Baby shower de la familia","date":"2026-01-10","place":"Casa de la abuela","theme":"butter"}' "$B/api/babies/$BID/events"; SH=$(field "['id']")
call "foto del baby shower" 201 -b "$TMP/a" -F "file=@$TMP/f.png" -F "event_id=$SH" "$B/api/babies/$BID/photos"
call "lista de baby shower con portada" 200 -b "$TMP/a" "$B/api/babies/$BID/events?kind=babyshower"; pj "assert len(d)==1 and d[0]['photos']==1 and d[0]['cover']" "1 shower con foto y portada"
call "los cumpleaños no incluyen el baby shower" 200 -b "$TMP/a" "$B/api/babies/$BID/events?kind=cumpleanos"; pj "assert all(e['kind']=='cumpleanos' for e in d)" "solo cumpleaños"
call "eliminar baby shower" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/events/$SH"

echo "Tarea programada por HTTP (cron)"
if [ -n "${CRON_TOKEN:-}" ]; then
  call "cron sin token → 401" 401 -H "$J" -d '{}' "$B/api/jobs/reminders"
  call "cron con token equivocado → 401" 401 -H "$J" -H "Authorization: Bearer incorrecto" -d '{}' "$B/api/jobs/reminders"
  call "cron con token revisa los avisos" 200 -H "$J" -H "Authorization: Bearer $CRON_TOKEN" -d '{}' "$B/api/jobs/reminders"; has '"ok":true' "responde ok"
else
  call "cron sin CRON_TOKEN configurado: la ruta no existe → 404" 404 -H "$J" -d '{}' "$B/api/jobs/reminders"
fi

echo "Login con Google (sin configurar)"
call "la configuración no expone ningún ID" 200 "$B/api/auth/config"; has '"google_client_id":null' "Google desactivado por defecto"
call "Google sin configurar → 404" 404 -H "$J" -d '{"credential":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}' "$B/api/auth/google"

echo "Portada propia"
call "subir portada propia" 201 -b "$TMP/a" -F "file=@$TMP/f.png" -F "cover=1" "$B/api/babies/$BID/photos"; CV1=$(field "['id']")
call "la portada queda fijada" 200 -b "$TMP/a" "$B/api/babies/$BID/photos"; pj "assert d['cover_photo_id']==$CV1 and all(p['id']!=$CV1 for p in d['photos'])" "es la portada y no cuenta como foto de hito"
call "se sirve en la página pública" 200 "$B/api/public/$SLUG/photo/$CV1"
call "foto suelta sin ser portada → 400" 400 -b "$TMP/a" -F "file=@$TMP/f.png" "$B/api/babies/$BID/photos"
call "cambiar portada propia" 201 -b "$TMP/a" -F "file=@$TMP/f.png" -F "cover=1" "$B/api/babies/$BID/photos"; CV2=$(field "['id']")
call "la anterior se borra → 404" 404 -b "$TMP/a" "$B/api/babies/$BID/photos/$CV1/thumb"
call "subir otra portada propia" 201 -b "$TMP/a" -F "file=@$TMP/f.png" -F "cover=1" "$B/api/babies/$BID/photos"; CV3=$(field "['id']")
call "la portada propia previa se borra → 404" 404 -b "$TMP/a" "$B/api/babies/$BID/photos/$CV2/thumb"
call "foto del hito intacta" 200 -b "$TMP/a" "$B/api/babies/$BID/photos/$PID/thumb"
call "quitar portada" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/photos/cover"
call "sin portada" 200 -b "$TMP/a" "$B/api/babies/$BID/photos"; pj "assert d['cover_photo_id'] is None" "portada vacía"
call "la portada propia se borró → 404" 404 -b "$TMP/a" "$B/api/babies/$BID/photos/$CV3/thumb"

echo "Embarazo"
call "bebé que aún no nace sin fecha → 400" 400 -b "$TMP/a" -H "$J" -d '{"name":"Luna","pregnant":true}' "$B/api/babies"
call "crear bebé por nacer (con FUR)" 201 -b "$TMP/a" -H "$J" -d '{"name":"Luna","pregnant":true,"lmp_date":"2026-08-01"}' "$B/api/babies"; PB=$(field "['id']"); has '"born":0' "queda sin nacer"
call "la lista marca el embarazo" 200 -b "$TMP/a" "$B/api/babies"; pj "assert [b for b in d if b['id']==$PB][0]['has_pregnancy']==1" "has_pregnancy"
call "embarazo: FPP = FUR + 280 días" 200 -b "$TMP/a" "$B/api/babies/$PB/pregnancy"; pj "assert d['pregnancy']['due_date']=='2027-05-08' and d['born'] is False" "fecha probable 2027-05-08"
call "controles: crear" 201 -b "$TMP/a" -H "$J" -d '{"date":"2026-12-20","time":"09:30","kind":"ecografia","title":"Ecografía","place":"Clínica"}' "$B/api/babies/$PB/pregnancy/visits"; VID=$(field "['id']")
call "controles: tipo inválido → 400" 400 -b "$TMP/a" -H "$J" -d '{"date":"2026-12-20","kind":"x"}' "$B/api/babies/$PB/pregnancy/visits"
call "controles: editar" 200 -b "$TMP/a" -H "$J" -X PATCH -d '{"date":"2026-12-21","time":"","kind":"control"}' "$B/api/babies/$PB/pregnancy/visits/$VID"
call "medición de peso" 201 -b "$TMP/a" -H "$J" -d '{"date":"2026-12-01","weight_kg":66.5,"belly_cm":88,"bp":"110/70"}' "$B/api/babies/$PB/pregnancy/measures"
call "medición vacía → 400" 400 -b "$TMP/a" -H "$J" -d '{"date":"2026-12-01"}' "$B/api/babies/$PB/pregnancy/measures"
call "entrada del diario" 201 -b "$TMP/a" -H "$J" -d '{"date":"2026-12-02","mood":"feliz","symptoms":"Náuseas, Cansancio","note":"Primer día de pataditas"}' "$B/api/babies/$PB/pregnancy/entries"
call "sesión de pataditas" 201 -b "$TMP/a" -H "$J" -d '{"started":"2026-12-02T20:00","minutes":30,"count":10}' "$B/api/babies/$PB/pregnancy/kicks"
call "contracción" 201 -b "$TMP/a" -H "$J" -d '{"start":"2026-12-02T21:00","seconds":60}' "$B/api/babies/$PB/pregnancy/contractions"
call "bolso en lote" 201 -b "$TMP/a" -H "$J" -d '{"items":[{"grp":"mama","item":"Pantuflas"},{"grp":"bebe","item":"Gorro"}]}' "$B/api/babies/$PB/pregnancy/bag/bulk"
call "listar embarazo" 200 -b "$TMP/a" "$B/api/babies/$PB/pregnancy"; pj "assert d['visits'][0]['date']=='2026-12-21' and d['visits'][0]['time'] is None and d['measures'][0]['weight_kg']==66.5 and d['kicks'][0]['count']==10 and len(d['bag'])==2 and d['entries'][0]['mood']=='feliz'" "datos devueltos"
BG=$(python3 -c "import json;print(json.load(open('$TMP/body'))['bag'][0]['id'])")
call "marcar ítem del bolso" 200 -b "$TMP/a" -H "$J" -X PATCH -d '{"done":true}' "$B/api/babies/$PB/pregnancy/bag/$BG"
call "foto de la panza" 201 -b "$TMP/a" -F "file=@$TMP/f.png" -F "belly=1" -F "belly_date=2026-12-01" "$B/api/babies/$PB/photos"; BP=$(field "['id']")
call "foto de panza sin fecha → 400" 400 -b "$TMP/a" -F "file=@$TMP/f.png" -F "belly=1" "$B/api/babies/$PB/photos"
call "la foto aparece en el embarazo" 200 -b "$TMP/a" "$B/api/babies/$PB/pregnancy"; pj "assert d['belly'][0]['belly_date']=='2026-12-01'" "foto de panza listada"
call "otra cuenta no ve el embarazo → 404" 404 -b "$TMP/b" "$B/api/babies/$PB/pregnancy"
call "otra cuenta no escribe → 404" 404 -b "$TMP/b" -H "$J" -d '{"start":"2026-12-02T21:00","seconds":60}' "$B/api/babies/$PB/pregnancy/contractions"
call "borrar contracciones" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$PB/pregnancy/contractions"
call "borrar control" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$PB/pregnancy/visits/$VID"
call "registrar embarazo en bebé sin configurar → 400" 400 -b "$TMP/a" -H "$J" -d '{"date":"2026-12-01","kind":"control"}' "$B/api/babies/$BID/pregnancy/visits"
call "nacimiento en el futuro → 400" 400 -b "$TMP/a" -H "$J" -d '{"birth_date":"2099-01-01"}' "$B/api/babies/$PB/pregnancy/born"
call "¡nació!" 200 -b "$TMP/a" -H "$J" -d '{"birth_date":"2026-12-10"}' "$B/api/babies/$PB/pregnancy/born"
call "ahora figura como nacido" 200 -b "$TMP/a" "$B/api/babies"; pj "x=[b for b in d if b['id']==$PB][0]; assert x['born']==1 and x['birth_date'].startswith('2026-12-10') and x['has_pregnancy']==1" "born=1 y conserva el embarazo"

echo "Borrado"
call "borrar hito (con sus fotos)" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/milestones/$MID"; has '"photos_deleted":1' "se eliminó 1 foto"
call "foto ya no existe → 404" 404 -b "$TMP/a" "$B/api/babies/$BID/photos/$PID/thumb"
call "borrar control" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/checkups/$CID"

echo "Eliminar un bebé"
call "crear bebé por error" 201 -b "$TMP/a" -H "$J" -d '{"name":"Por Error","birth_date":"2026-01-01"}' "$B/api/babies"; XB=$(field "['id']")
call "hito del bebé por error" 201 -b "$TMP/a" -H "$J" -d '{"date":"2026-02-01","title":"x"}' "$B/api/babies/$XB/milestones"; XM=$(field "['id']")
call "foto del bebé por error" 201 -b "$TMP/a" -F "file=@$TMP/f.png" -F "milestone_id=$XM" "$B/api/babies/$XB/photos"; XP=$(field "['id']")
call "otra cuenta no puede eliminarlo → 404" 404 -b "$TMP/b" -H "$J" -X DELETE -d '{"confirm":"Por Error"}' "$B/api/babies/$XB"
call "sin el nombre exacto → 400" 400 -b "$TMP/a" -H "$J" -X DELETE -d '{"confirm":"otro"}' "$B/api/babies/$XB"
call "sin confirmación → 400" 400 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$XB"
call "eliminar bebé" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{"confirm":"Por Error"}' "$B/api/babies/$XB"
call "el bebé ya no existe → 404" 404 -b "$TMP/a" "$B/api/babies/$XB/milestones"
call "su foto tampoco → 404" 404 -b "$TMP/a" "$B/api/babies/$XB/photos/$XP/thumb"
call "los demás bebés siguen" 200 -b "$TMP/a" "$B/api/babies/$BID/milestones"

echo
if [ "$FAILS" -eq 0 ]; then echo "TODO OK"; else echo "FALLARON $FAILS comprobaciones"; exit 1; fi
