import type { MovimientoVista } from '../types';
import { FIRMA_ADMINISTRACION, FIRMA_MOVIMIENTO_USUARIO } from './config';
import {
  cargarLibrerias,
  crearDocumento,
  dibujarEncabezado,
  dibujarFirmas,
  dibujarPie,
  fechaODash,
  folioDe,
  tablaDatos,
  textoODash,
  tituloSeccion,
  type Dato,
} from './base';

/**
 * Genera y descarga el formato de un movimiento interno.
 * Solo usa datos que existen en la base: lo que no hay se imprime como "—".
 * El movimiento no tiene folio propio: MOV-###### se calcula con el número de
 * registro y no se guarda.
 */
export async function generarMovimientoPdf(m: MovimientoVista): Promise<void> {
  const lib = await cargarLibrerias();
  const doc = crearDocumento(lib);
  const folio = folioDe('MOV', m.id);

  let y = dibujarEncabezado(doc, lib, {
    titulo: 'MOVIMIENTO INTERNO DE BIENES',
    folio,
  });

  y = tituloSeccion(doc, 'Datos del movimiento', y);
  const datos: Dato[] = [
    { etiqueta: 'Fecha del movimiento', valor: fechaODash(m.fecha) },
    { etiqueta: 'Folio', valor: folio },
    { etiqueta: 'Bien', valor: textoODash(m.descripcion), completo: true },
    { etiqueta: 'No. de inventario', valor: textoODash(m.numInventario) },
    { etiqueta: 'No. interno', valor: textoODash(m.numInventarioInterno) },
    { etiqueta: 'Espacio de origen', valor: textoODash(m.origenTexto), completo: true },
    { etiqueta: 'Espacio de destino', valor: textoODash(m.destinoTexto), completo: true },
    { etiqueta: 'Usuario relacionado', valor: textoODash(m.usuarioNombre) },
    {
      etiqueta: 'Responsable actual del bien',
      valor: textoODash(m.bienResponsableNombre),
    },
    { etiqueta: 'Motivo', valor: textoODash(m.motivo), completo: true },
  ];
  y = tablaDatos(doc, lib.autoTable, datos, y + 1) + 8;

  dibujarFirmas(
    doc,
    [
      {
        rol: FIRMA_MOVIMIENTO_USUARIO,
        nombre: m.usuarioNombre === '—' ? null : m.usuarioNombre,
      },
      { rol: FIRMA_ADMINISTRACION, nombre: null },
    ],
    y,
  );
  dibujarPie(doc);
  doc.save(`movimiento-${folio}.pdf`);
}