# Notas de deuda técnica — JF Clósets y Cocinas

Archivo vivo donde se anotan hallazgos durante la migración Supabase. **No se arreglan en el momento** — se atacan en una pasada separada al final de la migración para no contaminar commits de las fases.

Formato: cada entrada tiene fecha, fase en la que se detectó, severidad, y propuesta de fix.

---

## Fase 1 — 2026-05-19

### 1. Vulnerabilidades XSS en `jspdf` → `dompurify`
- **Severidad:** moderada (1) + crítica (1)
- **Detalle:** `jspdf@^2.5.2` depende de versiones vulnerables de `dompurify` (varios CVE de XSS, prototype pollution, bypass de FORBID_TAGS).
- **Origen:** pre-existente, no introducido por la migración.
- **Fix:** `npm audit fix --force` instala `jspdf@4.2.1` (breaking change). Hay que verificar que la generación de contratos PDF siga funcionando.
- **Cuándo atacarla:** después de Fase 4, cuando el módulo Contratos PDF esté migrado a Supabase y tengamos tests manuales del flujo de generación.

### 2. Bundle principal de 1.1 MB (326 KB gzip)
- **Severidad:** baja (warning de Vite)
- **Detalle:** `dist/assets/index-*.js` ~1.1 MB. Vite sugiere code-splitting o `manualChunks`.
- **Origen:** pre-existente — sin react-router, todo se carga en un solo bundle.
- **Fix:** cuando metamos react-router en Fase 2, aprovechar para hacer lazy-loading de los módulos pesados (Diseño 3D, Despiece, Contratos PDF). Tarea natural durante esa fase, no después.

### 3. Estructura plana de `src/` con 12 módulos concatenados
- **Severidad:** alta para mantenibilidad, no bloqueante
- **Detalle:** `src/` tiene solo `main.jsx`, `App.jsx`, `ModulosExtra.jsx`. Los 12 módulos viven probablemente concatenados en esos dos archivos grandes.
- **Decisión pendiente:** durante Fase 4 hay que decidir si extraer cada módulo a `src/modules/<modulo>/` o seguir el patrón actual. Preguntar a José antes de empezar Fase 4.

### 4. README desactualizado
- **Severidad:** baja
- **Detalle:** `README.md` aún menciona Claude Sonnet 4.5, modal de "Configurar API key", almacenamiento "solo en tu navegador", etc.
- **Fix:** reescribir después de Fase 6 cuando el sistema final esté en producción.

---

## Auditoría de `schema.sql` (post-instalación skill `supabase`) — 2026-05-19

Comparado contra el checklist de seguridad oficial de Supabase. El schema ya está desplegado, así que estos son fixes que requieren migración separada — NO tocar ahora.

### 5. Vista `proyectos_con_saldo` sin `security_invoker = true`
- **Severidad:** media (defensa en profundidad)
- **Detalle:** Por defecto las views en Postgres corren con privilegios del CREADOR (postgres), bypaseando RLS. La skill de Supabase explícitamente lo advierte. En la práctica de este schema **no hay leak inmediato** porque la RLS de `proyectos` y `abonos` ya permite SELECT a todo autenticado — la view no expone nada que no esté ya expuesto. Pero si en el futuro restringimos RLS por usuario, esta view se vuelve un canal de leak.
- **Fix:** `create or replace view proyectos_con_saldo with (security_invoker = true) as ...`
- **Cuándo:** próxima migración formal (Fase 4 cuando se migre el módulo Proyectos).

### 6. Políticas RLS no usan cláusula `TO authenticated`
- **Severidad:** baja (en este proyecto), media en general
- **Detalle:** Todas las policies usan `using (auth.uid() is not null)` o llamadas a `is_admin()`/`can_write()`. La skill recomienda agregar `TO authenticated` explícito en todas las policies — `auth.role()` está deprecated. El patrón actual **funciona** porque José deshabilitó anonymous sign-ins (solo email/password + Google), pero si alguna vez se habilita anon, varias policies pasarían silenciosamente.
- **Fix:** agregar `TO authenticated` a cada CREATE POLICY (refactor batch).
- **Cuándo:** después de Fase 4 (cuando todo el código del cliente esté migrado y validado contra el comportamiento actual).

### 7. Funciones `SECURITY DEFINER` públicas (informativo, no fix)
- **Severidad:** informativa
- **Detalle:** `is_admin()`, `can_write()`, `current_role_name()` están definidas con `SECURITY DEFINER` en schema `public` sin GRANT explícito — son callables por `anon`/`authenticated` por defecto. Revisado caso por caso: son seguras (self-scoped via `auth.uid()`, no leakean datos a anon), pero quedan documentadas porque la skill las marca como patrón a revisar.
- **Fix:** ninguno necesario, pero si en algún momento se quiere endurecer, agregar `REVOKE EXECUTE ... FROM PUBLIC` + `GRANT EXECUTE ... TO authenticated`.

### 8. Pregunta abierta: ¿se ejecutaron las políticas de Storage?
- **Severidad:** **CRÍTICA** si no se ejecutaron
- **Detalle:** Al final de `schema.sql` hay 6 políticas de Storage **comentadas** con la nota "descomentar y ejecutar después de crear los buckets". Si José solo ejecutó el schema y luego creó los buckets, las policies NO están aplicadas → los buckets quedan accesibles a cualquiera con la anon key (incluso para `contratos` que es "privado"). Sin policies, RLS en storage.objects bloquea TODO, lo que también rompe la app.
- **Acción:** **PREGUNTAR A JORDY** antes de Fase 4 (módulos Contratos y Diseño 3D usan Storage). Si no se ejecutaron, hay que correrlas.
- **RESUELTO (2026-05-20):** se descubrió que el schema NUNCA se había aplicado en el proyecto `gggyklmjtantpoocsnce` (0 tablas; REST daba 404 PGRST205). Se aplicó todo vía MCP en 2 migraciones: `jf_closets_schema_v1` (19 tablas + RLS + RPCs + triggers) y `jf_storage_buckets_policies` (3 buckets + las 6 storage policies). Verificado: 19 tablas, 1 vista, 3 buckets (contratos/disenos privados, logos público), 6 storage policies, REST resuelve 200.

### 9. Idea: correr `get_advisors` del MCP de Supabase
- Cuando esté listo el MCP de Supabase configurado, correr `get_advisors` para que el motor de Supabase analice el schema actual y nos diga problemas que no detectamos manualmente. Es un análisis automático oficial.
- **RESUELTO (2026-05-20):** corrido. Hallazgos abajo en la sección del 2026-05-20.

---

## Recursos del agente disponibles

Skills instaladas en `.agents/skills/` (gitignored, recrear con `npx skills add supabase/agent-skills`):

- **`supabase`** — principios core, checklist de seguridad, CLI, MCP, docs
- **`supabase-postgres-best-practices`** — 33+ guías sobre queries, índices, RLS performance, conexiones, locking, schema design

**Cuándo consultarlas:** cada vez que escribamos SQL, configuremos auth, ajustemos RLS o diseñemos queries en los módulos. Especialmente relevante en Fase 2 (auth) y Fase 4 (queries de cada módulo).

---

## Schema desplegado + advisors (post-deploy real) — 2026-05-20

El schema se aplicó por primera vez en `gggyklmjtantpoocsnce` vía MCP (ver item #8). Con la DB ya poblada de estructura, `get_advisors` devolvió esto. **Nada de esto se arregla ahora** — se ataca en la pasada de deuda al final. Ninguno bloquea Fase 2.

### Advisor de SEGURIDAD

### 10. `function_search_path_mutable` (WARN ×7) — NUEVO
- **Detalle:** las 7 funciones (`set_updated_at`, `is_admin`, `can_write`, `current_role_name`, `redeem_invitation`, `handle_new_user`) no fijan `search_path`. Riesgo teórico de hijacking vía objetos en un schema atacante-controlado en el path.
- **Fix:** agregar `set search_path = ''` (o `= public, pg_temp`) a cada función y calificar nombres. Refactor batch.
- **Cuándo:** misma pasada que #6 (endurecimiento RLS/funciones), después de Fase 4.

### 11. `public_bucket_allows_listing` (WARN) — NUEVO
- **Detalle:** la policy `logos_public_read` permite `SELECT` amplio sobre `storage.objects` del bucket público `logos`, o sea cualquiera puede LISTAR los archivos (no solo accederlos por URL). Para `logos` el impacto es bajo (no hay nada sensible), pero es más permiso del necesario.
- **Fix:** los buckets públicos no necesitan policy de SELECT para servir por URL; se puede borrar `logos_public_read`, o restringirla. Evaluar en la pasada de deuda.

### Confirma hallazgos ya documentados
- `security_definer_view` (ERROR) sobre `proyectos_con_saldo` → ya es el **item #5**. Fix con `security_invoker = true` en Fase 4 (módulo Proyectos).
- `anon_security_definer_function_executable` + `authenticated_...` (WARN ×10, las 5 funciones SECURITY DEFINER × anon/authenticated) → ya es el **item #7**. Documentado como seguro (self-scoped por `auth.uid()`); endurecer opcional con `REVOKE EXECUTE ... FROM public`.

### Advisor de PERFORMANCE (90 lints, todos esperables en schema nuevo sin datos)

### 12. `auth_rls_initplan` (WARN ×17)
- **Detalle:** varias policies llaman `auth.uid()` / `is_admin()` por fila en vez de una vez por query. A escala (miles de filas) cuesta. Con el volumen de una carpintería de 6 usuarios es irrelevante hoy.
- **Fix:** envolver en subquery: `(select auth.uid())`, `(select is_admin())`. Refactor batch junto con #6.

### 13. `multiple_permissive_policies` (WARN ×35)
- **Detalle:** tablas con 2 policies permisivas para el mismo rol/acción (ej. `*_select` + `*_admin` o `*_admin_all`), que Postgres evalúa ambas (OR). Es el patrón "lectura todos + admin all" del schema; funciona, solo cuesta un poco de performance.
- **Fix:** consolidar policies por acción. Evaluar en pasada de deuda; puede no valer la pena por la baja escala.

### 14. `unindexed_foreign_keys` (INFO ×23) y `unused_index` (INFO ×15)
- **Detalle:** FKs sin índice de cobertura y los índices que sí creamos aún "sin usar" (lógico: no hay datos ni tráfico todavía). Informativo.
- **Fix:** revisar después de migrar datos reales (Fase 3+) y ver patrones de query reales antes de agregar/quitar índices. No tocar a ciegas ahora.

---

## Doc desactualizada en `PLAN-CLAUDE-CODE.md` — 2026-05-20

### 15. El plan todavía habla de Anthropic/Claude para el LLM
- **Severidad:** baja (doc), pero confunde
- **Detalle:** `PLAN-CLAUDE-CODE.md` quedó viejo respecto a la decisión de usar DeepSeek: Fase 0 paso 10 dice `ANTHROPIC_API_KEY`, Fase 5 dice `edge-function-claude.ts` y "llamada directa a api.anthropic.com". El archivo real (`edge-function-deepseek.ts`) ya usa DeepSeek correctamente y el secret es `DEEPSEEK_API_KEY`.
- **Fix:** actualizar el plan (Fase 0 paso 10 → `DEEPSEEK_API_KEY`; Fase 5 → `edge-function-deepseek.ts`, `supabase.com` secrets, sin api.anthropic.com). Doc-only, se puede hacer cuando reescribamos el README en Fase 6.

---

## Fase 3 — decisión: arranque limpio (sin import) — 2026-05-20

Jordy confirmó que la data en la app de José es **demo** (Familia Mendoza, Hotel Marina, etc.), no datos reales. Decisión: **NO se importa nada** — la DB de Supabase arranca limpia y José carga sus datos reales en el sistema nuevo. El método de import elegido (vía MCP, sin service-role key) queda anotado por si en el futuro hay que migrar datos reales.

### 17. Login por nombre vía email sintético — colisión de nombres
- **Decisión (2026-05-20):** los usuarios entran solo con NOMBRE + contraseña, sin email a la vista. El nombre se convierte a un email sintético estable en `lib/usuario.js` (`usuarioAEmail`): "Jose Ferney" → `jose.ferney@jfclosets.app` (dominio `DOMINIO_INTERNO`). El "confirmar email" está desactivado, así que el email no necesita existir. Se quitó el botón de Google del login.
- **Caveat:** si dos usuarios tienen el MISMO nombre normalizado (ej. dos "Carlos Gómez"), colisionan en el mismo email sintético y el segundo registro falla. Para 6 usuarios internos es improbable; si pasa, agregar apellido/sufijo al nombre. Volverlo robusto (sufijo automático) solo si hace falta.
- José (owner) fue **sembrado directo por SQL** (auth.users + auth.identities + profile owner), no por la app, para el bootstrap inicial. Login: usuario "Jose Ferney".

### 16. Quitar las constantes de data demo en Fase 4
- **Detalle:** `App.jsx` siembra `PROYECTOS_INICIAL`, `TAREAS_INICIAL`, `INVENTARIO_INICIAL`, `EMPLEADOS_INICIAL`, `CITAS_INICIAL`, `PRESUPUESTOS_INICIAL` como defaults de `useLocalStorage`. Al migrar cada módulo a Supabase hay que reemplazar esos defaults por estado vacío (`[]`) para que la app muestre el vacío real de Supabase y no datos falsos.
- **Cuándo:** durante la migración de cada módulo en Fase 4 (no antes, para no romper la app mientras tanto).

### 18. Nómina no usa la tabla `nomina`; horas stasheadas en `empleados.notas`
- **Detalle:** la app calcula la nómina al vuelo (`salario_base` + `horasExtra` × valor hora) y NO persiste corridas de pago. Al migrar empleados (Fase 4), `horasMes`/`horasExtra`/`proyectoActual` no tienen columna en la tabla `empleados`, así que se guardan en `empleados.notas` como JSON (la UI no usa `notas` para empleados, es seguro). La tabla `nomina` del schema queda sin uso por ahora.
- **Fix futuro:** si José quiere historial de pagos, modelar corridas en la tabla `nomina` (periodo, dias_trabajados, horas_extra, total_pagar, estado) y sacar las horas del JSON. Es cambio de modelo + UI, no solo migración.
- **Cuándo:** cuando se pida historial/recibos de nómina, no antes.

### 19. Proyectos: columnas app-específicas, clientes con dedup, abonos diferido
- **Decisión (2026-05-20, aprobada por Jordy):** al migrar Proyectos (hub) se agregaron 3 columnas a `proyectos` (`avance`, `coste_real`, `abonado`) que el schema original no tenía. No se pudieron stashear en `notas` porque ahí `notas` SÍ lo usa el usuario.
- **Clientes con dedup:** find-or-create por nombre (ilike, case-insensitive); teléfono/dirección viven en `clientes`. Caveat: dos clientes distintos con el MISMO nombre se fusionarían. Para el volumen del negocio es aceptable; si molesta, dedup por nombre+teléfono.
- **`abonado` como columna (lump-sum)**, como lo edita la UI. La tabla `abonos` (pagos individuales) y la vista `proyectos_con_saldo` quedan SIN uso. Fix futuro: registrar abonos individuales y derivar el saldo de la vista si se quiere historial de pagos.
- **`proyectos.nombre`** es NOT NULL y la UI no tiene ese campo: se sintetiza del tipo.
- **`created_by`** se deja NULL (la RLS no lo exige). Si se quiere auditoría de autoría, setear al usuario actual al crear.

### 20. Tareas: asignado por nombre (`asignado_a` sin uso)
- Se agregó la columna `tareas.asignado_nombre` porque la app asigna tareas a EMPLEADOS por nombre (dropdown de empleados), no a usuarios con login. `asignado_a` (FK a profiles) queda NULL.
- `proyecto` en tareas ahora es el uuid del proyecto (se sacó el `toNum` que lo rompía); estado UI `pendiente/progreso/terminado` ↔ enum `pendiente/en_progreso/completada`.
- **Fix futuro:** si los empleados llegan a tener cuenta (profiles), enlazar `asignado_a` y derivar el nombre del profile.

### 21. Agenda: fecha+hora combinadas en `fecha_inicio` (sin zona horaria real)
- Al migrar Agenda: cliente por dedup (mismo `resolverCliente` que Proyectos, extraído a `lib/clientes.js`), `proyecto` = uuid, `notas`↔`descripcion`, `titulo` (NOT NULL) sintetizado de tipo+cliente.
- `fecha` (YYYY-MM-DD) + `hora` (HH:MM) de la UI se combinan en `fecha_inicio` (timestamptz) y se separan al leer por slice de string. Se tratan como "hora de pared" (sin matemática de zona horaria); round-trips bien porque lectura y escritura usan la misma convención naive.
- **Fix futuro:** si se usan recordatorios reales basados en el instante, revisar zona horaria (Colombia UTC-5). `fecha_fin` no se usa (la UI solo maneja hora de inicio).

### 22. Presupuestos: reemplazo total de partidas + gating de costo/utilidad por rol
- parent (`presupuestos`, 1 por proyecto) + children (`presupuesto_items`). Al guardar partidas se **borran y reinsertan todas** (la UI pasa el array entero). El margen se persiste solo (header) en `onBlur`, no por tecla, para no machacar la DB.
- `fecha` del presupuesto = `created_at` (no hay columna fecha aparte). `costo_unitario` de items queda en 0 (la UI no separa costo de precio: el "precio" de la partida ES el coste). subtotal/total/utilidad se calculan y se guardan en la cabecera.
- **ROL (resuelve lo postergado de Fase 2):** para no-admin (`puedeVerUtilidad=false`) se ocultan KPIs financieros, columnas precio/total de partidas, subtotal/margen/total/rentabilidad y los botones Partida/WhatsApp/Exportar. El empleado ve solo concepto+cantidad, read-only.
- **Alternativa:** si se prefiere ocultar Presupuesto entero a empleados, agregar `'presupuesto'` a `MODULOS_SOLO_ADMIN` en `config/permisos.js` (1 línea).

### 23. Contratos: PDF al vuelo, `datos` stasheado en `contenido_html`
- Contratos (en ModulosExtra.jsx, admin-only) migrado a Supabase. Columnas: `cliente_nombre`, `cliente_cedula`, `cliente_direccion`, `valor` (numérico), `estado`. El resto (proyecto display, valor formateado, fecha y el blob `datos` del formulario para regenerar el PDF) va stasheado como JSON en `contenido_html`.
- **El PDF NO se guarda en Storage:** se genera y descarga al vuelo con jsPDF desde `datos` (igual que antes). El bucket `contratos` no se usa todavía. Fix futuro: si se quiere archivar el PDF, subirlo a Storage y guardar `pdf_path` (las storage policies ya están listas).
- `estado`: la app solo usa 'Generado' → enum 'borrador'. `proyecto_id` se deja null (la UI usa el blob `datos`, no el FK). `numero` (consecutivo CON-AAAA-####) no se genera.

---

## Fase 5 — Asistente IA (DeepSeek vía Edge Function) — 2026-05-20

- **Edge Function `chat-ia` desplegada** por MCP (DeepSeek, `verify_jwt: true`). El frontend (`AsistenteIA`) ya NO tiene API key ni llama a `api.anthropic.com`: usa `supabase.functions.invoke('chat-ia', { body: { system, messages } })`. Se quitó el modal de "Configurar IA" y el estado `apiKey`/`jf_api_key`. Maneja 429 (límite diario), 403 (sin permisos) y offline (fallback a plantillas). Muestra contador `uso_hoy / limite_diario`.
- Validado: invoke como José pasa auth + rol/límite y llega a "DEEPSEEK_API_KEY no configurada" (500). Funciona; falta el secret.

### 24. Pendientes de Fase 5
- **SECRET (acción de Jordy):** setear `DEEPSEEK_API_KEY` en Supabase (Dashboard → Edge Functions → Secrets, o `supabase secrets set`). Sin esto la función da 500.
- **Chat migrado a `chats_ia`** ✅ (2026-05-20): el historial vive en la tabla `chats_ia` (una fila por usuario, RLS `chats_ia_own`), vía `lib/useChatIA.js`. Sincroniza entre dispositivos. La fila se crea en el primer guardado. Validado por API como José.
- **Formato de mensajes:** se envía el saludo inicial (rol assistant) como primer mensaje a DeepSeek. Funciona, pero si DeepSeek rechaza un assistant inicial, filtrarlo antes de enviar.

---

## Fase 6 — Capacitor + Android — 2026-05-20

- Andamiaje Capacitor 8.3.4 (core/android/cli) + `capacitor.config.json` (androidScheme https, splash). Scripts `android:build` / `android:open`. Con esto ya se puede generar un APK funcional.
- **Cámara nativa** en Diseño 3D (`@capacitor/camera`): en celular abre la cámara; en web, input file (fallback vía `Capacitor.isNativePlatform()`). El plugin lucide `Camera` se importó como `CapCamera` para no chocar con el ícono.
- **Compartir nativo** del PDF en Contratos (`@capacitor/share` + `@capacitor/filesystem`): en celular regenera el PDF, lo escribe en cache y lo comparte por el share de Android (adjunta el archivo); en web mantiene el wa.me de texto.

### 25. Pendientes de Fase 6
- **Acción de Jordy (necesita Android Studio):** `npx cap add android` → `npm run android:build` → `npm run android:open` → Build APK. El `android/` nativo no se generó acá (no hay SDK).
- **Push notifications:** NO cableadas. `@capacitor/push-notifications` necesita proyecto Firebase/FCM + `google-services.json`. Pendiente; documentar el setup cuando se quiera (recordatorios de agenda).
- **Logo del splash:** falta poner el logo en los recursos Android (con `@capacitor/assets` o manual en Android Studio). Hoy el splash es solo el color de marca.
- **Caché offline:** sigue en `localStorage` (funciona en el WebView). Se podría migrar a `@capacitor/preferences` para persistencia más robusta en Android, pero no es necesario.

---

## Responsive móvil + módulo de Usuarios — 2026-05-20

### 26. Módulo Usuarios (admin) — el admin CREA las cuentas (no hay auto-registro)
- **Bug encontrado:** el auto-registro (signUp) fallaba. Primero por `handle_new_user` sin `search_path` ("Database error saving new user", deuda #10 — arreglado: todas las funciones SECURITY DEFINER ahora tienen `set search_path = public, pg_temp` y nombres calificados). Después porque **GoTrue valida/confirma el email** y rechaza los emails sintéticos (`@jfclosets.app` → "email_address_invalid"); gmail pasa pero pide confirmación. O sea: el auto-registro con email sintético NO es viable.
- **Solución:** RPC `admin_crear_usuario(p_email, p_password, p_nombre, p_role)` (SECURITY DEFINER, gateado por `is_admin()`) que crea la cuenta directo (auth.users + identity + profile), como se creó José por SQL. Sin validación/confirmación de email.
- `src/components/Usuarios.jsx` (admin-only): José crea usuarios con **nombre + contraseña + rol** y los comparte por WhatsApp; lista usuarios y cambia rol/activo. LoginScreen se simplificó a solo usuario+contraseña (se quitaron "crear cuenta" y "código de invitación", inservibles). La tabla `invitations` y `redeem_invitation` quedan sin uso.
- **Caveat:** un admin podría cambiar el rol del owner o desactivarse a sí mismo (sin guardas). Aceptable para 6 usuarios; agregar validación si molesta.

### 27. Responsive móvil (hook useIsMobile)
- `src/lib/useIsMobile.js` (estilos inline no se pueden sobreescribir con media queries CSS, así que se decide en JS por ancho <768px).
- Sidebar → drawer con botón ☰ + backdrop en móvil; grids de 2 columnas y Kanban → 1 columna; padding/buscador ajustados. Escritorio sin cambios.
- Posibles refinamientos pendientes según feedback en dispositivo: tablas anchas (scroll horizontal), tamaños de fuente, padding de modales.
