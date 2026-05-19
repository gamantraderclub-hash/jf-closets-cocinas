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

### 9. Idea: correr `get_advisors` del MCP de Supabase
- Cuando esté listo el MCP de Supabase configurado, correr `get_advisors` para que el motor de Supabase analice el schema actual y nos diga problemas que no detectamos manualmente. Es un análisis automático oficial.

---

## Recursos del agente disponibles

Skills instaladas en `.agents/skills/` (gitignored, recrear con `npx skills add supabase/agent-skills`):

- **`supabase`** — principios core, checklist de seguridad, CLI, MCP, docs
- **`supabase-postgres-best-practices`** — 33+ guías sobre queries, índices, RLS performance, conexiones, locking, schema design

**Cuándo consultarlas:** cada vez que escribamos SQL, configuremos auth, ajustemos RLS o diseñemos queries en los módulos. Especialmente relevante en Fase 2 (auth) y Fase 4 (queries de cada módulo).
