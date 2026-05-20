// ============================================================
// usuario -> email sintetico
// ============================================================
// Supabase Auth necesita un email como identificador, pero los
// usuarios de JF entran solo con su NOMBRE + contrasena. Convertimos
// el nombre a un email sintetico estable con un dominio interno.
// Ese email nunca se muestra ni tiene que existir de verdad
// (el "confirmar email" esta desactivado en el proyecto).
//
//   "Jose Ferney"  ->  "jose.ferney@jfclosets.app"
//
// La normalizacion debe ser DETERMINISTA: el mismo nombre siempre
// produce el mismo email, para que login y registro coincidan.
// ============================================================

export const DOMINIO_INTERNO = 'jfclosets.app';

export function usuarioAEmail(usuario) {
  // normalize('NFD') separa los acentos en marcas combinantes; el filtro
  // [^a-z0-9.] luego las elimina junto con cualquier caracter no alfanumerico,
  // asi "José" -> "jose" sin necesidad de un regex de acentos aparte.
  const slug = (usuario || '')
    .normalize('NFD')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '.') // espacios -> punto
    .replace(/[^a-z0-9.]/g, '') // quita acentos y todo lo no alfanumerico
    .replace(/\.+/g, '.') // colapsa puntos repetidos
    .replace(/^\.|\.$/g, ''); // sin punto al inicio/fin
  return `${slug}@${DOMINIO_INTERNO}`;
}
