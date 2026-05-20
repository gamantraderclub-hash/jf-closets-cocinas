// ============================================================
// ProtectedRoute — gate de acceso a la app
// ============================================================
//  - loading  -> pantalla de carga
//  - sin user -> LoginScreen
//  - role 'lectura' o cuenta inactiva -> pendiente de aprobación
//  - resto    -> la app
// ============================================================

import { useAuth } from '../../contexts/AuthContext';
import LoginScreen from './LoginScreen';
import logoImg from '../../logo_original.png';

const FONDO = '#1c1917';
const AMBAR = '#d97706';

function Centro({ children }) {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: FONDO,
        padding: 24,
      }}
    >
      {children}
    </div>
  );
}

function PantallaCarga() {
  return (
    <Centro>
      <div style={{ textAlign: 'center', color: '#a8a29e' }}>
        <div
          style={{
            width: 44,
            height: 44,
            margin: '0 auto 18px',
            border: `3px solid #44403c`,
            borderTopColor: AMBAR,
            borderRadius: '50%',
            animation: 'jf-spin 0.8s linear infinite',
          }}
        />
        <p style={{ fontSize: 14 }}>Cargando…</p>
        <style>{`@keyframes jf-spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    </Centro>
  );
}

function PantallaPendiente({ nombre, onSignOut }) {
  return (
    <Centro>
      <div
        style={{
          maxWidth: 420,
          textAlign: 'center',
          background: '#292524',
          border: '1px solid #44403c',
          borderRadius: 16,
          padding: '36px 28px',
        }}
      >
        <div
          style={{
            background: '#fafaf9',
            borderRadius: 12,
            padding: '10px 14px',
            display: 'inline-flex',
            marginBottom: 20,
          }}
        >
          <img src={logoImg} alt="JF Clósets y Cocinas" style={{ height: 40 }} />
        </div>
        <h1 style={{ color: '#fafaf9', fontSize: 20, fontWeight: 700, marginBottom: 10 }}>
          Cuenta pendiente de aprobación
        </h1>
        <p style={{ color: '#a8a29e', fontSize: 14, lineHeight: 1.6, marginBottom: 24 }}>
          {nombre ? `Hola ${nombre}. ` : ''}Tu cuenta está creada pero todavía no tiene
          permisos asignados. Pedile al administrador que te active o usá un código de
          invitación.
        </p>
        <button
          onClick={onSignOut}
          style={{
            background: 'transparent',
            border: '1px solid #57534e',
            color: '#d6d3d1',
            borderRadius: 10,
            padding: '10px 20px',
            fontSize: 14,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Cerrar sesión
        </button>
      </div>
    </Centro>
  );
}

export default function ProtectedRoute({ children }) {
  const { user, profile, loading, signOut } = useAuth();

  if (loading) return <PantallaCarga />;
  if (!user) return <LoginScreen />;
  if (profile === undefined) return <PantallaCarga />; // profile cargando tras login

  const sinPermisos = !profile || profile.role === 'lectura' || profile.activo === false;
  if (sinPermisos) {
    return <PantallaPendiente nombre={profile?.nombre} onSignOut={signOut} />;
  }

  return children;
}
