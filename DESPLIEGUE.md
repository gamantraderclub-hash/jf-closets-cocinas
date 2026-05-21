# Despliegue — JF Clósets y Cocinas

Dos formas de que José y los 5 empleados usen el sistema en el celular:

- **Web app (Vercel)** — la más rápida: publicás una URL y la abren en el navegador del celular (se puede "instalar" en la pantalla de inicio). Sin esperar el APK. **No** tiene cámara nativa ni push, pero todo lo demás funciona (login, módulos, asistente IA, caché offline).
- **App Android (APK)** — la versión "de verdad": cámara nativa, compartir PDF nativo, y (con setup extra) push. Ver `PLAN-CLAUDE-CODE.md` Fase 6.

---

## 1. Publicar como web app en Vercel

### Prerrequisito CLAVE: variables de entorno

El build necesita las credenciales de Supabase. `.env.local` está gitignored y **NO** se sube, así que hay que cargarlas en Vercel:

| Variable | Valor |
|---|---|
| `VITE_SUPABASE_URL` | `https://gggyklmjtantpoocsnce.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | `sb_publishable_8OgA8MyeMV8rfEa_W4v1sA_5cxxcDb4` |

(La publishable key es pública por diseño; está bien que viva en Vercel.)

### Opción A — CLI (más rápida, sin GitHub)

Desde `jf-v2/`:

```bash
npm i -g vercel        # o usar: npx vercel
vercel login           # te abre el navegador
vercel                 # primer deploy (preview). Acepta los defaults; framework: Vite
# Cargar las env vars (una vez):
vercel env add VITE_SUPABASE_URL production
vercel env add VITE_SUPABASE_ANON_KEY production
# Deploy a producción:
vercel --prod
```

Te da una URL tipo `https://jf-closets.vercel.app`. Esa es la que abrís en el celular.

### Opción B — GitHub (deploy automático en cada push)

1. Subí el repo a GitHub (crear repo + `git remote add origin ...` + `git push`).
2. En https://vercel.com → **Add New → Project** → importá el repo.
3. Framework: **Vite** (autodetectado). Build: `npm run build`. Output: `dist`.
4. **Environment Variables**: agregá las dos de arriba.
5. **Deploy**. Cada `git push` redeploya solo.

### Configuración ya lista en el repo

- `vercel.json` — framework Vite + rewrite SPA (todas las rutas → `index.html`).
- `public/manifest.webmanifest` + meta tags en `index.html` — para "Agregar a pantalla de inicio" con ícono y pantalla completa.

### En el celular

1. Abrir la URL de Vercel en Chrome (Android) o Safari (iPhone).
2. Login: `Jose Ferney` / (la contraseña definida por el admin) — cada empleado con su usuario.
3. **Menú del navegador → "Agregar a pantalla de inicio"** → queda como un ícono de app, abre en pantalla completa.

> Ícono: hoy usa el logo (`public/jf-icon.png`). Para que se vea nítido y cuadrado, reemplazá ese archivo por un PNG cuadrado de 512×512 con el logo centrado.

### Notas

- **Auth y datos andan desde cualquier origen** (Supabase REST/Auth tienen CORS abierto para la publishable key; usamos login por contraseña, sin OAuth ni confirmación de email, así que no hay redirect URLs que configurar).
- El asistente IA funciona igual (la Edge Function `chat-ia` ya está desplegada y con el secret).
- Lo único que NO tiene la web: cámara nativa (usa el selector de archivos del celular, que igual permite tomar foto) y compartir PDF nativo (usa `wa.me` con texto). Eso es exclusivo del APK.

---

## 2. Push notifications (para el APK — Firebase/FCM)

Las push **solo aplican a la app Android (APK)**, no a la web app de Vercel (web push es otro mecanismo, más complejo, no cubierto acá). Pasos:

### 2.1 Proyecto Firebase

1. https://console.firebase.google.com → **Add project** (ej. "JF Closets").
2. **Add app → Android**. Package name: **`com.jfcloset.app`** (igual al `appId` de `capacitor.config.json`).
3. Descargá **`google-services.json`** y ponelo en **`android/app/google-services.json`** (después de `npx cap add android`).

### 2.2 Instalar el plugin y registrar

```bash
npm install @capacitor/push-notifications
npx cap sync android
```

En el arranque de la app (ej. en `AuthContext` tras login, o en `main.jsx`), registrar:

```js
import { PushNotifications } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';

async function initPush(userId) {
  if (!Capacitor.isNativePlatform()) return;
  let perm = await PushNotifications.checkPermissions();
  if (perm.receive === 'prompt') perm = await PushNotifications.requestPermissions();
  if (perm.receive !== 'granted') return;
  await PushNotifications.register();

  PushNotifications.addListener('registration', async (token) => {
    // Guardar token.value en Supabase (tabla device_tokens) asociado al usuario,
    // para poder enviarle push después.
    await supabase.from('device_tokens').upsert({ user_id: userId, token: token.value });
  });
  PushNotifications.addListener('pushNotificationReceived', (n) => { /* en foreground */ });
}
```

> Falta crear una tabla `device_tokens` (user_id, token, created_at) con su RLS. No está en el schema actual.

### 2.3 Enviar las push (recordatorios de agenda)

Desde una **Edge Function programada** (cron de Supabase) que:
1. Busca eventos en `eventos_agenda` con `fecha_inicio` próxima y `recordatorio_enviado = false`.
2. Para cada uno, busca el `token` del usuario en `device_tokens`.
3. Llama a **FCM HTTP v1** (`https://fcm.googleapis.com/v1/projects/<proj>/messages:send`) con un service account de Firebase (key en Supabase secrets, igual que `DEEPSEEK_API_KEY`).
4. Marca `recordatorio_enviado = true`.

### Configuración nativa extra (Android)

- En `android/app/build.gradle` y `android/build.gradle` se agregan los classpath/plugin de `google-services` (Capacitor lo documenta; a veces hay que hacerlo a mano).
- Ícono y sonido de la notificación: opcional, en `android/app/src/main/res`.

**Resumen:** push = proyecto Firebase + `google-services.json` + plugin + tabla `device_tokens` + Edge Function programada con FCM. Es un bloque de trabajo aparte; documentado acá para cuando se quiera.
