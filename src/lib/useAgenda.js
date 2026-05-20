// ============================================================
// useAgenda — hook de datos del módulo Agenda (eventos_agenda)
// ============================================================
// Como Proyectos: lee con el cliente embebido y resuelve el cliente por
// nombre (find-or-create). Además combina fecha + hora de la UI en el
// `fecha_inicio` (timestamp) del schema, y lo separa al leer.
// Caché offline en cache_citas.
// ============================================================

import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { leerCache, guardarCache } from './cache';
import { resolverCliente } from './clientes';
import { agendaFromDB, agendaCamposToDB } from './mapeos';

const CACHE_KEY = 'cache_citas';
const SELECT = '*, cliente:clientes(id, nombre)';

async function construirDb(ui) {
  const db = agendaCamposToDB(ui);
  if (ui.cliente !== undefined && ui.cliente.trim()) {
    db.cliente_id = await resolverCliente(ui.cliente);
  }
  return db;
}

export function useAgenda() {
  const [rows, setRows] = useState(() => leerCache(CACHE_KEY));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  async function cargar() {
    setLoading(true);
    const { data, error } = await supabase
      .from('eventos_agenda')
      .select(SELECT)
      .order('fecha_inicio', { ascending: true });
    if (error) {
      console.error('[agenda] fetch falló, usando caché:', error.message);
      setError(error);
      setRows(leerCache(CACHE_KEY));
    } else {
      const mapped = data.map(agendaFromDB);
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
    if (!db.fecha_inicio) db.fecha_inicio = new Date().toISOString(); // NOT NULL
    if (!db.titulo) db.titulo = 'Cita';
    const { data, error } = await supabase.from('eventos_agenda').insert(db).select(SELECT).single();
    if (error) throw error;
    const nuevo = agendaFromDB(data);
    setRows((prev) => {
      const next = [...prev, nuevo];
      guardarCache(CACHE_KEY, next);
      return next;
    });
    return nuevo;
  }

  async function actualizar(id, uiPatch) {
    const db = await construirDb(uiPatch);
    const { data, error } = await supabase.from('eventos_agenda').update(db).eq('id', id).select(SELECT).single();
    if (error) throw error;
    const upd = agendaFromDB(data);
    setRows((prev) => {
      const next = prev.map((r) => (r.id === id ? upd : r));
      guardarCache(CACHE_KEY, next);
      return next;
    });
    return upd;
  }

  async function eliminar(id) {
    const { error } = await supabase.from('eventos_agenda').delete().eq('id', id);
    if (error) throw error;
    setRows((prev) => {
      const next = prev.filter((r) => r.id !== id);
      guardarCache(CACHE_KEY, next);
      return next;
    });
  }

  async function importar(uiArr) {
    if (!uiArr || uiArr.length === 0) return;
    for (const ui of uiArr) await crear(ui);
  }

  return { rows, loading, error, crear, actualizar, eliminar, importar, refrescar: cargar };
}
