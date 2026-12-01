import type { ResguardoVista } from '../types';
import { ETIQUETA_CONTEXTO } from '../utils';
import {
  FIRMA_ADMINISTRACION,
  FIRMA_RESGUARDO_RESPONSABLE,
} from './config';
import {
  cargarLibrerias,
  crearDocumento,
  dibujarEncabezado,
  dibujarFirmas,
  dibujarPie,
  fechaODash,
  folioDe,
  tablaConEncabezado,
  tablaDatos,
  textoODash,
  tituloSeccion,
  type Dato,
} from './base';

/**
 * Genera y descarga el PDF de un resguardo (uno por bien).
 * Solo usa datos que existen en la base: lo que no hay se imprime como "—".
 * El folio (RES-######) se calcula con el número de registro; no se guarda.
 */
export async function generarResguardoPdf(r: ResguardoVista): Promise<void> {
  const lib = await cargarLibrerias();
  const doc = crearDocumento(lib);
  const liberado = r.estado === 'liberado';
  const folio = folioDe('RES', r.id);

  let y = dibujarEncabezado(doc, lib, {
    titulo: liberado ? 'LIBERACIÓN DE RESGUARDO' : 'RESGUARDO DE BIENES',
    folio,
  });

  // --- Datos del resguardo ---
  y = tituloSeccion(doc, 'Datos del resguardo', y);
  const datos: Dato[] = [
    {
      etiqueta: 'Número de resguardo',
      valor: r.numResguardo ?? (liberado ? 'No se conserva (liberado)' : '-'),
    },
    { etiqueta: 'Estado', valor: liberado ? 'Liberado' : 'Activo' },
    { etiqueta: 'Responsable', valor: textoODash(r.profesorNombre), completo: true },
    { etiqueta: 'Contexto', valor: ETIQUETA_CONTEXTO[r.contexto] },
    { etiqueta: 'Número de profesor', valor: textoODash(r.numProfesor?.toString()) },
    { etiqueta: 'Folio SIIA', valor: textoODash(r.folioSiia) },
    { etiqueta: 'Fecha de asignación', valor: fechaODash(r.fechaAsignacion) },
    {
      etiqueta: 'Adscripción',
      valor: r.adscripcionClave
        ? `${r.adscripcionClave} · ${r.adscripcionNombre ?? ''}`
        : '-',
      completo: true,
    },
  ];
  if (r.contexto === 'carrera') {
    datos.push({ etiqueta: 'Carrera', valor: textoODash(r.carreraNombre), completo: true });
  }
  if (liberado) {
    datos.push({
      etiqueta: 'Fecha de liberación',
      valor: fechaODash(r.fechaLiberacion),
      completo: true,
    });
  }
  if (r.observaciones && r.observaciones.trim() !== '') {
    datos.push({ etiqueta: 'Observaciones', valor: r.observaciones, completo: true });
  }
  y = tablaDatos(doc, lib.autoTable, datos, y + 1) + 8;

  // --- Bien ---
  y = tituloSeccion(doc, 'Bien en resguardo', y);
  y =
    tablaConEncabezado(
      doc,
      lib.autoTable,
      ['No. de inventario', 'No. interno', 'Descripción', 'Edificio', 'Espacio'],
      [
        [
          textoODash(r.numInventario),
          textoODash(r.numInventarioInterno),
          textoODash(r.descripcion),
          textoODash(r.edificioNombre),
          textoODash(r.espacioNombre),
        ],
      ],
      y + 1,
    ) + 8;

  dibujarFirmas(
    doc,
    [
      { rol: FIRMA_RESGUARDO_RESPONSABLE, nombre: r.profesorNombre },
      { rol: FIRMA_ADMINISTRACION, nombre: null },
    ],
    y,
  );
  dibujarPie(doc);
  doc.save(`resguardo-${folio}.pdf`);
}