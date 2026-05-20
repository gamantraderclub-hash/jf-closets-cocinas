// ============================================================
// usePresupuestos — hook de datos del módulo Presupuesto
// ============================================================
// parent (presupuestos, 1 por proyecto) + children (presupuesto_items).
// Al guardar partidas se reemplaza el set completo de items (la UI siempre
// pasa el array entero). El margen se puede guardar solo (header) sin tocar
// items. Caché offline en cache_presupuestos.
// ============================================================

import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { leerCache, guardarCache } from './cache';

const CACHE_KEY = 'cache_presupuestos';
const SELECT = '*, items:presupuesto_items(*)';

const num = (v) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^\d.-]/g, ''));
  return isNaN(n) ? 0 : n;
};

function presFromDB(row) {
  const partidas = (row.items || [])
    .slice()
    .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))
    .map((it) => ({
      concepto: it.descripcion,
      cantidad: num(it.cantidad),
      precio: num(it.precio_unitario),
      total: num(it.total),
    }));
  return {
    id: row.id,
    proyectoId: row.proyecto_id,
    margen: num(row.margen_porcentaje),
    fecha: (row.created_at || '').slice(0, 10),
    partidas,
  };
}

function calc(partidas, margen) {
  const subtotal = partidas.reduce((s, p) => s + num(p.total), 0);
  const margenN = num(margen);
  const total = subtotal * (1 + margenN / 100);
  return { subtotal, total, utilidad: total - subtotal, margenN };
}

export function usePresupuestos() {
  const [rows, setRows] = useState(() => leerCache(CACHE_KEY));
  const [loading, setLoading] = useState(true);

  async function cargar() {
    setLoading(true);
    const { data, error } = await supabase.from('presupuestos').select(SELECT);
    if (error) {
      console.error('[presupuestos] fetch falló, usando caché:', error.message);
      setRows(leerCache(CACHE_KEY));
    } else {
      const mapped = data.map(presFromDB);
      setRows(mapped);
      guardarCache(CACHE_KEY, mapped);
    }
    setLoading(false);
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reemplaza las partidas (y margen) del presupuesto de un proyecto (upsert).
  async function guardarPartidas(proyectoId, partidas, margen) {
    const { subtotal, total, utilidad, margenN } = calc(partidas, margen);
    const pres = rows.find((r) => r.proyectoId === proyectoId);
    let presId = pres?.id;
    if (presId) {
      const { error } = await supabase
        .from('presupuestos')
        .update({ margen_porcentaje: margenN, subtotal, total, utilidad })
        .eq('id', presId);
      if (error) throw error;
      const { error: errDel } = await supabase.from('presupuesto_items').delete().eq('presupuesto_id', presId);
      if (errDel) throw errDel;
    } else {
      const { data, error } = await supabase
        .from('presupuestos')
        .insert({ proyecto_id: proyectoId, nombre: 'Presupuesto', margen_porcentaje: margenN, subtotal, total, utilidad })
        .select('id')
        .single();
      if (error) throw error;
      presId = data.id;
    }
    if (partidas.length) {
      const items = partidas.map((p, i) => ({
        presupuesto_id: presId,
        descripcion: p.concepto,
        cantidad: num(p.cantidad),
        precio_unitario: num(p.precio),
        total: num(p.total),
        orden: i,
      }));
      const { error } = await supabase.from('presupuesto_items').insert(items);
      if (error) throw error;
    }
    await cargar();
  }

  // Solo actualiza el margen (header), sin reescribir las partidas.
  async function guardarMargen(proyectoId, margen) {
    const pres = rows.find((r) => r.proyectoId === proyectoId);
    if (!pres?.id) {
      await guardarPartidas(proyectoId, pres?.partidas || [], margen);
      return;
    }
    const { subtotal, total, utilidad, margenN } = calc(pres.partidas, margen);
    const { error } = await supabase
      .from('presupuestos')
      .update({ margen_porcentaje: margenN, subtotal, total, utilidad })
      .eq('id', pres.id);
    if (error) throw error;
    setRows((prev) => {
      const next = prev.map((r) => (r.id === pres.id ? { ...r, margen: margenN } : r));
      guardarCache(CACHE_KEY, next);
      return next;
    });
  }

  async function importar(uiArr) {
    if (!uiArr || uiArr.length === 0) return;
    for (const p of uiArr) await guardarPartidas(p.proyectoId, p.partidas || [], p.margen);
  }

  return { rows, loading, guardarPartidas, guardarMargen, importar, refrescar: cargar };
}
