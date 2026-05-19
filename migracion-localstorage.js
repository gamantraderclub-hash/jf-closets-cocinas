// =============================================================================
// JF Clósets y Cocinas — Script de exportación de localStorage
// =============================================================================
//
// USO:
//   1. José abre la app actual en su navegador (http://localhost:5173 o donde
//      esté corriendo)
//   2. Abre las DevTools (F12 o Ctrl+Shift+I → pestaña "Console")
//   3. Copia y pega TODO este archivo en la consola y presiona Enter
//   4. Se descarga automáticamente un archivo `jf-backup-YYYY-MM-DD.json`
//   5. Guarda ese archivo — es la base para importar todo a Supabase
//
// SEGURIDAD: este script solo lee localStorage. No envía nada a ningún lado.
//            Todo pasa dentro del navegador de José.
// =============================================================================

(function exportarDatosJF() {
  console.log('%c📦 Exportando datos de JF Clósets y Cocinas...', 'font-size: 16px; color: #2563eb; font-weight: bold;');

  const data = {
    metadata: {
      exportado_en: new Date().toISOString(),
      version_app: '3.0.0',
      url: window.location.href,
      total_keys: localStorage.length,
    },
    localStorage: {},
  };

  // Capturar TODO el localStorage
  let totalSize = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    const raw = localStorage.getItem(key);
    totalSize += (raw || '').length;

    // Intentar parsear como JSON; si falla, guardar como string
    try {
      data.localStorage[key] = JSON.parse(raw);
    } catch {
      data.localStorage[key] = raw;
    }
  }

  // Resumen por clave
  console.group('📋 Resumen de claves encontradas:');
  Object.keys(data.localStorage).forEach((key) => {
    const value = data.localStorage[key];
    let descripcion;
    if (Array.isArray(value)) {
      descripcion = `array con ${value.length} elementos`;
    } else if (typeof value === 'object' && value !== null) {
      descripcion = `objeto con ${Object.keys(value).length} propiedades`;
    } else {
      descripcion = typeof value;
    }
    console.log(`  • ${key}: ${descripcion}`);
  });
  console.groupEnd();

  console.log(`%c📊 Total: ${data.metadata.total_keys} claves, ${(totalSize / 1024).toFixed(1)} KB`, 'color: #059669;');

  // Generar y descargar el archivo
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const fecha = new Date().toISOString().split('T')[0];
  const filename = `jf-backup-${fecha}.json`;

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  setTimeout(() => URL.revokeObjectURL(url), 1000);

  console.log(`%c✅ Archivo descargado: ${filename}`, 'font-size: 14px; color: #059669; font-weight: bold;');
  console.log('%c📤 Pásalo al equipo de migración para importar a Supabase.', 'color: #6b7280;');

  return data;
})();
