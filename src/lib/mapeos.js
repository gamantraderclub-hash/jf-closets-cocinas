// ============================================================
// Mapeos DB <-> UI por tabla
// ============================================================
// El schema de Supabase usa nombres normalizados (nombre,
// stock_actual, ...) pero los componentes de la app usan su shape
// histórico (material, stock, ...). Estos mapeos traducen en ambos
// sentidos para migrar a Supabase SIN tocar la UI.
//
// mapToDB recibe objetos PARCIALES (ej. solo {stock} al ajustar),
// así que solo escribe las claves presentes.
// ============================================================

const num = (v) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^\d.-]/g, ''));
  return isNaN(n) ? 0 : n;
};

// -------- INVENTARIO --------
export function invFromDB(row) {
  return {
    id: row.id,
    material: row.nombre,
    stock: num(row.stock_actual),
    minimo: num(row.stock_minimo),
    unidad: row.unidad || 'unidades',
    precio: num(row.precio_unitario),
    proveedor: row.proveedor || '',
  };
}

export function invToDB(ui) {
  const out = {};
  if (ui.material !== undefined) out.nombre = ui.material;
  if (ui.stock !== undefined) out.stock_actual = num(ui.stock);
  if (ui.minimo !== undefined) out.stock_minimo = num(ui.minimo);
  if (ui.unidad !== undefined) out.unidad = ui.unidad;
  if (ui.precio !== undefined) out.precio_unitario = num(ui.precio);
  if (ui.proveedor !== undefined) out.proveedor = ui.proveedor;
  return out;
}

// -------- EMPLEADOS --------
// El schema `empleados` no tiene horasMes/horasExtra/proyectoActual (son del
// cálculo de nómina, no atributos estáticos del empleado). Para migrar sin
// cambiar la UI los guardamos en `notas` como JSON. La tabla `nomina` queda
// para persistir corridas reales de nómina más adelante. Ver NOTAS-DEUDA #18.
export function empFromDB(row) {
  let extra = {};
  try {
    extra = row.notas ? JSON.parse(row.notas) : {};
  } catch {
    extra = {};
  }
  return {
    id: row.id,
    nombre: row.nombre,
    rol: row.cargo || '',
    telefono: row.telefono || '',
    salarioBase: num(row.salario_base),
    horasMes: num(extra.horasMes),
    horasExtra: num(extra.horasExtra),
    proyectoActual: extra.proyectoActual ?? null,
  };
}

export function empToDB(ui) {
  const out = {};
  if (ui.nombre !== undefined) out.nombre = ui.nombre;
  if (ui.rol !== undefined) out.cargo = ui.rol;
  if (ui.telefono !== undefined) out.telefono = ui.telefono;
  if (ui.salarioBase !== undefined) out.salario_base = num(ui.salarioBase);
  // horas + proyecto actual stasheados en notas (no hay columnas para ellos)
  if (ui.horasMes !== undefined || ui.horasExtra !== undefined || ui.proyectoActual !== undefined) {
    out.notas = JSON.stringify({
      horasMes: num(ui.horasMes),
      horasExtra: num(ui.horasExtra),
      proyectoActual: ui.proyectoActual ?? null,
    });
  }
  return out;
}

// -------- PROYECTOS --------
// La UI usa 3 estados; el schema usa un enum de 5. Mapeamos en ambos sentidos.
const ESTADO_UI_A_DB = {
  'Diseño': 'cotizacion',
  'En proceso': 'en_proceso',
  'Terminado': 'completado',
};
const ESTADO_DB_A_UI = {
  cotizacion: 'Diseño',
  aprobado: 'En proceso',
  en_proceso: 'En proceso',
  completado: 'Terminado',
  cancelado: 'Terminado',
};
export const estadoToDB = (ui) => ESTADO_UI_A_DB[ui] || 'cotizacion';
export const estadoFromDB = (db) => ESTADO_DB_A_UI[db] || 'Diseño';

// Recibe una fila de proyectos con el cliente embebido (join).
export function proyFromDB(row) {
  const c = row.cliente || {};
  return {
    id: row.id,
    cliente: c.nombre || '',
    telefono: c.telefono || '',
    direccion: c.direccion || '',
    cliente_id: row.cliente_id || null,
    tipo: row.tipo || '',
    estado: estadoFromDB(row.estado),
    avance: num(row.avance),
    presupuesto: num(row.valor_total),
    costeReal: num(row.coste_real),
    abonado: num(row.abonado),
    fechaEntrega: row.fecha_entrega_estimada || '',
    notas: row.notas || '',
  };
}

// Mapea los campos NO-cliente de un objeto UI (parcial) a columnas de proyectos.
// El cliente_id lo resuelve el hook (find-or-create), no este mapeo.
export function proyCamposToDB(ui) {
  const out = {};
  if (ui.tipo !== undefined) out.tipo = ui.tipo;
  if (ui.notas !== undefined) out.notas = ui.notas;
  if (ui.estado !== undefined) out.estado = estadoToDB(ui.estado);
  if (ui.avance !== undefined) out.avance = Math.round(num(ui.avance));
  if (ui.presupuesto !== undefined) out.valor_total = num(ui.presupuesto);
  if (ui.costeReal !== undefined) out.coste_real = num(ui.costeReal);
  if (ui.abonado !== undefined) out.abonado = num(ui.abonado);
  if (ui.fechaEntrega !== undefined) out.fecha_entrega_estimada = ui.fechaEntrega || null;
  return out;
}

// -------- TAREAS --------
// estado UI (3) <-> enum del schema (4). asignado es un NOMBRE de empleado
// (ver migración asignado_nombre); proyecto es el uuid del proyecto.
const TAREA_ESTADO_UI_A_DB = { pendiente: 'pendiente', progreso: 'en_progreso', terminado: 'completada' };
const TAREA_ESTADO_DB_A_UI = { pendiente: 'pendiente', en_progreso: 'progreso', completada: 'terminado', cancelada: 'terminado' };
export const tareaEstadoToDB = (ui) => TAREA_ESTADO_UI_A_DB[ui] || 'pendiente';
export const tareaEstadoFromDB = (db) => TAREA_ESTADO_DB_A_UI[db] || 'pendiente';

export function tareaFromDB(row) {
  return {
    id: row.id,
    titulo: row.titulo,
    asignado: row.asignado_nombre || '',
    estado: tareaEstadoFromDB(row.estado),
    prioridad: row.prioridad || 'media',
    proyecto: row.proyecto_id || '',
    fecha: row.fecha_limite || '',
  };
}

export function tareaToDB(ui) {
  const out = {};
  if (ui.titulo !== undefined) out.titulo = ui.titulo;
  if (ui.asignado !== undefined) out.asignado_nombre = ui.asignado;
  if (ui.estado !== undefined) out.estado = tareaEstadoToDB(ui.estado);
  if (ui.prioridad !== undefined) out.prioridad = ui.prioridad;
  if (ui.proyecto !== undefined) out.proyecto_id = ui.proyecto || null;
  if (ui.fecha !== undefined) out.fecha_limite = ui.fecha || null;
  return out;
}

// -------- AGENDA (eventos_agenda) --------
// La UI separa fecha (YYYY-MM-DD) y hora (HH:MM); el schema usa un solo
// timestamp `fecha_inicio`. Combinamos al escribir y separamos al leer.
// El cliente se resuelve en el hook; `titulo` (NOT NULL) se sintetiza.
export function agendaFromDB(row) {
  const fi = row.fecha_inicio || '';
  return {
    id: row.id,
    cliente: row.cliente?.nombre || '',
    cliente_id: row.cliente_id || null,
    tipo: row.tipo || '',
    fecha: fi.slice(0, 10),
    hora: fi.slice(11, 16),
    proyecto: row.proyecto_id || '',
    notas: row.descripcion || '',
  };
}

export function agendaCamposToDB(ui) {
  const out = {};
  if (ui.tipo !== undefined) out.tipo = ui.tipo;
  if (ui.notas !== undefined) out.descripcion = ui.notas;
  if (ui.proyecto !== undefined) out.proyecto_id = ui.proyecto || null;
  if (ui.fecha !== undefined) {
    out.fecha_inicio = ui.fecha ? `${ui.fecha}T${ui.hora || '00:00'}:00` : null;
  }
  // titulo NOT NULL: sintetizar de tipo + cliente (la UI no tiene campo titulo)
  if (ui.tipo !== undefined || ui.cliente !== undefined) {
    out.titulo = [ui.tipo, ui.cliente].filter(Boolean).join(' - ') || 'Cita';
  }
  return out;
}

// -------- CONTRATOS --------
// La app guarda {id, fecha, cliente, proyecto, valor (string COP), estado, datos}
// donde `datos` es el formulario completo para regenerar el PDF. El PDF NO se
// guarda (se regenera al vuelo). Stasheamos lo display-only + `datos` en
// `contenido_html` (campo del schema pensado para regenerar) y mapeamos los
// campos clave a columnas para queryabilidad. Ver NOTAS-DEUDA.
const soloDigitos = (v) => Number(String(v ?? '').replace(/[^\d]/g, '')) || 0;

export function contratoFromDB(row) {
  let e = {};
  try {
    e = row.contenido_html ? JSON.parse(row.contenido_html) : {};
  } catch {
    e = {};
  }
  return {
    id: row.id,
    fecha: e.fecha || row.created_at || '',
    cliente: row.cliente_nombre || '',
    proyecto: e.proyecto || '',
    valor: e.valor || String(row.valor || ''),
    estado: 'Generado',
    datos: e.datos || {},
  };
}

export function contratoToDB(ui) {
  const out = {};
  if (ui.cliente !== undefined) out.cliente_nombre = ui.cliente;
  if (ui.datos !== undefined) {
    out.cliente_cedula = ui.datos?.clienteCC || null;
    out.cliente_direccion = ui.datos?.clienteDomicilio || null;
  }
  if (ui.valor !== undefined) out.valor = soloDigitos(ui.valor);
  out.estado = 'borrador'; // la app solo maneja 'Generado' -> enum 'borrador'
  if (ui.datos !== undefined || ui.proyecto !== undefined || ui.valor !== undefined || ui.fecha !== undefined) {
    out.contenido_html = JSON.stringify({ proyecto: ui.proyecto, valor: ui.valor, fecha: ui.fecha, datos: ui.datos });
  }
  return out;
}
