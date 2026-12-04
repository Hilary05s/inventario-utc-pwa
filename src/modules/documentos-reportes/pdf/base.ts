// Piezas comunes de los reportes en PDF (encabezado, tablas largas, firmas y pie).
// Copia adaptada de la del módulo de préstamos, para mantener este módulo independiente.
// Diferencias: hoja vertical u horizontal, folio opcional y tablas de muchas filas con
// el encabezado de columnas (y un encabezado reducido del reporte) repetido en cada página.
// jsPDF y el logo se cargan solo cuando se imprime, para no hacer pesada la app.
import type { jsPDF } from 'jspdf';
import type { CellInput, RowInput } from 'jspdf-autotable';
import { formatearFecha, formatearFechaSola } from '../utils';
import {
  COLOR_ETIQUETA,
  COLOR_FILA_ALTERNA,
  COLOR_LINEA,
  COLOR_SUAVE,
  COLOR_TEXTO,
  COLOR_VERDE,
  NOMBRE_INSTITUCION,
  NOMBRE_SISTEMA,
} from './config';

export type AutoTable = typeof import('jspdf-autotable').default;
export type Libreria = {
  jsPDF: typeof import('jspdf').jsPDF;
  autoTable: AutoTable;
  logo: typeof import('./logoUt');
};

export type Orientacion = 'portrait' | 'landscape';

export const MARGEN = 15;
/** Espacio libre arriba en las páginas 2 en adelante (ahí va el encabezado reducido). */
const MARGEN_SUPERIOR_CONTINUACION = 24;
/** Espacio libre abajo para que la tabla no pise el pie de página. */
const MARGEN_INFERIOR = 20;

/** Medidas de la hoja carta en mm. */
const CARTA = { corto: 215.9, largo: 279.4 };

/** Ancho que se supone para una columna sin ancho fijo al decidir la orientación. */
const ANCHO_COLUMNA_POR_DEFECTO = 24;

export interface Firma {
  /** Título bajo la línea de firma, por ejemplo "Elaboró" */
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

/** Fila de una tabla larga: celdas normales, o un título de grupo que ocupa todo el ancho. */
export type FilaPdf = string[] | { grupo: string };

/** Columna de una tabla larga. */
export interface ColumnaPdf {
  titulo: string;
  /** Ancho fijo en mm. Sin ancho, la columna toma el espacio que sobre. */
  ancho?: number;
  alinear?: 'left' | 'center' | 'right';
}

export async function cargarLibrerias(): Promise<Libreria> {
  const [jspdf, autotable, logo] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    import('./logoUt'),
  ]);
  return { jsPDF: jspdf.jsPDF, autoTable: autotable.default, logo };
}

export function crearDocumento(lib: Libreria, orientacion: Orientacion = 'portrait'): jsPDF {
  return new lib.jsPDF({ unit: 'mm', format: 'letter', orientation: orientacion, compress: true });
}

/** Ancho disponible entre márgenes, en mm. */
export function anchoUtil(orientacion: Orientacion): number {
  return (orientacion === 'landscape' ? CARTA.largo : CARTA.corto) - 2 * MARGEN;
}

/**
 * Hoja horizontal cuando las columnas no caben a lo ancho de la hoja vertical.
 * Las columnas sin ancho fijo cuentan como ANCHO_COLUMNA_POR_DEFECTO.
 */
export function elegirOrientacion(columnas: ColumnaPdf[]): Orientacion {
  const necesario = columnas.reduce((suma, c) => suma + (c.ancho ?? ANCHO_COLUMNA_POR_DEFECTO), 0);
  return necesario > anchoUtil('portrait') ? 'landscape' : 'portrait';
}

export function fechaEmision(): string {
  return new Date().toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/** Nombre de archivo con la fecha local: "inventario-general-2026-12-04.pdf" (o .xlsx). */
export function nombreArchivo(base: string, fecha = new Date(), extension: 'pdf' | 'xlsx' = 'pdf'): string {
  const dd = (n: number) => String(n).padStart(2, '0');
  return `${base}-${fecha.getFullYear()}-${dd(fecha.getMonth() + 1)}-${dd(fecha.getDate())}.${extension}`;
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

/**
 * Dibuja el encabezado completo de la primera página (logo, título, folio opcional y fecha).
 * Devuelve la Y donde empieza el contenido.
 */
export function dibujarEncabezado(
  doc: jsPDF,
  lib: Libreria,
  p: { titulo: string; folio?: string },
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
  let y = 24;
  if (p.folio) {
    doc.text(`Folio: ${p.folio}`, derecha, y, { align: 'right' });
    y += 5;
  }
  doc.text(`Fecha de emisión: ${fechaEmision()}`, derecha, y, { align: 'right' });

  const yLinea = 10 + logoAlto + 4;
  doc.setDrawColor(...COLOR_VERDE);
  doc.setLineWidth(0.8);
  doc.line(MARGEN, yLinea, derecha, yLinea);
  return yLinea + 8;
}

/** Encabezado reducido para las páginas 2 en adelante: título a la izquierda y fecha a la derecha. */
function dibujarEncabezadoContinuacion(doc: jsPDF, titulo: string): void {
  const derecha = doc.internal.pageSize.getWidth() - MARGEN;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...COLOR_TEXTO);
  doc.text(titulo, MARGEN, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...COLOR_SUAVE);
  doc.text(`Fecha de emisión: ${fechaEmision()}`, derecha, 13, { align: 'right' });
  doc.setDrawColor(...COLOR_VERDE);
  doc.setLineWidth(0.5);
  doc.line(MARGEN, 16, derecha, 16);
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
    margin: { left: MARGEN, right: MARGEN, top: MARGEN_SUPERIOR_CONTINUACION, bottom: MARGEN_INFERIOR },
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

/**
 * Tabla de muchas filas que puede ocupar varias páginas:
 *  - repite el encabezado de columnas en cada página,
 *  - dibuja el encabezado reducido del reporte en las páginas siguientes,
 *  - no parte una fila entre dos páginas (salvo que no quepa en una sola),
 *  - las filas `{ grupo }` se dibujan como título de grupo a todo lo ancho,
 *  - si no hay filas, muestra `textoVacio` en lugar de una tabla vacía.
 * Devuelve la Y final.
 */
export function tablaLarga(
  doc: jsPDF,
  autoTable: AutoTable,
  p: {
    columnas: ColumnaPdf[];
    filas: FilaPdf[];
    startY: number;
    /** Título que se muestra arriba en las páginas 2 en adelante. */
    tituloContinuacion: string;
    textoVacio?: string;
  },
): number {
  const paginaInicial = doc.getCurrentPageInfo().pageNumber;
  const columnStyles: Record<number, { cellWidth?: number; halign?: 'left' | 'center' | 'right' }> = {};
  p.columnas.forEach((c, i) => {
    columnStyles[i] = { cellWidth: c.ancho, halign: c.alinear };
  });

  const cuerpo: RowInput[] = p.filas.length > 0
    ? p.filas.map((fila): RowInput => (Array.isArray(fila)
      ? fila
      : [{
          content: fila.grupo,
          colSpan: p.columnas.length,
          styles: { fontStyle: 'bold', fillColor: COLOR_ETIQUETA, textColor: COLOR_TEXTO, fontSize: 8.5 },
        } satisfies CellInput]))
    : [[{
        content: p.textoVacio ?? 'No hay registros con los filtros seleccionados.',
        colSpan: p.columnas.length,
        styles: { halign: 'center', textColor: COLOR_SUAVE, fontStyle: 'italic' },
      } satisfies CellInput]];

  autoTable(doc, {
    startY: p.startY,
    head: [p.columnas.map((c) => c.titulo)],
    body: cuerpo,
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    margin: { left: MARGEN, right: MARGEN, top: MARGEN_SUPERIOR_CONTINUACION, bottom: MARGEN_INFERIOR },
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 1.5,
      overflow: 'linebreak',
      valign: 'top',
      textColor: COLOR_TEXTO,
      lineColor: COLOR_LINEA,
      lineWidth: 0.2,
    },
    headStyles: { fillColor: COLOR_VERDE, textColor: [255, 255, 255], fontStyle: 'bold', valign: 'middle' },
    alternateRowStyles: { fillColor: COLOR_FILA_ALTERNA },
    columnStyles,
    didDrawPage: () => {
      if (doc.getCurrentPageInfo().pageNumber > paginaInicial) {
        dibujarEncabezadoContinuacion(doc, p.tituloContinuacion);
      }
    },
  });
  return ultimaY(doc, p.startY + 10);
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
    doc.text(`${NOMBRE_INSTITUCION} · ${NOMBRE_SISTEMA}`, MARGEN, alto - 9);
    doc.text(`Página ${i} de ${total}`, ancho - MARGEN, alto - 9, { align: 'right' });
  }
}
