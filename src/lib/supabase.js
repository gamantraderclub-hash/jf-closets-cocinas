// Cliente Supabase para el frontend.
// IMPORTANTE: nunca pongas la service-role key acá — usá solo la anon key.
// Las credenciales vienen de import.meta.env (Vite las inyecta en build).

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Faltan variables de entorno de Supabase. ' +
    'Verificá que .env.local exista en la raíz del proyecto con ' +
    'VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY definidas.'
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
