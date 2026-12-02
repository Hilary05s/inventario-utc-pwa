// Piezas comunes de los documentos PDF de préstamos (encabezado, tablas, firmas y pie).
// Copia adaptada de la del módulo de resguardos, para mantener este módulo independiente.
// jsPDF y el logo se cargan solo cuando se imprime, para no hacer pesada la app.
import type { jsPDF } from 'jspdf';
import { formatearFecha, formatearFechaSola } from '../utils';
import {
  COLOR_ETIQUETA,
  COLOR_LINEA,
  COLOR_SUAVE,
  COLOR_TEXTO,
  COLOR_VERDE,
  NOMBRE_INSTITUCION,
} from './config';

export type AutoTable = typeof import('jspdf-autotable').default;
export type Libreria = {
  jsPDF: typeof import('jspdf').jsPDF;
  autoTable: AutoTable;
  logo: typeof import('./logoUt');
};

export const MARGEN = 15;

export interface Firma {
  /** Título bajo la línea de firma, por ejemplo "Responsable" */
  rol: string;
  /** Nombre impreso bajo el título; null = se deja en blanco para escribirlo a mano */
  nombre: string | null;
}

/** Fila de datos: etiqueta + valor. "completo" ocupa todo el ancho de la fila. */
export interface Dato {
  etiqueta: string;
  valor: string;
  completo?: boolean;
}

export async function cargarLibrerias(): Promise<Libreria> {
  const [jspdf, autotable, logo] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    import('./logoUt'),
  ]);
  return { jsPDF: jspdf.jsPDF, autoTable: autotable.default, logo };
}

export function crearDocumento(lib: Libreria): jsPDF {
  return new lib.jsPDF({ unit: 'mm', format: 'letter', compress: true });
}

export function fechaEmision(): string {
  return new Date().toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/** Folio calculado a partir del número de registro (no se guarda en la base). */
export function folioDe(prefijo: string, id: number): string {
  return `${prefijo}-${String(id).padStart(6, '0')}`;
}

/**
 * Texto seguro para el PDF: nunca vacío. Usa "-" (y no el guion largo) porque
 * las fuentes estándar de PDF no siempre dibujan bien el guion largo.
 */
export function textoODash(valor: string | null | undefined): string {
  if (!valor || valor.trim() === '' || valor === '—') return '-';
  return valor;
}

/** Fecha legible para el PDF, o "-" si no hay fecha. */
export function fechaODash(iso: string | null): string {
  const f = formatearFecha(iso);
  return f === '—' ? '-' : f;
}

/** Fecha SIN hora (AAAA-MM-DD) legible para el PDF, o "-" si no hay fecha. */
export function fechaSolaODash(texto: string | null): string {
  const f = formatearFechaSola(texto);
  return f === '—' ? '-' : f;
}

/** Dibuja el encabezado (logo, título, folio y fecha). Devuelve la Y donde empieza el contenido. */
export function dibujarEncabezado(
  doc: jsPDF,
  lib: Libreria,
  p: { titulo: string; folio: string },
): number {
  const ancho = doc.internal.pageSize.getWidth();
  const logoAncho = 50;
  const logoAlto = logoAncho * (lib.logo.LOGO_UT_ALTO / lib.logo.LOGO_UT_ANCHO);

  doc.addImage(lib.logo.LOGO_UT, 'PNG', MARGEN, 10, logoAncho, logoAlto);

  const derecha = ancho - MARGEN;
  doc.setTextColor(...COLOR_TEXTO);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(p.titulo, derecha, 17, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Folio: ${p.folio}`, derecha, 24, { align: 'right' });
  doc.text(`Fecha de emisión: ${fechaEmision()}`, derecha, 29, { align: 'right' });

  const yLinea = 10 + logoAlto + 4;
  doc.setDrawColor(...COLOR_VERDE);
  doc.setLineWidth(0.8);
  doc.line(MARGEN, yLinea, derecha, yLinea);
  return yLinea + 8;
}

/** Título de sección en verde. Devuelve la Y donde puede empezar la tabla. */
export function tituloSeccion(doc: jsPDF, texto: string, y: number): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...COLOR_VERDE);
  doc.text(texto.toUpperCase(), MARGEN, y);
  return y + 2.5;
}

/** Y donde terminó la última tabla dibujada con autoTable. */
export function ultimaY(doc: jsPDF, porDefecto: number): number {
  const previo = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
  return previo?.finalY ?? porDefecto;
}

type Fila = (string | { content: string; colSpan: number })[];

/** Tabla de datos en rejilla: etiqueta | valor | etiqueta | valor. Devuelve la Y final. */
export function tablaDatos(
  doc: jsPDF,
  autoTable: AutoTable,
  datos: Dato[],
  startY: number,
): number {
  const filas: Fila[] = [];
  let pendiente: Dato | null = null;
  for (const d of datos) {
    if (d.completo) {
      if (pendiente) {
        filas.push([pendiente.etiqueta, pendiente.valor, '', '']);
        pendiente = null;
      }
      filas.push([d.etiqueta, { content: d.valor, colSpan: 3 }]);
    } else if (pendiente) {
      filas.push([pendiente.etiqueta, pendiente.valor, d.etiqueta, d.valor]);
      pendiente = null;
    } else {
      pendiente = d;
    }
  }
  if (pendiente) filas.push([pendiente.etiqueta, pendiente.valor, '', '']);

  autoTable(doc, {
    startY,
    body: filas,
    theme: 'grid',
    margin: { left: MARGEN, right: MARGEN },
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 2,
      textColor: COLOR_TEXTO,
      lineColor: COLOR_LINEA,
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: COLOR_ETIQUETA, cellWidth: 38 },
      2: { fontStyle: 'bold', fillColor: COLOR_ETIQUETA, cellWidth: 38 },
    },
  });
  return ultimaY(doc, startY + 10 * filas.length);
}

/** Tabla con encabezado verde (por ejemplo, la descripción del bien). Devuelve la Y final. */
export function tablaConEncabezado(
  doc: jsPDF,
  autoTable: AutoTable,
  encabezado: string[],
  filas: string[][],
  startY: number,
): number {
  autoTable(doc, {
    startY,
    head: [encabezado],
    body: filas,
    theme: 'grid',
    margin: { left: MARGEN, right: MARGEN },
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 2,
      textColor: COLOR_TEXTO,
      lineColor: COLOR_LINEA,
      lineWidth: 0.2,
    },
    headStyles: { fillColor: COLOR_VERDE, textColor: [255, 255, 255], fontStyle: 'bold' },
  });
  return ultimaY(doc, startY + 10 * (filas.length + 1));
}

/** Dibuja las firmas al pie de la página (o en una página nueva si no caben). */
export function dibujarFirmas(doc: jsPDF, firmas: Firma[], yContenido: number): void {
  const ancho = doc.internal.pageSize.getWidth();
  const alto = doc.internal.pageSize.getHeight();

  let y = Math.max(yContenido + 28, alto - 62);
  if (y + 22 > alto - 18) {
    doc.addPage();
    y = 70;
  }

  const columna = (ancho - 2 * MARGEN) / firmas.length;
  firmas.forEach((f, i) => {
    const centro = MARGEN + columna * i + columna / 2;
    doc.setDrawColor(...COLOR_TEXTO);
    doc.setLineWidth(0.3);
    const mitad = Math.min(33, columna / 2 - 4); // con 3 firmas las líneas no se tocan
    doc.line(centro - mitad, y, centro + mitad, y);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...COLOR_TEXTO);
    doc.text(f.rol, centro, y + 5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLOR_SUAVE);
    doc.text(f.nombre ?? 'Nombre y firma', centro, y + 10, { align: 'center' });
  });
}

/** Pie de página en todas las hojas: institución, sistema y número de página. */
export function dibujarPie(doc: jsPDF): void {
  const ancho = doc.internal.pageSize.getWidth();
  const alto = doc.internal.pageSize.getHeight();
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setDrawColor(...COLOR_LINEA);
    doc.setLineWidth(0.2);
    doc.line(MARGEN, alto - 14, ancho - MARGEN, alto - 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLOR_SUAVE);
    doc.text(`${NOMBRE_INSTITUCION} · Sistema de Inventario`, MARGEN, alto - 9);
    doc.text(`Página ${i} de ${total}`, ancho - MARGEN, alto - 9, { align: 'right' });
  }
}