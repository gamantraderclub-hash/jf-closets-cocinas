// ============================================================
// LoginScreen — ingreso a la app
// ============================================================
// Solo NOMBRE + contraseña. No se pide ni se muestra email: el nombre
// se convierte por debajo a un email sintético (ver lib/usuario.js).
// Dos vías:
//   1) Iniciar sesión / crear cuenta (José y cualquiera sin código).
//   2) Código de invitación: crea la cuenta y canjea el código en un paso.
// Tras un login exitoso, AuthContext actualiza la sesión y ProtectedRoute
// muestra la app — no hace falta navegación manual.
// ============================================================

import { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { usuarioAEmail } from '../../lib/usuario';
import logoImg from '../../logo_original.png';

export default function LoginScreen() {
  const { signInWithPassword, signUp, redeemInvitation, refrescarProfile } = useAuth();

  const [tab, setTab] = useState('login'); // 'login' | 'invite'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // login / registro sin código
  const [modo, setModo] = useState('signin'); // 'signin' | 'signup'
  const [usuario, setUsuario] = useState(''); // signin: usuario para entrar
  const [nombreLogin, setNombreLogin] = useState(''); // signup: nombre = usuario
  const [password, setPassword] = useState('');

  // invitación
  const [code, setCode] = useState('');
  const [nombre, setNombre] = useState('');
  const [invitePassword, setInvitePassword] = useState('');

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setLoading(true);

    if (modo === 'signup') {
      // Registro sin código: la cuenta queda como 'lectura' (trigger
      // handle_new_user) y ProtectedRoute muestra "pendiente de aprobación"
      // hasta que un admin la promueva.
      if (!nombreLogin.trim()) {
        setLoading(false);
        setError('Ingresá tu nombre.');
        return;
      }
      const { error } = await signUp(usuarioAEmail(nombreLogin), password, nombreLogin.trim());
      setLoading(false);
      if (error) setError(traducirError(error.message));
      return;
    }

    const { error } = await signInWithPassword(usuarioAEmail(usuario), password);
    setLoading(false);
    if (error) setError(traducirError(error.message));
    // si OK: onAuthStateChange dispara el re-render hacia la app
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
      usuarioAEmail(nombre),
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
              {modo === 'signin' ? (
                <input
                  type="text"
                  className={inputCls}
                  placeholder="Usuario (tu nombre)"
                  value={usuario}
                  onChange={(e) => setUsuario(e.target.value)}
                  autoComplete="username"
                  required
                />
              ) : (
                <input
                  type="text"
                  className={inputCls}
                  placeholder="Nombre completo"
                  value={nombreLogin}
                  onChange={(e) => setNombreLogin(e.target.value)}
                  autoComplete="name"
                  required
                />
              )}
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
                autoComplete="name"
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
  if (m.includes('invalid login credentials')) return 'Usuario o contraseña incorrectos.';
  if (m.includes('user already registered')) return 'Ese usuario ya tiene una cuenta. Iniciá sesión.';
  if (m.includes('password should be at least')) return 'La contraseña es muy corta (mínimo 6 caracteres).';
  if (m.includes('rate limit')) return 'Demasiados intentos. Esperá un momento.';
  return msg || 'Ocurrió un error. Intentá de nuevo.';
}
