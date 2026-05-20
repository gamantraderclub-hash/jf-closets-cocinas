// ============================================================
// useChatIA — historial del asistente en Supabase (tabla chats_ia)
// ============================================================
// Reemplaza localStorage['jf_chat'] por una fila por usuario en chats_ia
// (RLS: cada uno ve solo la suya). Así el historial sincroniza entre
// dispositivos. Empieza con el saludo; la fila se crea recién en el primer
// guardado (no se crean filas vacías).
// ============================================================

import { useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';

export function useChatIA(saludoInicial) {
  const [mensajes, setMensajes] = useState([saludoInicial]);
  const chatIdRef = useRef(null);
  const userIdRef = useRef(null);

  useEffect(() => {
    let activo = true;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !activo) return;
      userIdRef.current = user.id;
      const { data } = await supabase
        .from('chats_ia')
        .select('id, mensajes')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!activo || !data) return;
      chatIdRef.current = data.id;
      if (Array.isArray(data.mensajes) && data.mensajes.length) {
        setMensajes(data.mensajes);
      }
    })();
    return () => { activo = false; };
  }, []);

  // Upsert del historial. Crea la fila la primera vez.
  const guardarChat = async (msgs) => {
    const userId = userIdRef.current;
    if (!userId) return; // sin sesión todavía: no persistir
    if (chatIdRef.current) {
      await supabase.from('chats_ia').update({ mensajes: msgs }).eq('id', chatIdRef.current);
    } else {
      const { data, error } = await supabase
        .from('chats_ia')
        .insert({ user_id: userId, mensajes: msgs })
        .select('id')
        .single();
      if (!error && data) chatIdRef.current = data.id;
    }
  };

  return { mensajes, setMensajes, guardarChat };
}
