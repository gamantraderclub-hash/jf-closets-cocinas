// ============================================================
// LoginScreen — ingreso a la app
// ============================================================
// Dos vías:
//  1) Iniciar sesión: email + contraseña, o "Continuar con Google".
//  2) Código de invitación: crea la cuenta y canjea el código en un paso.
// Estilo Tailwind (stone/amber) + tipografía global Plus Jakarta Sans.
// Tras un login exitoso, AuthContext actualiza la sesión y ProtectedRoute
// muestra la app — no hace falta navegación manual.
// ============================================================

import { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import logoImg from '../../logo_original.png';

export default function LoginScreen() {
  const { signInWithPassword, signInWithGoogle, signUp, redeemInvitation, refrescarProfile } =
    useAuth();

  const [tab, setTab] = useState('login'); // 'login' | 'invite'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // login / registro sin código
  const [modo, setModo] = useState('signin'); // 'signin' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nombreLogin, setNombreLogin] = useState('');

  // invitación
  const [code, setCode] = useState('');
  const [nombre, setNombre] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePassword, setInvitePassword] = useState('');

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    if (modo === 'signup') {
      // Registro sin código: la cuenta queda como 'lectura' (trigger
      // handle_new_user) y ProtectedRoute muestra "pendiente de aprobación"
      // hasta que un admin la promueva. Es la vía de alta de José.
      if (!nombreLogin.trim()) {
        setLoading(false);
        setError('Ingresá tu nombre.');
        return;
      }
      const { error } = await signUp(email.trim(), password, nombreLogin.trim());
      setLoading(false);
      if (error) setError(traducirError(error.message));
      return;
    }
    const { error } = await signInWithPassword(email.trim(), password);
    setLoading(false);
    if (error) setError(traducirError(error.message));
    // si OK: onAuthStateChange dispara el re-render hacia la app
  }

  async function handleGoogle() {
    setError('');
    setLoading(true);
    const { error } = await signInWithGoogle();
    if (error) {
      setLoading(false);
      setError(traducirError(error.message));
    }
    // si OK: redirige al flujo OAuth de Google
  }

  async function handleInvite(e) {
    e.preventDefault();
    setError('');
    if (!code.trim() || !nombre.trim()) {
      setError('Completá el código y tu nombre.');
      return;
    }
    setLoading(true);

    // 1) Crear la cuenta (el trigger crea un profile con rol 'lectura').
    const { error: signUpError } = await signUp(
      inviteEmail.trim(),
      invitePassword,
      nombre.trim()
    );
    if (signUpError) {
      setLoading(false);
      setError(traducirError(signUpError.message));
      return;
    }

    // 2) Canjear el código (sube el rol al de la invitación).
    const { data, error: redeemError } = await redeemInvitation(code.trim(), nombre.trim());
    if (redeemError) {
      setLoading(false);
      setError(traducirError(redeemError.message));
      return;
    }
    if (data && data.ok === false) {
      setLoading(false);
      setError(data.error || 'Código inválido o expirado.');
      return;
    }

    await refrescarProfile();
    setLoading(false);
    // ProtectedRoute re-evalúa el rol y muestra la app
  }

  const inputCls =
    'w-full rounded-xl border border-stone-700 bg-stone-900 px-4 py-3 text-stone-100 ' +
    'placeholder-stone-500 outline-none transition focus:border-amber-500';

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-900 p-6">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="mb-8 flex justify-center">
          <div className="rounded-2xl bg-stone-50 px-6 py-4 shadow-xl">
            <img src={logoImg} alt="JF Clósets y Cocinas" className="h-12 w-auto" />
          </div>
        </div>

        <div className="rounded-2xl border border-stone-700 bg-stone-800 p-6 sm:p-8">
          {/* Tabs */}
          <div className="mb-6 flex rounded-xl bg-stone-900 p-1">
            <TabBtn activo={tab === 'login'} onClick={() => { setTab('login'); setError(''); }}>
              Iniciar sesión
            </TabBtn>
            <TabBtn activo={tab === 'invite'} onClick={() => { setTab('invite'); setError(''); }}>
              Tengo un código
            </TabBtn>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          {tab === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              {modo === 'signup' && (
                <input
                  type="text"
                  className={inputCls}
                  placeholder="Tu nombre"
                  value={nombreLogin}
                  onChange={(e) => setNombreLogin(e.target.value)}
                  required
                />
              )}
              <input
                type="email"
                className={inputCls}
                placeholder="Correo electrónico"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
              <input
                type="password"
                className={inputCls}
                placeholder="Contraseña"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={modo === 'signup' ? 'new-password' : 'current-password'}
                required
              />
              <button type="submit" disabled={loading} className={btnPrimario}>
                {modo === 'signup'
                  ? loading ? 'Creando cuenta…' : 'Crear cuenta'
                  : loading ? 'Ingresando…' : 'Ingresar'}
              </button>

              <button
                type="button"
                onClick={() => { setModo(modo === 'signin' ? 'signup' : 'signin'); setError(''); }}
                className="w-full text-center text-xs text-stone-400 hover:text-amber-400"
              >
                {modo === 'signin'
                  ? '¿Primera vez? Crear una cuenta'
                  : '¿Ya tenés cuenta? Iniciar sesión'}
              </button>

              <div className="flex items-center gap-3 py-1">
                <span className="h-px flex-1 bg-stone-700" />
                <span className="text-xs text-stone-500">o</span>
                <span className="h-px flex-1 bg-stone-700" />
              </div>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={loading}
                className="w-full rounded-xl border border-stone-600 bg-stone-50 px-4 py-3 font-semibold text-stone-800 transition hover:bg-white disabled:opacity-60"
              >
                Continuar con Google
              </button>
            </form>
          ) : (
            <form onSubmit={handleInvite} className="space-y-4">
              <input
                type="text"
                className={inputCls}
                placeholder="Código de invitación"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
              <input
                type="text"
                className={inputCls}
                placeholder="Tu nombre"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                required
              />
              <input
                type="email"
                className={inputCls}
                placeholder="Correo electrónico"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                autoComplete="email"
                required
              />
              <input
                type="password"
                className={inputCls}
                placeholder="Crear contraseña"
                value={invitePassword}
                onChange={(e) => setInvitePassword(e.target.value)}
                autoComplete="new-password"
                required
              />
              <button type="submit" disabled={loading} className={btnPrimario}>
                {loading ? 'Creando cuenta…' : 'Crear cuenta y entrar'}
              </button>
            </form>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-stone-500">
          JF Clósets y Cocinas · Pereira
        </p>
      </div>
    </div>
  );
}

const btnPrimario =
  'w-full rounded-xl bg-amber-600 px-4 py-3 font-semibold text-stone-900 transition ' +
  'hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-60';

function TabBtn({ activo, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        'flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition ' +
        (activo ? 'bg-amber-600 text-stone-900' : 'text-stone-400 hover:text-stone-200')
      }
    >
      {children}
    </button>
  );
}

// Traduce los mensajes de error más comunes de Supabase al español.
function traducirError(msg = '') {
  const m = msg.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Correo o contraseña incorrectos.';
  if (m.includes('email not confirmed')) return 'Tenés que confirmar tu correo primero.';
  if (m.includes('user already registered')) return 'Ese correo ya tiene una cuenta. Iniciá sesión.';
  if (m.includes('password should be at least')) return 'La contraseña es muy corta (mínimo 6 caracteres).';
  if (m.includes('provider is not enabled') || m.includes('oauth')) return 'El inicio con Google no está habilitado todavía.';
  if (m.includes('rate limit')) return 'Demasiados intentos. Esperá un momento.';
  return msg || 'Ocurrió un error. Intentá de nuevo.';
}
