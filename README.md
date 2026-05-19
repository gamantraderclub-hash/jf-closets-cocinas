# JF Clósets y Cocinas — Sistema v3.0

Sistema integral de gestión profesional para José Ferney Betancur — Pereira, Colombia 🇨🇴

**12 módulos** · **PDF real** · **Asistente IA** · **Diseño rediseñado**

---

## ✨ Novedades de la versión 3.0

### 🆕 Tres módulos nuevos

| Módulo | Qué hace |
|---|---|
| 📄 **Contratos PDF** | Genera contratos profesionales descargables, idénticos a tu plantilla, con tu logo. Auto-calcula valor en letras y divide cuotas 50/50. |
| 🤖 **Asistente IA** | Chat con Claude Sonnet 4.5 para cerrar ventas, crear guiones de WhatsApp, conseguir clientes y generar ideas de marketing. **Funciona también offline** con 8 plantillas pre-armadas. |
| 🧮 **Cotización rápida** | Calculadora visual de precios al instante. Tipo + medidas + material + extras → precio final + utilidad → compartes por WhatsApp. |

### 🎨 Diseño completamente renovado

- **Logo real** de JF Clósets y Cocinas en el sidebar (no más cuadrado JF)
- **Sidebar agrupado** en 4 secciones (Principal · Gestión · Operativa · Técnica)
- **Banner de bienvenida** con tu logo y saludo según hora del día
- **Modal de contratos con secciones colapsables** — 5 pasos ordenados
- **Animaciones suaves** en hover, transiciones, indicadores de carga
- **Indicador de estado del asistente** (Online IA / Plantillas) con instrucciones claras
- **Panel de utilidad destacado** en la calculadora (tu ganancia visible)

### 🔧 Errores corregidos

| Error v2 | Estado v3 |
|---|---|
| Total $865 billones (concatenación de strings) | ✅ Corregido con `toNum()` en 50 lugares |
| PDF de contrato no descargaba realmente | ✅ Genera PDF real con jsPDF |
| Asistente IA fallaba por CORS | ✅ Header `dangerous-direct-browser-access` + modo offline |
| Funciones duplicadas entre archivos | ✅ Centralizado |
| Logo nunca visible | ✅ En sidebar, banner y contratos |
| Chat se perdía al cerrar | ✅ Persistencia en localStorage |

---

## 💰 Costos del Asistente IA

### Modo plantillas (gratis)
8 acciones rápidas con respuestas profesionales pre-armadas:
- 🎯 Cerrar venta — manejo de objeción de precio
- 💬 Guión WhatsApp — 3 plantillas listas
- 📈 Conseguir clientes — 5 estrategias para Pereira
- 💡 Idea del día — marketing creativo accionable
- 📅 Recordatorio cliente — 3 versiones según temperatura
- 📲 Post para redes — Instagram + Facebook
- 👥 Sistema referidos — comisión $250.000
- 🛡️ Rebatir competencia — guión completo

### Modo IA conversacional (Claude Sonnet 4.5)
- **Costo:** ~$0.002 USD por consulta (~$3-8 USD/mes con uso normal)
- **Cómo activar:**
  1. Ve a [console.anthropic.com](https://console.anthropic.com)
  2. Crea cuenta → API Keys → Create Key
  3. Carga $5 USD (alcanza para 4-6 meses)
  4. Pega la key en "Configurar IA" del asistente

---

## 🚀 Cómo correr la app

### Requisitos
- **Node.js LTS** desde https://nodejs.org/es/

### Pasos
1. Descomprime el ZIP
2. En la carpeta `jf-v2`, abre la terminal (Shift + clic derecho → "Abrir terminal aquí")
3. Ejecuta:

```bash
npm install
npm run dev
```

4. Se abre solo en `http://localhost:5173` ✅

### Build de producción
```bash
npm run build
# Genera la carpeta dist/ lista para subir a un hosting
```

---

## 📋 Lista completa de módulos

### Principal
- 📊 **Dashboard** — KPIs, alertas, gráficos, banner de bienvenida
- 🤖 **Asistente IA** — Chat de ventas y marketing

### Gestión
- 📁 **Proyectos** — CRUD con saldo, abonos, WhatsApp por cliente
- 📄 **Contratos PDF** — Generación profesional con logo
- 💰 **Presupuesto** — Por proyecto, con margen ajustable
- 🧮 **Cotización rápida** — Calculadora instantánea

### Operativa
- 📅 **Agenda** — Calendario con WhatsApp para clientes
- ✅ **Tareas** — Kanban con asignación por empleado
- 📦 **Inventario** — Stock crítico + pedido por WA
- 👷 **Nómina** — Cálculo automático + colilla por WA

### Técnica
- ✂️ **Despiece** — Optimización de cortes
- 🎨 **Diseño 3D** — Render desde foto del espacio

---

## 🔐 Privacidad

- ✅ Todos los datos se guardan **solo en tu navegador** (localStorage)
- ✅ La API key del asistente nunca se envía a servidores nuestros
- ✅ Las llamadas IA van directamente a Anthropic
- ✅ Funciona offline (excepto el chat libre de IA)
- ✅ Botón "Respaldo" en sidebar para exportar todos tus datos

---

## 🆘 Soporte

Si la app no abre:
1. Verifica que Node.js esté instalado: en terminal escribe `node --version`
2. Si dice "command not found" → instala desde https://nodejs.org/es/
3. Cierra y reabre la terminal después de instalar
4. Repite los pasos `npm install` + `npm run dev`

Si el asistente IA no responde:
- **Modo plantillas:** Usa los botones de acciones rápidas del panel izquierdo
- **Modo online:** Verifica que tu API key empiece con `sk-ant-` y tu cuenta Anthropic tenga saldo

---

**Versión 3.0.0** | José Ferney Betancur · JF Clósets y Cocinas
📱 313 712 8361 · Pereira, Risaralda, Colombia
