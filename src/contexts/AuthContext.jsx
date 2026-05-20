// ============================================================
// AuthContext — sesión y perfil del usuario (Supabase)
// ============================================================
// Expone: user, profile (con role), loading + helpers de auth.
// La sesión se persiste en localStorage (config del cliente
// supabase.js: persistSession + autoRefreshToken).
// ============================================================

import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // undefined = todavía cargando el profile · null = sin profile · objeto = cargado
  const [profile, setProfile] = useState(undefined);
  // loading = true hasta resolver la sesión inicial + su profile.
  const [loading, setLoading] = useState(true);

  // Carga el profile del negocio asociado al usuario logueado.
  async function cargarProfile(userId) {
    if (!userId) {
      setProfile(null);
      return;
    }
    const { data, error } = await supabase
      .from('profiles')
      .select('id, nombre, role, activo, telefono, cargo, foto_url')
      .eq('id', userId)
      .single();
    if (error) {
      console.error('Error cargando profile:', error.message);
      setProfile(null);
    } else {
      setProfile(data);
    }
  }

  useEffect(() => {
    let activo = true;

    // 1) Sesión inicial (al montar)
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!activo) return;
      setUser(session?.user ?? null);
      if (session?.user) await cargarProfile(session.user.id);
      setLoading(false);
    });

    // 2) Cambios de sesión (login / logout / refresh de token).
    //    El profile se carga diferido con setTimeout(0) para evitar
    //    el deadlock conocido al llamar a supabase dentro del callback.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        setProfile(undefined); // marcar "cargando" para evitar flash de "pendiente"
        setTimeout(() => {
          cargarProfile(session.user.id);
        }, 0);
      } else {
        setProfile(null);
      }
    });

    return () => {
      activo = false;
      subscription.unsubscribe();
    };
  }, []);

  // ---- Helpers de auth ----
  function signInWithPassword(email, password) {
    return supabase.auth.signInWithPassword({ email, password });
  }

  function signInWithGoogle() {
    return supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
  }

  function signUp(email, password, nombre) {
    return supabase.auth.signUp({
      email,
      password,
      options: { data: { nombre } },
    });
  }

  function signOut() {
    return supabase.auth.signOut();
  }

  // Canjea un código de invitación. Requiere sesión activa
  // (la RPC usa auth.uid()), así que se llama después de signUp/login.
  function redeemInvitation(code, nombre) {
    return supabase.rpc('redeem_invitation', {
      invite_code: code,
      user_nombre: nombre,
    });
  }

  // Re-lee el profile (útil tras canjear un código que cambia el rol).
  async function refrescarProfile() {
    if (user?.id) await cargarProfile(user.id);
  }

  const value = {
    user,
    profile,
    loading,
    signInWithPassword,
    signInWithGoogle,
    signUp,
    signOut,
    redeemInvitation,
    refrescarProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}
