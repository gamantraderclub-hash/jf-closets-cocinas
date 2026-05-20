// ============================================================
// resolverCliente — find-or-create de clientes (dedup por nombre)
// ============================================================
// Compartido por los módulos que referencian un cliente por nombre
// (Proyectos, Agenda). Busca por nombre case-insensitive; si existe
// refresca teléfono/dirección sin pisarlos con vacío; si no, lo crea.
// Devuelve el id del cliente (o null si no hay nombre).
// ============================================================

import { supabase } from './supabase';

export async function resolverCliente(nombre, telefono, direccion) {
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
