// ============================================================
// useIsMobile — detecta pantalla angosta (celular) y reacciona al resize
// ============================================================
// Como la app usa estilos inline (no se pueden sobreescribir con media
// queries de CSS), decidimos el layout en JS según el ancho.
// ============================================================

import { useEffect, useState } from 'react';

export function useIsMobile(breakpoint = 768) {
  const calc = () => (typeof window !== 'undefined' ? window.innerWidth < breakpoint : false);
  const [isMobile, setIsMobile] = useState(calc);

  useEffect(() => {
    const onResize = () => setIsMobile(calc());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return isMobile;
}
