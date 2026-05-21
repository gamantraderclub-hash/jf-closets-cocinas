import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Contratos, AsistenteIA, Calculadora } from './ModulosExtra.jsx';
import logoImg from './logo_original.png';
import {
  LayoutDashboard, Scissors, Box, Ruler, MessageSquare, Calendar,
  DollarSign, Package, Users, Plus, Search, Bell, Settings,
  TrendingUp, Clock, AlertCircle, CheckCircle2, Upload, Sparkles,
  ChevronRight, X, Edit2, Trash2, FileText, Download, Send,
  Image as ImageIcon, Palette, Hammer, Briefcase, ArrowUpRight,
  Filter, MoreVertical, Camera, Eye, Layers, Grid3x3, Save,
  Phone, Moon, Sun, Database, RotateCcw, Menu, ChevronDown, LogOut,
  TrendingDown, Target, Zap, MapPin, Mail, FileDown, Calculator, Award
} from 'lucide-react';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area, AreaChart, Legend
} from 'recharts';
import { useAuth } from './contexts/AuthContext';
import { filtrarNavItems, ETIQUETA_ROL, puedeVerUtilidad } from './config/permisos';
import { useTablaSupabase } from './lib/useTablaSupabase';
import { invFromDB, invToDB, empFromDB, empToDB, tareaFromDB, tareaToDB } from './lib/mapeos';
import { useProyectos } from './lib/useProyectos';
import { useAgenda } from './lib/useAgenda';
import { usePresupuestos } from './lib/usePresupuestos';
import { Capacitor } from '@capacitor/core';
import { Camera as CapCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import { useIsMobile } from './lib/useIsMobile';
import { Usuarios } from './components/Usuarios';

// ============================================================
// UTILIDADES (todas con conversión segura a número)
// ============================================================
const toNum = (v) => {
  if (v === null || v === undefined || v === '') return 0;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^\d.-]/g, ''));
  return isNaN(n) ? 0 : n;
};

const fmtCOP = (v) => new Intl.NumberFormat('es-CO', {
  style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0
}).format(toNum(v));

const fmtCOPshort = (v) => {
  const n = toNum(v);
  if (n >= 1_000_000_000) return `$${(n/1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `$${(n/1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n/1_000).toFixed(0)}K`;
  return fmtCOP(n);
};

const fmtDate = (d) => {
  if (!d) return '';
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
};

const cleanPhone = (telefono) => {
  if (!telefono) return '';
  const limpio = String(telefono).replace(/\D/g, '');
  if (limpio.startsWith('57') && limpio.length >= 12) return limpio;
  return '57' + limpio;
};

const enviarWhatsApp = (telefono, mensaje) => {
  const phone = cleanPhone(telefono);
  const text = encodeURIComponent(mensaje);
  const url = phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
  window.open(url, '_blank');
};

const uid = () => Date.now() + Math.floor(Math.random() * 1000);

// ============================================================
// HOOK: localStorage seguro con fallback
// ============================================================
function useLocalStorage(key, defaultValue) {
  const [value, setValue] = useState(() => {
    try {
      const stored = typeof window !== 'undefined' ? localStorage.getItem(key) : null;
      return stored ? JSON.parse(stored) : defaultValue;
    } catch {
      return defaultValue;
    }
  });

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }, [key, value]);

  return [value, setValue];
}

// ============================================================
// DATOS INICIALES (números reales en COP)
// ============================================================
// PROYECTOS_INICIAL eliminado: proyectos ahora vive en Supabase (tabla
// `proyectos` + `clientes`) vía useProyectos. Ver NOTAS-DEUDA-TECNICA #16.

// TAREAS_INICIAL eliminado: tareas ahora vive en Supabase (tabla `tareas`)
// vía useTablaSupabase. Ver NOTAS-DEUDA-TECNICA #16.

// INVENTARIO_INICIAL eliminado: el inventario ahora vive en Supabase
// (tabla `inventario`) vía useTablaSupabase. Ver NOTAS-DEUDA-TECNICA #16.

// EMPLEADOS_INICIAL eliminado: empleados ahora vive en Supabase (tabla
// `empleados`) vía useTablaSupabase. Ver NOTAS-DEUDA-TECNICA #16.

// CITAS_INICIAL eliminado: agenda ahora vive en Supabase (tabla
// `eventos_agenda`) vía useAgenda. Ver NOTAS-DEUDA-TECNICA #16.

// PRESUPUESTOS_INICIAL eliminado: presupuestos ahora vive en Supabase (tablas
// `presupuestos` + `presupuesto_items`) vía usePresupuestos. Ver NOTAS #16.

// ============================================================
// COMPONENTE PRINCIPAL
// ============================================================
export default function JFClosetCocinas() {
  const [activeModule, setActiveModule] = useLocalStorage('jf_active', 'dashboard');
  const [sidebarOpen, setSidebarOpen] = useLocalStorage('jf_sidebar', true);
  const isMobile = useIsMobile();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // En celular el sidebar es un drawer SIEMPRE expandido (con labels); en
  // escritorio respeta el colapsado/expandido del usuario.
  const sbExpanded = isMobile ? true : sidebarOpen;
  const [darkMode, setDarkMode] = useLocalStorage('jf_dark', false);
  const [notif, setNotif] = useState(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);

  const { profile, signOut } = useAuth();

  // PROYECTOS migrado a Supabase (hub: proyectos + clientes con dedup).
  // `proyectos` es un array shape UI (cliente/telefono/presupuesto/abonado/...)
  // así que Dashboard, Tareas, Agenda, Despiece, etc. no cambian.
  const {
    rows: proyectos,
    loading: proyectosLoading,
    crear: crearProyecto,
    actualizar: actualizarProyecto,
    eliminar: eliminarProyecto,
    importar: importarProyectos,
  } = useProyectos();
  // TAREAS migrado a Supabase (con caché offline). `tareas` sigue siendo array
  // shape UI (asignado por nombre, proyecto = uuid) para Dashboard y búsqueda.
  const {
    rows: tareas,
    loading: tareasLoading,
    crear: crearTarea,
    actualizar: actualizarTarea,
    eliminar: eliminarTarea,
    importar: importarTareas,
  } = useTablaSupabase('tareas', {
    cacheKey: 'cache_tareas',
    mapFromDB: tareaFromDB,
    mapToDB: tareaToDB,
    orderBy: 'created_at',
  });
  // INVENTARIO migrado a Supabase (con caché offline). `inventario` sigue
  // siendo un array en shape UI, así Dashboard/búsqueda/alertas no cambian.
  const {
    rows: inventario,
    loading: inventarioLoading,
    crear: crearMaterial,
    actualizar: actualizarMaterial,
    eliminar: eliminarMaterial,
    importar: importarInventario,
  } = useTablaSupabase('inventario', {
    cacheKey: 'cache_inventario',
    mapFromDB: invFromDB,
    mapToDB: invToDB,
    orderBy: 'nombre',
  });
  // EMPLEADOS migrado a Supabase (con caché offline). La nómina se sigue
  // calculando al vuelo desde estos datos (no se persiste). `empleados` queda
  // como array shape UI para Tareas, búsqueda global y export de backup.
  const {
    rows: empleados,
    loading: empleadosLoading,
    crear: crearEmpleado,
    actualizar: actualizarEmpleado,
    eliminar: eliminarEmpleado,
    importar: importarEmpleados,
  } = useTablaSupabase('empleados', {
    cacheKey: 'cache_empleados',
    mapFromDB: empFromDB,
    mapToDB: empToDB,
    orderBy: 'nombre',
  });
  // AGENDA migrada a Supabase (con caché offline). `citas` sigue siendo array
  // shape UI (cliente/fecha/hora/proyecto/notas) para Dashboard y el calendario.
  const {
    rows: citas,
    loading: citasLoading,
    crear: crearCita,
    actualizar: actualizarCita,
    eliminar: eliminarCita,
    importar: importarCitas,
  } = useAgenda();
  // PRESUPUESTOS migrado a Supabase (cabecera + partidas, con caché offline).
  const {
    rows: presupuestos,
    loading: presupuestosLoading,
    guardarPartidas: guardarPartidasPresupuesto,
    guardarMargen: guardarMargenPresupuesto,
    importar: importarPresupuestos,
  } = usePresupuestos();

  const showNotif = (msg, tipo = 'success') => {
    setNotif({ msg, tipo, id: uid() });
    setTimeout(() => setNotif(null), 2800);
  };

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'principal' },
    { id: 'asistente', label: 'Asistente IA', icon: Sparkles, highlight: true, group: 'principal' },
    { id: 'proyectos', label: 'Proyectos', icon: Briefcase, group: 'gestion' },
    { id: 'contratos', label: 'Contratos PDF', icon: FileText, group: 'gestion' },
    { id: 'presupuesto', label: 'Presupuesto', icon: DollarSign, group: 'gestion' },
    { id: 'calculadora', label: 'Cotización rápida', icon: Calculator, group: 'gestion' },
    { id: 'agenda', label: 'Agenda', icon: Calendar, group: 'operativa' },
    { id: 'tareas', label: 'Tareas', icon: MessageSquare, group: 'operativa' },
    { id: 'inventario', label: 'Inventario', icon: Package, group: 'operativa' },
    { id: 'nomina', label: 'Nómina', icon: Users, group: 'operativa' },
    { id: 'usuarios', label: 'Usuarios', icon: Settings, group: 'operativa' },
    { id: 'despiece', label: 'Despiece', icon: Scissors, group: 'tecnica' },
    { id: 'diseno3d', label: 'Diseño 3D', icon: Box, group: 'tecnica' },
  ];

  // Solo los módulos que el rol puede ver (la seguridad real vive en RLS).
  const navItemsVisibles = filtrarNavItems(navItems, profile?.role);

  // Si quedó un módulo prohibido guardado en localStorage, volver al dashboard.
  useEffect(() => {
    const visible = filtrarNavItems(navItems, profile?.role).some((i) => i.id === activeModule);
    if (!visible) setActiveModule('dashboard');
  }, [profile?.role, activeModule]);

  // BACKUP / RESTAURAR
  const exportarBackup = () => {
    const data = { proyectos, tareas, inventario, empleados, citas, presupuestos, fecha: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jf-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    showNotif('Backup descargado');
  };

  const importarBackup = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        if (data.proyectos) importarProyectos(data.proyectos).catch(() => showNotif('No se pudo importar proyectos', 'error'));
        if (data.tareas) importarTareas(data.tareas).catch(() => showNotif('No se pudo importar tareas', 'error'));
        if (data.inventario) importarInventario(data.inventario).catch(() => showNotif('No se pudo importar inventario', 'error'));
        if (data.empleados) importarEmpleados(data.empleados).catch(() => showNotif('No se pudo importar empleados', 'error'));
        if (data.citas) importarCitas(data.citas).catch(() => showNotif('No se pudo importar citas', 'error'));
        if (data.presupuestos) importarPresupuestos(data.presupuestos).catch(() => showNotif('No se pudo importar presupuestos', 'error'));
        showNotif('Backup restaurado');
      } catch {
        showNotif('Error al leer el archivo', 'error');
      }
    };
    reader.readAsText(file);
  };

  // BÚSQUEDA GLOBAL
  const searchResults = useMemo(() => {
    if (!globalSearch.trim()) return [];
    const q = globalSearch.toLowerCase();
    const results = [];
    proyectos.forEach(p => {
      if (p.cliente.toLowerCase().includes(q) || p.tipo.toLowerCase().includes(q)) {
        results.push({ tipo: 'Proyecto', label: p.cliente, sub: p.tipo, mod: 'proyectos' });
      }
    });
    tareas.forEach(t => {
      if (t.titulo.toLowerCase().includes(q)) {
        results.push({ tipo: 'Tarea', label: t.titulo, sub: `${t.asignado} · ${t.estado}`, mod: 'tareas' });
      }
    });
    inventario.forEach(i => {
      if (i.material.toLowerCase().includes(q)) {
        results.push({ tipo: 'Material', label: i.material, sub: `${i.stock} ${i.unidad}`, mod: 'inventario' });
      }
    });
    empleados.forEach(e => {
      if (e.nombre.toLowerCase().includes(q) || e.rol.toLowerCase().includes(q)) {
        results.push({ tipo: 'Empleado', label: e.nombre, sub: e.rol, mod: 'nomina' });
      }
    });
    return results.slice(0, 8);
  }, [globalSearch, proyectos, tareas, inventario, empleados]);

  // ALERTAS INTELIGENTES
  const alertas = useMemo(() => {
    const a = [];
    const hoy = new Date();
    proyectos.forEach(p => {
      if (p.estado !== 'Terminado' && p.fechaEntrega) {
        const entrega = new Date(p.fechaEntrega);
        const diasFaltan = Math.ceil((entrega - hoy) / (1000 * 60 * 60 * 24));
        if (diasFaltan <= 7 && diasFaltan >= 0 && p.avance < 90) {
          a.push({ tipo: 'urgente', msg: `${p.cliente}: entrega en ${diasFaltan} días, avance ${p.avance}%` });
        }
        if (diasFaltan < 0 && p.avance < 100) {
          a.push({ tipo: 'critico', msg: `${p.cliente}: ¡entrega vencida hace ${Math.abs(diasFaltan)} días!` });
        }
      }
    });
    inventario.forEach(i => {
      if (i.stock < i.minimo) a.push({ tipo: 'warning', msg: `${i.material}: stock bajo (${i.stock} ${i.unidad})` });
    });
    tareas.forEach(t => {
      if (t.estado !== 'terminado' && t.fecha) {
        const fechaT = new Date(t.fecha);
        if (fechaT < hoy && t.prioridad === 'alta') {
          a.push({ tipo: 'urgente', msg: `Tarea vencida: ${t.titulo}` });
        }
      }
    });
    return a;
  }, [proyectos, tareas, inventario]);

  const t = darkMode ? darkTheme : lightTheme;

  return (
    <div style={{ ...t.app, fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap');
        @keyframes slideInRight { from { transform: translateX(110%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
        @keyframes shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
        .anim-slideIn { animation: slideInRight 0.35s cubic-bezier(0.34, 1.56, 0.64, 1); }
        .anim-fadeIn { animation: fadeIn 0.25s ease-out; }
        .anim-pulse { animation: pulse 2s ease-in-out infinite; }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: ${darkMode ? '#44403c' : '#d6d3d1'}; border-radius: 3px; }
        ::-webkit-scrollbar-thumb:hover { background: ${darkMode ? '#57534e' : '#a8a29e'}; }
        body { margin: 0; }
        * { box-sizing: border-box; }
        button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible {
          outline: 2px solid #d97706; outline-offset: 2px;
        }
      `}</style>

      {/* TOAST */}
      {notif && (
        <div className="anim-slideIn" style={{
          position: 'fixed', top: 16, right: 16, zIndex: 1000,
          padding: '12px 18px', borderRadius: 12,
          background: notif.tipo === 'success' ? '#16a34a' : notif.tipo === 'error' ? '#dc2626' : '#1c1917',
          color: '#fff', fontWeight: 600, fontSize: 14,
          boxShadow: '0 10px 30px rgba(0,0,0,0.2)',
          display: 'flex', alignItems: 'center', gap: 8
        }}>
          {notif.tipo === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          {notif.msg}
        </div>
      )}

      {/* SIDEBAR */}
      <aside style={{
        width: sbExpanded ? 248 : 72,
        background: t.sidebar, color: t.sidebarText,
        transition: 'transform 0.25s ease, width 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        display: 'flex', flexDirection: 'column',
        borderRight: `1px solid ${t.border}`, flexShrink: 0,
        overflow: 'hidden',
        ...(isMobile ? {
          position: 'fixed', top: 0, left: 0, height: '100%', zIndex: 60, width: 264,
          transform: mobileNavOpen ? 'translateX(0)' : 'translateX(-100%)',
          boxShadow: mobileNavOpen ? '0 0 40px rgba(0,0,0,0.5)' : 'none',
        } : {}),
      }}>
        {/* LOGO */}
        <div style={{
          padding: sbExpanded ? '18px 14px' : '20px 0',
          borderBottom: `1px solid ${t.sidebarBorder}`,
          display: 'flex', alignItems: 'center',
          justifyContent: sbExpanded ? 'flex-start' : 'center'
        }}>
          {sbExpanded ? (
            <div style={{
              background: '#fafaf9', borderRadius: 12, padding: '10px 14px',
              display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%',
              boxShadow: '0 4px 16px rgba(0,0,0,0.25)'
            }}>
              <img src={logoImg} alt="JF Clósets y Cocinas"
                style={{ height: 44, width: 'auto', objectFit: 'contain' }} />
            </div>
          ) : (
            <div style={{
              width: 40, height: 40, flexShrink: 0,
              background: 'linear-gradient(135deg, #fbbf24 0%, #d97706 50%, #92400e 100%)',
              borderRadius: 10,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontWeight: 800, color: '#1c1917', fontSize: 14,
              boxShadow: '0 4px 12px rgba(217, 119, 6, 0.3)'
            }}>JF</div>
          )}
        </div>

        <nav style={{ flex: 1, padding: '14px 10px', overflowY: 'auto' }}>
          {['principal', 'gestion', 'operativa', 'tecnica'].map((grupo, gi) => (
            <div key={grupo}>
              {sbExpanded && (
                <p style={{
                  fontSize: 9.5, fontWeight: 700, color: '#57534e',
                  textTransform: 'uppercase', letterSpacing: 1.4,
                  padding: '4px 10px',
                  margin: gi === 0 ? '2px 0 6px' : '14px 0 6px'
                }}>{
                  grupo === 'principal' ? 'Principal' :
                  grupo === 'gestion' ? 'Gestión' :
                  grupo === 'operativa' ? 'Operativa' : 'Técnica'
                }</p>
              )}
              {!sbExpanded && gi > 0 && <div style={{ height: 1, background: t.sidebarBorder, margin: '14px 12px' }} />}
              {navItemsVisibles.filter(i => i.group === grupo).map(item => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => { setActiveModule(item.id); if (isMobile) setMobileNavOpen(false); }}
                    title={!sbExpanded ? item.label : ''}
                    style={{
                      width: '100%',
                      display: 'flex', alignItems: 'center', gap: 11,
                      padding: '9px 12px', marginBottom: 3,
                      borderRadius: 9, border: 'none',
                      cursor: 'pointer',
                      background: isActive
                        ? 'linear-gradient(135deg, #d97706 0%, #b45309 100%)'
                        : item.highlight
                          ? 'rgba(217,119,6,0.12)'
                          : 'transparent',
                      color: isActive ? '#1c1917' : item.highlight ? '#fbbf24' : t.sidebarText,
                      fontWeight: isActive ? 700 : item.highlight ? 600 : 500,
                      fontSize: 13,
                      textAlign: 'left',
                      transition: 'all 0.15s',
                      boxShadow: isActive ? '0 4px 12px rgba(217,119,6,0.3)' : 'none',
                      position: 'relative'
                    }}
                    onMouseEnter={e => {
                      if (!isActive) e.currentTarget.style.background = item.highlight ? 'rgba(217,119,6,0.22)' : t.sidebarHover;
                    }}
                    onMouseLeave={e => {
                      if (!isActive) e.currentTarget.style.background = item.highlight ? 'rgba(217,119,6,0.12)' : 'transparent';
                    }}>
                    <Icon size={17} style={{ flexShrink: 0 }} />
                    {sbExpanded && (
                      <span style={{ whiteSpace: 'nowrap', flex: 1 }}>
                        {item.label}
                        {item.highlight && !isActive && (
                          <span style={{
                            marginLeft: 6, fontSize: 8.5, padding: '2px 6px',
                            background: '#d97706', color: '#1c1917',
                            borderRadius: 4, fontWeight: 800, letterSpacing: 0.4
                          }}>NUEVO</span>
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div style={{ padding: 10, borderTop: `1px solid ${t.sidebarBorder}`, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {profile && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: sbExpanded ? '6px 8px 10px' : '6px 0 10px',
              justifyContent: sbExpanded ? 'flex-start' : 'center',
              borderBottom: `1px solid ${t.sidebarBorder}`, marginBottom: 4
            }}>
              <div style={{
                width: 30, height: 30, flexShrink: 0, borderRadius: '50%',
                background: 'linear-gradient(135deg, #fbbf24 0%, #d97706 100%)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 800, color: '#1c1917', fontSize: 12
              }}>{(profile.nombre || '?').charAt(0).toUpperCase()}</div>
              {sbExpanded && (
                <div style={{ overflow: 'hidden' }}>
                  <p style={{ fontSize: 12.5, fontWeight: 700, color: t.sidebarTextStrong, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{profile.nombre}</p>
                  <p style={{ fontSize: 10.5, color: '#78716c' }}>{ETIQUETA_ROL[profile.role] || profile.role}</p>
                </div>
              )}
            </div>
          )}
          <button onClick={() => setDarkMode(!darkMode)}
            title={darkMode ? 'Modo claro' : 'Modo oscuro'}
            style={{ ...sideBtnStyle(t), color: t.sidebarText }}>
            {darkMode ? <Sun size={16} /> : <Moon size={16} />}
            {sbExpanded && <span>{darkMode ? 'Modo claro' : 'Modo oscuro'}</span>}
          </button>
          <button onClick={exportarBackup} title="Backup"
            style={{ ...sideBtnStyle(t), color: t.sidebarText }}>
            <Database size={16} />
            {sbExpanded && <span>Respaldo</span>}
          </button>
          {!isMobile && (
            <button onClick={() => setSidebarOpen(!sidebarOpen)}
              style={{ ...sideBtnStyle(t), color: t.sidebarText }}>
              <ChevronRight size={16} style={{ transform: sidebarOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
              {sbExpanded && <span>Colapsar</span>}
            </button>
          )}
          <button onClick={signOut} title="Cerrar sesión"
            style={{ ...sideBtnStyle(t), color: '#fca5a5' }}>
            <LogOut size={16} />
            {sbExpanded && <span>Cerrar sesión</span>}
          </button>
        </div>
      </aside>

      {/* Backdrop del drawer en móvil */}
      {isMobile && mobileNavOpen && (
        <div onClick={() => setMobileNavOpen(false)} style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 55,
        }} />
      )}

      {/* MAIN */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: t.bg }}>
        {/* TOPBAR */}
        <header style={{
          height: 64, background: t.surface,
          borderBottom: `1px solid ${t.border}`,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: isMobile ? '0 12px' : '0 24px', flexShrink: 0, gap: 16
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 10 : 16, flex: 1, minWidth: 0 }}>
            {isMobile && (
              <button onClick={() => setMobileNavOpen(true)} aria-label="Menú" style={{
                background: 'transparent', border: `1px solid ${t.border}`, borderRadius: 10,
                padding: 8, cursor: 'pointer', color: t.text, flexShrink: 0,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <Menu size={18} />
              </button>
            )}
            <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: t.text, whiteSpace: 'nowrap' }}>
              {navItems.find(n => n.id === activeModule)?.label}
            </h2>

            <div style={{ position: 'relative', maxWidth: 360, flex: 1, display: isMobile ? 'none' : 'block' }}>
              <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: t.textMuted }} />
              <input
                type="text"
                placeholder="Buscar proyecto, tarea, material..."
                value={globalSearch}
                onChange={e => { setGlobalSearch(e.target.value); setShowSearchResults(true); }}
                onFocus={() => setShowSearchResults(true)}
                onBlur={() => setTimeout(() => setShowSearchResults(false), 200)}
                style={{
                  width: '100%', padding: '8px 12px 8px 36px',
                  background: t.bg, border: `1px solid ${t.border}`,
                  borderRadius: 10, fontSize: 13, color: t.text, outline: 'none'
                }}
              />
              {showSearchResults && globalSearch && searchResults.length > 0 && (
                <div className="anim-fadeIn" style={{
                  position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 6,
                  background: t.surface, border: `1px solid ${t.border}`,
                  borderRadius: 10, boxShadow: '0 10px 40px rgba(0,0,0,0.12)',
                  maxHeight: 320, overflowY: 'auto', zIndex: 50
                }}>
                  {searchResults.map((r, i) => (
                    <button key={i} onMouseDown={() => { setActiveModule(r.mod); setGlobalSearch(''); }}
                      style={{
                        width: '100%', textAlign: 'left', padding: '10px 14px',
                        background: 'transparent', border: 'none', cursor: 'pointer',
                        borderBottom: i < searchResults.length - 1 ? `1px solid ${t.borderLight}` : 'none',
                        display: 'flex', alignItems: 'center', gap: 10
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = t.bgAlt}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                      <span style={{ fontSize: 10, padding: '2px 8px', background: '#fef3c7', color: '#92400e', borderRadius: 20, fontWeight: 700 }}>{r.tipo}</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: t.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.label}</div>
                        <div style={{ fontSize: 11, color: t.textMuted }}>{r.sub}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: isMobile ? 'none' : 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ position: 'relative' }}>
              <button style={{
                position: 'relative', padding: 8, background: 'transparent',
                border: `1px solid ${t.border}`, borderRadius: 10, cursor: 'pointer', color: t.text
              }}>
                <Bell size={16} />
                {alertas.length > 0 && (
                  <span style={{
                    position: 'absolute', top: -4, right: -4,
                    minWidth: 16, height: 16, borderRadius: 8,
                    background: alertas.some(a => a.tipo === 'critico') ? '#dc2626' : '#f59e0b',
                    color: '#fff', fontSize: 9, fontWeight: 700,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px'
                  }}>{alertas.length}</span>
                )}
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingLeft: 12, borderLeft: `1px solid ${t.border}` }}>
              <div style={{ textAlign: 'right' }}>
                <p style={{ fontSize: 12.5, fontWeight: 700, margin: 0, color: t.text }}>José Ferney Betancur</p>
                <p style={{ fontSize: 10.5, color: t.textMuted, margin: 0 }}>JF Clósets y Cocinas</p>
              </div>
              <div style={{
                width: 38, height: 38,
                background: 'linear-gradient(135deg, #fbbf24, #d97706, #92400e)',
                borderRadius: 11, display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: '#1c1917', fontWeight: 800, fontSize: 13,
                boxShadow: '0 4px 12px rgba(217,119,6,0.3)'
              }}>JF</div>
            </div>
          </div>
        </header>

        <main style={{ flex: 1, overflowY: 'auto', padding: isMobile ? 12 : 24, background: t.bg }}>
          {activeModule === 'dashboard' && <Dashboard t={t} proyectos={proyectos} tareas={tareas} inventario={inventario} citas={citas} alertas={alertas} setActiveModule={setActiveModule} />}
          {activeModule === 'proyectos' && <Proyectos t={t} proyectos={proyectos} loading={proyectosLoading} crearProyecto={crearProyecto} actualizarProyecto={actualizarProyecto} eliminarProyecto={eliminarProyecto} showNotif={showNotif} />}
          {activeModule === 'contratos' && <Contratos t={t} proyectos={proyectos} showNotif={showNotif} />}
          {activeModule === 'asistente' && <AsistenteIA t={t} showNotif={showNotif} />}
          {activeModule === 'calculadora' && <Calculadora t={t} showNotif={showNotif} />}
          {activeModule === 'despiece' && <Despiece t={t} proyectos={proyectos} showNotif={showNotif} />}
          {activeModule === 'diseno3d' && <Diseno3D t={t} proyectos={proyectos} showNotif={showNotif} />}
          {activeModule === 'tareas' && <Tareas t={t} tareas={tareas} loading={tareasLoading} crearTarea={crearTarea} actualizarTarea={actualizarTarea} eliminarTarea={eliminarTarea} proyectos={proyectos} empleados={empleados} showNotif={showNotif} />}
          {activeModule === 'agenda' && <Agenda t={t} citas={citas} loading={citasLoading} crearCita={crearCita} actualizarCita={actualizarCita} eliminarCita={eliminarCita} proyectos={proyectos} showNotif={showNotif} />}
          {activeModule === 'presupuesto' && <Presupuesto t={t} proyectos={proyectos} actualizarProyecto={actualizarProyecto} presupuestos={presupuestos} loading={presupuestosLoading} guardarPartidas={guardarPartidasPresupuesto} guardarMargen={guardarMargenPresupuesto} verUtilidad={puedeVerUtilidad(profile?.role)} showNotif={showNotif} />}
          {activeModule === 'inventario' && <Inventario t={t} inventario={inventario} loading={inventarioLoading} crearMaterial={crearMaterial} actualizarMaterial={actualizarMaterial} eliminarMaterial={eliminarMaterial} showNotif={showNotif} />}
          {activeModule === 'nomina' && <Nomina t={t} empleados={empleados} loading={empleadosLoading} crearEmpleado={crearEmpleado} actualizarEmpleado={actualizarEmpleado} eliminarEmpleado={eliminarEmpleado} proyectos={proyectos} showNotif={showNotif} />}
          {activeModule === 'usuarios' && <Usuarios t={t} showNotif={showNotif} />}
        </main>
      </div>
    </div>
  );
}

const sideBtnStyle = (t) => ({
  width: '100%', display: 'flex', alignItems: 'center', gap: 12,
  padding: '8px 12px', borderRadius: 9, border: 'none',
  background: 'transparent', cursor: 'pointer', fontSize: 12.5, fontWeight: 500
});

// ============================================================
// TEMAS
// ============================================================
const lightTheme = {
  darkMode: false,
  app: { display: 'flex', height: '100vh', background: '#fafaf9', color: '#1c1917', overflow: 'hidden' },
  bg: '#fafaf9', bgAlt: '#f5f5f4',
  surface: '#ffffff', surfaceAlt: '#fafaf9',
  text: '#1c1917', textMuted: '#78716c', textSubtle: '#a8a29e',
  border: '#e7e5e4', borderLight: '#f5f5f4',
  sidebar: '#1c1917', sidebarText: '#a8a29e', sidebarTextStrong: '#fafaf9',
  sidebarBorder: '#292524', sidebarHover: '#292524',
  cardShadow: '0 1px 3px rgba(0,0,0,0.04)'
};

const darkTheme = {
  darkMode: true,
  app: { display: 'flex', height: '100vh', background: '#0c0a09', color: '#fafaf9', overflow: 'hidden' },
  bg: '#0c0a09', bgAlt: '#1c1917',
  surface: '#1c1917', surfaceAlt: '#292524',
  text: '#fafaf9', textMuted: '#a8a29e', textSubtle: '#78716c',
  border: '#292524', borderLight: '#1c1917',
  sidebar: '#000', sidebarText: '#78716c', sidebarTextStrong: '#fafaf9',
  sidebarBorder: '#1c1917', sidebarHover: '#1c1917',
  cardShadow: '0 1px 3px rgba(0,0,0,0.4)'
};

// ============================================================
// COMPONENTES UI BASE
// ============================================================
function Card({ t, children, style, padding = 20 }) {
  return (
    <div style={{
      background: t.surface, border: `1px solid ${t.border}`,
      borderRadius: 14, padding, boxShadow: t.cardShadow,
      ...style
    }}>{children}</div>
  );
}

function KPICard({ t, label, value, change, icon: Icon, accent = 'amber', trend, onClick }) {
  const isMobile = useIsMobile();
  const accents = {
    amber: { bg: 'linear-gradient(135deg, #fef3c7, #fde68a)', icon: '#92400e' },
    blue: { bg: 'linear-gradient(135deg, #dbeafe, #bfdbfe)', icon: '#1e40af' },
    emerald: { bg: 'linear-gradient(135deg, #d1fae5, #a7f3d0)', icon: '#065f46' },
    rose: { bg: 'linear-gradient(135deg, #fee2e2, #fecaca)', icon: '#991b1b' },
    stone: { bg: t.bgAlt, icon: t.textMuted }
  };
  const a = accents[accent];
  return (
    <button onClick={onClick} style={{
      background: t.surface, border: `1px solid ${t.border}`,
      borderRadius: 14, padding: isMobile ? 14 : 20, textAlign: 'left',
      cursor: onClick ? 'pointer' : 'default', width: '100%',
      transition: 'all 0.15s', boxShadow: t.cardShadow
    }}
    onMouseEnter={e => { if (onClick) { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 8px 20px rgba(0,0,0,0.08)'; }}}
    onMouseLeave={e => { if (onClick) { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = t.cardShadow; }}}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: isMobile ? 8 : 14 }}>
        <div style={{
          width: isMobile ? 32 : 40, height: isMobile ? 32 : 40, borderRadius: 10,
          background: a.bg, display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <Icon size={isMobile ? 15 : 18} style={{ color: a.icon }} />
        </div>
        {trend !== undefined && (
          <span style={{
            fontSize: 11, fontWeight: 700,
            color: trend >= 0 ? '#16a34a' : '#dc2626',
            display: 'flex', alignItems: 'center', gap: 2
          }}>
            {trend >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
            {Math.abs(trend)}%
          </span>
        )}
      </div>
      <p style={{
        fontSize: isMobile ? 18 : 22, fontWeight: 800, color: t.text, margin: 0, lineHeight: 1.1,
        letterSpacing: '-0.02em', wordBreak: 'break-word'
      }}>{value}</p>
      <p style={{ fontSize: 12, color: t.textMuted, margin: '6px 0 0', fontWeight: 500 }}>{label}</p>
      {change && <p style={{ fontSize: 11, color: t.textSubtle, margin: '4px 0 0' }}>{change}</p>}
    </button>
  );
}

function Btn({ children, variant = 'primary', size = 'md', icon: Icon, onClick, disabled, style, type = 'button', title }) {
  const sizes = {
    sm: { padding: '6px 12px', fontSize: 12, gap: 6, iconSize: 14 },
    md: { padding: '9px 16px', fontSize: 13, gap: 8, iconSize: 15 },
    lg: { padding: '12px 20px', fontSize: 14, gap: 8, iconSize: 16 }
  };
  const variants = {
    primary: { background: '#1c1917', color: '#fff', border: '1px solid #1c1917' },
    amber: { background: 'linear-gradient(135deg, #d97706, #b45309)', color: '#fff', border: 'none' },
    whatsapp: { background: '#22c55e', color: '#fff', border: '1px solid #16a34a' },
    ghost: { background: 'transparent', color: '#1c1917', border: '1px solid transparent' },
    outline: { background: 'transparent', color: '#1c1917', border: '1px solid #d6d3d1' },
    danger: { background: '#dc2626', color: '#fff', border: '1px solid #b91c1c' }
  };
  const s = sizes[size];
  const v = variants[variant];
  return (
    <button type={type} onClick={onClick} disabled={disabled} title={title}
      style={{
        ...v, ...s, borderRadius: 10, fontWeight: 600,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        transition: 'all 0.15s', whiteSpace: 'nowrap',
        ...style
      }}>
      {Icon && <Icon size={s.iconSize} />}
      {children}
    </button>
  );
}

function Badge({ children, variant = 'default' }) {
  const variants = {
    default: { bg: '#f5f5f4', color: '#44403c' },
    amber: { bg: '#fef3c7', color: '#92400e' },
    blue: { bg: '#dbeafe', color: '#1e40af' },
    emerald: { bg: '#d1fae5', color: '#065f46' },
    rose: { bg: '#fee2e2', color: '#991b1b' },
    purple: { bg: '#ede9fe', color: '#5b21b6' }
  };
  const v = variants[variant];
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center',
      padding: '3px 10px', borderRadius: 20,
      background: v.bg, color: v.color,
      fontSize: 10.5, fontWeight: 700, letterSpacing: 0.2
    }}>{children}</span>
  );
}

// ============================================================
// MODAL UNIVERSAL MEJORADO
// ============================================================
function FormModal({ t, title, initial, fields, onSave, onClose, size = 'md' }) {
  const [data, setData] = useState(initial);
  const [errors, setErrors] = useState({});

  // Esc para cerrar
  useEffect(() => {
    const handleEsc = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const handleSubmit = () => {
    const errs = {};
    for (const f of fields) {
      if (f.required) {
        const val = data[f.name];
        if (val === undefined || val === null || val === '' || (f.type === 'number' && toNum(val) === 0 && f.min > 0)) {
          errs[f.name] = `${f.label} es obligatorio`;
        }
      }
    }
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    // Convertir números
    const cleaned = { ...data };
    for (const f of fields) {
      if (f.type === 'number') cleaned[f.name] = toNum(cleaned[f.name]);
    }
    onSave(cleaned);
  };

  const widths = { sm: 380, md: 480, lg: 640 };

  return (
    <div className="anim-fadeIn"
      style={{
        position: 'fixed', inset: 0,
        background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 100, padding: 16
      }}
      onClick={onClose}>
      <div onClick={e => e.stopPropagation()}
        style={{
          background: t.surface, color: t.text,
          borderRadius: 18, padding: 28,
          width: widths[size], maxWidth: '100%', maxHeight: '90vh',
          overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
          border: `1px solid ${t.border}`
        }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: t.text }}>{title}</h3>
          <button onClick={onClose} style={{
            padding: 6, borderRadius: 8, border: 'none',
            background: 'transparent', cursor: 'pointer', color: t.textMuted
          }} onMouseEnter={e => e.currentTarget.style.background = t.bgAlt}
             onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {fields.map(f => (
            <div key={f.name}>
              <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: t.textMuted, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                {f.label} {f.required && <span style={{ color: '#dc2626' }}>*</span>}
              </label>
              {f.type === 'select' ? (
                <select value={data[f.name] ?? ''} onChange={e => setData({ ...data, [f.name]: e.target.value })}
                  style={inputStyle(t, errors[f.name])}>
                  {f.options.map(o => typeof o === 'object'
                    ? <option key={o.value} value={o.value}>{o.label}</option>
                    : <option key={o} value={o}>{o}</option>
                  )}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea value={data[f.name] ?? ''} onChange={e => setData({ ...data, [f.name]: e.target.value })}
                  rows={3} placeholder={f.placeholder || ''}
                  style={{ ...inputStyle(t, errors[f.name]), resize: 'vertical', fontFamily: 'inherit' }} />
              ) : (
                <input type={f.type} value={data[f.name] ?? ''}
                  placeholder={f.placeholder || ''}
                  min={f.min} max={f.max}
                  onChange={e => setData({ ...data, [f.name]: e.target.value })}
                  style={inputStyle(t, errors[f.name])} />
              )}
              {errors[f.name] && (
                <p style={{ fontSize: 11, color: '#dc2626', margin: '4px 0 0' }}>{errors[f.name]}</p>
              )}
              {f.hint && !errors[f.name] && (
                <p style={{ fontSize: 11, color: t.textSubtle, margin: '4px 0 0' }}>{f.hint}</p>
              )}
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 24 }}>
          <Btn variant="outline" onClick={onClose} style={{ flex: 1 }}>Cancelar</Btn>
          <Btn variant="primary" icon={Save} onClick={handleSubmit} style={{ flex: 1 }}>Guardar</Btn>
        </div>
      </div>
    </div>
  );
}

const inputStyle = (t, hasError) => ({
  width: '100%',
  padding: '10px 12px',
  background: t.bg,
  border: `1px solid ${hasError ? '#dc2626' : t.border}`,
  borderRadius: 10,
  fontSize: 13, color: t.text,
  outline: 'none', fontFamily: 'inherit',
  transition: 'border-color 0.15s'
});

// ============================================================
// CONFIRM DIALOG ELEGANTE
// ============================================================
function useConfirm() {
  const [confirmState, setConfirmState] = useState(null);
  const confirm = (msg, onYes, opts = {}) => {
    setConfirmState({ msg, onYes, ...opts });
  };
  const ConfirmDialog = ({ t }) => {
    if (!confirmState) return null;
    return (
      <div className="anim-fadeIn" style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 16
      }} onClick={() => setConfirmState(null)}>
        <div onClick={e => e.stopPropagation()} style={{
          background: t.surface, borderRadius: 18, padding: 28,
          maxWidth: 380, boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
          border: `1px solid ${t.border}`
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 12,
              background: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <AlertCircle size={20} color="#dc2626" />
            </div>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: t.text }}>
              {confirmState.title || '¿Confirmar acción?'}
            </h3>
          </div>
          <p style={{ fontSize: 13.5, color: t.textMuted, margin: '0 0 20px', lineHeight: 1.5 }}>{confirmState.msg}</p>
          <div style={{ display: 'flex', gap: 10 }}>
            <Btn variant="outline" onClick={() => setConfirmState(null)} style={{ flex: 1 }}>Cancelar</Btn>
            <Btn variant="danger" onClick={() => { confirmState.onYes(); setConfirmState(null); }} style={{ flex: 1 }}>
              {confirmState.confirmText || 'Eliminar'}
            </Btn>
          </div>
        </div>
      </div>
    );
  };
  return { confirm, ConfirmDialog };
}

// ============================================================
// DASHBOARD (MEJORADO)
// ============================================================
function Dashboard({ t, proyectos, tareas, inventario, citas, alertas, setActiveModule }) {
  const isMobile = useIsMobile();
  const totalFacturacion = proyectos.reduce((s, p) => s + toNum(p.presupuesto), 0);
  const totalCosteReal = proyectos.reduce((s, p) => s + toNum(p.costeReal), 0);
  const totalAbonado = proyectos.reduce((s, p) => s + toNum(p.abonado), 0);
  const saldoPendiente = totalFacturacion - totalAbonado;
  const tareasPendientes = tareas.filter(t => t.estado !== 'terminado').length;
  const stockCritico = inventario.filter(i => toNum(i.stock) < toNum(i.minimo)).length;
  const proyectosActivos = proyectos.filter(p => p.estado !== 'Terminado').length;
  const margenReal = totalFacturacion > 0 ? ((totalFacturacion - totalCosteReal) / totalFacturacion * 100) : 0;

  // Saludo según hora del día
  const hora = new Date().getHours();
  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
  const fechaHoy = new Date().toLocaleDateString('es-CO', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });

  const dataFacturacion = [
    { mes: 'Nov', valor: 38000000 }, { mes: 'Dic', valor: 45000000 },
    { mes: 'Ene', valor: 52000000 }, { mes: 'Feb', valor: 48000000 },
    { mes: 'Mar', valor: 61000000 }, { mes: 'Abr', valor: totalFacturacion },
  ];

  const dataEstados = [
    { name: 'En proceso', value: proyectos.filter(p => p.estado === 'En proceso').length, color: '#d97706' },
    { name: 'Diseño', value: proyectos.filter(p => p.estado === 'Diseño').length, color: '#3b82f6' },
    { name: 'Terminado', value: proyectos.filter(p => p.estado === 'Terminado').length, color: '#16a34a' }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* BANNER DE BIENVENIDA */}
      <div style={{
        background: t.darkMode
          ? 'linear-gradient(135deg, #1c1917 0%, #292524 50%, #44403c 100%)'
          : 'linear-gradient(135deg, #1c1917 0%, #292524 100%)',
        borderRadius: 16, padding: '20px 24px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        gap: 24, flexWrap: 'wrap',
        border: `1px solid ${t.border}`,
        position: 'relative', overflow: 'hidden'
      }}>
        {/* Decoración de fondo */}
        <div style={{
          position: 'absolute', right: -40, top: -40,
          width: 220, height: 220, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(217,119,6,0.18), transparent 70%)',
          pointerEvents: 'none'
        }} />

        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flex: 1, minWidth: 280, position: 'relative' }}>
          <div style={{
            background: '#fafaf9', borderRadius: 12, padding: '8px 12px',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 6px 20px rgba(217,119,6,0.25)', flexShrink: 0
          }}>
            <img src={logoImg} alt="JF Clósets y Cocinas"
              style={{ height: 56, width: 'auto', objectFit: 'contain' }} />
          </div>
          <div>
            <p style={{ fontSize: 11, color: '#a8a29e', margin: 0, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6 }}>
              {fechaHoy}
            </p>
            <h1 style={{ fontSize: 20, fontWeight: 700, color: '#fff', margin: '4px 0 2px', letterSpacing: '-0.01em' }}>
              {saludo}, José Ferney 👋
            </h1>
            <p style={{ fontSize: 13, color: '#d6d3d1', margin: 0 }}>
              Tienes <strong style={{ color: '#fbbf24' }}>{proyectosActivos} proyectos activos</strong> y <strong style={{ color: '#fbbf24' }}>{tareasPendientes} tareas pendientes</strong>
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', position: 'relative' }}>
          <button onClick={() => setActiveModule('asistente')} style={{
            padding: '10px 16px', borderRadius: 10, border: 'none',
            background: 'linear-gradient(135deg, #d97706, #92400e)',
            color: '#fff', cursor: 'pointer', fontSize: 12.5, fontWeight: 700,
            display: 'inline-flex', alignItems: 'center', gap: 7,
            boxShadow: '0 6px 16px rgba(217,119,6,0.35)'
          }}>
            <Sparkles size={14} /> Asistente IA
          </button>
          <button onClick={() => setActiveModule('contratos')} style={{
            padding: '10px 16px', borderRadius: 10,
            background: 'rgba(255,255,255,0.1)', color: '#fff',
            border: '1px solid rgba(255,255,255,0.2)',
            cursor: 'pointer', fontSize: 12.5, fontWeight: 600,
            display: 'inline-flex', alignItems: 'center', gap: 7
          }}>
            <FileText size={14} /> Nuevo contrato
          </button>
        </div>
      </div>

      {/* ALERTAS INTELIGENTES */}
      {alertas.length > 0 && (
        <Card t={t} padding={16}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <Zap size={16} color="#d97706" />
            <h3 style={{ fontSize: 13, fontWeight: 700, margin: 0, color: t.text }}>Alertas y avisos ({alertas.length})</h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {alertas.slice(0, 3).map((a, i) => (
              <div key={i} style={{
                padding: '10px 14px', borderRadius: 10,
                background: a.tipo === 'critico' ? '#fee2e2' : a.tipo === 'urgente' ? '#fef3c7' : '#fef9c3',
                color: a.tipo === 'critico' ? '#991b1b' : '#92400e',
                fontSize: 12.5, fontWeight: 500,
                display: 'flex', alignItems: 'center', gap: 8
              }}>
                <AlertCircle size={14} />
                {a.msg}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
        <KPICard t={t} label="Facturación total" value={fmtCOPshort(totalFacturacion)} change={`${proyectos.length} proyectos`} icon={DollarSign} accent="amber" trend={24} onClick={() => setActiveModule('proyectos')} />
        <KPICard t={t} label="Saldo por cobrar" value={fmtCOPshort(saldoPendiente)} change={`Abonado: ${fmtCOPshort(totalAbonado)}`} icon={Target} accent="rose" onClick={() => setActiveModule('proyectos')} />
        <KPICard t={t} label="Margen real" value={`${margenReal.toFixed(1)}%`} change={`Costes: ${fmtCOPshort(totalCosteReal)}`} icon={TrendingUp} accent="emerald" onClick={() => setActiveModule('presupuesto')} />
        <KPICard t={t} label="Tareas pendientes" value={tareasPendientes} change={`${tareas.filter(t => t.prioridad === 'alta').length} urgentes`} icon={Clock} accent="blue" onClick={() => setActiveModule('tareas')} />
        <KPICard t={t} label="Stock crítico" value={stockCritico} change="Reponer pronto" icon={AlertCircle} accent={stockCritico > 0 ? 'rose' : 'emerald'} onClick={() => setActiveModule('inventario')} />
      </div>

      {/* GRÁFICOS */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '2fr 1fr', gap: 14 }}>
        <Card t={t}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
            <div>
              <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0, color: t.text }}>Facturación mensual</h3>
              <p style={{ fontSize: 11.5, color: t.textMuted, margin: '4px 0 0' }}>Últimos 6 meses (COP)</p>
            </div>
            <Badge variant="emerald">↑ 24% vs anterior</Badge>
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={dataFacturacion} margin={{ top: 5, right: 5, left: 0, bottom: 5 }}>
              <defs>
                <linearGradient id="grad1" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#d97706" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="#d97706" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={t.border} vertical={false} />
              <XAxis dataKey="mes" stroke={t.textMuted} fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke={t.textMuted} fontSize={11} tickLine={false} axisLine={false} tickFormatter={v => `$${(v/1000000).toFixed(0)}M`} />
              <Tooltip
                formatter={(v) => fmtCOP(v)}
                contentStyle={{ borderRadius: 10, border: `1px solid ${t.border}`, background: t.surface, color: t.text, fontSize: 12 }}
              />
              <Area type="monotone" dataKey="valor" stroke="#d97706" strokeWidth={2.5} fill="url(#grad1)" />
            </AreaChart>
          </ResponsiveContainer>
        </Card>

        <Card t={t}>
          <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0, color: t.text }}>Estado proyectos</h3>
          <p style={{ fontSize: 11.5, color: t.textMuted, margin: '4px 0 12px' }}>Distribución actual</p>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={dataEstados} cx="50%" cy="50%" innerRadius={45} outerRadius={75} dataKey="value" paddingAngle={3}>
                {dataEstados.map((entry, i) => <Cell key={i} fill={entry.color} />)}
              </Pie>
              <Tooltip contentStyle={{ borderRadius: 10, border: `1px solid ${t.border}`, background: t.surface, fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
            {dataEstados.map(d => (
              <div key={d.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: t.text }}>
                  <span style={{ width: 8, height: 8, borderRadius: 2, background: d.color }} />
                  {d.name}
                </span>
                <strong style={{ color: t.text }}>{d.value}</strong>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* PROYECTOS + CITAS */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '2fr 1fr', gap: 14 }}>
        <Card t={t}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0, color: t.text }}>Proyectos activos</h3>
            <Btn variant="ghost" size="sm" icon={ArrowUpRight} onClick={() => setActiveModule('proyectos')}>Ver todos</Btn>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {proyectos.filter(p => p.estado !== 'Terminado').slice(0, 4).map(p => {
              const saldo = toNum(p.presupuesto) - toNum(p.abonado);
              return (
                <div key={p.id} style={{
                  padding: 14, border: `1px solid ${t.border}`, borderRadius: 12,
                  background: t.bgAlt
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h4 style={{ fontSize: 13.5, fontWeight: 700, margin: 0, color: t.text }}>{p.cliente}</h4>
                      <p style={{ fontSize: 11.5, color: t.textMuted, margin: '2px 0 0' }}>{p.tipo} · {p.direccion}</p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Badge variant={p.estado === 'En proceso' ? 'amber' : 'blue'}>{p.estado}</Badge>
                      {p.telefono && (
                        <Btn variant="whatsapp" size="sm" icon={Phone}
                          onClick={() => enviarWhatsApp(p.telefono, `Hola ${p.cliente}, le escribimos de JF Closet & Cocinas sobre su proyecto ${p.tipo}. Avance: ${p.avance}%.`)}
                          style={{ padding: '5px 8px' }}>
                          {''}
                        </Btn>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                    <div style={{ flex: 1, height: 6, background: t.border, borderRadius: 3, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${p.avance}%`, background: 'linear-gradient(90deg, #f59e0b, #d97706)', borderRadius: 3 }} />
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: t.text, minWidth: 32 }}>{p.avance}%</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: t.textMuted }}>
                    <span>Total: <strong style={{ color: t.text }}>{fmtCOPshort(p.presupuesto)}</strong></span>
                    <span>Abonado: <strong style={{ color: '#16a34a' }}>{fmtCOPshort(p.abonado)}</strong></span>
                    <span>Saldo: <strong style={{ color: saldo > 0 ? '#dc2626' : '#16a34a' }}>{fmtCOPshort(saldo)}</strong></span>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card t={t}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0, color: t.text }}>Próximas citas</h3>
            <Btn variant="ghost" size="sm" onClick={() => setActiveModule('agenda')}>Ver</Btn>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {citas.slice(0, 5).map(c => (
              <div key={c.id} style={{ display: 'flex', gap: 12, padding: 10, borderRadius: 10, background: t.bgAlt }}>
                <div style={{
                  width: 44, minHeight: 44,
                  background: '#fef3c7', borderRadius: 10,
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <span style={{ fontSize: 9, color: '#92400e', fontWeight: 700, textTransform: 'uppercase' }}>{c.fecha.split('-')[1]}</span>
                  <span style={{ fontSize: 14, color: '#92400e', fontWeight: 800, lineHeight: 1 }}>{c.fecha.split('-')[2]}</span>
                  <span style={{ fontSize: 9, color: '#92400e' }}>{c.hora}</span>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 12.5, fontWeight: 600, margin: 0, color: t.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.cliente}</p>
                  <p style={{ fontSize: 10.5, color: t.textMuted, margin: '2px 0 0' }}>{c.tipo}</p>
                </div>
              </div>
            ))}
            {citas.length === 0 && <p style={{ fontSize: 12, color: t.textSubtle, textAlign: 'center', padding: 20 }}>No hay citas programadas</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}

// ============================================================
// PROYECTOS (con abonado, saldo, costeReal)
// ============================================================
function Proyectos({ t, proyectos, loading, crearProyecto, actualizarProyecto, eliminarProyecto, showNotif }) {
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [filtro, setFiltro] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const { confirm, ConfirmDialog } = useConfirm();

  const tiposProyecto = ['Cocina integral', 'Closet vestidor', 'Closet matrimonial', 'Cocina + Isla', 'Mueble TV', 'Baño / vanity', 'Cocineta hotel', 'Otro'];

  const handleSave = async (data) => {
    const cleaned = {
      cliente: data.cliente, telefono: data.telefono, direccion: data.direccion,
      tipo: data.tipo, estado: data.estado, notas: data.notas,
      fechaEntrega: data.fechaEntrega,
      presupuesto: toNum(data.presupuesto),
      costeReal: toNum(data.costeReal),
      abonado: toNum(data.abonado),
      avance: Math.min(100, Math.max(0, toNum(data.avance))),
    };
    try {
      if (editing) {
        await actualizarProyecto(editing.id, cleaned);
        showNotif('Proyecto actualizado');
      } else {
        await crearProyecto(cleaned);
        showNotif('Proyecto creado');
      }
      setShowModal(false);
      setEditing(null);
    } catch (err) {
      showNotif('No se pudo guardar: ' + (err.message || 'error'), 'error');
    }
  };

  const handleDelete = (p) => {
    confirm(`Eliminar proyecto "${p.cliente}". Esta acción no se puede deshacer.`, async () => {
      try {
        await eliminarProyecto(p.id);
        showNotif('Proyecto eliminado');
      } catch (err) {
        showNotif('No se pudo eliminar: ' + (err.message || 'error'), 'error');
      }
    });
  };

  const compartirProyecto = (p) => {
    const saldo = toNum(p.presupuesto) - toNum(p.abonado);
    const msg = `*JF Closet & Cocinas*\n\n*Proyecto:* ${p.tipo}\n*Cliente:* ${p.cliente}\n*Estado:* ${p.estado} (${p.avance}%)\n*Presupuesto:* ${fmtCOP(p.presupuesto)}\n*Abonado:* ${fmtCOP(p.abonado)}\n*Saldo:* ${fmtCOP(saldo)}\n*Entrega:* ${fmtDate(p.fechaEntrega)}\n${p.direccion ? `*Dirección:* ${p.direccion}` : ''}`;
    enviarWhatsApp(p.telefono, msg);
  };

  const filtrados = proyectos.filter(p => {
    const matchTexto = p.cliente.toLowerCase().includes(filtro.toLowerCase()) || p.tipo.toLowerCase().includes(filtro.toLowerCase());
    const matchEstado = filtroEstado === 'todos' || p.estado === filtroEstado;
    return matchTexto && matchEstado;
  });

  const totalFact = filtrados.reduce((s, p) => s + toNum(p.presupuesto), 0);
  const totalAbonado = filtrados.reduce((s, p) => s + toNum(p.abonado), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <ConfirmDialog t={t} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
        <KPICard t={t} label="Total proyectos" value={proyectos.length} icon={Briefcase} accent="stone" />
        <KPICard t={t} label="Facturación" value={fmtCOPshort(totalFact)} icon={DollarSign} accent="amber" />
        <KPICard t={t} label="Cobrado" value={fmtCOPshort(totalAbonado)} icon={CheckCircle2} accent="emerald" />
        <KPICard t={t} label="Por cobrar" value={fmtCOPshort(totalFact - totalAbonado)} icon={Clock} accent="rose" />
      </div>

      <Card t={t} padding={0}>
        <div style={{ padding: 16, borderBottom: `1px solid ${t.border}`, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 200, display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: t.bg, border: `1px solid ${t.border}`, borderRadius: 10 }}>
            <Search size={14} color={t.textMuted} />
            <input type="text" placeholder="Buscar cliente o tipo..." value={filtro} onChange={e => setFiltro(e.target.value)}
              style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', fontSize: 13, color: t.text }} />
          </div>
          <select value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)}
            style={{ padding: '8px 12px', border: `1px solid ${t.border}`, borderRadius: 10, fontSize: 13, background: t.bg, color: t.text }}>
            <option value="todos">Todos los estados</option>
            <option value="Diseño">Diseño</option>
            <option value="En proceso">En proceso</option>
            <option value="Terminado">Terminado</option>
          </select>
          <Btn variant="primary" icon={Plus} onClick={() => { setEditing(null); setShowModal(true); }}>Nuevo proyecto</Btn>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: t.bgAlt }}>
                {['Cliente', 'Tipo', 'Estado', 'Avance', 'Presupuesto', 'Saldo', 'Entrega', 'Acciones'].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '12px 16px', fontSize: 10.5, color: t.textMuted, textTransform: 'uppercase', fontWeight: 700, letterSpacing: 0.5 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtrados.map(p => {
                const saldo = toNum(p.presupuesto) - toNum(p.abonado);
                return (
                  <tr key={p.id} style={{ borderTop: `1px solid ${t.borderLight}` }}>
                    <td style={tdStyle(t)}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: t.text }}>{p.cliente}</div>
                      <div style={{ fontSize: 11, color: t.textMuted }}>{p.telefono}</div>
                    </td>
                    <td style={{ ...tdStyle(t), fontSize: 12.5 }}>{p.tipo}</td>
                    <td style={tdStyle(t)}>
                      <Badge variant={p.estado === 'En proceso' ? 'amber' : p.estado === 'Terminado' ? 'emerald' : 'blue'}>{p.estado}</Badge>
                    </td>
                    <td style={tdStyle(t)}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ width: 70, height: 5, background: t.border, borderRadius: 3, overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${p.avance}%`, background: '#d97706' }} />
                        </div>
                        <span style={{ fontSize: 11, color: t.text }}>{p.avance}%</span>
                      </div>
                    </td>
                    <td style={{ ...tdStyle(t), fontWeight: 700, color: t.text, fontSize: 13 }}>{fmtCOP(p.presupuesto)}</td>
                    <td style={{ ...tdStyle(t), fontSize: 12.5 }}>
                      <span style={{ color: saldo > 0 ? '#dc2626' : '#16a34a', fontWeight: 600 }}>{fmtCOP(saldo)}</span>
                    </td>
                    <td style={{ ...tdStyle(t), fontSize: 12, color: t.textMuted }}>{fmtDate(p.fechaEntrega)}</td>
                    <td style={tdStyle(t)}>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {p.telefono && (
                          <button onClick={() => compartirProyecto(p)} title="WhatsApp"
                            style={iconBtnStyle('#16a34a', '#dcfce7')}>
                            <Phone size={14} />
                          </button>
                        )}
                        <button onClick={() => { setEditing(p); setShowModal(true); }} title="Editar"
                          style={iconBtnStyle(t.textMuted, t.bgAlt)}>
                          <Edit2 size={14} />
                        </button>
                        <button onClick={() => handleDelete(p)} title="Eliminar"
                          style={iconBtnStyle('#dc2626', '#fee2e2')}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {loading && proyectos.length === 0 && (
                <tr><td colSpan="8" style={{ padding: 40, textAlign: 'center', color: t.textSubtle, fontSize: 13 }}>
                  Cargando proyectos…
                </td></tr>
              )}
              {!loading && filtrados.length === 0 && (
                <tr><td colSpan="8" style={{ padding: 40, textAlign: 'center', color: t.textSubtle, fontSize: 13 }}>
                  No hay proyectos {filtro && 'que coincidan con la búsqueda'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {showModal && (
        <FormModal t={t} size="lg"
          title={editing ? 'Editar proyecto' : 'Nuevo proyecto'}
          initial={editing || { cliente: '', tipo: tiposProyecto[0], estado: 'Diseño', presupuesto: 0, costeReal: 0, abonado: 0, fechaEntrega: '', telefono: '', direccion: '', avance: 0, notas: '' }}
          fields={[
            { name: 'cliente', label: 'Cliente', type: 'text', required: true, placeholder: 'Nombre del cliente' },
            { name: 'telefono', label: 'Teléfono (WhatsApp)', type: 'text', placeholder: '300 123 4567', hint: 'Se agregará +57 automáticamente' },
            { name: 'direccion', label: 'Dirección', type: 'text', placeholder: 'Pereira, Centro' },
            { name: 'tipo', label: 'Tipo de proyecto', type: 'select', options: tiposProyecto },
            { name: 'estado', label: 'Estado', type: 'select', options: ['Diseño', 'En proceso', 'Terminado'] },
            { name: 'avance', label: 'Avance (%)', type: 'number', min: 0, max: 100 },
            { name: 'presupuesto', label: 'Presupuesto total (COP)', type: 'number', required: true, min: 1, placeholder: '12500000' },
            { name: 'costeReal', label: 'Coste real ejecutado (COP)', type: 'number', min: 0, hint: 'Cuánto has gastado realmente' },
            { name: 'abonado', label: 'Abonado por cliente (COP)', type: 'number', min: 0, hint: 'Cuánto te ha pagado el cliente' },
            { name: 'fechaEntrega', label: 'Fecha de entrega', type: 'date' },
            { name: 'notas', label: 'Notas adicionales', type: 'textarea', placeholder: 'Detalles, requerimientos especiales...' },
          ]}
          onSave={handleSave}
          onClose={() => { setShowModal(false); setEditing(null); }}
        />
      )}
    </div>
  );
}

const tdStyle = (t) => ({ padding: '14px 16px', color: t.text, verticalAlign: 'middle' });
const iconBtnStyle = (color, hoverBg) => ({
  padding: 7, border: 'none', borderRadius: 8,
  background: 'transparent', color, cursor: 'pointer',
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  transition: 'background 0.15s'
});

// ============================================================
// DESPIECE
// ============================================================
function Despiece({ t, proyectos, showNotif }) {
  const isMobile = useIsMobile();
  const [proyectoId, setProyectoId] = useState(proyectos[0]?.id || '');
  const [largo, setLargo] = useState(120);
  const [ancho, setAncho] = useState(60);
  const [alto, setAlto] = useState(80);
  const [grosor, setGrosor] = useState(18);
  const [material, setMaterial] = useState('MDF 18mm');
  const [piezas, setPiezas] = useState([]);
  const canvasRef = useRef(null);

  const generarDespiece = () => {
    const nuevasPiezas = [
      { id: 'A1', nombre: 'Lateral izquierdo', largo: alto, ancho: ancho, cantidad: 1, color: '#d97706' },
      { id: 'A2', nombre: 'Lateral derecho', largo: alto, ancho: ancho, cantidad: 1, color: '#92400e' },
      { id: 'B1', nombre: 'Base inferior', largo: largo - 2 * grosor, ancho: ancho, cantidad: 1, color: '#78716c' },
      { id: 'B2', nombre: 'Tapa superior', largo: largo, ancho: ancho, cantidad: 1, color: '#57534e' },
      { id: 'C1', nombre: 'Trasera', largo: largo, ancho: alto, cantidad: 1, color: '#44403c' },
      { id: 'D1', nombre: 'Estante', largo: largo - 2 * grosor, ancho: ancho - 2, cantidad: 2, color: '#a8a29e' },
      { id: 'E1', nombre: 'Puerta', largo: alto - 4, ancho: (largo / 2) - 4, cantidad: 2, color: '#f59e0b' },
    ];
    setPiezas(nuevasPiezas);
    showNotif('Despiece generado');
  };

  const totalArea = piezas.reduce((s, p) => s + (p.largo * p.ancho * p.cantidad) / 10000, 0);
  const tableros = Math.ceil(totalArea / (2.5 * 1.83));

  const generarTexto = () => {
    const proyecto = proyectos.find(p => p.id == proyectoId);
    let c = `*DESPIECE - JF Closet & Cocinas*\n\n`;
    c += `*Cliente:* ${proyecto?.cliente || 'N/A'}\n`;
    c += `*Tipo:* ${proyecto?.tipo || 'N/A'}\n`;
    c += `*Material:* ${material}\n`;
    c += `*Dimensiones:* ${largo} × ${ancho} × ${alto} cm\n\n`;
    c += `*PIEZAS:*\n`;
    piezas.forEach(p => { c += `• ${p.id} - ${p.nombre}: ${p.largo}×${p.ancho}cm × ${p.cantidad}\n`; });
    c += `\n*Área total:* ${totalArea.toFixed(2)} m²\n*Tableros:* ${tableros}`;
    return c;
  };

  const exportar = () => {
    const proyecto = proyectos.find(p => p.id == proyectoId);
    const blob = new Blob([generarTexto().replace(/\*/g, '')], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `despiece-${proyecto?.cliente || 'proyecto'}.txt`;
    a.click();
    showNotif('Despiece descargado');
  };

  const enviarWA = () => {
    const proyecto = proyectos.find(p => p.id == proyectoId);
    enviarWhatsApp(proyecto?.telefono || '', generarTexto());
  };

  useEffect(() => {
    if (piezas.length === 0 || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const W = canvas.width = canvas.offsetWidth;
    const H = canvas.height = 400;
    ctx.fillStyle = t.bg;
    ctx.fillRect(0, 0, W, H);
    const tableroW = W - 40;
    const tableroH = (tableroW / 250) * 183;
    ctx.strokeStyle = t.text;
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, tableroW, tableroH);
    ctx.fillStyle = t.textMuted;
    ctx.font = '11px Inter';
    ctx.fillText('Tablero 250 × 183 cm', 25, 15);
    let x = 25, y = 25, rowH = 0;
    const scale = tableroW / 250;
    piezas.forEach(pieza => {
      for (let i = 0; i < pieza.cantidad; i++) {
        const pw = pieza.largo * scale;
        const ph = pieza.ancho * scale;
        if (x + pw > tableroW + 20) { x = 25; y += rowH + 3; rowH = 0; }
        if (y + ph < tableroH + 20) {
          ctx.fillStyle = pieza.color;
          ctx.fillRect(x, y, pw, ph);
          ctx.strokeStyle = '#1c1917';
          ctx.lineWidth = 1;
          ctx.strokeRect(x, y, pw, ph);
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 10px Inter';
          ctx.fillText(pieza.id, x + 4, y + 14);
        }
        x += pw + 3;
        rowH = Math.max(rowH, ph);
      }
    });
  }, [piezas, t]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '320px 1fr', gap: 20 }}>
        <Card t={t}>
          <h3 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 16px', color: t.text }}>Parámetros del mueble</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={labelStyle(t)}>Proyecto</label>
              <select value={proyectoId} onChange={e => setProyectoId(e.target.value)} style={inputStyle(t)}>
                {proyectos.map(p => <option key={p.id} value={p.id}>{p.cliente} - {p.tipo}</option>)}
              </select>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 10 }}>
              <NumField t={t} label="Largo (cm)" value={largo} onChange={setLargo} />
              <NumField t={t} label="Ancho (cm)" value={ancho} onChange={setAncho} />
              <NumField t={t} label="Alto (cm)" value={alto} onChange={setAlto} />
              <NumField t={t} label="Grosor (mm)" value={grosor} onChange={setGrosor} />
            </div>
            <div>
              <label style={labelStyle(t)}>Material</label>
              <select value={material} onChange={e => setMaterial(e.target.value)} style={inputStyle(t)}>
                <option>MDF 18mm</option>
                <option>Melamina blanca 15mm</option>
                <option>Roble macizo 20mm</option>
                <option>Aglomerado 16mm</option>
              </select>
            </div>
            <Btn variant="primary" icon={Scissors} onClick={generarDespiece} style={{ width: '100%' }}>Generar despiece</Btn>
          </div>
        </Card>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Card t={t}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0, color: t.text }}>Optimización de cortes</h3>
              {piezas.length > 0 && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <Btn variant="whatsapp" size="sm" icon={Phone} onClick={enviarWA}>WhatsApp</Btn>
                  <Btn variant="outline" size="sm" icon={Download} onClick={exportar}>Descargar</Btn>
                </div>
              )}
            </div>
            <canvas ref={canvasRef} style={{ width: '100%', borderRadius: 10, background: t.bg }} />
            {piezas.length === 0 && (
              <div style={{ textAlign: 'center', padding: 40, color: t.textSubtle }}>
                <Grid3x3 size={40} style={{ opacity: 0.4, marginBottom: 12 }} />
                <p style={{ fontSize: 13 }}>Configura las medidas y genera el despiece</p>
              </div>
            )}
          </Card>

          {piezas.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 14 }}>
              <KPICard t={t} label="Área total" value={`${totalArea.toFixed(2)} m²`} icon={Layers} accent="stone" />
              <KPICard t={t} label="Tableros necesarios" value={tableros} icon={Package} accent="amber" />
              <KPICard t={t} label="Merma estimada" value="~12%" icon={TrendingDown} accent="rose" />
            </div>
          )}
        </div>
      </div>

      {piezas.length > 0 && (
        <Card t={t} padding={0}>
          <div style={{ padding: '16px 20px', borderBottom: `1px solid ${t.border}` }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0, color: t.text }}>Lista de piezas</h3>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: t.bgAlt }}>
                {['ID', 'Pieza', 'Largo', 'Ancho', 'Cantidad', 'Área'].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '12px 16px', fontSize: 10.5, color: t.textMuted, textTransform: 'uppercase', fontWeight: 700 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {piezas.map(p => (
                <tr key={p.id} style={{ borderTop: `1px solid ${t.borderLight}` }}>
                  <td style={tdStyle(t)}>
                    <span style={{ padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 800, color: '#fff', background: p.color }}>{p.id}</span>
                  </td>
                  <td style={{ ...tdStyle(t), fontWeight: 600, fontSize: 13 }}>{p.nombre}</td>
                  <td style={tdStyle(t)}>{p.largo} cm</td>
                  <td style={tdStyle(t)}>{p.ancho} cm</td>
                  <td style={tdStyle(t)}>{p.cantidad}</td>
                  <td style={{ ...tdStyle(t), color: t.textMuted }}>{((p.largo * p.ancho * p.cantidad) / 10000).toFixed(2)} m²</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

const labelStyle = (t) => ({ display: 'block', fontSize: 11, fontWeight: 700, color: t.textMuted, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.4 });

function NumField({ t, label, value, onChange }) {
  return (
    <div>
      <label style={labelStyle(t)}>{label}</label>
      <input type="number" value={value} onChange={e => onChange(toNum(e.target.value))} style={inputStyle(t)} />
    </div>
  );
}

// ============================================================
// DISEÑO 3D
// ============================================================
function Diseno3D({ t, proyectos, showNotif }) {
  const isMobile = useIsMobile();
  const [foto, setFoto] = useState(null);
  const [color, setColor] = useState('#92400e');
  const [estilo, setEstilo] = useState('Moderno');
  const [tipo, setTipo] = useState('Closet');
  const [proyectoId, setProyectoId] = useState(proyectos[0]?.id || '');
  const [generando, setGenerando] = useState(false);
  const [propuesta, setPropuesta] = useState(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);

  const handleUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => setFoto(ev.target.result);
      reader.readAsDataURL(file);
    }
  };

  // En el celular (Capacitor) abre la cámara nativa; en web, el input file.
  const tomarFoto = async () => {
    try {
      const photo = await CapCamera.getPhoto({
        quality: 80,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Camera,
      });
      if (photo?.dataUrl) setFoto(photo.dataUrl);
    } catch {
      /* el usuario canceló o no dio permiso: silencioso */
    }
  };

  const abrirFoto = () => {
    if (Capacitor.isNativePlatform()) tomarFoto();
    else fileInputRef.current?.click();
  };

  const generar = () => {
    setGenerando(true);
    setTimeout(() => {
      const desc = {
        Closet: `Closet ${estilo.toLowerCase()} con 3 cajones, 2 puertas batientes, barra para colgar y entrepaños ajustables. Dimensiones: 220×60×240cm.`,
        Cocina: `Cocina integral ${estilo.toLowerCase()} con isla central. Incluye 6 puertas inferiores, 4 superiores, 3 cajones, electrodomésticos empotrados y mesón en cuarzo. 350×60×90cm + isla 180×90cm.`,
        'Mueble TV': `Mueble TV ${estilo.toLowerCase()} con 2 puertas, 4 cajones, repisas flotantes y gestión de cables integrada. 240×45×60cm.`,
      };
      setPropuesta({
        descripcion: desc[tipo],
        materiales: ['Melamina premium', 'Herrajes Blum', 'Cantos PVC 2mm'],
        precio: tipo === 'Cocina' ? 12500000 : tipo === 'Closet' ? 5200000 : 3200000,
        tiempo: tipo === 'Cocina' ? '25 días' : '15 días'
      });
      setGenerando(false);
      showNotif('Diseño generado');
    }, 1800);
  };

  const enviarCliente = () => {
    const proy = proyectos.find(p => p.id == proyectoId);
    const msg = `*JF Closet & Cocinas - Propuesta*\n\nHola ${proy?.cliente || ''}, le compartimos la propuesta para su ${tipo}:\n\n*Estilo:* ${estilo}\n${propuesta.descripcion}\n\n*Materiales:* ${propuesta.materiales.join(', ')}\n*Precio:* ${fmtCOP(propuesta.precio)}\n*Tiempo:* ${propuesta.tiempo}`;
    enviarWhatsApp(proy?.telefono || '', msg);
  };

  useEffect(() => {
    if (!canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const W = canvas.width = canvas.offsetWidth;
    const H = canvas.height = 350;
    ctx.fillStyle = t.bg;
    ctx.fillRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2 + 30;
    const w = tipo === 'Cocina' ? 220 : 180;
    const hh = tipo === 'Cocina' ? 90 : 130;
    const d = 60;
    ctx.fillStyle = shade(color, -30);
    ctx.beginPath();
    ctx.moveTo(cx + w / 2, cy - hh / 2);
    ctx.lineTo(cx + w / 2 + d * 0.5, cy - hh / 2 - d * 0.3);
    ctx.lineTo(cx + w / 2 + d * 0.5, cy + hh / 2 - d * 0.3);
    ctx.lineTo(cx + w / 2, cy + hh / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = shade(color, 20);
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, cy - hh / 2);
    ctx.lineTo(cx - w / 2 + d * 0.5, cy - hh / 2 - d * 0.3);
    ctx.lineTo(cx + w / 2 + d * 0.5, cy - hh / 2 - d * 0.3);
    ctx.lineTo(cx + w / 2, cy - hh / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillRect(cx - w / 2, cy - hh / 2, w, hh);
    ctx.strokeRect(cx - w / 2, cy - hh / 2, w, hh);
    ctx.strokeStyle = shade(color, -40);
    ctx.lineWidth = 1;
    if (tipo === 'Cocina') {
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(cx - w / 2 + (i * w / 4), cy - hh / 2);
        ctx.lineTo(cx - w / 2 + (i * w / 4), cy + hh / 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#1c1917';
      for (let i = 0; i < 4; i++) ctx.fillRect(cx - w / 2 + (i * w / 4) + w / 8 - 8, cy - 4, 16, 3);
    } else {
      ctx.beginPath();
      ctx.moveTo(cx - w / 2, cy - hh / 4);
      ctx.lineTo(cx + w / 2, cy - hh / 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - hh / 2);
      ctx.lineTo(cx, cy - hh / 4);
      ctx.stroke();
      for (let i = 1; i < 3; i++) {
        const yc = cy - hh / 4 + (i * (3 * hh / 4) / 3);
        ctx.beginPath();
        ctx.moveTo(cx - w / 2, yc);
        ctx.lineTo(cx + w / 2, yc);
        ctx.stroke();
      }
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(cx - 25, cy - hh / 4 - 5, 6, 10);
      ctx.fillRect(cx + 19, cy - hh / 4 - 5, 6, 10);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath();
    ctx.ellipse(cx + 10, cy + hh / 2 + 8, w / 2 + 10, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }, [color, propuesta, tipo, t]);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '320px 1fr', gap: 20 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Card t={t}>
          <h3 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 14px', color: t.text, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Camera size={16} /> Foto del espacio
          </h3>
          <div onClick={abrirFoto} style={{
            border: `2px dashed ${foto ? '#d97706' : t.border}`,
            borderRadius: 12, padding: 24, textAlign: 'center', cursor: 'pointer'
          }}>
            {foto ? (
              <img src={foto} alt="Espacio" style={{ width: '100%', height: 180, objectFit: 'cover', borderRadius: 8 }} />
            ) : (
              <>
                <Upload size={32} style={{ color: t.textSubtle, marginBottom: 8 }} />
                <p style={{ fontSize: 13, color: t.text, margin: 0 }}>{Capacitor.isNativePlatform() ? 'Tocar para tomar foto' : 'Click para subir foto'}</p>
                <p style={{ fontSize: 11, color: t.textSubtle, margin: '4px 0 0' }}>JPG, PNG hasta 10MB</p>
              </>
            )}
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleUpload} style={{ display: 'none' }} />
          </div>
        </Card>

        <Card t={t}>
          <h3 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 14px', color: t.text, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Palette size={16} /> Preferencias
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={labelStyle(t)}>Cliente</label>
              <select value={proyectoId} onChange={e => setProyectoId(e.target.value)} style={inputStyle(t)}>
                {proyectos.map(p => <option key={p.id} value={p.id}>{p.cliente}</option>)}
              </select>
            </div>
            <div>
              <label style={labelStyle(t)}>Tipo</label>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 6 }}>
                {['Closet', 'Cocina', 'Mueble TV'].map(tt => (
                  <button key={tt} onClick={() => setTipo(tt)} style={chipStyle(t, tipo === tt)}>{tt}</button>
                ))}
              </div>
            </div>
            <div>
              <label style={labelStyle(t)}>Color</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6 }}>
                {['#92400e', '#451a03', '#78716c', '#fbbf24', '#1c1917', '#fafaf9'].map(c => (
                  <button key={c} onClick={() => setColor(c)} style={{
                    aspectRatio: '1', borderRadius: 8,
                    border: `2px solid ${color === c ? '#d97706' : t.border}`,
                    background: c, cursor: 'pointer',
                    transform: color === c ? 'scale(1.1)' : 'scale(1)',
                    transition: 'all 0.15s'
                  }} />
                ))}
              </div>
            </div>
            <div>
              <label style={labelStyle(t)}>Estilo</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
                {['Moderno', 'Rústico', 'Industrial', 'Clásico'].map(e => (
                  <button key={e} onClick={() => setEstilo(e)} style={chipStyle(t, estilo === e)}>{e}</button>
                ))}
              </div>
            </div>
            <Btn variant="amber" icon={Sparkles} onClick={generar} disabled={!foto || generando} style={{ width: '100%' }}>
              {generando ? 'Generando...' : 'Generar diseño 3D'}
            </Btn>
          </div>
        </Card>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Card t={t}>
          <h3 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 14px', color: t.text, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Box size={16} /> Renderizado 3D
          </h3>
          <canvas ref={canvasRef} style={{ width: '100%', borderRadius: 10 }} />
        </Card>

        {propuesta && (
          <Card t={t} style={{ background: 'linear-gradient(135deg, #fef3c7, #fffbeb)' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
              <Sparkles size={20} color="#d97706" style={{ marginTop: 2 }} />
              <div>
                <h4 style={{ fontSize: 14, fontWeight: 700, margin: 0, color: '#1c1917' }}>Propuesta generada</h4>
                <p style={{ fontSize: 13, color: '#44403c', margin: '6px 0 0', lineHeight: 1.5 }}>{propuesta.descripcion}</p>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 14, paddingTop: 14, borderTop: '1px solid #fde68a' }}>
              <div>
                <p style={{ fontSize: 10, color: '#92400e', textTransform: 'uppercase', fontWeight: 700, margin: 0 }}>Materiales</p>
                <p style={{ fontSize: 12, fontWeight: 600, margin: '4px 0 0', color: '#1c1917' }}>{propuesta.materiales.slice(0, 2).join(', ')}</p>
              </div>
              <div>
                <p style={{ fontSize: 10, color: '#92400e', textTransform: 'uppercase', fontWeight: 700, margin: 0 }}>Precio</p>
                <p style={{ fontSize: 16, fontWeight: 800, margin: '4px 0 0', color: '#1c1917' }}>{fmtCOPshort(propuesta.precio)}</p>
              </div>
              <div>
                <p style={{ fontSize: 10, color: '#92400e', textTransform: 'uppercase', fontWeight: 700, margin: 0 }}>Entrega</p>
                <p style={{ fontSize: 16, fontWeight: 800, margin: '4px 0 0', color: '#1c1917' }}>{propuesta.tiempo}</p>
              </div>
            </div>
            <Btn variant="whatsapp" icon={Phone} onClick={enviarCliente} style={{ width: '100%', marginTop: 16 }}>
              Enviar al cliente por WhatsApp
            </Btn>
          </Card>
        )}
      </div>
    </div>
  );
}

const chipStyle = (t, active) => ({
  padding: '8px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600,
  border: `1px solid ${active ? '#1c1917' : t.border}`,
  background: active ? '#1c1917' : 'transparent',
  color: active ? '#fff' : t.text, cursor: 'pointer',
  transition: 'all 0.15s'
});

function shade(color, percent) {
  const num = parseInt(color.replace('#', ''), 16);
  const amt = Math.round(2.55 * percent);
  const R = (num >> 16) + amt;
  const G = (num >> 8 & 0xFF) + amt;
  const B = (num & 0xFF) + amt;
  return '#' + (0x1000000 + (R < 255 ? R < 1 ? 0 : R : 255) * 0x10000 + (G < 255 ? G < 1 ? 0 : G : 255) * 0x100 + (B < 255 ? B < 1 ? 0 : B : 255)).toString(16).slice(1);
}

// ============================================================
// TAREAS
// ============================================================
function Tareas({ t, tareas, loading, crearTarea, actualizarTarea, eliminarTarea, proyectos, empleados, showNotif }) {
  const isMobile = useIsMobile();
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const { confirm, ConfirmDialog } = useConfirm();

  const moverTarea = async (id, nuevoEstado) => {
    try {
      await actualizarTarea(id, { estado: nuevoEstado });
      showNotif('Tarea movida');
    } catch (err) {
      showNotif('No se pudo mover la tarea', 'error');
    }
  };

  const handleSave = async (data) => {
    const cleaned = {
      titulo: data.titulo, asignado: data.asignado, estado: data.estado,
      proyecto: data.proyecto || null, prioridad: data.prioridad, fecha: data.fecha,
    };
    try {
      if (editing) {
        await actualizarTarea(editing.id, cleaned);
        showNotif('Tarea actualizada');
      } else {
        await crearTarea(cleaned);
        showNotif('Tarea creada');
      }
      setShowModal(false);
      setEditing(null);
    } catch (err) {
      showNotif('No se pudo guardar: ' + (err.message || 'error'), 'error');
    }
  };

  const handleDelete = (tarea) => {
    confirm(`Eliminar tarea "${tarea.titulo}".`, async () => {
      try {
        await eliminarTarea(tarea.id);
        showNotif('Tarea eliminada');
      } catch (err) {
        showNotif('No se pudo eliminar: ' + (err.message || 'error'), 'error');
      }
    });
  };

  const enviarTarea = (tarea) => {
    const proyecto = proyectos.find(p => p.id === tarea.proyecto);
    const empleado = empleados.find(e => e.nombre === tarea.asignado);
    const msg = `*Tarea asignada - JF Closet & Cocinas*\n\n*Tarea:* ${tarea.titulo}\n*Proyecto:* ${proyecto?.cliente} - ${proyecto?.tipo}\n*Prioridad:* ${tarea.prioridad.toUpperCase()}\n*Fecha:* ${fmtDate(tarea.fecha)}\n${proyecto?.direccion ? `*Dirección:* ${proyecto.direccion}` : ''}`;
    enviarWhatsApp(empleado?.telefono || '', msg);
  };

  const cols = [
    { id: 'pendiente', label: 'Pendiente', color: '#a8a29e' },
    { id: 'progreso', label: 'En proceso', color: '#d97706' },
    { id: 'terminado', label: 'Terminado', color: '#16a34a' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <ConfirmDialog t={t} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <p style={{ fontSize: 13, color: t.textMuted, margin: 0 }}>
          {loading && tareas.length === 0 ? 'Cargando tareas…' : 'Gestiona y comparte tareas con tu equipo via WhatsApp'}
        </p>
        <Btn variant="primary" icon={Plus} onClick={() => { setEditing(null); setShowModal(true); }}>Nueva tarea</Btn>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 14 }}>
        {cols.map(col => (
          <Card t={t} padding={16} key={col.id} style={{ borderTop: `3px solid ${col.color}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 13.5, fontWeight: 700, margin: 0, color: t.text }}>{col.label}</h3>
              <span style={{ fontSize: 11, padding: '3px 10px', background: t.bgAlt, borderRadius: 20, fontWeight: 700, color: t.textMuted }}>
                {tareas.filter(t => t.estado === col.id).length}
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 200 }}>
              {tareas.filter(tt => tt.estado === col.id).map(tarea => {
                const proyecto = proyectos.find(p => p.id === tarea.proyecto);
                return (
                  <div key={tarea.id} style={{
                    padding: 12, borderRadius: 10,
                    background: t.bgAlt, border: `1px solid ${t.border}`
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                      <p style={{ fontSize: 12.5, fontWeight: 600, margin: 0, color: t.text, flex: 1 }}>{tarea.titulo}</p>
                      <Badge variant={tarea.prioridad === 'alta' ? 'rose' : tarea.prioridad === 'media' ? 'amber' : 'default'}>{tarea.prioridad}</Badge>
                    </div>
                    <p style={{ fontSize: 11, color: t.textMuted, margin: '0 0 10px' }}>{proyecto?.cliente}</p>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <div style={{
                          width: 22, height: 22, borderRadius: 11,
                          background: '#fde68a', display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 10, fontWeight: 700, color: '#92400e'
                        }}>{tarea.asignado.charAt(0)}</div>
                        <span style={{ fontSize: 10.5, color: t.textMuted }}>{tarea.asignado}</span>
                      </div>
                      <span style={{ fontSize: 10, color: t.textSubtle }}>{tarea.fecha?.slice(5)}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 4, paddingTop: 8, borderTop: `1px solid ${t.border}` }}>
                      {col.id !== 'pendiente' && (
                        <button onClick={() => moverTarea(tarea.id, col.id === 'terminado' ? 'progreso' : 'pendiente')}
                          style={smallBtn(t)}>←</button>
                      )}
                      {col.id !== 'terminado' && (
                        <button onClick={() => moverTarea(tarea.id, col.id === 'pendiente' ? 'progreso' : 'terminado')}
                          style={smallBtn(t)}>→</button>
                      )}
                      <button onClick={() => enviarTarea(tarea)}
                        style={{ ...smallBtn(t), background: '#22c55e', color: '#fff', border: 'none' }}><Phone size={12} /></button>
                      <button onClick={() => { setEditing(tarea); setShowModal(true); }}
                        style={smallBtn(t)}><Edit2 size={12} /></button>
                      <button onClick={() => handleDelete(tarea)}
                        style={smallBtn(t)}><Trash2 size={12} color="#dc2626" /></button>
                    </div>
                  </div>
                );
              })}
              {tareas.filter(tt => tt.estado === col.id).length === 0 && (
                <p style={{ fontSize: 12, color: t.textSubtle, textAlign: 'center', padding: '20px 0' }}>Sin tareas</p>
              )}
            </div>
          </Card>
        ))}
      </div>

      {showModal && (
        <FormModal t={t}
          title={editing ? 'Editar tarea' : 'Nueva tarea'}
          initial={editing || { titulo: '', asignado: empleados[0]?.nombre || '', estado: 'pendiente', proyecto: proyectos[0]?.id, prioridad: 'media', fecha: new Date().toISOString().slice(0, 10) }}
          fields={[
            { name: 'titulo', label: 'Descripción', type: 'text', required: true, placeholder: 'Ej: Cortar tableros cocina' },
            { name: 'asignado', label: 'Asignar a', type: 'select', options: empleados.map(e => e.nombre) },
            { name: 'proyecto', label: 'Proyecto', type: 'select', options: proyectos.map(p => ({ value: p.id, label: `${p.cliente} - ${p.tipo}` })) },
            { name: 'prioridad', label: 'Prioridad', type: 'select', options: ['baja', 'media', 'alta'] },
            { name: 'estado', label: 'Estado', type: 'select', options: [{ value: 'pendiente', label: 'Pendiente' }, { value: 'progreso', label: 'En proceso' }, { value: 'terminado', label: 'Terminado' }] },
            { name: 'fecha', label: 'Fecha límite', type: 'date' },
          ]}
          onSave={handleSave}
          onClose={() => { setShowModal(false); setEditing(null); }}
        />
      )}
    </div>
  );
}

const smallBtn = (t) => ({
  flex: 1, padding: '5px 8px', fontSize: 11,
  border: `1px solid ${t.border}`, borderRadius: 6,
  background: t.surface, color: t.text, cursor: 'pointer',
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center'
});

// ============================================================
// AGENDA
// ============================================================
function Agenda({ t, citas, loading, crearCita, actualizarCita, eliminarCita, proyectos, showNotif }) {
  const isMobile = useIsMobile();
  const [mes, setMes] = useState(new Date().getMonth());
  const [ano, setAno] = useState(new Date().getFullYear());
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const { confirm, ConfirmDialog } = useConfirm();

  const diasMes = new Date(ano, mes + 1, 0).getDate();
  const primerDia = new Date(ano, mes, 1).getDay();
  const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const dias = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

  const citasDelDia = (dia) => {
    const fecha = `${ano}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
    return citas.filter(c => c.fecha === fecha);
  };

  const handleSave = async (data) => {
    const cleaned = {
      cliente: data.cliente, tipo: data.tipo, fecha: data.fecha,
      hora: data.hora, proyecto: data.proyecto || null, notas: data.notas,
    };
    try {
      if (editing) {
        await actualizarCita(editing.id, cleaned);
        showNotif('Cita actualizada');
      } else {
        await crearCita(cleaned);
        showNotif('Cita creada');
      }
      setShowModal(false);
      setEditing(null);
    } catch (err) {
      showNotif('No se pudo guardar: ' + (err.message || 'error'), 'error');
    }
  };

  const handleDelete = (c) => {
    confirm(`Eliminar cita con ${c.cliente}.`, async () => {
      try {
        await eliminarCita(c.id);
        showNotif('Cita eliminada');
      } catch (err) {
        showNotif('No se pudo eliminar: ' + (err.message || 'error'), 'error');
      }
    });
  };

  const recordar = (c) => {
    const proy = proyectos.find(p => p.id === c.proyecto);
    const msg = `*Recordatorio - JF Closet & Cocinas*\n\nHola ${c.cliente}, le recordamos su cita:\n\n*Tipo:* ${c.tipo}\n*Fecha:* ${fmtDate(c.fecha)}\n*Hora:* ${c.hora}\n${c.notas ? `*Notas:* ${c.notas}` : ''}\n\n¡Hasta pronto!`;
    enviarWhatsApp(proy?.telefono || '', msg);
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 320px', gap: 20 }}>
      <ConfirmDialog t={t} />

      <Card t={t}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: t.text }}>{meses[mes]} {ano}</h3>
          <div style={{ display: 'flex', gap: 6 }}>
            <Btn variant="outline" size="sm" onClick={() => mes === 0 ? (setMes(11), setAno(ano - 1)) : setMes(mes - 1)}>‹</Btn>
            <Btn variant="outline" size="sm" onClick={() => { setMes(new Date().getMonth()); setAno(new Date().getFullYear()); }}>Hoy</Btn>
            <Btn variant="outline" size="sm" onClick={() => mes === 11 ? (setMes(0), setAno(ano + 1)) : setMes(mes + 1)}>›</Btn>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, marginBottom: 8 }}>
          {dias.map(d => <div key={d} style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, color: t.textMuted, padding: 8 }}>{d}</div>)}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
          {Array.from({ length: primerDia }).map((_, i) => <div key={`e${i}`} style={{ aspectRatio: '1' }} />)}
          {Array.from({ length: diasMes }).map((_, i) => {
            const dia = i + 1;
            const citasHoy = citasDelDia(dia);
            const esHoy = dia === new Date().getDate() && mes === new Date().getMonth() && ano === new Date().getFullYear();
            return (
              <div key={dia} style={{
                aspectRatio: '1', border: `1px solid ${esHoy ? '#d97706' : t.border}`,
                borderRadius: 8, padding: 4,
                background: esHoy ? '#fef3c7' : t.surface,
                cursor: 'pointer'
              }}>
                <p style={{ fontSize: 12, fontWeight: 700, margin: 0, color: esHoy ? '#92400e' : t.text }}>{dia}</p>
                {citasHoy.slice(0, 2).map(c => (
                  <div key={c.id} style={{
                    fontSize: 9, padding: '2px 4px', marginTop: 2,
                    background: '#d97706', color: '#fff', borderRadius: 3,
                    overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis'
                  }}>{c.hora} {c.cliente.split(' ')[0]}</div>
                ))}
              </div>
            );
          })}
        </div>
      </Card>

      <Card t={t}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0, color: t.text }}>Próximas citas</h3>
          <Btn variant="primary" size="sm" icon={Plus} onClick={() => { setEditing(null); setShowModal(true); }}>Nueva</Btn>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 500, overflowY: 'auto' }}>
          {citas.sort((a, b) => a.fecha.localeCompare(b.fecha)).map(c => {
            const proy = proyectos.find(p => p.id === c.proyecto);
            return (
              <div key={c.id} style={{ padding: 12, border: `1px solid ${t.border}`, borderRadius: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <strong style={{ fontSize: 12.5, color: t.text }}>{c.cliente}</strong>
                  <span style={{ fontSize: 10, color: t.textMuted }}>{c.fecha.slice(5)} · {c.hora}</span>
                </div>
                <p style={{ fontSize: 11, color: t.textMuted, margin: 0 }}>{c.tipo}</p>
                {c.notas && <p style={{ fontSize: 10.5, color: t.textSubtle, fontStyle: 'italic', margin: '4px 0 0' }}>"{c.notas}"</p>}
                <div style={{ display: 'flex', gap: 5, marginTop: 8 }}>
                  <Btn variant="whatsapp" size="sm" icon={Phone} onClick={() => recordar(c)}>Recordar</Btn>
                  <button onClick={() => { setEditing(c); setShowModal(true); }} style={smallBtn(t)}><Edit2 size={11} /></button>
                  <button onClick={() => handleDelete(c)} style={smallBtn(t)}><Trash2 size={11} color="#dc2626" /></button>
                </div>
              </div>
            );
          })}
          {loading && citas.length === 0 && <p style={{ fontSize: 12, color: t.textSubtle, textAlign: 'center', padding: 20 }}>Cargando citas…</p>}
          {!loading && citas.length === 0 && <p style={{ fontSize: 12, color: t.textSubtle, textAlign: 'center', padding: 20 }}>No hay citas</p>}
        </div>
      </Card>

      {showModal && (
        <FormModal t={t}
          title={editing ? 'Editar cita' : 'Nueva cita'}
          initial={editing || { cliente: '', tipo: 'Visita técnica', fecha: new Date().toISOString().slice(0, 10), hora: '10:00', proyecto: proyectos[0]?.id, notas: '' }}
          fields={[
            { name: 'cliente', label: 'Cliente', type: 'text', required: true },
            { name: 'tipo', label: 'Tipo', type: 'select', options: ['Visita técnica', 'Presentación diseño', 'Toma de medidas', 'Entrega parcial', 'Entrega final', 'Instalación', 'Cobro', 'Otro'] },
            { name: 'proyecto', label: 'Proyecto', type: 'select', options: proyectos.map(p => ({ value: p.id, label: p.cliente })) },
            { name: 'fecha', label: 'Fecha', type: 'date' },
            { name: 'hora', label: 'Hora', type: 'time' },
            { name: 'notas', label: 'Notas', type: 'textarea' },
          ]}
          onSave={handleSave}
          onClose={() => { setShowModal(false); setEditing(null); }}
        />
      )}
    </div>
  );
}

// ============================================================
// PRESUPUESTO (corregido y con vincular a proyecto)
// ============================================================
function Presupuesto({ t, proyectos, actualizarProyecto, presupuestos, loading, guardarPartidas, guardarMargen, verUtilidad, showNotif }) {
  const isMobile = useIsMobile();
  const [seleccionado, setSeleccionado] = useState(proyectos[0]?.id);
  const [showPartidaModal, setShowPartidaModal] = useState(false);
  const [editingPartida, setEditingPartida] = useState(null);
  const { confirm, ConfirmDialog } = useConfirm();

  const presupuestoActual = presupuestos.find(p => p.proyectoId === seleccionado) || {
    id: null, proyectoId: seleccionado, partidas: [], margen: 25, fecha: new Date().toISOString().slice(0, 10)
  };

  // margen con estado local: edición fluida + persistencia en onBlur (no en
  // cada tecla, para no machacar la DB). Se resincroniza al cambiar de proyecto.
  const [margenLocal, setMargenLocal] = useState(presupuestoActual.margen);
  useEffect(() => { setMargenLocal(presupuestoActual.margen); }, [seleccionado, presupuestoActual.id]);

  const proyecto = proyectos.find(p => p.id === seleccionado);
  const subtotal = presupuestoActual.partidas.reduce((s, p) => s + toNum(p.total), 0);
  const total = subtotal * (1 + toNum(margenLocal) / 100);
  const rentabilidad = total > 0 ? ((total - subtotal) / total * 100) : 0;

  const handleSavePartida = async (data) => {
    const cantidad = toNum(data.cantidad);
    const precio = toNum(data.precio);
    const partidaCalc = { concepto: data.concepto, cantidad, precio, total: cantidad * precio };
    const nuevas = editingPartida !== null
      ? presupuestoActual.partidas.map((p, i) => i === editingPartida ? partidaCalc : p)
      : [...presupuestoActual.partidas, partidaCalc];
    try {
      await guardarPartidas(seleccionado, nuevas, margenLocal);
      showNotif(editingPartida !== null ? 'Partida actualizada' : 'Partida agregada');
      setShowPartidaModal(false);
      setEditingPartida(null);
    } catch (err) {
      showNotif('No se pudo guardar: ' + (err.message || 'error'), 'error');
    }
  };

  const handleDeletePartida = (idx) => {
    confirm('Eliminar esta partida del presupuesto.', async () => {
      try {
        await guardarPartidas(seleccionado, presupuestoActual.partidas.filter((_, i) => i !== idx), margenLocal);
        showNotif('Partida eliminada');
      } catch (err) {
        showNotif('No se pudo eliminar: ' + (err.message || 'error'), 'error');
      }
    });
  };

  const persistirMargen = async () => {
    try {
      await guardarMargen(seleccionado, margenLocal);
    } catch (err) {
      showNotif('No se pudo guardar el margen', 'error');
    }
  };

  const aplicarAlProyecto = () => {
    actualizarProyecto(seleccionado, { presupuesto: Math.round(total) }).catch(() => showNotif('No se pudo actualizar el proyecto', 'error'));
    showNotif('Total aplicado al proyecto');
  };

  const generarTexto = () => {
    let texto = `*JF CLOSET & COCINAS*\n*PRESUPUESTO*\n\n`;
    texto += `*Cliente:* ${proyecto?.cliente}\n*Proyecto:* ${proyecto?.tipo}\n*Fecha:* ${fmtDate(presupuestoActual.fecha)}\n\n`;
    texto += `*PARTIDAS:*\n`;
    presupuestoActual.partidas.forEach(p => {
      texto += `• ${p.concepto}: ${p.cantidad} × ${fmtCOP(p.precio)} = ${fmtCOP(p.total)}\n`;
    });
    texto += `\n*Subtotal:* ${fmtCOP(subtotal)}\n*Margen ${presupuestoActual.margen}%:* ${fmtCOP(subtotal * presupuestoActual.margen / 100)}\n*TOTAL:* ${fmtCOP(total)}`;
    return texto;
  };

  const exportar = () => {
    const blob = new Blob([generarTexto().replace(/\*/g, '')], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `presupuesto-${proyecto?.cliente}.txt`;
    a.click();
    showNotif('Presupuesto descargado');
  };

  const enviarWA = () => enviarWhatsApp(proyecto?.telefono || '', generarTexto());

  // CORRECCIÓN: total presupuestos usa toNum
  const totalGeneral = proyectos.reduce((s, p) => s + toNum(p.presupuesto), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <ConfirmDialog t={t} />

      {verUtilidad && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
          <KPICard t={t} label="Total presupuestado" value={fmtCOPshort(totalGeneral)} change={`${proyectos.length} proyectos`} icon={DollarSign} accent="amber" />
          <KPICard t={t} label="Subtotal actual" value={fmtCOPshort(subtotal)} change="Costes directos" icon={TrendingUp} accent="stone" />
          <KPICard t={t} label="Total con margen" value={fmtCOPshort(total)} change={`Margen ${margenLocal}%`} icon={Target} accent="blue" />
          <KPICard t={t} label="Rentabilidad" value={`${rentabilidad.toFixed(1)}%`} change="Sobre venta" icon={Briefcase} accent="emerald" />
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '280px 1fr', gap: 20 }}>
        <Card t={t}>
          <h3 style={{ fontSize: 13, fontWeight: 700, margin: '0 0 12px', color: t.text }}>Proyectos</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 600, overflowY: 'auto' }}>
            {proyectos.map(p => {
              const sel = seleccionado === p.id;
              return (
                <button key={p.id} onClick={() => setSeleccionado(p.id)} style={{
                  textAlign: 'left', padding: 12, borderRadius: 10,
                  background: sel ? '#1c1917' : t.bgAlt,
                  border: `1px solid ${sel ? '#1c1917' : t.border}`,
                  cursor: 'pointer', transition: 'all 0.15s'
                }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: sel ? '#fff' : t.text }}>{p.cliente}</div>
                  <div style={{ fontSize: 10.5, color: sel ? '#a8a29e' : t.textMuted, margin: '2px 0 4px' }}>{p.tipo}</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: sel ? '#fbbf24' : '#d97706' }}>{fmtCOP(p.presupuesto)}</div>
                </button>
              );
            })}
          </div>
        </Card>

        <Card t={t}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: t.text }}>{proyecto?.cliente}</h3>
              <p style={{ fontSize: 12, color: t.textMuted, margin: '4px 0 0' }}>{proyecto?.tipo}</p>
            </div>
            {verUtilidad && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <Btn variant="primary" size="sm" icon={Plus} onClick={() => { setEditingPartida(null); setShowPartidaModal(true); }}>Partida</Btn>
                <Btn variant="whatsapp" size="sm" icon={Phone} onClick={enviarWA}>WhatsApp</Btn>
                <Btn variant="outline" size="sm" icon={Download} onClick={exportar}>Exportar</Btn>
              </div>
            )}
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 14 }}>
            <thead>
              <tr style={{ borderBottom: `2px solid ${t.border}` }}>
                <th style={{ textAlign: 'left', padding: '10px 0', fontSize: 10, color: t.textMuted, textTransform: 'uppercase', fontWeight: 700 }}>Concepto</th>
                <th style={{ textAlign: 'right', padding: '10px 0', fontSize: 10, color: t.textMuted, textTransform: 'uppercase', fontWeight: 700 }}>Cant.</th>
                {verUtilidad && <th style={{ textAlign: 'right', padding: '10px 0', fontSize: 10, color: t.textMuted, textTransform: 'uppercase', fontWeight: 700 }}>Precio</th>}
                {verUtilidad && <th style={{ textAlign: 'right', padding: '10px 0', fontSize: 10, color: t.textMuted, textTransform: 'uppercase', fontWeight: 700 }}>Total</th>}
                {verUtilidad && <th></th>}
              </tr>
            </thead>
            <tbody>
              {presupuestoActual.partidas.map((p, i) => (
                <tr key={i} style={{ borderBottom: `1px solid ${t.borderLight}` }}>
                  <td style={{ padding: '12px 0', fontSize: 13, color: t.text }}>{p.concepto}</td>
                  <td style={{ textAlign: 'right', fontSize: 13, color: t.text }}>{p.cantidad}</td>
                  {verUtilidad && <td style={{ textAlign: 'right', fontSize: 12.5, color: t.textMuted }}>{fmtCOP(p.precio)}</td>}
                  {verUtilidad && <td style={{ textAlign: 'right', fontSize: 13, fontWeight: 700, color: t.text }}>{fmtCOP(p.total)}</td>}
                  {verUtilidad && (
                    <td style={{ textAlign: 'right' }}>
                      <button onClick={() => { setEditingPartida(i); setShowPartidaModal(true); }} style={iconBtnStyle(t.textMuted, t.bgAlt)}><Edit2 size={13} /></button>
                      <button onClick={() => handleDeletePartida(i)} style={iconBtnStyle('#dc2626', '#fee2e2')}><Trash2 size={13} /></button>
                    </td>
                  )}
                </tr>
              ))}
              {presupuestoActual.partidas.length === 0 && (
                <tr><td colSpan={verUtilidad ? 5 : 2} style={{ textAlign: 'center', padding: 32, color: t.textSubtle, fontSize: 13 }}>
                  {loading ? 'Cargando presupuesto…' : (verUtilidad ? 'Aún no hay partidas. Agrega la primera.' : 'Sin partidas.')}
                </td></tr>
              )}
            </tbody>
          </table>

          {verUtilidad && presupuestoActual.partidas.length > 0 && (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '14px 0', borderTop: `2px solid ${t.border}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ color: t.textMuted }}>Subtotal coste</span>
                  <span style={{ color: t.text }}>{fmtCOP(subtotal)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                  <span style={{ color: t.textMuted }}>Margen</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input type="number" min="0" max="200" value={margenLocal}
                      onChange={e => setMargenLocal(e.target.value)}
                      onBlur={persistirMargen}
                      style={{ width: 60, padding: '4px 8px', border: `1px solid ${t.border}`, borderRadius: 6, textAlign: 'right', fontSize: 12, background: t.bg, color: t.text }} />
                    <span style={{ color: t.textMuted }}>%</span>
                    <span style={{ color: t.text, minWidth: 100, textAlign: 'right' }}>{fmtCOP(subtotal * toNum(margenLocal) / 100)}</span>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 18, fontWeight: 800, paddingTop: 10, borderTop: `1px solid ${t.borderLight}` }}>
                  <span style={{ color: t.text }}>TOTAL</span>
                  <span style={{ color: '#d97706' }}>{fmtCOP(total)}</span>
                </div>
              </div>

              <div style={{
                marginTop: 16, padding: 14, borderRadius: 10,
                background: 'linear-gradient(135deg, #d1fae5, #a7f3d0)',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center'
              }}>
                <div>
                  <p style={{ fontSize: 12.5, fontWeight: 700, margin: 0, color: '#065f46' }}>Rentabilidad estimada</p>
                  <p style={{ fontSize: 11, color: '#047857', margin: '2px 0 0' }}>Margen sobre precio de venta</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <p style={{ fontSize: 24, fontWeight: 800, margin: 0, color: '#065f46' }}>{rentabilidad.toFixed(1)}%</p>
                  <Btn variant="primary" size="sm" onClick={aplicarAlProyecto}>Aplicar al proyecto</Btn>
                </div>
              </div>
            </>
          )}
        </Card>
      </div>

      {showPartidaModal && (
        <FormModal t={t}
          title={editingPartida !== null ? 'Editar partida' : 'Nueva partida'}
          initial={editingPartida !== null ? presupuestoActual.partidas[editingPartida] : { concepto: '', cantidad: 1, precio: 0 }}
          fields={[
            { name: 'concepto', label: 'Concepto', type: 'text', required: true, placeholder: 'Ej: MDF 18mm, Mano de obra...' },
            { name: 'cantidad', label: 'Cantidad', type: 'number', required: true, min: 0.01 },
            { name: 'precio', label: 'Precio unitario (COP)', type: 'number', required: true, min: 1 },
          ]}
          onSave={handleSavePartida}
          onClose={() => { setShowPartidaModal(false); setEditingPartida(null); }}
        />
      )}
    </div>
  );
}

// ============================================================
// INVENTARIO
// ============================================================
function Inventario({ t, inventario, loading, crearMaterial, actualizarMaterial, eliminarMaterial, showNotif }) {
  const [filtro, setFiltro] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const { confirm, ConfirmDialog } = useConfirm();

  const filtrados = inventario.filter(i => i.material.toLowerCase().includes(filtro.toLowerCase()));
  const valorTotal = inventario.reduce((s, i) => s + (toNum(i.stock) * toNum(i.precio)), 0);
  const criticos = inventario.filter(i => toNum(i.stock) < toNum(i.minimo));

  const handleSave = async (data) => {
    const cleaned = {
      material: data.material, unidad: data.unidad, proveedor: data.proveedor,
      stock: toNum(data.stock), minimo: toNum(data.minimo), precio: toNum(data.precio),
    };
    try {
      if (editing) {
        await actualizarMaterial(editing.id, cleaned);
        showNotif('Material actualizado');
      } else {
        await crearMaterial(cleaned);
        showNotif('Material agregado');
      }
      setShowModal(false);
      setEditing(null);
    } catch (e) {
      showNotif('No se pudo guardar: ' + (e.message || 'error'), 'error');
    }
  };

  const handleDelete = (item) => {
    confirm(`Eliminar "${item.material}" del inventario.`, async () => {
      try {
        await eliminarMaterial(item.id);
        showNotif('Material eliminado');
      } catch (e) {
        showNotif('No se pudo eliminar: ' + (e.message || 'error'), 'error');
      }
    });
  };

  const ajustar = async (item, n) => {
    const nuevo = Math.max(0, toNum(item.stock) + n);
    try {
      await actualizarMaterial(item.id, { stock: nuevo });
    } catch (e) {
      showNotif('No se pudo ajustar el stock', 'error');
    }
  };

  const compartirCriticos = () => {
    if (criticos.length === 0) { showNotif('Sin materiales críticos', 'error'); return; }
    let msg = `*JF Closet & Cocinas - Materiales por reponer*\n\n`;
    criticos.forEach(c => msg += `• *${c.material}*: ${c.stock} ${c.unidad} (mín. ${c.minimo})\n  Proveedor: ${c.proveedor}\n\n`);
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <ConfirmDialog t={t} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
        <KPICard t={t} label="Valor inventario" value={fmtCOPshort(valorTotal)} change={`${inventario.length} productos`} icon={Package} accent="stone" />
        <KPICard t={t} label="Stock crítico" value={criticos.length} change="Reponer pronto" icon={AlertCircle} accent={criticos.length > 0 ? 'rose' : 'emerald'} />
        <KPICard t={t} label="Total productos" value={inventario.length} change="En catálogo" icon={Briefcase} accent="amber" />
      </div>

      <Card t={t} padding={0}>
        <div style={{ padding: 16, borderBottom: `1px solid ${t.border}`, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: 1, minWidth: 200, display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: t.bg, border: `1px solid ${t.border}`, borderRadius: 10 }}>
            <Search size={14} color={t.textMuted} />
            <input type="text" placeholder="Buscar material..." value={filtro} onChange={e => setFiltro(e.target.value)}
              style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', fontSize: 13, color: t.text }} />
          </div>
          {criticos.length > 0 && <Btn variant="whatsapp" icon={Phone} onClick={compartirCriticos}>Pedir críticos</Btn>}
          <Btn variant="primary" icon={Plus} onClick={() => { setEditing(null); setShowModal(true); }}>Nuevo material</Btn>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: t.bgAlt }}>
                {['Material', 'Stock', 'Mín.', 'Precio', 'Valor', 'Proveedor', 'Estado', ''].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '12px 16px', fontSize: 10.5, color: t.textMuted, textTransform: 'uppercase', fontWeight: 700 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && inventario.length === 0 && (
                <tr><td colSpan={8} style={{ ...tdStyle(t), textAlign: 'center', color: t.textMuted, padding: 28 }}>Cargando inventario…</td></tr>
              )}
              {!loading && filtrados.length === 0 && (
                <tr><td colSpan={8} style={{ ...tdStyle(t), textAlign: 'center', color: t.textMuted, padding: 28 }}>Sin materiales. Agregá el primero con "Nuevo material".</td></tr>
              )}
              {filtrados.map(item => {
                const crit = toNum(item.stock) < toNum(item.minimo);
                return (
                  <tr key={item.id} style={{ borderTop: `1px solid ${t.borderLight}` }}>
                    <td style={{ ...tdStyle(t), fontWeight: 600, fontSize: 13 }}>{item.material}</td>
                    <td style={tdStyle(t)}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button onClick={() => ajustar(item, -1)} style={stockBtn(t)}>−</button>
                        <span style={{ fontSize: 12.5, fontWeight: 600, minWidth: 80, textAlign: 'center' }}>{item.stock} {item.unidad}</span>
                        <button onClick={() => ajustar(item, 1)} style={stockBtn(t)}>+</button>
                      </div>
                    </td>
                    <td style={{ ...tdStyle(t), color: t.textMuted, fontSize: 12.5 }}>{item.minimo}</td>
                    <td style={{ ...tdStyle(t), fontSize: 12.5 }}>{fmtCOP(item.precio)}</td>
                    <td style={{ ...tdStyle(t), fontWeight: 700, fontSize: 13 }}>{fmtCOP(toNum(item.stock) * toNum(item.precio))}</td>
                    <td style={{ ...tdStyle(t), color: t.textMuted, fontSize: 12 }}>{item.proveedor}</td>
                    <td style={tdStyle(t)}><Badge variant={crit ? 'rose' : 'emerald'}>{crit ? 'Crítico' : 'OK'}</Badge></td>
                    <td style={tdStyle(t)}>
                      <button onClick={() => { setEditing(item); setShowModal(true); }} style={iconBtnStyle(t.textMuted, t.bgAlt)}><Edit2 size={14} /></button>
                      <button onClick={() => handleDelete(item)} style={iconBtnStyle('#dc2626', '#fee2e2')}><Trash2 size={14} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {showModal && (
        <FormModal t={t}
          title={editing ? 'Editar material' : 'Nuevo material'}
          initial={editing || { material: '', stock: 0, minimo: 0, unidad: 'unidades', precio: 0, proveedor: '' }}
          fields={[
            { name: 'material', label: 'Material', type: 'text', required: true },
            { name: 'stock', label: 'Stock actual', type: 'number', required: true, min: 0 },
            { name: 'minimo', label: 'Stock mínimo', type: 'number', required: true, min: 0 },
            { name: 'unidad', label: 'Unidad', type: 'select', options: ['unidades', 'tableros', 'm²', 'metros', 'rollos', 'kg', 'litros'] },
            { name: 'precio', label: 'Precio (COP)', type: 'number', required: true, min: 1 },
            { name: 'proveedor', label: 'Proveedor', type: 'text' },
          ]}
          onSave={handleSave}
          onClose={() => { setShowModal(false); setEditing(null); }}
        />
      )}
    </div>
  );
}

const stockBtn = (t) => ({
  width: 24, height: 24, borderRadius: 6,
  border: `1px solid ${t.border}`, background: t.bg, cursor: 'pointer',
  fontSize: 14, fontWeight: 700, color: t.text,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center'
});

// ============================================================
// NÓMINA
// ============================================================
function Nomina({ t, empleados, loading, crearEmpleado, actualizarEmpleado, eliminarEmpleado, proyectos, showNotif }) {
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const { confirm, ConfirmDialog } = useConfirm();

  const totalNomina = empleados.reduce((s, e) => {
    const horaExtra = (toNum(e.salarioBase) / 192) * 1.5;
    return s + toNum(e.salarioBase) + (toNum(e.horasExtra) * horaExtra);
  }, 0);

  const handleSave = async (data) => {
    const cleaned = {
      nombre: data.nombre, rol: data.rol, telefono: data.telefono,
      salarioBase: toNum(data.salarioBase),
      horasMes: toNum(data.horasMes),
      horasExtra: toNum(data.horasExtra),
      proyectoActual: data.proyectoActual ?? null,
    };
    try {
      if (editing) {
        await actualizarEmpleado(editing.id, cleaned);
        showNotif('Empleado actualizado');
      } else {
        await crearEmpleado(cleaned);
        showNotif('Empleado agregado');
      }
      setShowModal(false);
      setEditing(null);
    } catch (err) {
      showNotif('No se pudo guardar: ' + (err.message || 'error'), 'error');
    }
  };

  const handleDelete = (e) => {
    confirm(`Eliminar a ${e.nombre} de la nómina.`, async () => {
      try {
        await eliminarEmpleado(e.id);
        showNotif('Empleado eliminado');
      } catch (err) {
        showNotif('No se pudo eliminar: ' + (err.message || 'error'), 'error');
      }
    });
  };

  const enviarColilla = (e) => {
    const horaExtra = (toNum(e.salarioBase) / 192) * 1.5;
    const total = toNum(e.salarioBase) + (toNum(e.horasExtra) * horaExtra);
    const msg = `*JF Closet & Cocinas - Colilla de pago*\n\n*${e.nombre}*\n*Cargo:* ${e.rol}\n*Período:* Mes actual\n\n*Salario base:* ${fmtCOP(e.salarioBase)}\n*Horas extra:* ${e.horasExtra}h × ${fmtCOP(Math.round(horaExtra))}\n*Pago horas extra:* ${fmtCOP(Math.round(toNum(e.horasExtra) * horaExtra))}\n\n*TOTAL A PAGAR:* ${fmtCOP(Math.round(total))}`;
    enviarWhatsApp(e.telefono, msg);
  };

  const exportarNomina = () => {
    let texto = `JF CLOSET & COCINAS\nNÓMINA MENSUAL\n\n`;
    empleados.forEach(e => {
      const horaExtra = (toNum(e.salarioBase) / 192) * 1.5;
      const total = toNum(e.salarioBase) + (toNum(e.horasExtra) * horaExtra);
      texto += `${e.nombre} (${e.rol})\nBase: ${fmtCOP(e.salarioBase)} | Extras: ${e.horasExtra}h | Total: ${fmtCOP(Math.round(total))}\n\n`;
    });
    texto += `\nTOTAL NÓMINA: ${fmtCOP(Math.round(totalNomina))}`;
    const blob = new Blob([texto], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'nomina.txt';
    a.click();
    showNotif('Nómina exportada');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <ConfirmDialog t={t} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
        <KPICard t={t} label="Nómina del mes" value={fmtCOPshort(totalNomina)} change={`${empleados.length} empleados`} icon={DollarSign} accent="amber" />
        <KPICard t={t} label="Horas extra" value={empleados.reduce((s, e) => s + toNum(e.horasExtra), 0)} change="Total equipo" icon={Clock} accent="stone" />
        <KPICard t={t} label="Empleados" value={empleados.length} change="Activos" icon={Users} accent="blue" />
      </div>

      <Card t={t} padding={0}>
        <div style={{ padding: 16, borderBottom: `1px solid ${t.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0, color: t.text }}>Empleados</h3>
          <div style={{ display: 'flex', gap: 8 }}>
            <Btn variant="primary" icon={Plus} onClick={() => { setEditing(null); setShowModal(true); }}>Nuevo empleado</Btn>
            <Btn variant="outline" icon={FileDown} onClick={exportarNomina}>Exportar</Btn>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: t.bgAlt }}>
                {['Empleado', 'Rol', 'Salario base', 'Horas mes', 'H. extra', 'Total mes', ''].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '12px 16px', fontSize: 10.5, color: t.textMuted, textTransform: 'uppercase', fontWeight: 700 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {empleados.map(e => {
                const horaExtra = (toNum(e.salarioBase) / 192) * 1.5;
                const total = toNum(e.salarioBase) + (toNum(e.horasExtra) * horaExtra);
                return (
                  <tr key={e.id} style={{ borderTop: `1px solid ${t.borderLight}` }}>
                    <td style={tdStyle(t)}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{
                          width: 38, height: 38, borderRadius: 10,
                          background: 'linear-gradient(135deg, #fde68a, #fbbf24)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontWeight: 800, fontSize: 12, color: '#92400e'
                        }}>{e.nombre.split(' ').map(n => n.charAt(0)).join('').slice(0, 2)}</div>
                        <div>
                          <p style={{ fontSize: 13, fontWeight: 600, margin: 0, color: t.text }}>{e.nombre}</p>
                          <p style={{ fontSize: 11, color: t.textMuted, margin: 0 }}>{e.telefono}</p>
                        </div>
                      </div>
                    </td>
                    <td style={{ ...tdStyle(t), fontSize: 12.5, color: t.textMuted }}>{e.rol}</td>
                    <td style={{ ...tdStyle(t), fontSize: 13 }}>{fmtCOP(e.salarioBase)}</td>
                    <td style={{ ...tdStyle(t), fontSize: 12.5 }}>{e.horasMes}h</td>
                    <td style={tdStyle(t)}>
                      <Badge variant={toNum(e.horasExtra) > 10 ? 'amber' : 'default'}>{e.horasExtra}h</Badge>
                    </td>
                    <td style={{ ...tdStyle(t), fontWeight: 800, color: '#d97706', fontSize: 13.5 }}>{fmtCOP(Math.round(total))}</td>
                    <td style={tdStyle(t)}>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {e.telefono && <button onClick={() => enviarColilla(e)} style={iconBtnStyle('#16a34a', '#dcfce7')} title="Enviar colilla"><Phone size={14} /></button>}
                        <button onClick={() => { setEditing(e); setShowModal(true); }} style={iconBtnStyle(t.textMuted, t.bgAlt)}><Edit2 size={14} /></button>
                        <button onClick={() => handleDelete(e)} style={iconBtnStyle('#dc2626', '#fee2e2')}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {loading && empleados.length === 0 && (
                <tr><td colSpan="7" style={{ padding: 32, textAlign: 'center', color: t.textSubtle, fontSize: 13 }}>Cargando empleados…</td></tr>
              )}
              {!loading && empleados.length === 0 && (
                <tr><td colSpan="7" style={{ padding: 32, textAlign: 'center', color: t.textSubtle, fontSize: 13 }}>No hay empleados registrados</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {showModal && (
        <FormModal t={t}
          title={editing ? 'Editar empleado' : 'Nuevo empleado'}
          initial={editing || { nombre: '', rol: 'Carpintero', telefono: '', salarioBase: 0, horasMes: 192, horasExtra: 0, proyectoActual: proyectos[0]?.id || 1 }}
          fields={[
            { name: 'nombre', label: 'Nombre completo', type: 'text', required: true },
            { name: 'rol', label: 'Rol', type: 'select', options: ['Carpintero senior', 'Carpintero', 'Ayudante', 'Diseñador 3D', 'Instalador', 'Administrativo'] },
            { name: 'telefono', label: 'Teléfono (WhatsApp)', type: 'text', placeholder: '300 111 2222' },
            { name: 'salarioBase', label: 'Salario base (COP)', type: 'number', required: true, min: 1 },
            { name: 'horasMes', label: 'Horas del mes', type: 'number', min: 0 },
            { name: 'horasExtra', label: 'Horas extra', type: 'number', min: 0 },
            { name: 'proyectoActual', label: 'Proyecto actual', type: 'select', options: proyectos.map(p => ({ value: p.id, label: p.cliente })) },
          ]}
          onSave={handleSave}
          onClose={() => { setShowModal(false); setEditing(null); }}
        />
      )}
    </div>
  );
}
