// ============================================================
// Caché offline en localStorage (compartido por los hooks de datos)
// ============================================================
// Regla del proyecto: hay zonas sin señal en la carpintería. Cada módulo
// guarda su última lectura buena acá; si Supabase falla, se lee de acá.
// ============================================================

export function leerCache(key) {
  try {
    const s = localStorage.getItem(key);
    return s ? JSON.parse(s) : [];
  } catch {
    return [];
  }
}

export function guardarCache(key, rows) {
  try {
    localStorage.setItem(key, JSON.stringify(rows));
  } catch {
    /* cuota llena o modo privado: ignorar */
  }
}
