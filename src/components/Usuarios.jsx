// ============================================================
// Usuarios — gestión de equipo y accesos (solo admin/owner)
// ============================================================
// José puede: generar códigos de invitación (con rol), ver los usuarios
// registrados, cambiarles el rol y activar/desactivar. Las RLS de Supabase
// (is_admin) garantizan que solo admin/owner pueda hacer esto.
// ============================================================

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { ETIQUETA_ROL } from '../config/permisos';

// Código legible sin caracteres confusos (O/0, I/1/L).
function generarCodigo() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

export function Usuarios({ t, showNotif }) {
  const [perfiles, setPerfiles] = useState([]);
  const [invitaciones, setInvitaciones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoRol, setNuevoRol] = useState('empleado');
  const [generando, setGenerando] = useState(false);

  async function cargar() {
    setLoading(true);
    const [{ data: profs }, { data: invs }] = await Promise.all([
      supabase.from('profiles').select('id, nombre, role, activo, cargo, telefono').order('nombre'),
      supabase.from('invitations').select('*').is('used_at', null).order('created_at', { ascending: false }),
    ]);
    setPerfiles(profs || []);
    setInvitaciones(invs || []);
    setLoading(false);
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  async function generarInvitacion(e) {
    e.preventDefault();
    if (!nuevoNombre.trim()) return showNotif('Poné el nombre de quien va a usar el código', 'error');
    setGenerando(true);
    const code = generarCodigo();
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from('invitations').insert({
      code, role: nuevoRol, nombre_invitado: nuevoNombre.trim(), invited_by: user?.id || null,
    });
    setGenerando(false);
    if (error) return showNotif('No se pudo generar: ' + error.message, 'error');
    setNuevoNombre('');
    showNotif(`Código generado: ${code}`);
    cargar();
  }

  async function eliminarInvitacion(id) {
    const { error } = await supabase.from('invitations').delete().eq('id', id);
    if (error) return showNotif('No se pudo eliminar', 'error');
    setInvitaciones((prev) => prev.filter((i) => i.id !== id));
    showNotif('Invitación eliminada');
  }

  function compartirCodigo(inv) {
    const msg = `Hola ${inv.nombre_invitado}, te invito a la app de JF Clósets.\n\n1. Abrí: https://jf-v2-ashy.vercel.app\n2. Tocá "Tengo un código"\n3. Código: *${inv.code}*\n4. Poné tu nombre y creá una contraseña.\n\nEl código vence en 7 días.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  }

  const card = { background: t.surface, border: `1px solid ${t.border}`, borderRadius: 14, padding: 18 };
  const input = { width: '100%', padding: '10px 12px', border: `1px solid ${t.border}`, borderRadius: 10, fontSize: 14, background: t.bg, color: t.text, outline: 'none' };
  const btnPrimary = { padding: '10px 16px', background: '#d97706', color: '#1c1917', border: 'none', borderRadius: 10, fontWeight: 700, fontSize: 14, cursor: 'pointer' };
  const sel = { padding: '7px 10px', border: `1px solid ${t.border}`, borderRadius: 8, fontSize: 13, background: t.bg, color: t.text };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 760 }}>
      {/* Generar invitación */}
      <div style={card}>
        <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 4px', color: t.text }}>Invitar a alguien al equipo</h3>
        <p style={{ fontSize: 12.5, color: t.textMuted, margin: '0 0 14px' }}>
          Generá un código, pasáselo a la persona y que lo use en "Tengo un código" al entrar.
        </p>
        <form onSubmit={generarInvitacion} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input style={{ ...input, flex: 1, minWidth: 180 }} placeholder="Nombre de la persona"
            value={nuevoNombre} onChange={(e) => setNuevoNombre(e.target.value)} />
          <select style={sel} value={nuevoRol} onChange={(e) => setNuevoRol(e.target.value)}>
            <option value="empleado">Empleado</option>
            <option value="admin">Administrador</option>
            <option value="lectura">Solo lectura</option>
          </select>
          <button type="submit" disabled={generando} style={{ ...btnPrimary, opacity: generando ? 0.6 : 1 }}>
            {generando ? 'Generando…' : 'Generar código'}
          </button>
        </form>

        {invitaciones.length > 0 && (
          <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <p style={{ fontSize: 11, fontWeight: 700, color: t.textMuted, textTransform: 'uppercase', letterSpacing: 0.5, margin: 0 }}>Códigos activos</p>
            {invitaciones.map((inv) => (
              <div key={inv.id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 12px', background: t.bgAlt, borderRadius: 10, border: `1px solid ${t.borderLight}` }}>
                <span style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 800, fontSize: 16, color: '#d97706', letterSpacing: 1 }}>{inv.code}</span>
                <span style={{ fontSize: 13, color: t.text, flex: 1, minWidth: 120 }}>{inv.nombre_invitado} · {ETIQUETA_ROL[inv.role] || inv.role}</span>
                <button onClick={() => compartirCodigo(inv)} style={{ padding: '6px 12px', background: '#16a34a', color: '#fff', border: 'none', borderRadius: 8, fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>WhatsApp</button>
                <button onClick={() => eliminarInvitacion(inv.id)} style={{ padding: '6px 10px', background: 'transparent', color: '#dc2626', border: `1px solid ${t.border}`, borderRadius: 8, fontSize: 12.5, cursor: 'pointer' }}>Borrar</button>
              </div>
            ))}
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
                  {p.role === 'lectura' && <p style={{ fontSize: 11, color: '#d97706', margin: '2px 0 0', fontWeight: 600 }}>Pendiente de aprobación</p>}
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
