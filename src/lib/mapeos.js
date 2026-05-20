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
