// ============================================================
// VISIBILIDAD POR ROL — JF Clósets y Cocinas
// ============================================================
// Controla qué ve cada rol en la app. Es la fuente de verdad de
// la UI; la seguridad real vive en las policies RLS de Supabase.
// Roles: owner · admin · empleado · lectura
// ============================================================

// Módulos (ids de navItems) que SOLO ven owner/admin.
// El resto de módulos los ve cualquier usuario activo.
export const MODULOS_SOLO_ADMIN = ['nomina', 'contratos', 'calculadora', 'usuarios'];

// Resumen declarativo (lo que pedía el plan como VISIBILIDAD_POR_ROL).
export const VISIBILIDAD_POR_ROL = {
  owner:    { todosLosModulos: true,  verUtilidad: true },
  admin:    { todosLosModulos: true,  verUtilidad: true },
  empleado: { todosLosModulos: false, verUtilidad: false },
  lectura:  { todosLosModulos: false, verUtilidad: false },
};

export function esAdmin(role) {
  return role === 'owner' || role === 'admin';
}

// ¿Este rol puede ver este módulo (id de navItem)?
export function puedeVerModulo(role, moduloId) {
  if (MODULOS_SOLO_ADMIN.includes(moduloId)) return esAdmin(role);
  return true;
}

// ¿Puede ver cifras sensibles (utilidad, costo, margen)? Solo owner/admin.
export function puedeVerUtilidad(role) {
  return esAdmin(role);
}

// Filtra una lista de navItems según el rol.
export function filtrarNavItems(navItems, role) {
  return navItems.filter((item) => puedeVerModulo(role, item.id));
}

// Etiqueta legible del rol (para mostrar en el sidebar).
export const ETIQUETA_ROL = {
  owner: 'Propietario',
  admin: 'Administrador',
  empleado: 'Empleado',
  lectura: 'Pendiente',
};
