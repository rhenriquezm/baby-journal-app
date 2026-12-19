import html
OUT='docs/img/'
FONT="font-family=\"'Google Sans','Segoe UI',Helvetica,Arial,sans-serif\""
C={'lilac':('#E9E1FB','#4B3F94'),'mist':('#DDEFFC','#245B80'),'pink':('#FFDCE7','#94304F'),'mint':('#D7F2E6','#1F6049'),'peach':('#FFE3D3','#8A4220'),'butter':('#FFF1C2','#7A5A00'),'brand':('#5A67D8','#FFFFFF'),'sand':('#F6F0FB','#2E3445')}
e=html.escape
def wrap(w,h,body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" {FONT}><rect width="{w}" height="{h}" fill="#FFFAF5"/>{body}</svg>'

# ───────── Esquema de BD ─────────
T={}
def table(name,x,y,w,cols,col,key=None):
    bg,ink=C[col]; h=34+len(cols)*21+10
    T[name]=(x,y,w,h)
    s=f'<g><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="#fff" stroke="{ink}" stroke-opacity=".35" stroke-width="1.5"/>'
    s+=f'<path d="M{x},{y+34} V{y+14} a14,14 0 0 1 14,-14 H{x+w-14} a14,14 0 0 1 14,14 V{y+34} Z" fill="{bg}"/>'
    s+=f'<text x="{x+14}" y="{y+23}" font-size="15" font-weight="700" fill="{ink}">{e(name)}</text>'
    for i,c in enumerate(cols):
        fk=c.startswith('→'); pk=c.startswith('#')
        t=c.lstrip('→#')
        wgt='700' if pk else '400'
        col2='#5A67D8' if fk else '#2E3445'
        pre='🔑 ' if False else ''
        s+=f'<text x="{x+14}" y="{y+34+21*(i+1)-5}" font-size="12.5" font-weight="{wgt}" fill="{col2}">{"↗ " if fk else ""}{e(t)}</text>'
    return s+'</g>'
def link(a,b,fa='b',fb='t'):
    def pt(n,f):
        x,y,w,h=T[n]
        return {'t':(x+w/2,y),'b':(x+w/2,y+h),'l':(x,y+h/2),'r':(x+w,y+h/2)}[f]
    (x1,y1),(x2,y2)=pt(a,fa),pt(b,fb)
    if fa in 'bt': d=f'M{x1},{y1} C{x1},{(y1+y2)/2} {x2},{(y1+y2)/2} {x2},{y2}'
    else: d=f'M{x1},{y1} C{(x1+x2)/2},{y1} {(x1+x2)/2},{y2} {x2},{y2}'
    return f'<path d="{d}" fill="none" stroke="#9A8FCB" stroke-width="2"/><circle cx="{x2}" cy="{y2}" r="4.5" fill="#9A8FCB"/>'
parts=[]
W=1800
parts.append(f'<text x="40" y="52" font-size="28" font-weight="700" fill="#2E3445">Esquema de la base de datos</text><text x="40" y="78" font-size="14" fill="#5E6578">Diario de un bebé · MySQL 8 · todo cuelga de «babies» (al borrar un bebé se borra en cascada lo suyo)</text>')
y2=590
lines=[('users','memberships','r','l'),('memberships','babies','r','l'),('users','sessions','b','t'),
 ('babies','public_pages','r','l'),('babies','unsubscribes','r','l'),('babies','relatives','r','l'),
 ('babies','milestones','b','t'),('babies','blog_posts','b','t'),('babies','events','b','t'),('babies','checkups','b','t'),('babies','reminders','b','t'),
 ('checkups','reminders','r','l'),('reminders','reminder_sends','b','t'),
 ('milestones','photos','b','t'),('blog_posts','photos','b','t'),('events','photos','b','t'),('events','event_guests','b','t')]
T.clear()
parts2=[parts[0]]
def reg(*a,**k): return table(*a,**k)
tabs=[
 ('users',40,120,250,['#id','email (único)','password_hash','google_sub','created_at'],'lilac'),
 ('sessions',40,310,250,['#id (token)','→user_id','expires_at'],'lilac'),
 ('audit_log',40,430,250,['user_id','action','entity','ip'],'lilac'),
 ('memberships',360,170,250,['→user_id','→baby_id','role: owner/editor/viewer'],'lilac'),
 ('babies',700,270,320,['#id','name','birth_date','born  (0 = aún no nace)','sex · cover_photo_id','datos de nacimiento (lugar, hora,','peso, talla, cabeza, semanas, notas)'],'mist'),
 ('public_pages',1120,125,250,['→baby_id (único)','slug (único)','sections (JSON)','active'],'mist'),
 ('unsubscribes',1120,270,250,['→baby_id','email'],'butter'),
 ('relatives',1120,400,250,['#id','→baby_id','relation · name · sex','note · photo_file'],'mist'),
 ('sleep_sessions',1480,125,270,['#id','→baby_id','kind: night / nap','start_at · end_at','wakings · note'],'mist'),
 ('pregnancies',1480,300,270,['→baby_id (1 por bebé)','due_date · lmp_date','pre_weight_kg'],'mint'),
 ('pregnancy_* (6 tablas)',1480,435,270,['→baby_id en todas:','visits (controles, ecografías)','measures (peso, vientre, presión)','entries (diario del ánimo)','kicks (pataditas)','contractions · bag (bolso)'],'mint'),
 ('milestones',40,y2,250,['#id','→baby_id','date · title','note · category','is_public'],'mist'),
 ('blog_posts',330,y2,250,['#id','→baby_id','title · body','post_date · status','is_public · tags'],'mist'),
 ('events',620,y2,270,['#id','→baby_id','kind: cumpleanos / babyshower','title · date · time','place · address · message','theme · rsvp_deadline'],'peach'),
 ('checkups',930,y2,250,['#id','→baby_id','date · time','weight_kg · height_cm','head_cm · notes'],'mist'),
 ('reminders',1220,y2,250,['#id','→baby_id','→checkup_id (opcional)','title · due_date · due_time','notes · days_before','recipients · enabled'],'butter'),
 ('reminder_sends',1220,y2+190,250,['→reminder_id','days_before','sent_at'],'butter'),
 ('photos',200,y2+220,400,['#id','→baby_id','file · thumb · featured · is_public','→milestone_id   (foto de un hito)','→post_id   (foto del blog)','→event_id   (cumpleaños / baby shower)','belly_date   (foto de la panza)'],'pink'),
 ('event_guests',660,y2+220,270,['#id','→event_id','name · email','token (único: su enlace)','status: pending/yes/maybe/no','party_size · reply_note','invited_at · responded_at'],'peach'),
]
tsv=[table(*t) for t in tabs]
body=''
for a,b,fa,fb in lines+[('pregnancies','pregnancy_* (6 tablas)','b','t')]: body+=link(a,b,fa,fb)
bx,by,bw,bh=T['babies']
def bus(n):
    x,y,w,h=T[n]; ty=y+h/2
    return f'<path d="M{bx+bw*0.75},{by} V102 H1772 V{ty} H{x+w}" fill="none" stroke="#9A8FCB" stroke-width="2"/><circle cx="{x+w}" cy="{ty}" r="4.5" fill="#9A8FCB"/>'
body+=bus('sleep_sessions')+bus('pregnancies')
leg='<g transform="translate(40,1010)">'
for i,(k,l) in enumerate([('lilac','Cuentas y acceso'),('mist','Bebé y su historia'),('pink','Fotos'),('mint','Embarazo'),('peach','Fiestas'),('butter','Avisos y bajas')]):
    leg+=f'<rect x="{i*200}" y="0" width="22" height="22" rx="7" fill="{C[k][0]}" stroke="{C[k][1]}" stroke-opacity=".4"/><text x="{i*200+30}" y="16" font-size="14" fill="#2E3445">{l}</text>'
leg+='<text x="0" y="52" font-size="13" fill="#5E6578">Las líneas unen cada tabla con la que la contiene (↗ = clave foránea). Una foto pertenece a un hito, a una entrada del blog, a un evento, o es foto de panza.</text></g>'
open(OUT+'esquema-bd.svg','w').write(wrap(W,1100,parts[0]+body+''.join(tsv)+leg))

# ───────── Arquitectura ─────────
def box(x,y,w,h,col,title,lines=(),r=18,tsz=17):
    bg,ink=C[col]
    s=f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{bg}" stroke="{ink}" stroke-opacity=".35" stroke-width="1.5"/>'
    s+=f'<text x="{x+w/2}" y="{y+30}" text-anchor="middle" font-size="{tsz}" font-weight="700" fill="{ink}">{e(title)}</text>'
    for i,l in enumerate(lines): s+=f'<text x="{x+w/2}" y="{y+54+i*20}" text-anchor="middle" font-size="13.5" fill="{ink}">{e(l)}</text>'
    return s
def arrow(x1,y1,x2,y2,label='',dash=False,lx=None,ly=None):
    d=' stroke-dasharray="7 6"' if dash else ''
    s=f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#5A67D8" stroke-width="2.5"{d} marker-end="url(#ah)"/>'
    if label: s+=f'<text x="{lx if lx is not None else (x1+x2)/2+10}" y="{ly if ly is not None else (y1+y2)/2}" font-size="13" fill="#4A56BD" font-weight="600">{e(label)}</text>'
    return s
a='<defs><marker id="ah" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,0 L10,5 L0,10 Z" fill="#5A67D8"/></marker></defs>'
a+='<text x="40" y="52" font-size="28" font-weight="700" fill="#2E3445">Arquitectura</text><text x="40" y="78" font-size="14" fill="#5E6578">Diario de un bebé · una sola app Node que sirve el cliente y la API, sobre un hosting cPanel</text>'
# navegador
a+=box(560,110,520,96,'sand','Navegador (móvil o escritorio)',['React 19 · Vite · Tailwind 4 · react-router','Invitados y página pública: sin cuenta, solo con su enlace'])
a+=arrow(820,206,820,262,'HTTPS · cookie de sesión «sid»',lx=840,ly=240)
# hosting
a+='<rect x="40" y="262" width="1480" height="440" rx="26" fill="#fff" stroke="#9A8FCB" stroke-width="2" stroke-dasharray="3 0"/><text x="64" y="294" font-size="15" font-weight="700" fill="#4B3F94">HOSTING cPanel (diario.saldev.cl)</text>'
a+=box(70,320,230,90,'lilac','Apache + .htaccess',['HTTPS forzado','cabeceras y CSP'])
a+=arrow(300,365,350,365)
a+=box(350,320,230,90,'lilac','Passenger',['mantiene viva la app','se reinicia con tmp/restart.txt'])
a+=arrow(580,365,630,365)
a+=box(630,320,860,350,'mist','Node 24 · Express 5  (server/app.js)',[],tsz=18)
# módulos
mods=[('auth','sesión, Google, contraseña'),('babies','hitos, controles, familia, avisos'),('photos','subida y entrega de fotos'),('sleep','rutina de sueño'),('blog','entradas'),('pregnancy','embarazo y herramientas'),('events','fiestas e invitaciones'),('rsvp','confirmaciones (público)'),('public','página pública')]
for i,(n,d) in enumerate(mods):
    cx=655+(i%3)*280; cy=385+(i//3)*72
    a+=f'<rect x="{cx}" y="{cy}" width="262" height="58" rx="12" fill="#fff" stroke="#245B80" stroke-opacity=".3"/><text x="{cx+14}" y="{cy+24}" font-size="14.5" font-weight="700" fill="#245B80">/api/{n}</text><text x="{cx+14}" y="{cy+44}" font-size="12.5" fill="#5E6578">{e(d)}</text>'
a+='<text x="655" y="618" font-size="13" fill="#245B80">Middlewares: helmet (CSP) · límites de intentos · validación con zod · roles por bebé (owner / editor / viewer)</text>'
a+='<text x="655" y="640" font-size="13" fill="#245B80">También sirve el cliente compilado (client/dist) y aplica las migraciones SQL al arrancar</text>'
# cron
a+=box(70,470,510,110,'butter','Cron cada 15 minutos',['node server/jobs/sendReminders.js','envía los avisos de controles (con sus notas)','sin repetir envíos'])
a+=arrow(580,525,630,525)
# externos
a+=box(40,760,330,100,'mint','MySQL 8',['usuarios, bebés, hitos, sueño, embarazo,','eventos… (24 tablas)'])
a+=box(430,760,330,100,'pink','Disco: storage/',['fotos y miniaturas, FUERA de la carpeta web','solo se entregan por la API con permiso'])
a+=box(820,760,330,100,'peach','Servidor SMTP',['avisos de controles','invitaciones a fiestas'])
a+=box(1210,760,310,100,'sand','Google',['verificación del login','con Google (opcional)'])
a+=arrow(900,670,205,760,'mysql2',lx=330,ly=715)
a+=arrow(960,670,595,760,'sharp',lx=640,ly=718)
a+=arrow(1060,670,985,760,'nodemailer',lx=1010,ly=722)
a+=arrow(1240,670,1365,760,'token',lx=1375,ly=725,dash=True)
# CI/CD
a+='<text x="40" y="918" font-size="19" font-weight="700" fill="#2E3445">Despliegue: cada «git push» a main</text>'
steps=[('1','Pruebas','sintaxis · unitarias','mist'),('2','Compilar','el cliente (Vite)','mist'),('3','Prueba de humo','API contra MySQL 8 real\n(más de 350 comprobaciones)','mist'),('4','Subir por FTP','cliente + servidor\n(sin .env ni fotos)','butter'),('5','Reiniciar','Passenger · migraciones\ny GET /api/health','mint')]
for i,(n,t,d,c) in enumerate(steps):
    x=40+i*300
    a+=box(x,940,262,104,c,f'{n}. {t}',d.split('\n'),tsz=16)
    if i<4: a+=arrow(x+262,992,x+300,992)
a+='<text x="40" y="1082" font-size="13" fill="#5E6578">La configuración real (.env: base de datos, SMTP, claves) vive solo en el servidor; el despliegue nunca la lee, la sube ni la reemplaza.</text>'
open(OUT+'arquitectura.svg','w').write(wrap(1560,1110,a))
