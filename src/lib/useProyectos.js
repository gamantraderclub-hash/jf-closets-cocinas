// ============================================================
// useProyectos — hook de datos del módulo Proyectos (hub)
// ============================================================
// Más complejo que useTablaSupabase porque:
//  - lee proyectos con el cliente embebido (join a `clientes`)
//  - al guardar resuelve el cliente por nombre (find-or-create, dedup)
//  - mapea el estado UI (3) <-> enum del schema (5)
// Mantiene la misma caché offline (cache_proyectos) y expone la misma API
// que useTablaSupabase (rows, loading, crear, actualizar, eliminar, ...).
// ============================================================

import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { leerCache, guardarCache } from './cache';
import { proyFromDB, proyCamposToDB } from './mapeos';

const CACHE_KEY = 'cache_proyectos';
// Select con el cliente embebido vía la FK cliente_id.
const SELECT = '*, cliente:clientes(id, nombre, telefono, direccion)';

// Busca un cliente por nombre (case-insensitive) o lo crea. Devuelve su id.
// Si ya existe, refresca teléfono/dirección sin pisarlos con vacío.
async function resolverCliente(nombre, telefono, direccion) {
  const n = (nombre || '').trim();
  if (!n) return null;

  const { data: hit, error: errBusca } = await supabase
    .from('clientes')
    .select('id')
    .ilike('nombre', n)
    .limit(1);
  if (errBusca) throw errBusca;

  if (hit && hit.length) {
    const patch = {};
    if (telefono) patch.telefono = telefono;
    if (direccion) patch.direccion = direccion;
    if (Object.keys(patch).length) {
      await supabase.from('clientes').update(patch).eq('id', hit[0].id);
    }
    return hit[0].id;
  }

  const { data: nuevo, error } = await supabase
    .from('clientes')
    .insert({ nombre: n, telefono: telefono || null, direccion: direccion || null, ciudad: 'Pereira' })
    .select('id')
    .single();
  if (error) throw error;
  return nuevo.id;
}

// Construye el objeto de columnas para insert/update, resolviendo el cliente
// solo si vienen datos de cliente en el patch.
async function construirDb(ui) {
  const db = proyCamposToDB(ui);
  if (ui.cliente !== undefined && ui.cliente.trim()) {
    db.cliente_id = await resolverCliente(ui.cliente, ui.telefono, ui.direccion);
  }
  return db;
}

export function useProyectos() {
  const [rows, setRows] = useState(() => leerCache(CACHE_KEY));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  async function cargar() {
    setLoading(true);
    const { data, error } = await supabase
      .from('proyectos')
      .select(SELECT)
      .order('created_at', { ascending: false });
    if (error) {
      console.error('[proyectos] fetch falló, usando caché:', error.message);
      setError(error);
      setRows(leerCache(CACHE_KEY));
    } else {
      const mapped = data.map(proyFromDB);
      setRows(mapped);
      guardarCache(CACHE_KEY, mapped);
      setError(null);
    }
    setLoading(false);
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function crear(ui) {
    const db = await construirDb(ui);
    // proyectos.nombre es NOT NULL y la UI no lo usa: lo sintetizamos del tipo.
    if (!db.nombre) db.nombre = db.tipo || 'Proyecto';
    const { data, error } = await supabase.from('proyectos').insert(db).select(SELECT).single();
    if (error) throw error;
    const nuevo = proyFromDB(data);
    setRows((prev) => {
      const next = [nuevo, ...prev];
      guardarCache(CACHE_KEY, next);
      return next;
    });
    return nuevo;
  }

  async function actualizar(id, uiPatch) {
    const db = await construirDb(uiPatch);
    const { data, error } = await supabase.from('proyectos').update(db).eq('id', id).select(SELECT).single();
    if (error) throw error;
    const upd = proyFromDB(data);
    setRows((prev) => {
      const next = prev.map((r) => (r.id === id ? upd : r));
      guardarCache(CACHE_KEY, next);
      return next;
    });
    return upd;
  }

  async function eliminar(id) {
    const { error } = await supabase.from('proyectos').delete().eq('id', id);
    if (error) throw error;
    setRows((prev) => {
      const next = prev.filter((r) => r.id !== id);
      guardarCache(CACHE_KEY, next);
      return next;
    });
  }

  // Restore de backup: inserta cada proyecto (resolviendo su cliente).
  async function importar(uiArr) {
    if (!uiArr || uiArr.length === 0) return;
    for (const ui of uiArr) {
      await crear(ui);
    }
  }

  return { rows, loading, error, crear, actualizar, eliminar, importar, refrescar: cargar };
}
