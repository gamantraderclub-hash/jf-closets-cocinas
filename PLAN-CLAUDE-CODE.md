# Plan de migración — JF Clósets y Cocinas → Supabase + Android

Plan ejecutable para abrir **Claude Code** en el repo actual (`jf-closet-cocinas`) y migrar la app de localStorage a Supabase + empaquetar como app Android para José Ferney + 5 empleados.

**Duración estimada:** 8-12 horas de trabajo de Claude Code + tu revisión, repartidas en 2 semanas.

---

## Archivos que necesitás tener a mano

En la carpeta donde corras Claude Code, dejá estos archivos disponibles para referenciarlos:

- `schema.sql` — el esquema de Supabase
- `migracion-localstorage.js` — script para que José exporte sus datos actuales
- `edge-function-claude.ts` — la función server-side del asistente IA
- `PLAN-CLAUDE-CODE.md` — este archivo
- `jf-backup-YYYY-MM-DD.json` — el export de localStorage de José (cuando lo tengas)

---

## FASE 0 — Setup de Supabase (manual, 30 min)

Esto lo hacés vos, no Claude Code:

1. Crear cuenta gratis en https://supabase.com
2. **New project** → nombre `jf-closet`, contraseña fuerte para Postgres, región **South America (São Paulo)** por latencia desde Colombia
3. Esperar 2 minutos a que termine de aprovisionar
4. **SQL Editor → New query** → pegar TODO `schema.sql` → **Run**
5. Verificar en **Table Editor** que aparezcan las ~19 tablas
6. **Authentication → Providers**:
   - Email: habilitado, "Confirm email" **desactivado** (uso interno, no hace falta)
   - Google: habilitado (necesitás crear OAuth credentials en Google Cloud Console — instrucciones en https://supabase.com/docs/guides/auth/social-login/auth-google)
7. **Storage → Create bucket**:
   - `contratos` (Private)
   - `disenos` (Private)
   - `logos` (Public)
8. Volver a SQL Editor y ejecutar las políticas de storage que están comentadas al final de `schema.sql`
9. **Settings → API**: copiar `Project URL` y `anon public key` — los vas a necesitar
10. **Settings → Edge Functions → Manage secrets** → agregar `ANTHROPIC_API_KEY` con tu key real de console.anthropic.com

---

## FASE 1 — Preparar el frontend (1-2 horas)

> **Prompt para Claude Code:**
>
> ```
> Estoy migrando esta app de localStorage a Supabase. Antes de migrar
> módulos, necesito que hagas estos cambios preparatorios:
>
> 1. Actualizar package.json:
>    - Agregar dependencies: @supabase/supabase-js@^2.45.0
>    - Agregar dependencies: react-router-dom@^6.28.0
>    - Quitar el modal de "Configurar API key" del asistente IA si está
>      en un archivo aislado (lo vamos a reemplazar)
>
> 2. Crear archivo .env.local en la raíz con:
>    VITE_SUPABASE_URL=<le pego yo>
>    VITE_SUPABASE_ANON_KEY=<le pego yo>
>
> 3. Crear .env.example con las mismas variables vacías
>
> 4. Agregar .env.local al .gitignore
>
> 5. Crear src/lib/supabase.js con el cliente inicializado leyendo de
>    import.meta.env
>
> 6. Correr npm install y confirmar que el build sigue verde
>    (npm run build).
>
> No toques aún ningún módulo de negocio.
> ```

Después vos pegás las dos variables en `.env.local`.

---

## FASE 2 — Auth + pantalla de login (2-3 horas)

> **Prompt para Claude Code:**
>
> ```
> Voy a agregar autenticación con Supabase a esta app. Requerimientos:
>
> 1. Crear src/contexts/AuthContext.jsx con:
>    - estado: user, profile (con role), loading
>    - escucha onAuthStateChange de supabase
>    - carga el profile asociado al usuario logueado
>    - expone helpers: signInWithPassword, signInWithGoogle, signOut,
>      redeemInvitation(code, nombre) — esta última llama a la RPC
>      `redeem_invitation` de Supabase
>
> 2. Crear src/components/auth/LoginScreen.jsx con 3 tabs:
>    - Email + contraseña (para José/admin)
>    - "Continuar con Google" (botón)
>    - "Tengo un código de invitación" — pide código + nombre,
>      llama a redeemInvitation, luego pide email/password para
>      crear cuenta o vincular Google
>
>    UI estilo Tailwind, manteniendo la tipografía Plus Jakarta Sans
>    que ya usa la app. Logo de JF visible.
>
> 3. Crear src/components/auth/ProtectedRoute.jsx que envuelva el
>    layout principal. Si no hay user → muestra LoginScreen. Si hay
>    user pero profile.role === 'lectura' → muestra mensaje "Tu cuenta
>    está pendiente de aprobación por el administrador".
>
> 4. Envolver toda la app en AuthProvider en src/main.jsx
>
> 5. En el sidebar agregar:
>    - Nombre del usuario y su rol
>    - Botón "Cerrar sesión" abajo
>
> 6. Si profile.role !== 'owner' && 'admin', NO mostrar en el sidebar:
>    - Nómina
>    - Contratos PDF
>    - Cotización rápida
>    - Sección de Presupuesto que muestre utilidad/costo
>
>    Hacelo con una constante VISIBILIDAD_POR_ROL en src/config/permisos.js
>
> Probá el flujo: registrar a José con email/password, ir a SQL Editor
> de Supabase y hacer manualmente:
>   UPDATE profiles SET role='owner' WHERE id='<su-id>';
> Después cerrar sesión y volver a entrar — debería verse como owner.
> ```

---

## FASE 3 — Importar los datos de José (1 hora)

Antes de migrar los módulos, importamos el backup de José.

1. José abre su app actual en el navegador, abre DevTools (F12), pega `migracion-localstorage.js` en la consola, te pasa el JSON resultante
2. Lo guardás como `jf-backup.json` en la raíz del proyecto

> **Prompt para Claude Code:**
>
> ```
> Tengo un archivo jf-backup.json con todos los datos de José exportados
> de localStorage. Quiero migrarlos a Supabase.
>
> 1. Leé jf-backup.json y mostrame un resumen: qué claves hay,
>    cuántos elementos por cada una, qué shape tienen.
>
> 2. Creá un script scripts/importar-backup.mjs que:
>    - Lea jf-backup.json
>    - Use @supabase/supabase-js con la SERVICE ROLE KEY (que yo te paso
>      por variable de entorno SUPABASE_SERVICE_ROLE_KEY — NO la pongas
>      en el repo)
>    - Mapee cada array de localStorage a su tabla correspondiente:
>        proyectos → proyectos + abonos
>        clientes → clientes
>        agenda → eventos_agenda
>        tareas → tareas
>        inventario → inventario
>        empleados → empleados
>        nomina → nomina
>        presupuestos → presupuestos + presupuesto_items
>        contratos → contratos
>        cotizaciones → cotizaciones
>        despiece → despiece
>        chats_ia → chats_ia
>    - Maneje los IDs: si los originales no son UUIDs, generá UUIDs
>      nuevos y mantené un mapa para preservar las relaciones (ej:
>      abono.proyecto_id debe apuntar al UUID nuevo del proyecto)
>    - Imprima un resumen al final: "Insertados: X proyectos, Y abonos,
>      ..."
>
> Antes de correr, mostrame el plan de mapeo basado en lo que viste en
> el JSON para que yo valide.
> ```

Vos validás el mapeo antes de correr el script. Después corrés:

```bash
SUPABASE_SERVICE_ROLE_KEY=eyJ... node scripts/importar-backup.mjs
```

---

## FASE 4 — Migrar los 12 módulos a Supabase (4-6 horas)

Acá Claude Code hace el trabajo pesado, **un módulo a la vez**, no todos juntos. Patrón:

> **Prompt-base (repetí para cada módulo):**
>
> ```
> Migrá el módulo de PROYECTOS de localStorage a Supabase.
>
> Reglas:
> 1. NO cambies la UI ni la UX visible — el usuario no debe notar
>    diferencia
> 2. Reemplazá todas las lecturas de localStorage por queries a
>    supabase.from('proyectos')
> 3. Reemplazá las escrituras por insert/update/delete
> 4. Usá la vista `proyectos_con_saldo` cuando necesites mostrar saldo
> 5. Manejá loading states (spinner mientras carga) y errores (toast)
> 6. Si el módulo tenía useState con array → cambialo por useEffect que
>    haga fetch al montar, más subscripción realtime opcional con
>    supabase.channel(...).on('postgres_changes', ...)
> 7. Mantené el caché en localStorage como fallback offline:
>    al hacer fetch exitoso, guardá en localStorage['cache_proyectos'];
>    si el fetch falla, leé de ahí
>
> Después de migrarlo:
> - Corré npm run build para verificar que compila
> - Mostrame qué archivos tocaste
> - Esperá mi aprobación antes de pasar al siguiente módulo
> ```

**Orden recomendado** (de menos a más complejo, así Claude Code agarra el patrón):

1. **Clientes** (más simple, sin dependencias)
2. **Inventario** (CRUD puro)
3. **Tareas** (con `asignado_a` → joins con profiles)
4. **Agenda** (fechas, joins con clientes/proyectos)
5. **Proyectos** + **Abonos** (núcleo)
6. **Presupuestos** + items (con lógica de utilidad oculta por rol)
7. **Contratos PDF** (con Supabase Storage para el PDF)
8. **Cotizaciones rápidas**
9. **Despiece**
10. **Diseño 3D** (con Storage para imágenes)
11. **Empleados** + **Nómina** (solo admin)
12. **Dashboard** (queries agregadas) — al final porque depende de todo lo demás

---

## FASE 5 — Asistente IA por Edge Function (1 hora)

> **Prompt para Claude Code:**
>
> ```
> Voy a reemplazar el modal de API key del asistente IA por una llamada
> server-side a una Edge Function de Supabase.
>
> 1. En el componente del asistente IA, quitá:
>    - El modal "Configurar IA"
>    - Cualquier lectura de localStorage de la API key
>    - El header dangerous-direct-browser-access
>    - La llamada directa a api.anthropic.com
>
> 2. Reemplazá la llamada por:
>      const { data, error } = await supabase.functions.invoke('chat-ia', {
>        body: { messages, system: 'Sos un asistente para...' }
>      });
>    El system prompt es el mismo que usaba antes (manejo de ventas,
>    WhatsApp, marketing).
>
> 3. Si error.status === 429 → mostrar "Llegaste al límite diario"
>    Si error.status === 403 → mostrar "Sin permisos"
>
> 4. Mostrá el contador `data._meta.uso_hoy / data._meta.limite_diario`
>    al final del chat (ej: "12/100 hoy").
>
> 5. Mantené el modo plantillas offline tal cual está — ese sigue
>    funcionando sin red.
>
> 6. El chat se guarda en chats_ia con persistencia entre dispositivos
>    (reemplaza el localStorage actual del chat).
> ```

Después vos hacés el deploy de la Edge Function:

```bash
npm install -g supabase
supabase login
supabase link --project-ref <tu-project-ref>
mkdir -p supabase/functions/chat-ia
cp edge-function-claude.ts supabase/functions/chat-ia/index.ts
supabase functions deploy chat-ia
```

---

## FASE 6 — Capacitor + Android (2-3 horas)

> **Prompt para Claude Code:**
>
> ```
> Quiero empaquetar la app como app Android usando Capacitor.
>
> 1. Instalá @capacitor/core @capacitor/cli @capacitor/android
>
> 2. Inicializá Capacitor:
>      npx cap init "JF Clósets" com.jfcloset.app --web-dir=dist
>
> 3. Configurá capacitor.config.json:
>    - server.androidScheme: 'https'
>    - splash screen con el logo de JF
>    - statusBar con color del brand
>
> 4. Instalá plugins útiles:
>    - @capacitor/camera (para módulo 3D)
>    - @capacitor/filesystem (guardar PDFs en el dispositivo)
>    - @capacitor/share (compartir nativo a WhatsApp)
>    - @capacitor/push-notifications (recordatorios de agenda)
>    - @capacitor/preferences (caché offline mejor que localStorage)
>
> 5. En el módulo de Diseño 3D, reemplazá el input file por:
>      import { Camera, CameraResultType } from '@capacitor/camera';
>      const photo = await Camera.getPhoto({
>        resultType: CameraResultType.Uri,
>        source: CameraSource.Camera
>      });
>    Mantené un fallback con input file si Capacitor.isNativePlatform()
>    es false (para que siga funcionando como webapp en escritorio).
>
> 6. En el módulo de Contratos, después de generar el PDF:
>      import { Share } from '@capacitor/share';
>      await Share.share({ url: pdfPath, title: 'Contrato' });
>    Para WhatsApp, en vez de wa.me usá Share nativo.
>
> 7. Agregar a package.json scripts:
>      "android:build": "npm run build && npx cap sync android",
>      "android:open": "npx cap open android"
>
> 8. Correr:
>      npm run build
>      npx cap add android
>      npm run android:build
>      npm run android:open
>
>    Esto abre Android Studio. Para hacer el primer APK de prueba:
>    Build → Build APK(s) → ubicar el APK generado.
> ```

### Distribución a los 6 usuarios (sin Play Store)

Para uso interno conviene saltarse Play Store ($25 USD) y distribuir el APK directo:

1. Cada uno de los 6 usuarios (José + 5 empleados) habilita "Instalar apps de fuentes desconocidas" en su Android
2. Vos les pasás el APK por WhatsApp o lo subís a un Drive compartido
3. Cuando saques actualizaciones, generás nuevo APK y lo redistribuís igual

Si más adelante querés actualizaciones automáticas, opciones:
- **Play Store closed track** ($25 USD una vez, solo los 6 invitados con sus emails ven la app)
- **Firebase App Distribution** (gratis, hecho para distribución interna)

---

## Checklist final antes de entregar a José

- [ ] José se logueó con email/password y vio sus datos migrados
- [ ] Generaste 5 códigos de invitación y los 5 empleados se registraron correctamente
- [ ] Probaste que un empleado **NO** ve Nómina ni Contratos
- [ ] Probaste el asistente IA — responde y cuenta consultas correctamente
- [ ] El APK instala en al menos 2 celulares Android distintos
- [ ] La cámara funciona en el módulo 3D desde el celular
- [ ] Generaste un contrato PDF, se guardó en Storage, se compartió por WhatsApp nativo
- [ ] Modo offline: desconectaste internet en el celular y aún ves los proyectos cacheados

---

## Si algo falla — patrones de debug con Claude Code

- **RLS bloquea queries:** abrí SQL Editor de Supabase, corré la query directamente con `auth.uid()` simulado para ver qué policy está bloqueando
- **Build de Android falla:** casi siempre es versión de Gradle o JDK. Claude Code sabe debuggear esto pedile `dame el log completo del error`
- **Edge Function devuelve 401:** el JWT del usuario expiró o no se está pasando bien. Verificá `supabase.auth.getSession()` en el cliente
- **Datos no aparecen después de importar:** revisá las políticas RLS — si tu usuario importador no tiene un profile con rol owner/admin, no va a ver nada aunque exista en la DB

---

**Cuando termines cada fase, volvé acá conmigo con el resumen de qué hizo Claude Code y qué dudas quedaron. Yo te ayudo con decisiones, revisión y los pegues que requieran pensar.**
