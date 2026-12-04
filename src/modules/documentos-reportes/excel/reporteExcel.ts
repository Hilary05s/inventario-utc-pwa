// Exporta un ReporteTabla a Excel (.xlsx) con los mismos datos que la vista previa y el PDF.
// SheetJS se carga solo al exportar, para no hacer pesada la app.
// Versión 0.20.3 instalada desde el servidor oficial de SheetJS (la de npm, 0.18.5, tiene
// vulnerabilidades al LEER archivos; aquí solo se escriben).
import type { WorkBook } from 'xlsx';
import { fechaEmision, nombreArchivo } from '../pdf/base';
import type { ReporteTabla } from '../types';

/** Ancho máximo de columna en caracteres, para que una descripción larga no ocupe media pantalla. */
const ANCHO_MAXIMO = 60;
const ANCHO_MINIMO = 10;

/** En Excel una celda con saltos de línea se ve en una sola línea si no tiene formato: se separa con "; ". */
function celda(texto: string): string {
  return texto.replace(/\s*\n\s*/g, '; ');
}

/**
 * Arma el libro sin descargarlo (útil para pruebas). Una hoja "Reporte" con:
 *   título y fecha de emisión, filtros aplicados, resumen, y la tabla de detalle
 *   (los títulos de grupo van en una fila combinada a todo lo ancho).
 */
export async function crearReporteExcel(r: ReporteTabla): Promise<WorkBook> {
  const XLSX = await import('xlsx');
  const columnas = r.columnas.length;
  const filas: (string | number)[][] = [];
  const combinadas: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [];
  const combinarFila = () => {
    if (columnas > 1) combinadas.push({ s: { r: filas.length - 1, c: 0 }, e: { r: filas.length - 1, c: columnas - 1 } });
  };

  filas.push([r.titulo]); combinarFila();
  filas.push(['Fecha de emisión', fechaEmision()]);
  filas.push([]);
  filas.push(['FILTROS APLICADOS']);
  for (const d of r.filtros) filas.push([d.etiqueta, d.valor]);
  filas.push([]);
  filas.push(['RESUMEN']);
  // Los conteos van como número para que Excel no los marque como "número almacenado como texto".
  for (const d of r.resumen) filas.push([d.etiqueta, /^\d+$/.test(d.valor) ? Number(d.valor) : d.valor]);
  filas.push([]);

  const filaEncabezado = filas.length;
  filas.push(r.columnas.map((c) => c.titulo));
  if (r.totalFilas === 0) {
    filas.push(['No hay registros con los filtros seleccionados.']); combinarFila();
  }
  for (const s of r.secciones) {
    if (s.titulo) { filas.push([s.titulo]); combinarFila(); }
    for (const f of s.filas) filas.push(f.map(celda));
  }

  const hoja = XLSX.utils.aoa_to_sheet(filas);
  hoja['!merges'] = combinadas;

  // Ancho de cada columna según su contenido en la tabla de detalle (no en el bloque de arriba).
  hoja['!cols'] = r.columnas.map((c, i) => {
    let mayor = c.titulo.length;
    for (const s of r.secciones) for (const f of s.filas) mayor = Math.max(mayor, celda(f[i] ?? '').length);
    // La primera columna también lleva las etiquetas de filtros y resumen.
    if (i === 0) for (const d of [...r.filtros, ...r.resumen]) mayor = Math.max(mayor, d.etiqueta.length);
    return { wch: Math.min(ANCHO_MAXIMO, Math.max(ANCHO_MINIMO, mayor + 2)) };
  });

  // Filtro automático de Excel sobre la tabla de detalle.
  if (r.totalFilas > 0) {
    hoja['!autofilter'] = {
      ref: XLSX.utils.encode_range({ s: { r: filaEncabezado, c: 0 }, e: { r: filas.length - 1, c: columnas - 1 } }),
    };
  }

  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, 'Reporte');
  libro.Props = { Title: r.titulo, Company: 'Universidad Tecnológica de la Costa' };
  return libro;
}

/**
 * Genera y descarga el Excel del reporte, por ejemplo "inventario-general-2026-12-04.xlsx".
 * Devuelve el nombre y el tamaño del archivo, para registrarlo en el historial.
 */
export async function descargarReporteExcel(r: ReporteTabla): Promise<{ nombre: string; bytes: number }> {
  const XLSX = await import('xlsx');
  const libro = await crearReporteExcel(r);
  const nombre = nombreArchivo(r.archivoBase, new Date(), 'xlsx');
  // Se escribe una sola vez en memoria para conocer el tamaño y descargar ese mismo archivo.
  const datos: ArrayBuffer = XLSX.write(libro, { bookType: 'xlsx', type: 'array', compression: true });
  const url = URL.createObjectURL(new Blob([datos], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  // Se libera después, para no cortar la descarga en navegadores lentos.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return { nombre, bytes: datos.byteLength };
}
