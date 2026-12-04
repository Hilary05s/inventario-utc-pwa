// Genera el PDF de cualquier reporte a partir de un ReporteTabla ya armado.
// La hoja se pone horizontal automáticamente cuando las columnas no caben en vertical.
import type { jsPDF } from 'jspdf';
import type { ReporteTabla } from '../types';
import {
  cargarLibrerias,
  crearDocumento,
  dibujarEncabezado,
  dibujarPie,
  elegirOrientacion,
  nombreArchivo,
  tablaDatos,
  tablaLarga,
  tituloSeccion,
  type FilaPdf,
} from './base';

/** Convierte las secciones del reporte en filas de la tabla (los títulos de grupo como filas). */
export function filasDeReporte(r: ReporteTabla): FilaPdf[] {
  return r.secciones.flatMap((s): FilaPdf[] => (s.titulo ? [{ grupo: s.titulo }, ...s.filas] : s.filas));
}

/** Arma el documento sin descargarlo (útil para pruebas o para guardarlo en otro lugar después). */
export async function crearReportePdf(r: ReporteTabla): Promise<jsPDF> {
  const lib = await cargarLibrerias();
  const doc = crearDocumento(lib, elegirOrientacion(r.columnas));

  let y = dibujarEncabezado(doc, lib, { titulo: r.titulo });

  y = tituloSeccion(doc, 'Filtros aplicados', y);
  y = tablaDatos(doc, lib.autoTable, r.filtros, y) + 6;

  y = tituloSeccion(doc, 'Resumen', y);
  y = tablaDatos(doc, lib.autoTable, r.resumen, y) + 6;

  y = tituloSeccion(doc, 'Detalle', y);
  tablaLarga(doc, lib.autoTable, {
    columnas: r.columnas,
    filas: filasDeReporte(r),
    startY: y,
    tituloContinuacion: r.titulo.charAt(0) + r.titulo.slice(1).toLowerCase(),
  });

  dibujarPie(doc);
  return doc;
}

/**
 * Genera y descarga el PDF del reporte, por ejemplo "inventario-general-2026-12-04.pdf".
 * Devuelve el nombre y el tamaño del archivo, para registrarlo en el historial.
 */
export async function descargarReportePdf(r: ReporteTabla): Promise<{ nombre: string; bytes: number }> {
  const doc = await crearReportePdf(r);
  const nombre = nombreArchivo(r.archivoBase);
  const bytes = doc.output('arraybuffer').byteLength;
  doc.save(nombre);
  return { nombre, bytes };
}
