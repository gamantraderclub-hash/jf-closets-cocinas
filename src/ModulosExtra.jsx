// ============================================================
// MÓDULOS EXTRA — JF Closet & Cocinas
// Contratos (PDF real), Asistente IA, Calculadora cotización
// ============================================================
import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  FileText, Plus, Download, Phone, Trash2, Edit2, Send, Sparkles,
  Lightbulb, MessageSquare, Target, Users, TrendingUp, Calendar,
  RefreshCw, Copy, CheckCircle2, Bot, User, Zap, BookOpen, Megaphone,
  Calculator, Eye, X, Settings, Key, AlertCircle, Wifi, WifiOff,
  ChevronDown, ChevronRight, Award, Heart, Briefcase
} from 'lucide-react';
import jsPDF from 'jspdf';
import logoImg from './logo_original.png';
import { useTablaSupabase } from './lib/useTablaSupabase';
import { contratoFromDB, contratoToDB } from './lib/mapeos';

// ============================================================
// UTILIDADES (compartidas)
// ============================================================
const toNum = (v) => {
  if (v === null || v === undefined || v === '') return 0;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^\d.-]/g, ''));
  return isNaN(n) ? 0 : n;
};
const fmtCOP = (v) => new Intl.NumberFormat('es-CO', {
  style: 'currency', currency: 'COP', minimumFractionDigits: 0
}).format(toNum(v));
const uid = () => Date.now() + Math.floor(Math.random() * 1000);
const enviarWA = (tel, msg) => {
  const p = String(tel || '').replace(/\D/g, '');
  const num = p.startsWith('57') && p.length >= 12 ? p : (p ? '57' + p : '');
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, '_blank');
};

// Convertir número a letras (es-CO)
const numeroALetras = (num) => {
  const n = Math.floor(toNum(num));
  if (n === 0) return 'Cero pesos M/CTE';
  const unidades = ['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve'];
  const decenas = ['', '', 'veinti', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
  const centenas = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

  function lessThan1000(n) {
    if (n === 0) return '';
    if (n === 100) return 'cien';
    let r = '';
    const c = Math.floor(n / 100);
    const resto = n % 100;
    if (c > 0) r += centenas[c] + ' ';
    if (resto < 20) r += unidades[resto];
    else if (resto < 30) r += 'veinti' + (unidades[resto - 20] || '');
    else {
      const d = Math.floor(resto / 10), u = resto % 10;
      r += decenas[d];
      if (u > 0) r += ' y ' + unidades[u];
    }
    return r.trim();
  }

  let resultado = '';
  const millones = Math.floor(n / 1000000);
  const miles = Math.floor((n % 1000000) / 1000);
  const resto = n % 1000;

  if (millones > 0) {
    resultado += millones === 1 ? 'un millón' : lessThan1000(millones) + ' millones';
  }
  if (miles > 0) {
    if (resultado) resultado += ' ';
    resultado += miles === 1 ? 'mil' : lessThan1000(miles) + ' mil';
  }
  if (resto > 0) {
    if (resultado) resultado += ' ';
    resultado += lessThan1000(resto);
  }

  resultado = resultado.charAt(0).toUpperCase() + resultado.slice(1);
  return resultado + ' pesos M/CTE';
};

// Hook localStorage
function useLocal(key, def) {
  const [v, setV] = useState(() => {
    try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : def; } catch { return def; }
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} }, [key, v]);
  return [v, setV];
}

// ============================================================
// MÓDULO: CONTRATOS (con PDF REAL)
// ============================================================
export function Contratos({ t, proyectos, showNotif }) {
  // CONTRATOS migrado a Supabase (con caché offline). El PDF se sigue generando
  // al vuelo desde `datos`; no se guarda el archivo. Ver NOTAS-DEUDA.
  const {
    rows: contratos,
    loading: contratosLoading,
    crear: crearContrato,
    eliminar: eliminarContrato,
  } = useTablaSupabase('contratos', {
    cacheKey: 'cache_contratos',
    mapFromDB: contratoFromDB,
    mapToDB: contratoToDB,
    ascending: false,
  });
  const [showModal, setShowModal] = useState(false);
  const [showPreview, setShowPreview] = useState(null);
  const [generando, setGenerando] = useState(false);
  const [seccionAbierta, setSeccionAbierta] = useState('cliente');

  const initialForm = () => ({
    clienteNombre: '', clienteCC: '', clienteDomicilio: '',
    proyectoId: proyectos[0]?.id || '',
    valorCifras: '',
    cuota1Monto: '', cuota1Condicion: 'Anticipo al inicio de la obra',
    cuota2Monto: '', cuota2Condicion: 'Contra entrega y aceptación satisfactoria',
    plazoDias: '20',
    material: 'MDP RH (resistente a la humedad)',
    espesor: '15 mm',
    colores: 'A preferencia del cliente',
    fecha: new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }),
    ciudad: 'Pereira',
    itemsObra: [{ titulo: '', detalles: '' }],
  });

  const [form, setForm] = useState(initialForm());
  const proy = proyectos.find(p => p.id == form.proyectoId);

  // Auto-cálculo de valor en letras
  const valorLetras = useMemo(() => {
    const n = toNum(form.valorCifras);
    return n > 0 ? numeroALetras(n) : '';
  }, [form.valorCifras]);

  // Auto-cálculo de cuotas (50/50 por defecto)
  useEffect(() => {
    const v = toNum(form.valorCifras);
    if (v > 0 && !form.cuota1Monto && !form.cuota2Monto) {
      const mitad = Math.round(v / 2);
      setForm(f => ({
        ...f,
        cuota1Monto: fmtCOP(mitad),
        cuota2Monto: fmtCOP(v - mitad)
      }));
    }
  }, [form.valorCifras]);

  const agregarItem = () => setForm(f => ({ ...f, itemsObra: [...f.itemsObra, { titulo: '', detalles: '' }] }));
  const removeItem = (i) => setForm(f => ({ ...f, itemsObra: f.itemsObra.filter((_, idx) => idx !== i) }));
  const updateItem = (i, campo, val) => setForm(f => ({
    ...f, itemsObra: f.itemsObra.map((item, idx) => idx === i ? { ...item, [campo]: val } : item)
  }));

  const generarPDF = async (datos, descargar = true) => {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    const W = 210, H = 297;
    const MX = 20; // margen
    let y = 15;

    // Colores
    const azul = [27, 58, 107];
    const azulClaro = [46, 95, 163];
    const gris = [85, 85, 85];
    const grisClaro = [244, 246, 250];
    const negro = [34, 34, 34];

    // ── HEADER con logo ──
    try {
      pdf.addImage(logoImg, 'PNG', MX, y, 50, 38);
    } catch (e) {}

    // Título
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(20);
    pdf.setTextColor(...azul);
    pdf.text('CONTRATO CIVIL DE OBRA', W / 2 + 15, y + 18, { align: 'center' });

    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(9);
    pdf.setTextColor(...gris);
    pdf.text('Carpintería · Remodelación · Muebles a medida', W / 2 + 15, y + 25, { align: 'center' });

    y += 42;
    pdf.setDrawColor(...azul);
    pdf.setLineWidth(0.7);
    pdf.line(MX, y, W - MX, y);
    y += 6;

    // ── PARTES ──
    const cajaParte = (titulo, nombre, cc, domicilio, extra, x, w) => {
      const startY = y;
      // Título
      pdf.setFillColor(238, 243, 250);
      pdf.rect(x, y, w, 7, 'F');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.setTextColor(...azul);
      pdf.text(titulo, x + 3, y + 4.7);
      // Cuerpo
      pdf.setFillColor(244, 246, 250);
      const bodyH = extra ? 24 : 19;
      pdf.rect(x, y + 7, w, bodyH, 'F');
      pdf.setDrawColor(...azulClaro);
      pdf.setLineWidth(0.3);
      pdf.rect(x, y, w, 7 + bodyH);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.setTextColor(...negro);
      pdf.text(nombre, x + 3, y + 13);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(...gris);
      pdf.text(`C.C. No. ${cc}`, x + 3, y + 18);
      const domLines = pdf.splitTextToSize(`Domicilio: ${domicilio}`, w - 6);
      pdf.text(domLines, x + 3, y + 22);
      if (extra) pdf.text(extra, x + 3, y + 28);

      return startY + 7 + bodyH;
    };

    const colW = (W - 2 * MX - 5) / 2;
    const y1 = cajaParte('EL CONTRATISTA', datos.contratistaNombre, datos.contratistaCC,
      datos.contratistaDomicilio, `Celular: ${datos.contratistaCel}`, MX, colW);
    const y2 = cajaParte('EL CONTRATANTE', datos.clienteNombre, datos.clienteCC,
      datos.clienteDomicilio, null, MX + colW + 5, colW);
    y = Math.max(y1, y2) + 6;

    // Texto de apertura
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(...gris);
    const intro = pdf.splitTextToSize(
      'Entre los comparecientes, mayores de edad y plenamente capaces, hemos convenido celebrar el presente CONTRATO CIVIL DE OBRA, el cual se regirá por las cláusulas que a continuación se detallan:',
      W - 2 * MX
    );
    pdf.text(intro, MX, y);
    y += intro.length * 4 + 4;

    // ── CLÁUSULA 1 ──
    const clausula = (titulo) => {
      if (y > H - 40) { pdf.addPage(); y = 20; }
      pdf.setDrawColor(...azulClaro);
      pdf.setLineWidth(0.3);
      pdf.line(MX, y, W - MX, y);
      y += 4;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.setTextColor(...azulClaro);
      pdf.text(titulo, MX, y);
      y += 5;
    };

    clausula('CLÁUSULA PRIMERA — OBJETO DEL CONTRATO');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(...gris);
    const txt1 = pdf.splitTextToSize(
      'El presente contrato tiene por objeto la ejecución, por parte del CONTRATISTA, de los siguientes trabajos de carpintería y muebles a medida:',
      W - 2 * MX
    );
    pdf.text(txt1, MX, y);
    y += txt1.length * 4 + 3;

    // Items de obra
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.setTextColor(...azul);
    pdf.text('ALCANCE DE OBRA Y SUMINISTROS', MX, y);
    y += 5;

    datos.itemsObra.forEach((item, i) => {
      if (y > H - 30) { pdf.addPage(); y = 20; }
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9.5);
      pdf.setTextColor(...azulClaro);
      pdf.text(`${i + 1}. ${item.titulo}`, MX, y);
      y += 5;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(...gris);
      item.detalles.forEach(d => {
        const dLines = pdf.splitTextToSize(`• ${d}`, W - 2 * MX - 3);
        if (y + dLines.length * 4 > H - 25) { pdf.addPage(); y = 20; }
        pdf.text(dLines, MX + 3, y);
        y += dLines.length * 4;
      });
      y += 2;
    });

    // Materiales
    if (y > H - 35) { pdf.addPage(); y = 20; }
    y += 3;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.setTextColor(...azul);
    pdf.text('DETALLE DE MATERIALES Y ACABADOS', MX, y);
    y += 5;

    const matRows = [
      ['Material', datos.material],
      ['Espesor del tablero', datos.espesor],
      ['Colores', datos.colores],
    ];
    const labelW = 45, valW = W - 2 * MX - labelW;
    matRows.forEach(([lab, val]) => {
      pdf.setFillColor(238, 243, 250);
      pdf.rect(MX, y, labelW, 7, 'F');
      pdf.setFillColor(244, 246, 250);
      pdf.rect(MX + labelW, y, valW, 7, 'F');
      pdf.setDrawColor(204, 221, 238);
      pdf.setLineWidth(0.2);
      pdf.rect(MX, y, labelW + valW, 7);
      pdf.line(MX + labelW, y, MX + labelW, y + 7);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8.5);
      pdf.setTextColor(...azul);
      pdf.text(lab, MX + 2, y + 4.5);
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(...gris);
      pdf.text(val, MX + labelW + 2, y + 4.5);
      y += 7;
    });

    // ── CLÁUSULA 2 ──
    y += 3;
    clausula('CLÁUSULA SEGUNDA — EJECUCIÓN DE LA OBRA');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(...gris);
    const txt2 = pdf.splitTextToSize(
      'El CONTRATISTA se compromete a realizar la obra descrita bajo su total responsabilidad, utilizando sus propios medios, herramientas y personal, sin que exista vínculo laboral alguno con el CONTRATANTE.',
      W - 2 * MX
    );
    pdf.text(txt2, MX, y);
    y += txt2.length * 4 + 3;

    // ── CLÁUSULA 3 ──
    clausula('CLÁUSULA TERCERA — VALOR DEL CONTRATO');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(...gris);
    const valTxt = pdf.splitTextToSize(
      `El valor total del presente contrato asciende a la suma de ${datos.valorLetras.toUpperCase()} (${datos.valorCifras}).`,
      W - 2 * MX
    );
    pdf.text(valTxt, MX, y);
    y += valTxt.length * 4 + 3;

    // ── CLÁUSULA 4 ──
    if (y > H - 50) { pdf.addPage(); y = 20; }
    clausula('CLÁUSULA CUARTA — FORMA DE PAGO');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(...gris);
    const txt4 = pdf.splitTextToSize(
      `El CONTRATANTE se obliga a pagar al CONTRATISTA el valor pactado en ${datos.cuotas.length} cuota(s), conforme al siguiente detalle:`,
      W - 2 * MX
    );
    pdf.text(txt4, MX, y);
    y += txt4.length * 4 + 3;

    // Tabla de cuotas
    const cuotaW = [40, 45, W - 2 * MX - 85];
    pdf.setFillColor(...azul);
    pdf.rect(MX, y, W - 2 * MX, 8, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.setTextColor(255, 255, 255);
    pdf.text('CUOTA', MX + cuotaW[0] / 2, y + 5.5, { align: 'center' });
    pdf.text('MONTO', MX + cuotaW[0] + cuotaW[1] / 2, y + 5.5, { align: 'center' });
    pdf.text('CONDICIÓN', MX + cuotaW[0] + cuotaW[1] + cuotaW[2] / 2, y + 5.5, { align: 'center' });
    y += 8;

    datos.cuotas.forEach((c, i) => {
      const bg = i % 2 === 0 ? [244, 246, 250] : [255, 255, 255];
      pdf.setFillColor(...bg);
      pdf.rect(MX, y, W - 2 * MX, 9, 'F');
      pdf.setDrawColor(204, 221, 238);
      pdf.setLineWidth(0.2);
      pdf.rect(MX, y, W - 2 * MX, 9);
      pdf.line(MX + cuotaW[0], y, MX + cuotaW[0], y + 9);
      pdf.line(MX + cuotaW[0] + cuotaW[1], y, MX + cuotaW[0] + cuotaW[1], y + 9);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(...gris);
      pdf.text(c.nombre, MX + cuotaW[0] / 2, y + 6, { align: 'center' });
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(...azul);
      pdf.text(c.monto, MX + cuotaW[0] + cuotaW[1] / 2, y + 6, { align: 'center' });
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(...gris);
      const cond = pdf.splitTextToSize(c.condicion, cuotaW[2] - 4);
      pdf.text(cond, MX + cuotaW[0] + cuotaW[1] + 2, y + 5);
      y += 9;
    });

    // ── GARANTÍA ──
    y += 4;
    if (y > H - 60) { pdf.addPage(); y = 20; }
    clausula('GARANTÍA TÉCNICA DE MUEBLES Y HERRAJES');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(...gris);
    pdf.text('El CONTRATISTA otorga las siguientes garantías, contadas a partir de la fecha de entrega:', MX, y);
    y += 5;

    const garantias = [
      ['MADERA', 'Cinco (5) años sobre la madera, cubriendo defectos por broma, polilla o comején.'],
      ['HERRAJES Y FUNCIONAMIENTO', 'Un (1) año sobre funcionamiento de herrajes, bisagras, rieles, sistemas de cierre, ajustes de puertas, cajones, fijación y estabilidad de los muebles.'],
      ['EXCLUSIONES', 'No cubre daños por mal uso, golpes, sobrecarga, modificaciones de terceros, humedad excesiva, filtraciones o inundaciones.'],
    ];
    garantias.forEach(([tit, desc]) => {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8.5);
      pdf.setTextColor(...azul);
      pdf.text(tit, MX, y);
      y += 4;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(...gris);
      const dLines = pdf.splitTextToSize(`• ${desc}`, W - 2 * MX - 3);
      pdf.text(dLines, MX + 3, y);
      y += dLines.length * 4 + 2;
    });

    // ── CLÁUSULA 5 ──
    if (y > H - 70) { pdf.addPage(); y = 20; }
    clausula('CLÁUSULA QUINTA — PLAZO DE EJECUCIÓN');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(...gris);
    const txt5 = pdf.splitTextToSize(
      `El tiempo de ejecución de la obra será de ${datos.plazoDias} días hábiles, contados a partir de la fecha de pago del anticipo.`,
      W - 2 * MX
    );
    pdf.text(txt5, MX, y);
    y += txt5.length * 4 + 5;

    pdf.text(`En constancia de aceptación, se firma el presente contrato en la ciudad de ${datos.ciudad}, el ${datos.fecha}.`, MX, y);
    y += 18;

    // ── FIRMAS ──
    if (y > H - 45) { pdf.addPage(); y = 30; }
    const firmaW = (W - 2 * MX - 10) / 2;
    pdf.setDrawColor(...azul);
    pdf.setLineWidth(0.4);
    pdf.line(MX, y, MX + firmaW, y);
    pdf.line(MX + firmaW + 10, y, W - MX, y);
    y += 5;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.5);
    pdf.setTextColor(...azul);
    pdf.text(datos.contratistaNombre.toUpperCase(), MX + firmaW / 2, y, { align: 'center' });
    pdf.text(datos.clienteNombre.toUpperCase(), MX + firmaW + 10 + firmaW / 2, y, { align: 'center' });
    y += 4;
    pdf.setFontSize(8);
    pdf.setTextColor(...azulClaro);
    pdf.text('EL CONTRATISTA', MX + firmaW / 2, y, { align: 'center' });
    pdf.text('EL CONTRATANTE', MX + firmaW + 10 + firmaW / 2, y, { align: 'center' });
    y += 4;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(...gris);
    pdf.text(`C.C. No. ${datos.contratistaCC}`, MX + firmaW / 2, y, { align: 'center' });
    pdf.text(`C.C. No. ${datos.clienteCC}`, MX + firmaW + 10 + firmaW / 2, y, { align: 'center' });
    y += 4;
    pdf.text(`Cel: ${datos.contratistaCel}`, MX + firmaW / 2, y, { align: 'center' });

    // FOOTER en cada página
    const total = pdf.internal.getNumberOfPages();
    for (let i = 1; i <= total; i++) {
      pdf.setPage(i);
      pdf.setDrawColor(200, 200, 200);
      pdf.setLineWidth(0.3);
      pdf.line(MX, H - 12, W - MX, H - 12);
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(7.5);
      pdf.setTextColor(150, 150, 150);
      pdf.text(`JF Clósets y Cocinas · Cel: 313 712 8361 · Página ${i} de ${total}`, W / 2, H - 7, { align: 'center' });
    }

    if (descargar) {
      const fileName = `Contrato_${datos.clienteNombre.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`;
      pdf.save(fileName);
    }
    return pdf;
  };

  const buildDatos = (f) => ({
    contratistaNombre: 'JOSE FERNEY BETANCUR',
    contratistaCC: '4.520.870',
    contratistaDomicilio: 'Pereira, Risaralda, Villa Verde Cra 36 - #33-52',
    contratistaCel: '313 712 8361',
    clienteNombre: f.clienteNombre.toUpperCase(),
    clienteCC: f.clienteCC,
    clienteDomicilio: f.clienteDomicilio,
    valorLetras,
    valorCifras: fmtCOP(toNum(f.valorCifras)),
    plazoDias: f.plazoDias,
    fecha: f.fecha,
    ciudad: f.ciudad,
    material: f.material,
    espesor: f.espesor,
    colores: f.colores,
    cuotas: [
      { nombre: 'Primera cuota', monto: f.cuota1Monto || fmtCOP(toNum(f.valorCifras) / 2), condicion: f.cuota1Condicion },
      { nombre: 'Segunda cuota', monto: f.cuota2Monto || fmtCOP(toNum(f.valorCifras) / 2), condicion: f.cuota2Condicion },
    ],
    itemsObra: f.itemsObra.filter(i => i.titulo).map(i => ({
      titulo: i.titulo,
      detalles: i.detalles.split('\n').filter(d => d.trim())
    })),
  });

  const generar = async () => {
    if (!form.clienteNombre || !form.clienteCC || !form.valorCifras) {
      showNotif('Completa los campos obligatorios (cliente, cédula y valor)', 'error');
      return;
    }
    setGenerando(true);
    try {
      const datos = buildDatos(form);
      await generarPDF(datos, true);
      const contrato = {
        id: uid(), fecha: new Date().toISOString(),
        cliente: form.clienteNombre, proyecto: proy?.tipo || 'N/A',
        valor: fmtCOP(toNum(form.valorCifras)), estado: 'Generado', datos
      };
      await crearContrato(contrato);
      showNotif('✅ Contrato PDF descargado');
      setShowModal(false);
      setForm(initialForm());
    } catch (e) {
      console.error(e);
      showNotif('Error al generar PDF: ' + e.message, 'error');
    }
    setGenerando(false);
  };

  const reGenerar = async (c) => {
    try {
      await generarPDF(c.datos, true);
      showNotif('✅ Contrato re-descargado');
    } catch (e) {
      showNotif('Error: ' + e.message, 'error');
    }
  };

  const eliminar = async (id) => {
    if (confirm('¿Eliminar este contrato del historial?')) {
      try {
        await eliminarContrato(id);
        showNotif('Contrato eliminado');
      } catch (e) {
        showNotif('No se pudo eliminar: ' + (e.message || 'error'), 'error');
      }
    }
  };

  const enviarPorWA = (c) => {
    const tel = proy?.telefono || '';
    const msg = `*JF Clósets y Cocinas*\n\nEstimado/a ${c.cliente},\n\nAdjunto encontrará el contrato civil de obra para su proyecto.\n\n*Valor total:* ${c.valor}\n\nQuedamos atentos a sus comentarios.\n\n*José Ferney Betancur*\n📱 313 712 8361`;
    enviarWA(tel, msg);
  };

  const Section = ({ id, title, children, icon: Icon }) => {
    const open = seccionAbierta === id;
    return (
      <div style={{ background: t.bgAlt, borderRadius: 12, border: `1px solid ${t.border}`, overflow: 'hidden' }}>
        <button onClick={() => setSeccionAbierta(open ? null : id)} style={{
          width: '100%', padding: '14px 16px', background: 'transparent', border: 'none',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          cursor: 'pointer', textAlign: 'left'
        }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Icon size={15} color="#d97706" />
            <span style={{ fontSize: 13, fontWeight: 700, color: t.text, letterSpacing: 0.2 }}>{title}</span>
          </span>
          {open ? <ChevronDown size={16} color={t.textMuted} /> : <ChevronRight size={16} color={t.textMuted} />}
        </button>
        {open && <div style={{ padding: '4px 16px 16px', borderTop: `1px solid ${t.border}` }}>{children}</div>}
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header con descripción */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(217,119,6,0.08), rgba(146,64,14,0.05))',
        border: `1px solid ${t.border}`, borderRadius: 14, padding: 18,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{
            width: 48, height: 48, borderRadius: 12,
            background: 'linear-gradient(135deg, #d97706, #92400e)',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <FileText size={22} color="#fff" />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: t.text }}>Contratos profesionales</h2>
            <p style={{ margin: '3px 0 0', fontSize: 12.5, color: t.textMuted }}>Genera contratos en PDF con tu logo, listos para imprimir y firmar</p>
          </div>
        </div>
        <button onClick={() => { setForm(initialForm()); setSeccionAbierta('cliente'); setShowModal(true); }}
          style={{
            display: 'flex', alignItems: 'center', gap: 7,
            padding: '10px 18px', background: '#1c1917', color: '#fff',
            border: 'none', borderRadius: 10, cursor: 'pointer',
            fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap'
          }}>
          <Plus size={15} /> Nuevo contrato
        </button>
      </div>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        {[
          { lab: 'Total contratos', val: contratos.length, sub: `${contratos.filter(c => new Date(c.fecha).getMonth() === new Date().getMonth()).length} este mes`, color: '#1c1917' },
          { lab: 'Valor total contratado', val: fmtCOP(contratos.reduce((s, c) => s + toNum(c.valor.replace(/[^\d]/g, '')), 0)), sub: 'Histórico', color: '#d97706' },
          { lab: 'Promedio por contrato', val: contratos.length > 0 ? fmtCOP(contratos.reduce((s, c) => s + toNum(c.valor.replace(/[^\d]/g, '')), 0) / contratos.length) : fmtCOP(0), sub: 'Ticket promedio', color: '#16a34a' }
        ].map((k, i) => (
          <div key={i} style={{
            background: t.surface, border: `1px solid ${t.border}`, borderRadius: 12, padding: 16
          }}>
            <div style={{ fontSize: 11, color: t.textMuted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>{k.lab}</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: k.color, margin: '6px 0 2px', letterSpacing: '-0.02em' }}>{k.val}</div>
            <div style={{ fontSize: 11, color: t.textSubtle }}>{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Lista */}
      <div style={{ background: t.surface, border: `1px solid ${t.border}`, borderRadius: 14, overflow: 'hidden' }}>
        {contratos.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 48, color: t.textSubtle }}>
            <FileText size={44} style={{ opacity: 0.3, marginBottom: 12 }} />
            <p style={{ fontSize: 14, fontWeight: 600, margin: 0, color: t.textMuted }}>Aún no hay contratos generados</p>
            <p style={{ fontSize: 12, marginTop: 4 }}>Crea tu primer contrato profesional en menos de 2 minutos</p>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: t.bgAlt }}>
                {['Fecha', 'Cliente', 'Proyecto', 'Valor', 'Estado', 'Acciones'].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '12px 16px', fontSize: 10.5, color: t.textMuted, textTransform: 'uppercase', fontWeight: 700, letterSpacing: 0.5 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {contratos.map(c => (
                <tr key={c.id} style={{ borderTop: `1px solid ${t.borderLight}` }}>
                  <td style={{ padding: '12px 16px', color: t.textMuted, fontSize: 12 }}>{new Date(c.fecha).toLocaleDateString('es-CO')}</td>
                  <td style={{ padding: '12px 16px', fontWeight: 600, color: t.text }}>{c.cliente}</td>
                  <td style={{ padding: '12px 16px', color: t.text }}>{c.proyecto}</td>
                  <td style={{ padding: '12px 16px', fontWeight: 700, color: '#d97706' }}>{c.valor}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ padding: '3px 10px', borderRadius: 20, background: '#d1fae5', color: '#065f46', fontSize: 10.5, fontWeight: 700 }}>{c.estado}</span>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button onClick={() => reGenerar(c)} title="Descargar PDF" style={iconBtn('#d97706')}>
                        <Download size={14} />
                      </button>
                      <button onClick={() => enviarPorWA(c)} title="Enviar por WhatsApp" style={iconBtn('#16a34a')}>
                        <Phone size={14} />
                      </button>
                      <button onClick={() => eliminar(c.id)} title="Eliminar" style={iconBtn('#dc2626')}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* MODAL — secciones colapsables */}
      {showModal && (
        <div onClick={() => setShowModal(false)} style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16
        }}>
          <div onClick={e => e.stopPropagation()} style={{
            background: t.surface, color: t.text,
            borderRadius: 18, width: 720, maxWidth: '100%', maxHeight: '92vh', overflowY: 'auto',
            border: `1px solid ${t.border}`,
            boxShadow: '0 25px 60px rgba(0,0,0,0.4)'
          }}>
            {/* Header */}
            <div style={{
              padding: '20px 24px', borderBottom: `1px solid ${t.border}`,
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              position: 'sticky', top: 0, background: t.surface, zIndex: 1
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{
                  width: 38, height: 38, borderRadius: 10,
                  background: 'linear-gradient(135deg, #d97706, #92400e)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  <FileText size={18} color="#fff" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: t.text }}>Nuevo contrato civil de obra</h3>
                  <p style={{ margin: '2px 0 0', fontSize: 11.5, color: t.textMuted }}>Completa cada sección y descarga el PDF</p>
                </div>
              </div>
              <button onClick={() => setShowModal(false)} style={{
                background: 'transparent', border: 'none', cursor: 'pointer', color: t.textMuted, padding: 8
              }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* SECCIÓN 1: Cliente */}
              <Section id="cliente" title="1. Datos del cliente" icon={User}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 8 }}>
                  <Field t={t} label="Nombre completo *" value={form.clienteNombre}
                    onChange={v => setForm(f => ({ ...f, clienteNombre: v }))}
                    placeholder="Ej: PAOLA ANDREA CARRIZOSA MONTOYA" />
                  <Field t={t} label="Cédula *" value={form.clienteCC}
                    onChange={v => setForm(f => ({ ...f, clienteCC: v }))}
                    placeholder="Ej: 42.017.398" />
                  <div style={{ gridColumn: '1/-1' }}>
                    <Field t={t} label="Domicilio" value={form.clienteDomicilio}
                      onChange={v => setForm(f => ({ ...f, clienteDomicilio: v }))}
                      placeholder="Ej: Crucero de Combia, Vereda La Renta, Pereira" />
                  </div>
                  {proyectos.length > 0 && (
                    <div style={{ gridColumn: '1/-1' }}>
                      <label style={labStyle(t)}>Vincular a proyecto</label>
                      <select value={form.proyectoId} onChange={e => setForm(f => ({ ...f, proyectoId: e.target.value }))} style={inputStyle(t)}>
                        <option value="">— Sin vincular —</option>
                        {proyectos.map(p => <option key={p.id} value={p.id}>{p.cliente} — {p.tipo}</option>)}
                      </select>
                    </div>
                  )}
                </div>
              </Section>

              {/* SECCIÓN 2: Alcance de obra */}
              <Section id="obra" title="2. Alcance de obra" icon={Briefcase}>
                <div style={{ marginTop: 8 }}>
                  <p style={{ fontSize: 12, color: t.textMuted, margin: '0 0 10px' }}>
                    Agrega cada ítem con su título y los detalles (uno por línea)
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {form.itemsObra.map((item, i) => (
                      <div key={i} style={{
                        background: t.surface, border: `1px solid ${t.border}`,
                        borderRadius: 10, padding: 12
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: '#d97706', letterSpacing: 0.5 }}>ÍTEM {i + 1}</span>
                          {form.itemsObra.length > 1 && (
                            <button onClick={() => removeItem(i)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#dc2626', fontSize: 11, fontWeight: 600 }}>
                              ✕ Quitar
                            </button>
                          )}
                        </div>
                        <input value={item.titulo} onChange={e => updateItem(i, 'titulo', e.target.value)}
                          placeholder="Título (ej: Closet habitación principal)"
                          style={{ ...inputStyle(t), marginBottom: 8 }} />
                        <textarea value={item.detalles} onChange={e => updateItem(i, 'detalles', e.target.value)}
                          rows={3} placeholder={`Detalles (uno por línea):\nFabricación de closet 2.00m × 2.32m × 0.50m\nIncluye bisagras de cierre lento`}
                          style={{ ...inputStyle(t), resize: 'vertical', fontFamily: 'inherit' }} />
                      </div>
                    ))}
                    <button onClick={agregarItem} style={{
                      padding: '10px', background: 'transparent', border: `2px dashed ${t.border}`,
                      borderRadius: 10, cursor: 'pointer', color: t.textMuted, fontSize: 12, fontWeight: 600,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6
                    }}>
                      <Plus size={14} /> Agregar otro ítem
                    </button>
                  </div>
                </div>
              </Section>

              {/* SECCIÓN 3: Materiales */}
              <Section id="materiales" title="3. Materiales y acabados" icon={Award}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 8 }}>
                  <Field t={t} label="Material" value={form.material}
                    onChange={v => setForm(f => ({ ...f, material: v }))} />
                  <Field t={t} label="Espesor" value={form.espesor}
                    onChange={v => setForm(f => ({ ...f, espesor: v }))} />
                  <div style={{ gridColumn: '1/-1' }}>
                    <Field t={t} label="Colores" value={form.colores}
                      onChange={v => setForm(f => ({ ...f, colores: v }))} />
                  </div>
                </div>
              </Section>

              {/* SECCIÓN 4: Valor */}
              <Section id="valor" title="4. Valor y forma de pago" icon={TrendingUp}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 12, marginTop: 8 }}>
                  <Field t={t} label="Valor total del contrato (COP) *" value={form.valorCifras}
                    onChange={v => setForm(f => ({ ...f, valorCifras: v.replace(/[^\d]/g, '') }))}
                    placeholder="Ej: 11400000 (sin puntos ni comas)"
                    type="number" />
                  {valorLetras && (
                    <div style={{ padding: 10, background: '#fef3c7', borderRadius: 8, fontSize: 11.5, color: '#92400e', fontWeight: 500 }}>
                      <strong>Valor en letras (auto):</strong> {valorLetras}
                    </div>
                  )}
                </div>

                <div style={{ marginTop: 12 }}>
                  <p style={{ fontSize: 11, color: t.textMuted, margin: '0 0 8px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Cuotas</p>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    {[1, 2].map(n => (
                      <div key={n} style={{
                        background: t.surface, border: `1px solid ${t.border}`,
                        borderRadius: 10, padding: 12
                      }}>
                        <div style={{ fontSize: 10.5, fontWeight: 700, color: '#d97706', marginBottom: 6 }}>CUOTA {n}</div>
                        <input value={form[`cuota${n}Monto`]}
                          onChange={e => setForm(f => ({ ...f, [`cuota${n}Monto`]: e.target.value }))}
                          placeholder="Monto (ej: $6.000.000)"
                          style={{ ...inputStyle(t), marginBottom: 6 }} />
                        <input value={form[`cuota${n}Condicion`]}
                          onChange={e => setForm(f => ({ ...f, [`cuota${n}Condicion`]: e.target.value }))}
                          placeholder="Condición"
                          style={inputStyle(t)} />
                      </div>
                    ))}
                  </div>
                </div>
              </Section>

              {/* SECCIÓN 5: Plazo */}
              <Section id="plazo" title="5. Plazo y fecha" icon={Calendar}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginTop: 8 }}>
                  <Field t={t} label="Días hábiles" value={form.plazoDias}
                    onChange={v => setForm(f => ({ ...f, plazoDias: v }))}
                    placeholder="Ej: 20" type="number" />
                  <Field t={t} label="Ciudad" value={form.ciudad}
                    onChange={v => setForm(f => ({ ...f, ciudad: v }))} />
                  <Field t={t} label="Fecha del contrato" value={form.fecha}
                    onChange={v => setForm(f => ({ ...f, fecha: v }))} />
                </div>
              </Section>
            </div>

            {/* Footer */}
            <div style={{
              padding: 20, borderTop: `1px solid ${t.border}`,
              display: 'flex', gap: 10, position: 'sticky', bottom: 0, background: t.surface
            }}>
              <button onClick={() => setShowModal(false)} style={{
                flex: 1, padding: '12px', background: 'transparent', color: t.text,
                border: `1px solid ${t.border}`, borderRadius: 10, cursor: 'pointer',
                fontSize: 13, fontWeight: 600
              }}>Cancelar</button>
              <button onClick={generar} disabled={generando} style={{
                flex: 2, padding: '12px',
                background: generando ? '#a8a29e' : 'linear-gradient(135deg, #d97706, #92400e)',
                color: '#fff', border: 'none', borderRadius: 10,
                cursor: generando ? 'wait' : 'pointer',
                fontSize: 13, fontWeight: 700,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8
              }}>
                {generando ? <><RefreshCw size={15} className="spin" /> Generando...</> : <><Download size={15} /> Generar y descargar PDF</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// MÓDULO: ASISTENTE IA (con API real + modo offline)
// ============================================================

const SYSTEM_PROMPT = `Eres el asistente virtual personal de José Ferney Betancur, dueño de JF Clósets y Cocinas en Pereira, Colombia.

EMPRESA: JF Clósets y Cocinas — Carpintería de muebles a medida en Pereira/Eje Cafetero.

PRODUCTOS Y PRECIOS APROXIMADOS (COP):
• Closet personal: $3.5M – $6M
• Closet matrimonial: $5M – $9M
• Closet vestidor: $6M – $12M
• Cocina integral pequeña: $8M – $12M
• Cocina integral con isla: $14M – $25M
• Puertas macizas (juego x5): $4M – $7M
• Mueble TV: $2M – $4M
• Mueble baño: $1.5M – $3M

MATERIALES: MDP RH (humedad), melamina premium, tableros 15/18mm, bisagras Blum cierre lento.
GARANTÍAS: 5 años madera (broma/polilla), 1 año herrajes.
ZONA: Pereira, Dosquebradas, La Virginia, Cartago, Eje Cafetero.

TU ROL:
1. CERRAR VENTAS: respuestas persuasivas a objeciones (precio, competencia, dudas)
2. GUIONES WHATSAPP: mensajes profesionales y cálidos formateados con *negrilla* y emojis moderados
3. ESTRATEGIAS DE MARKETING: ideas concretas para Pereira, locales, accionables HOY
4. SEGUIMIENTO: mensajes de re-contacto que no presionen pero generen respuesta
5. CONTENIDO: posts para redes, frases para anuncios

ESTILO: Español colombiano, cálido pero profesional, directo, con datos concretos. Usa emojis con moderación. Cuando recomiendes un mensaje WhatsApp, formatéalo listo para copiar (con *asteriscos* para negrilla y saltos de línea).`;

// Plantillas offline (si no hay API key)
const PLANTILLAS_OFFLINE = {
  'cerrar': {
    title: 'Cerrar venta — objeción de precio',
    response: `Cuando un cliente dice que el precio le parece caro, esta es la mejor estrategia:

*1. Reconocer y validar:*
"Entiendo perfectamente, [nombre]. Es una inversión importante y quiero que esté seguro de cada peso que invierte."

*2. Dividir el costo en valor diario:*
"Mire, este closet le va a durar mínimo 15 años. Si dividimos el valor entre todos esos días, le sale a menos de $1,000 al día — y es algo que va a usar todos los días de su vida."

*3. Mostrar lo que NO ve:*
"En mi taller no usamos aglomerado barato que se hincha con el tiempo. Usamos MDP RH resistente a humedad, herrajes Blum (los mejores), bisagras de cierre lento. Por eso doy 5 años de garantía en madera — porque sé que va a durar."

*4. Ofrecer financiación o cuotas:*
"Le propongo: anticipo del 50% para iniciar, y el resto contra entrega. Así no tiene que desembolsar todo de una."

*5. Cierre con escasez:*
"Tengo agenda para empezar la próxima semana. Si decidimos hoy, le respeto este precio."

📞 *Tip:* Nunca bajes el precio sin ofrecer algo a cambio (menos materiales, más tiempo de pago, etc).`
  },
  'whatsapp': {
    title: 'Guión de seguimiento WhatsApp',
    response: `Aquí tienes 3 plantillas listas para copiar:

*PLANTILLA 1 — Re-contacto suave (3 días sin respuesta)*

Hola [Nombre], le saluda *José Ferney* de JF Clósets y Cocinas 👋

Sé que está pensando en el [proyecto que cotizó], y quería preguntarle si tiene alguna duda que pueda resolver.

Tengo un par de espacios disponibles para empezar este mes y quería ofrecérselos primero a usted antes de cerrarlos con otros clientes.

¿Podemos hablar 5 minutos por aquí o lo llamo?

---

*PLANTILLA 2 — Con prueba social*

¡Hola [Nombre]! 👋

Le comparto cómo quedó el closet de la familia Mendoza que terminamos la semana pasada [foto/video del proyecto].

Recordé el suyo porque tiene un estilo muy parecido. Si quiere, le puedo armar una propuesta similar adaptada a su espacio.

¿Cuándo le queda bien que pase a tomar medidas?

---

*PLANTILLA 3 — Cierre con incentivo*

Hola [Nombre],

Solo para contarle: este mes estoy ofreciendo a clientes nuevos *bisagras de cierre lento sin costo* (un ahorro de unos $250mil) si firmamos contrato esta semana.

¿Le interesa que coordinemos?

Saludos,
*José Ferney*
📱 313 712 8361`
  },
  'clientes': {
    title: 'Estrategias para conseguir clientes en Pereira',
    response: `Aquí van 5 estrategias *concretas* y accionables para esta semana:

*1. Alianza con constructoras locales*
En Pereira hay decenas de proyectos de vivienda nueva (Pinares, Álamos, Cerritos). Habla con 3 constructoras esta semana: ofréceles muebles a medida para sus apartamentos modelo a precio mayorista. Una sola alianza puede darte 5-10 contratos.

*2. Sembrar en barrios objetivo*
Imprime 200 volantes de calidad ($60 mil) y repártelos en *un solo barrio premium* (Pinares, Álamos, La Bonita) en una sola tarde. La concentración es clave: que todos los vecinos vean tu marca el mismo día.

*3. Reels en Instagram con tus propios trabajos*
Graba un video de 15 segundos cada vez que termines un proyecto. Antes y después. Sube 3 por semana mínimo. *Marca de agua siempre con tu número 313 712 8361.* En 2 meses tendrás más leads orgánicos.

*4. Programa de referidos con incentivo real*
A cada cliente entregado, dile: "Si me refiere alguien que firme contrato, le devuelvo $200,000 en efectivo o le hago una mejora gratis a su mueble." Funciona porque sus amigos confían en su recomendación.

*5. Google My Business + reseñas*
Si no lo tienes, créalo HOY: pereira+carpintería+a+medida. Pídele a tus 5 últimos clientes que dejen una reseña. Eso te posiciona en el mapa cuando alguien busca "carpintero Pereira".

📞 *Acción inmediata:* Hoy mismo manda WhatsApp a tus últimos 3 clientes pidiéndoles reseña en Google. Toma 5 minutos.`
  },
  'idea': {
    title: 'Idea del día — Marketing JF',
    response: `*🎯 Idea del día: "El closet de la semana"*

Cada lunes publica en tus historias de Instagram/Facebook *un closet o cocina* terminado de tus clientes (con permiso) con este formato:

*ESTRUCTURA DEL POST (3 historias seguidas):*

📸 *Historia 1:* Foto del antes (espacio vacío)
Texto: "Así estaba el espacio de @cliente hace 20 días..."

📸 *Historia 2:* Foto del después (closet/cocina terminada)
Texto: "Y así quedó 😍 ¿Le gusta?"

📸 *Historia 3:* Datos del proyecto
Texto:
"Closet vestidor 2.50m
Material: MDP RH 15mm
Herrajes Blum cierre lento
Tiempo: 18 días
*¿Quiere uno así para su casa?*
👉 313 712 8361"

*POR QUÉ FUNCIONA:*
✅ Crea deseo (la gente ve resultados reales)
✅ Genera prueba social (otro cliente confió)
✅ Educa sobre tu calidad (materiales premium)
✅ Llama a la acción (CTA clara)

*ACCIÓN HOY:*
1. Saca las mejores 3 fotos de tu último proyecto
2. Pídele permiso al cliente por WhatsApp (si no lo tiene)
3. Programa el post para el próximo lunes 9am

💡 *Bonus:* Etiqueta tu ubicación "Pereira" para que aparezca en búsquedas locales.`
  },
  'recordatorio': {
    title: 'Mensaje de recordatorio para cliente potencial',
    response: `Aquí tienes 3 versiones según qué tan "frío" esté el cliente:

*🌡️ VERSIÓN TEMPLADA (1-2 semanas sin respuesta)*

Hola [Nombre], ¿cómo va todo? 

Le escribo de *JF Clósets y Cocinas*. Hace un tiempo me preguntó por su [closet/cocina] y quería saber cómo va con la decisión.

Si necesita más información o quiere que le envíe referencias de otros trabajos, aquí estoy.

Un saludo,
*José Ferney*

---

*🌡️ VERSIÓN MEDIA (3-4 semanas)*

¡Hola [Nombre]! 👋

Sé que ha estado ocupado, pero quería hacerle un seguimiento de la cotización que le pasé el [fecha].

Si hay algo que no le ha cuadrado del precio o el tiempo, dígame con confianza — siempre podemos buscar una opción que se ajuste.

¿Le viene bien que lo llame mañana 5 minutos?

Saludos,
*JF Clósets y Cocinas*

---

*🌡️ VERSIÓN FRÍA (más de 1 mes — última oportunidad)*

Hola [Nombre],

Le escribo por última vez sobre el [proyecto]. Si ya tomó otra decisión, le agradezco me avise para no insistir más 🙂

Si por el contrario sigue interesado, le hago una propuesta especial: contrato firmado esta semana = *5% de descuento* sobre la cotización original.

Aquí estoy si quiere conversar.

Un abrazo,
*José Ferney*
📱 313 712 8361

---

*💡 TIP DE TIMING:*
- Lunes 10-11am: mejor hora de respuesta
- Viernes 4-6pm: cuando piensan en el fin de semana y mejoras del hogar`
  },
  'redes': {
    title: 'Post para Instagram/Facebook',
    response: `Aquí tienes 3 posts profesionales listos para publicar:

*POST 1 — Educativo (genera autoridad)*

📌 *3 errores que la gente comete al elegir un carpintero (y que te terminan saliendo más caros)*

1️⃣ Elegir por precio. El más barato usa aglomerado que se hincha con la humedad de Pereira. En 3 años toca cambiar todo.

2️⃣ No revisar herrajes. Una bisagra china dura 6 meses. Una bisagra Blum (las que yo uso) dura 20 años con garantía del fabricante.

3️⃣ No pedir contrato escrito. Sin contrato no hay garantía, no hay tiempos, no hay precio fijo.

En *JF Clósets y Cocinas* trabajamos con MDP RH, herrajes Blum y contrato firmado siempre.

📞 313 712 8361
📍 Pereira

#PereiraCarpintería #ClosetsAMedida #MueblesPereira

---

*POST 2 — Social proof (foto + testimonio)*

[FOTO de proyecto terminado]

✨ "Llevábamos 6 meses cotizando con varios carpinteros. Cuando vimos el trabajo de José Ferney, nos enamoramos. Cumplió tiempos, materiales y precio. *Lo recomendamos 100%.*" 
— Familia Mendoza, Pinares

🙏 Gracias por la confianza.

¿Tu casa también merece un cambio? Escríbeme.

📞 313 712 8361

#TestimonioCliente #CarpinteríaPereira

---

*POST 3 — Oferta del mes*

🔥 *PROMOCIÓN MAYO*

Por cada *cocina integral* contratada este mes, regalamos:
✅ Iluminación LED bajo gabinete
✅ Bisagras Blum cierre lento
✅ Tornillería en acero inoxidable

(Ahorro estimado: $400.000)

Solo aplican los primeros 5 contratos firmados.

📲 Escríbeme YA al 313 712 8361 para asegurar el cupo.

#PromoMayo #CocinasPereira

---

*💡 TIP:* Publica entre 7-9pm de domingo a martes (mejor engagement).`
  },
  'referidos': {
    title: 'Sistema de referidos',
    response: `*🎁 Sistema de referidos para JF Clósets y Cocinas*

*FÓRMULA:* "Por cada amigo que me refieras y firme contrato, te doy $250,000 en efectivo o un *crédito de $400,000* para tu próxima compra."

*¿POR QUÉ FUNCIONA?*
• La gente confía 8 veces más en una recomendación que en un anuncio
• El cliente actual ya conoce tu calidad
• El nuevo cliente llega "pre-vendido"

*CÓMO LANZARLO ESTA SEMANA:*

*1. Diseña una tarjeta digital*
Una imagen 1080×1080 con texto:
"Recomienda JF Clósets y Cocinas a un amigo. 
Si firma contrato, te damos $250.000."

*2. Envíala por WhatsApp a tus últimos 20 clientes*
Mensaje sugerido:

"Hola [Nombre], le escribe José Ferney 👋

Quería contarle que estamos lanzando un programa especial para nuestros clientes consentidos como usted.

Si me recomienda a un amigo o familiar y firma contrato con nosotros, le damos *$250,000 en efectivo* o *$400,000 en crédito* para su próximo proyecto.

Aquí le adjunto la imagen para que se la pase a quien crea que le pueda interesar.

¡Gracias por confiar en nosotros! 🙏

*JF Clósets y Cocinas*"

*3. Lleva un control simple*
En la app, en *Notas* del cliente actual, anota: "Refirió a [nombre nuevo cliente]" para no olvidar el pago cuando se firme el contrato.

*4. Hazlo público*
Cada vez que pagues una comisión, publica en redes (con permiso): "Hoy le pagué $250.000 a [Cliente] por referirme a [nuevo cliente]. *Esto sí es ganar-ganar.*"

📞 *Acción inmediata:* Empieza HOY enviando ese mensaje a tus 5 últimos clientes.`
  },
  'objecion': {
    title: 'Rebatir: "Otro carpintero me da más barato"',
    response: `Esta es una de las objeciones más comunes. Aquí tienes el guión completo:

*RESPUESTA SUGERIDA:*

"[Nombre], lo entiendo perfectamente, y créame que valoro que me comparta esa información. *Permítame hacerle una pregunta:*

¿Le especificaron qué material están usando? ¿Es aglomerado normal o MDP RH? ¿Las bisagras son chinas o Blum? ¿Le ofrecen 5 años de garantía en madera por escrito o solo de palabra?

Le pregunto porque en este oficio hay tres cosas que diferencian un buen mueble de uno malo, y a primera vista parecen iguales:

*1. EL MATERIAL*
Yo uso *MDP RH 15mm* (resistente a humedad). En Pereira, con la humedad que tenemos, esto es crucial. El aglomerado normal se hincha en 2-3 años. El MDP RH dura 15+ años perfecto.

*2. LOS HERRAJES*
Uso bisagras *Blum* — son alemanas, garantizadas 20 años por el propio fabricante. Una bisagra china dura 6 meses y se desnivela.

*3. EL CONTRATO Y GARANTÍA*
Yo firmo contrato escrito con cláusulas claras: tiempos, valor fijo, garantía 5 años madera, 1 año herrajes. ¿El otro carpintero le ofrece eso por escrito?

Cuando sume todo, no es que yo sea más caro — es que estoy ofreciendo *otro producto distinto*.

Mi propuesta: *visíteme en el taller* (Villa Verde Cra 36 #33-52). Le muestro el material, los herrajes, los trabajos terminados. Después decide. Sin compromiso.

¿Le viene bien mañana o el viernes?"

---

*💡 PRINCIPIO CLAVE:*
Nunca compitas en precio. Compite en *transparencia*, *calidad documentada* y *prueba social*. La gente paga más cuando entiende la diferencia.`
  },
};

const SUGERENCIAS = [
  { icon: Target, label: 'Cerrar venta', key: 'cerrar', prompt: 'El cliente dice que el precio le parece caro. ¿Cómo le respondo para cerrar la venta?' },
  { icon: MessageSquare, label: 'Guión WhatsApp', key: 'whatsapp', prompt: 'Dame un guión de mensaje de WhatsApp para contactar a un cliente que visitó mi taller hace 3 días y no ha respondido.' },
  { icon: TrendingUp, label: 'Conseguir clientes', key: 'clientes', prompt: 'Dame 5 estrategias concretas para conseguir más clientes en Pereira esta semana.' },
  { icon: Lightbulb, label: 'Idea del día', key: 'idea', prompt: 'Dame la idea de marketing del día para JF Clósets y Cocinas. Que sea creativa y se pueda ejecutar hoy.' },
  { icon: Calendar, label: 'Recordatorio cliente', key: 'recordatorio', prompt: 'El cliente pidió cotización hace una semana y no ha dado respuesta. Dame un mensaje de seguimiento para WhatsApp.' },
  { icon: Megaphone, label: 'Post para redes', key: 'redes', prompt: 'Escríbeme un post profesional para Instagram o Facebook mostrando los servicios de JF Clósets y Cocinas.' },
  { icon: Users, label: 'Sistema de referidos', key: 'referidos', prompt: '¿Cómo puedo crear un sistema de referidos para que mis clientes actuales me recomienden con sus amigos y familiares?' },
  { icon: BookOpen, label: 'Rebatir competencia', key: 'objecion', prompt: 'El cliente dice que otro carpintero le da más barato. ¿Cómo demuestro el valor diferencial de JF Clósets y Cocinas?' },
];

export function AsistenteIA({ t, showNotif }) {
  const [mensajes, setMensajes] = useLocal('jf_chat', [
    {
      rol: 'asistente',
      texto: '¡Hola José Ferney! 👋\n\nSoy tu asistente personal de ventas y marketing. Trabajo 24/7 para ayudarte a:\n\n🎯 Cerrar más ventas\n💬 Crear guiones de WhatsApp profesionales\n📈 Conseguir más clientes en Pereira\n💡 Ideas de marketing diarias\n📲 Posts para redes sociales\n\n*Haz clic en cualquier acción rápida del panel izquierdo o escríbeme tu pregunta.*'
    }
  ]);
  const [input, setInput] = useState('');
  const [cargando, setCargando] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [apiKey, setApiKey] = useLocal('jf_api_key', '');
  const [tempKey, setTempKey] = useState('');
  const chatRef = useRef(null);

  const tieneAPI = apiKey && apiKey.startsWith('sk-ant-');

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [mensajes, cargando]);

  // Llamada a Claude API
  const llamarClaude = async (mensajesHistorial) => {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-5-20250929',
        max_tokens: 1500,
        system: SYSTEM_PROMPT,
        messages: mensajesHistorial
          .filter(m => m.rol !== 'sistema')
          .map(m => ({
            role: m.rol === 'usuario' ? 'user' : 'assistant',
            content: m.texto
          }))
      })
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error?.message || `Error ${response.status}`);
    }

    const data = await response.json();
    return data.content?.[0]?.text || 'No pude procesar la respuesta.';
  };

  const enviarMensaje = async (texto, plantillaKey = null) => {
    const msg = (texto || input).trim();
    if (!msg || cargando) return;
    setInput('');

    const nuevos = [...mensajes, { rol: 'usuario', texto: msg }];
    setMensajes(nuevos);
    setCargando(true);

    try {
      let respuesta;
      if (tieneAPI) {
        // Modo online con Claude
        respuesta = await llamarClaude(nuevos);
      } else {
        // Modo offline con plantilla
        await new Promise(r => setTimeout(r, 800));
        if (plantillaKey && PLANTILLAS_OFFLINE[plantillaKey]) {
          respuesta = PLANTILLAS_OFFLINE[plantillaKey].response;
        } else {
          respuesta = `_(Modo plantillas — sin API configurada)_\n\nPara responder esta pregunta específica necesito conexión a Claude AI.\n\n*Opciones:*\n\n1. **Usa una de las acciones rápidas** del panel izquierdo (tienen respuestas profesionales pre-armadas)\n\n2. **Configura tu API key** haciendo clic en el ⚙️ Configurar IA arriba a la derecha. Cuesta menos de $5 USD/mes y desbloqueas conversación libre.\n\nPara obtener tu API key: ve a *console.anthropic.com* → API Keys → Create Key`;
        }
      }
      setMensajes(prev => [...prev, { rol: 'asistente', texto: respuesta }]);
    } catch (e) {
      const errMsg = e.message.includes('CORS') || e.message.includes('Failed to fetch')
        ? '⚠️ *Error de conexión con la API.*\n\nVerifica:\n• Tu API key sea válida (debe empezar con `sk-ant-`)\n• Tengas conexión a internet\n• Tu cuenta de Anthropic tenga saldo'
        : `⚠️ *Error:* ${e.message}\n\nIntenta de nuevo o usa una acción rápida del panel.`;
      setMensajes(prev => [...prev, { rol: 'asistente', texto: errMsg }]);
    }
    setCargando(false);
  };

  const enviarSugerencia = (s) => enviarMensaje(s.prompt, s.key);

  const copiar = (texto) => {
    navigator.clipboard.writeText(texto.replace(/\*/g, '')).then(() => showNotif('Copiado al portapapeles'));
  };

  const enviarPorWA = (texto) => {
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank');
  };

  const limpiar = () => {
    if (confirm('¿Borrar todo el historial del chat?')) {
      setMensajes([{
        rol: 'asistente',
        texto: '¡Chat reiniciado! ¿En qué te ayudo, José Ferney?'
      }]);
    }
  };

  const guardarKey = () => {
    if (tempKey && tempKey.startsWith('sk-ant-')) {
      setApiKey(tempKey);
      setTempKey('');
      setShowConfig(false);
      showNotif('✅ API key guardada');
    } else if (tempKey === '') {
      setApiKey('');
      setShowConfig(false);
      showNotif('Modo plantillas activado');
    } else {
      showNotif('La key debe empezar con sk-ant-', 'error');
    }
  };

  // Renderizar texto con formato (negrillas con *)
  const renderText = (txt) => {
    const parts = txt.split(/(\*[^*]+\*)/g);
    return parts.map((p, i) => {
      if (p.startsWith('*') && p.endsWith('*') && p.length > 2) {
        return <strong key={i} style={{ color: 'inherit' }}>{p.slice(1, -1)}</strong>;
      }
      return p;
    });
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 16, height: 'calc(100vh - 130px)', minHeight: 600 }}>
      {/* PANEL LATERAL */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
        {/* Status card */}
        <div style={{
          background: tieneAPI
            ? 'linear-gradient(135deg, rgba(22,163,74,0.08), rgba(22,163,74,0.03))'
            : 'linear-gradient(135deg, rgba(217,119,6,0.08), rgba(217,119,6,0.03))',
          border: `1px solid ${tieneAPI ? 'rgba(22,163,74,0.2)' : 'rgba(217,119,6,0.2)'}`,
          borderRadius: 12, padding: 14
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            {tieneAPI ? <Wifi size={14} color="#16a34a" /> : <WifiOff size={14} color="#d97706" />}
            <span style={{ fontSize: 11, fontWeight: 700, color: tieneAPI ? '#16a34a' : '#d97706', textTransform: 'uppercase', letterSpacing: 0.5 }}>
              {tieneAPI ? 'Modo IA · Online' : 'Modo plantillas'}
            </span>
          </div>
          <p style={{ fontSize: 11.5, color: t.textMuted, margin: 0, lineHeight: 1.4 }}>
            {tieneAPI
              ? 'Conversación libre con Claude Sonnet 4.5'
              : 'Respuestas pre-armadas. Configura tu API key para chat libre.'}
          </p>
          <button onClick={() => { setTempKey(apiKey); setShowConfig(true); }} style={{
            marginTop: 8, padding: '6px 10px', fontSize: 11, fontWeight: 600,
            background: 'transparent', border: `1px solid ${tieneAPI ? '#16a34a' : '#d97706'}`,
            color: tieneAPI ? '#16a34a' : '#d97706',
            borderRadius: 7, cursor: 'pointer',
            display: 'inline-flex', alignItems: 'center', gap: 5
          }}>
            <Settings size={11} /> {tieneAPI ? 'Cambiar API key' : 'Configurar IA'}
          </button>
        </div>

        {/* Acciones rápidas */}
        <div style={{
          background: t.surface, border: `1px solid ${t.border}`,
          borderRadius: 12, padding: 14, flex: 1, overflowY: 'auto', minHeight: 0
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
            <Zap size={14} color="#d97706" />
            <span style={{ fontSize: 11, fontWeight: 700, color: t.text, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Acciones rápidas
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {SUGERENCIAS.map((s, i) => {
              const Icon = s.icon;
              return (
                <button key={i} onClick={() => enviarSugerencia(s)} disabled={cargando}
                  style={{
                    width: '100%', textAlign: 'left', padding: '10px 12px',
                    background: t.bgAlt, border: `1px solid ${t.border}`,
                    borderRadius: 9, cursor: cargando ? 'wait' : 'pointer',
                    fontSize: 12, fontWeight: 600, color: t.text,
                    display: 'flex', alignItems: 'center', gap: 9,
                    transition: 'all 0.15s', opacity: cargando ? 0.6 : 1
                  }}
                  onMouseEnter={e => {
                    if (!cargando) {
                      e.currentTarget.style.background = '#fef3c7';
                      e.currentTarget.style.borderColor = '#d97706';
                      e.currentTarget.style.transform = 'translateX(2px)';
                    }
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.background = t.bgAlt;
                    e.currentTarget.style.borderColor = t.border;
                    e.currentTarget.style.transform = 'translateX(0)';
                  }}>
                  <Icon size={13} color="#d97706" style={{ flexShrink: 0 }} />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <button onClick={limpiar} style={{
          padding: '9px', background: 'transparent',
          border: `1px solid ${t.border}`, borderRadius: 9,
          cursor: 'pointer', fontSize: 11.5, color: t.textMuted, fontWeight: 600,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6
        }}>
          <RefreshCw size={12} /> Limpiar chat
        </button>
      </div>

      {/* CHAT */}
      <div style={{
        background: t.surface, border: `1px solid ${t.border}`,
        borderRadius: 14, display: 'flex', flexDirection: 'column', minHeight: 0,
        overflow: 'hidden'
      }}>
        {/* Header chat */}
        <div style={{
          padding: '14px 18px', borderBottom: `1px solid ${t.border}`,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          background: 'linear-gradient(180deg, rgba(217,119,6,0.04), transparent)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 40, height: 40, borderRadius: 12,
              background: 'linear-gradient(135deg, #d97706, #92400e)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 4px 12px rgba(217,119,6,0.3)'
            }}>
              <Bot size={20} color="#fff" />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: t.text }}>Asistente JF</div>
              <div style={{ fontSize: 11, color: '#16a34a', display: 'flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 6, height: 6, borderRadius: 3, background: '#16a34a', animation: 'pulse 2s infinite' }} />
                {tieneAPI ? 'Claude Sonnet 4.5 · En línea' : 'Plantillas activas · Disponible'}
              </div>
            </div>
          </div>
        </div>

        {/* Mensajes */}
        <div ref={chatRef} style={{
          flex: 1, overflowY: 'auto', padding: '20px 18px',
          display: 'flex', flexDirection: 'column', gap: 16
        }}>
          {mensajes.map((m, i) => (
            <div key={i} style={{
              display: 'flex', gap: 10,
              flexDirection: m.rol === 'usuario' ? 'row-reverse' : 'row',
              alignItems: 'flex-start'
            }}>
              <div style={{
                width: 32, height: 32, borderRadius: 10, flexShrink: 0,
                background: m.rol === 'usuario' ? '#1c1917' : 'linear-gradient(135deg, #d97706, #92400e)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
              }}>
                {m.rol === 'usuario' ? <User size={15} color="#fff" /> : <Bot size={15} color="#fff" />}
              </div>
              <div style={{ maxWidth: '78%' }}>
                <div style={{
                  padding: '12px 16px',
                  borderRadius: 14,
                  background: m.rol === 'usuario' ? '#1c1917' : t.bgAlt,
                  color: m.rol === 'usuario' ? '#fff' : t.text,
                  border: m.rol === 'usuario' ? 'none' : `1px solid ${t.border}`,
                  fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap',
                  boxShadow: m.rol === 'usuario' ? '0 4px 12px rgba(0,0,0,0.15)' : '0 1px 3px rgba(0,0,0,0.04)'
                }}>
                  {renderText(m.texto)}
                </div>
                {m.rol === 'asistente' && i > 0 && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 6, paddingLeft: 4 }}>
                    <button onClick={() => copiar(m.texto)} style={{
                      background: 'transparent', border: 'none', cursor: 'pointer',
                      fontSize: 11, color: t.textMuted, fontWeight: 600,
                      display: 'flex', alignItems: 'center', gap: 4, padding: 2
                    }}>
                      <Copy size={11} /> Copiar
                    </button>
                    <button onClick={() => enviarPorWA(m.texto)} style={{
                      background: 'transparent', border: 'none', cursor: 'pointer',
                      fontSize: 11, color: '#16a34a', fontWeight: 600,
                      display: 'flex', alignItems: 'center', gap: 4, padding: 2
                    }}>
                      <Phone size={11} /> Enviar por WhatsApp
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {cargando && (
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <div style={{
                width: 32, height: 32, borderRadius: 10,
                background: 'linear-gradient(135deg, #d97706, #92400e)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
              }}>
                <Bot size={15} color="#fff" />
              </div>
              <div style={{
                padding: '14px 18px', background: t.bgAlt,
                border: `1px solid ${t.border}`, borderRadius: 14
              }}>
                <div style={{ display: 'flex', gap: 5 }}>
                  {[0, 1, 2].map(i => (
                    <div key={i} style={{
                      width: 7, height: 7, borderRadius: 4, background: '#d97706',
                      animation: `bounce 1.4s ease-in-out ${i * 0.16}s infinite`
                    }} />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Input */}
        <div style={{
          padding: 14, borderTop: `1px solid ${t.border}`,
          display: 'flex', gap: 10, background: t.bgAlt
        }}>
          <input value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviarMensaje(); } }}
            placeholder={tieneAPI ? 'Pregúntame lo que necesites...' : 'Usa las acciones rápidas o configura tu API key'}
            disabled={cargando}
            style={{
              flex: 1, padding: '11px 14px',
              border: `1px solid ${t.border}`, borderRadius: 10,
              fontSize: 13, background: t.surface, color: t.text, outline: 'none',
              transition: 'border 0.15s'
            }}
            onFocus={e => e.currentTarget.style.borderColor = '#d97706'}
            onBlur={e => e.currentTarget.style.borderColor = t.border} />
          <button onClick={() => enviarMensaje()} disabled={!input.trim() || cargando}
            style={{
              padding: '11px 18px', borderRadius: 10, border: 'none',
              background: input.trim() && !cargando
                ? 'linear-gradient(135deg, #d97706, #92400e)' : t.border,
              color: input.trim() && !cargando ? '#fff' : t.textSubtle,
              cursor: input.trim() && !cargando ? 'pointer' : 'default',
              display: 'flex', alignItems: 'center', gap: 6,
              fontWeight: 700, fontSize: 13, transition: 'all 0.15s'
            }}>
            <Send size={14} /> Enviar
          </button>
        </div>
      </div>

      {/* MODAL: Configurar API */}
      {showConfig && (
        <div onClick={() => setShowConfig(false)} style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 16
        }}>
          <div onClick={e => e.stopPropagation()} style={{
            background: t.surface, color: t.text,
            borderRadius: 18, padding: 28, width: 480, maxWidth: '100%',
            border: `1px solid ${t.border}`, boxShadow: '0 25px 60px rgba(0,0,0,0.4)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <div style={{
                width: 44, height: 44, borderRadius: 12,
                background: 'linear-gradient(135deg, #d97706, #92400e)',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <Key size={20} color="#fff" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: t.text }}>Configurar API key de Claude</h3>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: t.textMuted }}>Activa el modo IA conversacional</p>
              </div>
            </div>

            <div style={{
              padding: 14, background: t.bgAlt, borderRadius: 10,
              marginBottom: 16, border: `1px solid ${t.border}`
            }}>
              <p style={{ fontSize: 12, color: t.text, fontWeight: 600, margin: '0 0 8px' }}>📋 Cómo obtenerla (5 minutos):</p>
              <ol style={{ fontSize: 11.5, color: t.textMuted, margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
                <li>Ve a <a href="https://console.anthropic.com" target="_blank" rel="noopener" style={{ color: '#d97706', fontWeight: 600 }}>console.anthropic.com</a></li>
                <li>Crea una cuenta (o inicia sesión)</li>
                <li>Ve a <strong>API Keys → Create Key</strong></li>
                <li>Carga $5 USD de saldo (alcanza para meses)</li>
                <li>Copia la key (empieza con <code style={{ background: t.surface, padding: '1px 5px', borderRadius: 4, fontSize: 10.5 }}>sk-ant-</code>) y pégala aquí</li>
              </ol>
            </div>

            <label style={labStyle(t)}>Tu API key (se guarda solo en tu computador)</label>
            <input type="password" value={tempKey}
              onChange={e => setTempKey(e.target.value)}
              placeholder="sk-ant-api03-..."
              style={{ ...inputStyle(t), fontFamily: 'monospace', fontSize: 12 }} />
            <p style={{ fontSize: 11, color: t.textSubtle, margin: '8px 0 16px' }}>
              💡 La key se guarda <strong>solo en este navegador</strong>. Nunca la enviamos a ningún servidor nuestro.
              Costo aproximado: $0.002 por consulta (~$3-8 USD/mes con uso normal).
            </p>

            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={() => setShowConfig(false)} style={{
                flex: 1, padding: '11px', background: 'transparent', color: t.text,
                border: `1px solid ${t.border}`, borderRadius: 10, cursor: 'pointer',
                fontSize: 13, fontWeight: 600
              }}>Cancelar</button>
              {apiKey && (
                <button onClick={() => { setApiKey(''); setTempKey(''); setShowConfig(false); showNotif('API key eliminada'); }} style={{
                  padding: '11px 16px', background: 'transparent', color: '#dc2626',
                  border: '1px solid #dc2626', borderRadius: 10, cursor: 'pointer',
                  fontSize: 13, fontWeight: 600
                }}>Eliminar key</button>
              )}
              <button onClick={guardarKey} style={{
                flex: 2, padding: '11px',
                background: 'linear-gradient(135deg, #d97706, #92400e)',
                color: '#fff', border: 'none', borderRadius: 10,
                cursor: 'pointer', fontSize: 13, fontWeight: 700,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7
              }}>
                <CheckCircle2 size={15} /> Guardar y activar
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes bounce {
          0%, 80%, 100% { transform: translateY(0); opacity: 0.4; }
          40% { transform: translateY(-6px); opacity: 1; }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
        .spin { animation: spin 1s linear infinite; }
        @keyframes spin { from { transform: rotate(0); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}

// ============================================================
// MÓDULO: CALCULADORA RÁPIDA DE COTIZACIÓN
// ============================================================
export function Calculadora({ t, showNotif }) {
  const [tipo, setTipo] = useState('closet');
  const [largo, setLargo] = useState(200);
  const [alto, setAlto] = useState(232);
  const [profundidad, setProfundidad] = useState(50);
  const [material, setMaterial] = useState('mdp');
  const [extras, setExtras] = useState({ cierreLento: true, ledIntegrada: false, espejo: false, cajonera: false });
  const [margen, setMargen] = useState(35);

  // Cálculo de costos
  const calc = useMemo(() => {
    const m2 = (largo * alto) / 10000; // metros cuadrados
    const volumen = (largo * alto * profundidad) / 1000000; // m3 (referencial)

    // Precios base por m² según tipo
    const precioBase = {
      closet: { mdp: 380000, melamina: 320000, madera: 850000 },
      cocina: { mdp: 650000, melamina: 580000, madera: 1200000 },
      mueble: { mdp: 290000, melamina: 250000, madera: 720000 },
      puerta: { mdp: 480000, melamina: 420000, madera: 950000 },
    };

    const base = precioBase[tipo][material] * m2;

    // Extras
    let extrasCost = 0;
    if (extras.cierreLento) extrasCost += 180000;
    if (extras.ledIntegrada) extrasCost += 320000;
    if (extras.espejo) extrasCost += 250000;
    if (extras.cajonera) extrasCost += 480000;

    const subtotal = base + extrasCost;
    const total = subtotal * (1 + margen / 100);

    return {
      m2: m2.toFixed(2),
      base, extrasCost, subtotal, total,
      utilidad: total - subtotal
    };
  }, [tipo, largo, alto, profundidad, material, extras, margen]);

  const compartirWA = () => {
    const tipoNombre = { closet: 'Closet', cocina: 'Cocina', mueble: 'Mueble', puerta: 'Puerta' }[tipo];
    const matNombre = { mdp: 'MDP RH', melamina: 'Melamina premium', madera: 'Madera maciza' }[material];
    const extrasList = [
      extras.cierreLento && 'Bisagras de cierre lento',
      extras.ledIntegrada && 'Iluminación LED integrada',
      extras.espejo && 'Espejo incluido',
      extras.cajonera && 'Cajonera adicional'
    ].filter(Boolean);

    const msg = `*JF Clósets y Cocinas — Cotización rápida*

*Producto:* ${tipoNombre}
*Medidas:* ${largo} × ${alto} × ${profundidad} cm
*Material:* ${matNombre}
${extrasList.length > 0 ? `*Incluye:*\n${extrasList.map(e => '• ' + e).join('\n')}\n` : ''}
*VALOR ESTIMADO: ${fmtCOP(calc.total)}*

✅ Garantía 5 años en madera
✅ Garantía 1 año en herrajes
✅ Tiempo de entrega: 15-25 días

Para confirmar precio final agendamos una *visita técnica gratis*.

📱 313 712 8361
*José Ferney Betancur*`;

    enviarWA('', msg);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(22,163,74,0.08), rgba(22,163,74,0.03))',
        border: `1px solid ${t.border}`, borderRadius: 14, padding: 18,
        display: 'flex', alignItems: 'center', gap: 14
      }}>
        <div style={{
          width: 48, height: 48, borderRadius: 12,
          background: 'linear-gradient(135deg, #16a34a, #15803d)',
          display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <Calculator size={22} color="#fff" />
        </div>
        <div>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: t.text }}>Cotización rápida</h2>
          <p style={{ margin: '3px 0 0', fontSize: 12.5, color: t.textMuted }}>
            Calcula precios al instante y compártelos por WhatsApp en segundos
          </p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {/* PARÁMETROS */}
        <div style={{ background: t.surface, border: `1px solid ${t.border}`, borderRadius: 14, padding: 20 }}>
          <h3 style={{ fontSize: 13, fontWeight: 700, color: t.text, margin: '0 0 16px', textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Parámetros del mueble
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Tipo */}
            <div>
              <label style={labStyle(t)}>Tipo de mueble</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                {[
                  { id: 'closet', label: 'Closet' },
                  { id: 'cocina', label: 'Cocina' },
                  { id: 'mueble', label: 'Mueble' },
                  { id: 'puerta', label: 'Puerta' },
                ].map(o => (
                  <button key={o.id} onClick={() => setTipo(o.id)} style={chipStyle(t, tipo === o.id)}>
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Medidas */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              <NumField t={t} label="Largo (cm)" value={largo} onChange={setLargo} />
              <NumField t={t} label="Alto (cm)" value={alto} onChange={setAlto} />
              <NumField t={t} label="Prof. (cm)" value={profundidad} onChange={setProfundidad} />
            </div>

            {/* Material */}
            <div>
              <label style={labStyle(t)}>Material</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {[
                  { id: 'mdp', label: 'MDP RH' },
                  { id: 'melamina', label: 'Melamina' },
                  { id: 'madera', label: 'Madera maciza' },
                ].map(o => (
                  <button key={o.id} onClick={() => setMaterial(o.id)} style={chipStyle(t, material === o.id)}>
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Extras */}
            <div>
              <label style={labStyle(t)}>Extras</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {[
                  { key: 'cierreLento', label: 'Bisagras cierre lento (Blum)', precio: 180000 },
                  { key: 'ledIntegrada', label: 'Iluminación LED integrada', precio: 320000 },
                  { key: 'espejo', label: 'Espejo incluido', precio: 250000 },
                  { key: 'cajonera', label: 'Cajonera adicional', precio: 480000 },
                ].map(e => (
                  <label key={e.key} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '10px 12px', background: extras[e.key] ? '#fef3c7' : t.bgAlt,
                    border: `1px solid ${extras[e.key] ? '#d97706' : t.border}`,
                    borderRadius: 9, cursor: 'pointer', transition: 'all 0.15s'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <input type="checkbox" checked={extras[e.key]}
                        onChange={ev => setExtras(x => ({ ...x, [e.key]: ev.target.checked }))}
                        style={{ accentColor: '#d97706' }} />
                      <span style={{ fontSize: 12.5, color: t.text, fontWeight: 500 }}>{e.label}</span>
                    </div>
                    <span style={{ fontSize: 11.5, color: t.textMuted, fontWeight: 600 }}>+{fmtCOP(e.precio)}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Margen */}
            <div>
              <label style={labStyle(t)}>Margen de utilidad: {margen}%</label>
              <input type="range" min="20" max="60" value={margen} onChange={e => setMargen(toNum(e.target.value))}
                style={{ width: '100%', accentColor: '#d97706' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: t.textSubtle, marginTop: 4 }}>
                <span>20%</span><span>40%</span><span>60%</span>
              </div>
            </div>
          </div>
        </div>

        {/* RESULTADO */}
        <div style={{
          background: 'linear-gradient(180deg, #1c1917, #292524)',
          color: '#fff', borderRadius: 14, padding: 24,
          display: 'flex', flexDirection: 'column', gap: 18
        }}>
          <div>
            <p style={{ fontSize: 11, color: '#a8a29e', textTransform: 'uppercase', letterSpacing: 0.6, margin: 0, fontWeight: 700 }}>
              Cotización estimada
            </p>
            <p style={{ fontSize: 36, fontWeight: 800, color: '#fbbf24', margin: '8px 0 0', letterSpacing: '-0.03em', lineHeight: 1 }}>
              {fmtCOP(calc.total)}
            </p>
            <p style={{ fontSize: 12, color: '#a8a29e', margin: '6px 0 0' }}>
              Para mueble de {calc.m2} m² · {fmtCOP(calc.total / toNum(calc.m2))} por m²
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 16, borderTop: '1px solid #44403c' }}>
            <Row label="Material y mano de obra" valor={fmtCOP(calc.base)} />
            <Row label="Extras y herrajes" valor={fmtCOP(calc.extrasCost)} />
            <Row label="Subtotal coste" valor={fmtCOP(calc.subtotal)} bold />
            <Row label={`Margen ${margen}%`} valor={fmtCOP(calc.utilidad)} amber />
          </div>

          <div style={{
            padding: 14, background: 'rgba(217,119,6,0.15)',
            border: '1px solid rgba(217,119,6,0.3)', borderRadius: 10,
            display: 'flex', flexDirection: 'column', gap: 6
          }}>
            <p style={{ fontSize: 11, color: '#fbbf24', fontWeight: 700, margin: 0, textTransform: 'uppercase' }}>💰 Tu utilidad</p>
            <p style={{ fontSize: 22, fontWeight: 800, color: '#fbbf24', margin: 0 }}>{fmtCOP(calc.utilidad)}</p>
            <p style={{ fontSize: 10.5, color: '#fde68a', margin: 0 }}>
              Margen efectivo: {((calc.utilidad / calc.total) * 100).toFixed(1)}% sobre venta
            </p>
          </div>

          <button onClick={compartirWA} style={{
            padding: 14, background: '#22c55e', color: '#fff',
            border: 'none', borderRadius: 11, cursor: 'pointer',
            fontSize: 13, fontWeight: 700,
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            boxShadow: '0 4px 12px rgba(34,197,94,0.3)'
          }}>
            <Phone size={15} /> Enviar cotización por WhatsApp
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({ label, valor, bold, amber }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
      <span style={{ color: '#a8a29e' }}>{label}</span>
      <span style={{ color: amber ? '#fbbf24' : '#fff', fontWeight: bold ? 700 : 500 }}>{valor}</span>
    </div>
  );
}

// ============================================================
// HELPERS UI
// ============================================================
function Field({ t, label, value, onChange, placeholder, type = 'text' }) {
  return (
    <div>
      <label style={labStyle(t)}>{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)}
        placeholder={placeholder || ''} style={inputStyle(t)} />
    </div>
  );
}

function NumField({ t, label, value, onChange }) {
  return (
    <div>
      <label style={labStyle(t)}>{label}</label>
      <input type="number" value={value} onChange={e => onChange(toNum(e.target.value))}
        style={inputStyle(t)} />
    </div>
  );
}

const labStyle = (t) => ({
  display: 'block', fontSize: 11, fontWeight: 700,
  color: t?.textMuted || '#78716c', marginBottom: 6,
  textTransform: 'uppercase', letterSpacing: 0.4
});

const inputStyle = (t) => ({
  width: '100%', padding: '10px 12px',
  background: t?.bg || '#fafaf9',
  border: `1px solid ${t?.border || '#e7e5e4'}`,
  borderRadius: 9, fontSize: 13,
  color: t?.text || '#1c1917',
  outline: 'none', fontFamily: 'inherit',
  transition: 'border 0.15s'
});

const chipStyle = (t, active) => ({
  padding: '8px 10px', borderRadius: 8, fontSize: 11.5, fontWeight: 600,
  border: `1px solid ${active ? '#d97706' : t.border}`,
  background: active ? '#fef3c7' : t.bg,
  color: active ? '#92400e' : t.text, cursor: 'pointer',
  transition: 'all 0.15s'
});

const iconBtn = (color) => ({
  padding: 7, border: '1px solid transparent', borderRadius: 7,
  background: 'transparent', color, cursor: 'pointer',
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  transition: 'background 0.15s'
});
