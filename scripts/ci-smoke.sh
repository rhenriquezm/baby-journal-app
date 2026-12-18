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
call "crear hito" 201 -b "$TMP/a" -H "$J" -d '{"date":"2026-12-03","title":"Primera sonrisa"}' "$B/api/babies/$BID/milestones"; MID=$(field "['id']")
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
call "foto no destacada oculta sin álbum → 404" 404 "$B/api/public/$SLUG/photo/$PID2"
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
call "vista previa ajena → 404" 404 -b "$TMP/b" "$B/api/babies/$BID/public/preview"
call "solo el dueño cambia secciones (otra cuenta → 404)" 404 -b "$TMP/b" -H "$J" -X PUT -d '{"active":true,"sections":{"growth":true}}' "$B/api/babies/$BID/public"
call "pausar página" 200 -b "$TMP/a" -H "$J" -X PUT -d '{"active":false,"sections":{"growth":true,"family":true}}' "$B/api/babies/$BID/public"
call "pausada oculta fotos de familiares" 404 "$B/api/public/$SLUG/relative/$PR/photo"
call "limpieza" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/photos/$PID2"
call "limpieza familiar" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/relatives/$PR"

echo "Borrado"
call "borrar hito (con sus fotos)" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/milestones/$MID"; has '"photos_deleted":1' "se eliminó 1 foto"
call "foto ya no existe → 404" 404 -b "$TMP/a" "$B/api/babies/$BID/photos/$PID/thumb"
call "borrar control" 200 -b "$TMP/a" -H "$J" -X DELETE -d '{}' "$B/api/babies/$BID/checkups/$CID"

echo
if [ "$FAILS" -eq 0 ]; then echo "TODO OK"; else echo "FALLARON $FAILS comprobaciones"; exit 1; fi
