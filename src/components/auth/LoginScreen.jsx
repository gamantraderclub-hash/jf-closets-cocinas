// ============================================================
// LoginScreen — ingreso a la app
// ============================================================
// Solo NOMBRE (usuario) + contraseña. Las cuentas las crea un admin desde el
// módulo Usuarios (no hay auto-registro: GoTrue rechaza/confirma los emails
// sintéticos). El nombre se convierte a un email sintético (lib/usuario.js).
// Tras un login OK, AuthContext actualiza la sesión y ProtectedRoute muestra
// la app.
// ============================================================

import { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { usuarioAEmail } from '../../lib/usuario';
import logoImg from '../../logo_original.png';

export default function LoginScreen() {
  const { signInWithPassword } = useAuth();

  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const { error } = await signInWithPassword(usuarioAEmail(usuario), password);
    setLoading(false);
    if (error) setError(traducirError(error.message));
    // si OK: onAuthStateChange dispara el re-render hacia la app
  }

  const inputCls =
    'w-full rounded-xl border border-stone-700 bg-stone-900 px-4 py-3 text-stone-100 ' +
    'placeholder-stone-500 outline-none transition focus:border-amber-500';

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-900 p-6">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <div className="rounded-2xl bg-stone-50 px-6 py-4 shadow-xl">
            <img src={logoImg} alt="JF Clósets y Cocinas" className="h-12 w-auto" />
          </div>
        </div>

        <div className="rounded-2xl border border-stone-700 bg-stone-800 p-6 sm:p-8">
          <h1 className="mb-1 text-lg font-bold text-stone-100">Ingresar</h1>
          <p className="mb-6 text-sm text-stone-400">Entrá con tu usuario y contraseña.</p>

          {error && (
            <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <input
              type="text"
              className={inputCls}
              placeholder="Usuario (tu nombre)"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              autoComplete="username"
              required
            />
            <input
              type="password"
              className={inputCls}
              placeholder="Contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-amber-600 px-4 py-3 font-semibold text-stone-900 transition hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? 'Ingresando…' : 'Ingresar'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-stone-500">
            ¿No tenés cuenta? Pedísela al administrador.
          </p>
        </div>

        <p className="mt-6 text-center text-xs text-stone-500">
          JF Clósets y Cocinas · Pereira
        </p>
      </div>
    </div>
  );
}

// Traduce los mensajes de error más comunes de Supabase al español.
function traducirError(msg = '') {
  const m = (msg || '').toLowerCase();
  if (m.includes('invalid login credentials')) return 'Usuario o contraseña incorrectos.';
  if (m.includes('rate limit')) return 'Demasiados intentos. Esperá un momento.';
  return msg || 'Ocurrió un error. Intentá de nuevo.';
}
