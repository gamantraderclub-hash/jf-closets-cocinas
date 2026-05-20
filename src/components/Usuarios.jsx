// ============================================================
// Usuarios — gestión de equipo y accesos (solo admin/owner)
// ============================================================
// José crea las cuentas directamente (nombre + contraseña + rol) vía el RPC
// admin_crear_usuario. No hay auto-registro ni códigos: GoTrue rechaza/confirma
// los emails sintéticos, así que el admin provee las cuentas (como se creó José).
// También cambia rol y activa/desactiva. RLS (is_admin) protege todo.
// ============================================================

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { usuarioAEmail } from '../lib/usuario';
import { ETIQUETA_ROL } from '../config/permisos';

export function Usuarios({ t, showNotif }) {
  const [perfiles, setPerfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [nombre, setNombre] = useState('');
  const [password, setPassword] = useState('');
  const [rol, setRol] = useState('empleado');
  const [creando, setCreando] = useState(false);
  const [ultimo, setUltimo] = useState(null); // {nombre, password} recién creado

  async function cargar() {
    setLoading(true);
    const { data } = await supabase
      .from('profiles')
      .select('id, nombre, role, activo, cargo, telefono')
      .order('nombre');
    setPerfiles(data || []);
    setLoading(false);
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function crearUsuario(e) {
    e.preventDefault();
    if (!nombre.trim() || password.length < 6) {
      return showNotif('Poné el nombre y una contraseña de 6+ caracteres', 'error');
    }
    setCreando(true);
    const { data, error } = await supabase.rpc('admin_crear_usuario', {
      p_email: usuarioAEmail(nombre),
      p_password: password,
      p_nombre: nombre.trim(),
      p_role: rol,
    });
    setCreando(false);
    if (error) return showNotif('No se pudo crear: ' + error.message, 'error');
    if (data && data.ok === false) return showNotif(data.error || 'No se pudo crear', 'error');
    setUltimo({ nombre: nombre.trim(), password });
    setNombre('');
    setPassword('');
    showNotif('Usuario creado');
    cargar();
  }

  async function cambiarRol(id, role) {
    const { error } = await supabase.from('profiles').update({ role }).eq('id', id);
    if (error) return showNotif('No se pudo cambiar el rol: ' + error.message, 'error');
    setPerfiles((prev) => prev.map((p) => (p.id === id ? { ...p, role } : p)));
    showNotif('Rol actualizado');
  }

  async function toggleActivo(id, activo) {
    const { error } = await supabase.from('profiles').update({ activo }).eq('id', id);
    if (error) return showNotif('No se pudo actualizar: ' + error.message, 'error');
    setPerfiles((prev) => prev.map((p) => (p.id === id ? { ...p, activo } : p)));
    showNotif(activo ? 'Usuario activado' : 'Usuario desactivado');
  }

  function compartirAcceso() {
    if (!ultimo) return;
    const msg = `Hola ${ultimo.nombre}, tu acceso a la app de JF Clósets:\n\n📲 Abrí: https://jf-v2-ashy.vercel.app\n👤 Usuario: *${ultimo.nombre}*\n🔑 Contraseña: *${ultimo.password}*\n\nTip: tocá el menú del navegador → "Agregar a pantalla de inicio" para tenerla como app.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  }

  const card = { background: t.surface, border: `1px solid ${t.border}`, borderRadius: 14, padding: 18 };
  const input = { width: '100%', padding: '10px 12px', border: `1px solid ${t.border}`, borderRadius: 10, fontSize: 14, background: t.bg, color: t.text, outline: 'none' };
  const btnPrimary = { padding: '10px 16px', background: '#d97706', color: '#1c1917', border: 'none', borderRadius: 10, fontWeight: 700, fontSize: 14, cursor: 'pointer' };
  const sel = { padding: '7px 10px', border: `1px solid ${t.border}`, borderRadius: 8, fontSize: 13, background: t.bg, color: t.text };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 760 }}>
      {/* Crear usuario */}
      <div style={card}>
        <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 4px', color: t.text }}>Crear usuario del equipo</h3>
        <p style={{ fontSize: 12.5, color: t.textMuted, margin: '0 0 14px' }}>
          Le ponés un nombre, una contraseña y el rol. Después le pasás esos datos para que entre.
        </p>
        <form onSubmit={crearUsuario} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input style={{ ...input, flex: 1, minWidth: 150 }} placeholder="Nombre (ej: Carlos Ramírez)"
            value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <input style={{ ...input, flex: 1, minWidth: 130 }} type="text" placeholder="Contraseña (6+)"
            value={password} onChange={(e) => setPassword(e.target.value)} />
          <select style={sel} value={rol} onChange={(e) => setRol(e.target.value)}>
            <option value="empleado">Empleado</option>
            <option value="admin">Administrador</option>
            <option value="lectura">Solo lectura</option>
          </select>
          <button type="submit" disabled={creando} style={{ ...btnPrimary, opacity: creando ? 0.6 : 1 }}>
            {creando ? 'Creando…' : 'Crear'}
          </button>
        </form>

        {ultimo && (
          <div style={{ marginTop: 14, padding: '12px 14px', background: 'linear-gradient(135deg, #d1fae5, #a7f3d0)', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 160, fontSize: 13, color: '#065f46' }}>
              <strong>Listo.</strong> Que entre con: usuario <strong>{ultimo.nombre}</strong> · contraseña <strong>{ultimo.password}</strong>
            </div>
            <button onClick={compartirAcceso} style={{ padding: '8px 14px', background: '#16a34a', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Enviar por WhatsApp</button>
          </div>
        )}
      </div>

      {/* Usuarios registrados */}
      <div style={card}>
        <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 14px', color: t.text }}>Usuarios registrados</h3>
        {loading && perfiles.length === 0 ? (
          <p style={{ fontSize: 13, color: t.textSubtle }}>Cargando…</p>
        ) : perfiles.length === 0 ? (
          <p style={{ fontSize: 13, color: t.textSubtle }}>Todavía no hay usuarios.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {perfiles.map((p) => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '10px 12px', background: t.bgAlt, borderRadius: 10, border: `1px solid ${t.borderLight}` }}>
                <div style={{ width: 34, height: 34, flexShrink: 0, borderRadius: '50%', background: 'linear-gradient(135deg, #fde68a, #d97706)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, color: '#92400e', fontSize: 13 }}>
                  {(p.nombre || '?').charAt(0).toUpperCase()}
                </div>
                <div style={{ flex: 1, minWidth: 120 }}>
                  <p style={{ fontSize: 13.5, fontWeight: 600, color: t.text, margin: 0 }}>{p.nombre}</p>
                  <p style={{ fontSize: 11, color: t.textMuted, margin: '2px 0 0' }}>{ETIQUETA_ROL[p.role] || p.role}</p>
                </div>
                <select style={sel} value={p.role} onChange={(e) => cambiarRol(p.id, e.target.value)}>
                  <option value="owner">Propietario</option>
                  <option value="admin">Administrador</option>
                  <option value="empleado">Empleado</option>
                  <option value="lectura">Solo lectura</option>
                </select>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: t.textMuted, cursor: 'pointer' }}>
                  <input type="checkbox" checked={p.activo !== false} onChange={(e) => toggleActivo(p.id, e.target.checked)} />
                  Activo
                </label>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
