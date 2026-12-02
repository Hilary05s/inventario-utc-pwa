import type { PrestamoVista } from '../types';
import { ETIQUETA_ESTADO, ETIQUETA_MOTIVO, ETIQUETA_TIPO, etiquetaCondicion } from '../utils';
import {
  FIRMA_ADMINISTRACION,
  FIRMA_PROFESOR_RESPONSABLE,
  FIRMA_SOLICITANTE,
  TITULO_DEVOLUCION,
  TITULO_PRESTAMO,
} from './config';
import {
  cargarLibrerias,
  crearDocumento,
  dibujarEncabezado,
  dibujarFirmas,
  dibujarPie,
  fechaODash,
  fechaSolaODash,
  tablaConEncabezado,
  tablaDatos,
  textoODash,
  tituloSeccion,
  type Dato,
  type Firma,
} from './base';

// Solo se usan datos que existen en la base: lo que no hay se imprime como "-".
// El folio es el del propio préstamo (PRE-AAAA-NNNN), que sí se guarda en la base.

const entreProfesores = (p: PrestamoVista) => p.tipo === 'entre_profesores';

/** Firmas: Solicitante y Secretaría; en préstamos entre profesores, también el dueño del bien. */
function firmasDe(p: PrestamoVista): Firma[] {
  const firmas: Firma[] = [{ rol: FIRMA_SOLICITANTE, nombre: p.solicitanteNombre }];
  if (entreProfesores(p)) {
    firmas.push({ rol: FIRMA_PROFESOR_RESPONSABLE, nombre: p.receptorNombre });
  }
  firmas.push({ rol: FIRMA_ADMINISTRACION, nombre: null });
  return firmas;
}

/** Datos de las personas que intervienen (solicitante, receptor o dueño, responsable externo). */
function datosPersonas(p: PrestamoVista): Dato[] {
  const datos: Dato[] = [
    { etiqueta: 'Solicitante', valor: textoODash(p.solicitanteNombre) },
    {
      etiqueta: entreProfesores(p) ? 'Profesor responsable del bien' : 'Receptor',
      valor: textoODash(p.receptorNombre),
    },
  ];
  if (p.destinoExterno) {
    datos.push({
      etiqueta: 'Responsable externo',
      valor: textoODash(p.responsableExterno),
      completo: true,
    });
  }
  return datos;
}

/** Observaciones del préstamo (en entre profesores incluyen el motivo de la solicitud). */
function datoObservaciones(p: PrestamoVista): Dato[] {
  if (!p.observaciones || p.observaciones.trim() === '') return [];
  return [
    {
      etiqueta: entreProfesores(p) ? 'Motivo y observaciones' : 'Observaciones',
      valor: p.observaciones,
      completo: true,
    },
  ];
}

/** Genera y descarga el formato de préstamo (condición de salida). */
export async function generarPrestamoPdf(p: PrestamoVista): Promise<void> {
  const lib = await cargarLibrerias();
  const doc = crearDocumento(lib);

  let y = dibujarEncabezado(doc, lib, { titulo: TITULO_PRESTAMO, folio: p.folio });

  // --- Datos del préstamo ---
  y = tituloSeccion(doc, 'Datos del préstamo', y);
  const datos: Dato[] = [
    { etiqueta: 'Tipo de préstamo', valor: ETIQUETA_TIPO[p.tipo] },
    { etiqueta: 'Estado', valor: ETIQUETA_ESTADO[p.estadoEfectivo] },
    ...datosPersonas(p),
    {
      etiqueta: 'Motivo del movimiento',
      valor: textoODash(p.motivo ? (ETIQUETA_MOTIVO[p.motivo] ?? p.motivo) : null),
    },
    { etiqueta: 'Lugar de entrega', valor: textoODash(p.lugarEntrega) },
    { etiqueta: 'Fecha de solicitud', valor: fechaODash(p.fechaSolicitud) },
    { etiqueta: 'Fecha de préstamo', valor: fechaODash(p.fechaPrestamo) },
    { etiqueta: 'Devolución estimada', valor: fechaSolaODash(p.fechaDevolucionEst), completo: true },
    { etiqueta: 'Espacio de origen', valor: textoODash(p.origenTexto), completo: true },
    {
      etiqueta: p.destinoExterno ? 'Destino externo' : 'Espacio de destino',
      valor: textoODash(p.destinoTexto),
      completo: true,
    },
  ];
  if (p.descripcionBienes && p.descripcionBienes.trim() !== '') {
    datos.push({ etiqueta: 'Descripción de los bienes', valor: p.descripcionBienes, completo: true });
  }
  datos.push(...datoObservaciones(p));
  y = tablaDatos(doc, lib.autoTable, datos, y + 1) + 8;

  // --- Bienes ---
  y = tituloSeccion(doc, 'Bienes prestados', y);
  y =
    tablaConEncabezado(
      doc,
      lib.autoTable,
      ['No.', 'Descripción', 'No. de inventario', 'No. interno', 'Cant.', 'Condición de salida'],
      p.bienes.map((b, i) => [
        String(i + 1),
        textoODash(b.descripcion),
        textoODash(b.numInventario),
        textoODash(b.numInventarioInterno),
        String(b.cantidad),
        textoODash(etiquetaCondicion(b.condicionSalida)),
      ]),
      y + 1,
    ) + 8;

  dibujarFirmas(doc, firmasDe(p), y);
  dibujarPie(doc);
  doc.save(`prestamo-${p.folio}.pdf`);
}

/** Genera y descarga el formato de devolución (condición de retorno). Solo para préstamos devueltos. */
export async function generarDevolucionPdf(p: PrestamoVista): Promise<void> {
  const lib = await cargarLibrerias();
  const doc = crearDocumento(lib);

  let y = dibujarEncabezado(doc, lib, { titulo: TITULO_DEVOLUCION, folio: p.folio });

  // --- Datos de la devolución ---
  y = tituloSeccion(doc, 'Datos de la devolución', y);
  const datos: Dato[] = [
    { etiqueta: 'Folio del préstamo', valor: p.folio },
    { etiqueta: 'Tipo de préstamo', valor: ETIQUETA_TIPO[p.tipo] },
    ...datosPersonas(p),
    { etiqueta: 'Fecha de préstamo', valor: fechaODash(p.fechaPrestamo) },
    { etiqueta: 'Devolución estimada', valor: fechaSolaODash(p.fechaDevolucionEst) },
    { etiqueta: 'Fecha de devolución', valor: fechaODash(p.fechaDevolucionReal), completo: true },
    { etiqueta: 'Espacio de devolución', valor: textoODash(p.origenTexto), completo: true },
  ];
  datos.push(...datoObservaciones(p));
  y = tablaDatos(doc, lib.autoTable, datos, y + 1) + 8;

  // --- Bienes devueltos ---
  y = tituloSeccion(doc, 'Bienes devueltos', y);
  y =
    tablaConEncabezado(
      doc,
      lib.autoTable,
      [
        'No.',
        'Descripción',
        'No. de inventario',
        'No. interno',
        'Cant.',
        'Condición de salida',
        'Condición de retorno',
      ],
      p.bienes.map((b, i) => [
        String(i + 1),
        textoODash(b.descripcion),
        textoODash(b.numInventario),
        textoODash(b.numInventarioInterno),
        String(b.cantidad),
        textoODash(etiquetaCondicion(b.condicionSalida)),
        textoODash(etiquetaCondicion(b.condicionRetorno)),
      ]),
      y + 1,
    ) + 8;

  dibujarFirmas(doc, firmasDe(p), y);
  dibujarPie(doc);
  doc.save(`devolucion-${p.folio}.pdf`);
}
