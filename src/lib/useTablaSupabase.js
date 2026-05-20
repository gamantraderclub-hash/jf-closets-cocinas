// ============================================================
// useTablaSupabase — hook genérico de datos para los módulos
// ============================================================
// Reemplaza el patrón useLocalStorage(array) por una tabla de
// Supabase, manteniendo CACHÉ OFFLINE obligatorio:
//   - fetch OK  -> guarda en localStorage[cacheKey]
//   - fetch FALLA (sin señal) -> lee de ahí
// Expone los datos en "shape UI" vía mapFromDB/mapToDB, así los
// componentes no cambian aunque las columnas del schema difieran.
// ============================================================

import { useEffect, useState } from 'react';
import { supabase } from './supabase';

function leerCache(key) {
  try {
    const s = localStorage.getItem(key);
    return s ? JSON.parse(s) : [];
  } catch {
    return [];
  }
}

function guardarCache(key, rows) {
  try {
    localStorage.setItem(key, JSON.stringify(rows));
  } catch {
    /* cuota llena o modo privado: ignorar */
  }
}

export function useTablaSupabase(tabla, opts) {
  const { cacheKey, mapFromDB, mapToDB, orderBy = 'created_at', ascending = true } = opts;

  // Arranca con lo cacheado para que la app muestre datos al instante,
  // aún sin señal.
  const [rows, setRows] = useState(() => leerCache(cacheKey));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  async function cargar() {
    setLoading(true);
    const { data, error } = await supabase
      .from(tabla)
      .select('*')
      .order(orderBy, { ascending });
    if (error) {
      // Sin señal o error de red: caer al caché local.
      console.error(`[${tabla}] fetch falló, usando caché:`, error.message);
      setError(error);
      setRows(leerCache(cacheKey));
    } else {
      const mapped = data.map(mapFromDB);
      setRows(mapped);
      guardarCache(cacheKey, mapped);
      setError(null);
    }
    setLoading(false);
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabla]);

  async function crear(uiObj) {
    const { data, error } = await supabase
      .from(tabla)
      .insert(mapToDB(uiObj))
      .select()
      .single();
    if (error) throw error;
    const nuevo = mapFromDB(data);
    setRows((prev) => {
      const next = [...prev, nuevo];
      guardarCache(cacheKey, next);
      return next;
    });
    return nuevo;
  }

  async function actualizar(id, uiPatch) {
    const { data, error } = await supabase
      .from(tabla)
      .update(mapToDB(uiPatch))
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    const upd = mapFromDB(data);
    setRows((prev) => {
      const next = prev.map((r) => (r.id === id ? upd : r));
      guardarCache(cacheKey, next);
      return next;
    });
    return upd;
  }

  async function eliminar(id) {
    const { error } = await supabase.from(tabla).delete().eq('id', id);
    if (error) throw error;
    setRows((prev) => {
      const next = prev.filter((r) => r.id !== id);
      guardarCache(cacheKey, next);
      return next;
    });
  }

  // Inserción en lote (usado por el restore de backup).
  async function importar(uiArr) {
    if (!uiArr || uiArr.length === 0) return;
    const { error } = await supabase.from(tabla).insert(uiArr.map(mapToDB));
    if (error) throw error;
    await cargar();
  }

  return { rows, loading, error, crear, actualizar, eliminar, importar, refrescar: cargar };
}
