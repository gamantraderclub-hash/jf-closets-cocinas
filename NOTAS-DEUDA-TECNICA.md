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
