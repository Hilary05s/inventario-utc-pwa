import { useEffect } from 'react';
import { AlertTriangle, ArrowRightLeft, Check, FileText, Package, X } from 'lucide-react';
import type { PrestamoVista } from '../types';
import {
  ETIQUETA_MOTIVO,
  etiquetaCondicion,
  formatearFecha,
  formatearFechaSola,
} from '../utils';
import { InsigniaEstado, InsigniaTipo } from './Insignias';

interface Props {
  prestamo: PrestamoVista;
  onCerrar: () => void;
  /** Cada acción solo aparece si se pasa (según el estado del préstamo y los permisos) */
  onActivar?: () => void;
  onDevolver?: () => void;
  onCancelar?: () => void;
  /** Descarga del formato de préstamo (se pasa solo si el préstamo no está cancelado) */
  onDescargarPrestamo?: () => void;
  /** Descarga del formato de devolución (se pasa solo si el préstamo está devuelto) */
  onDescargarDevolucion?: () => void;
  /** true mientras se está generando un PDF */
  generandoPdf?: boolean;
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string | null }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{etiqueta}</dt>
      <dd className="mt-0.5 text-sm font-medium text-slate-900">
        {valor && valor !== '' ? valor : '—'}
      </dd>
    </div>
  );
}

export function PrestamoDetalle({
  prestamo,
  onCerrar,
  onActivar,
  onDevolver,
  onCancelar,
  onDescargarPrestamo,
  onDescargarDevolucion,
  generandoPdf = false,
}: Props) {
  // Cerrar con la tecla Escape
  useEffect(() => {
    const alPresionar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', alPresionar);
    return () => window.removeEventListener('keydown', alPresionar);
  }, [onCerrar]);

  const vencidoPorFecha = prestamo.estado === 'activo' && prestamo.estadoEfectivo === 'vencido';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      onClick={onCerrar}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Detalle del préstamo"
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:max-w-3xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <InsigniaEstado estado={prestamo.estadoEfectivo} />
              <InsigniaTipo tipo={prestamo.tipo} />
            </div>
            <h2 className="mt-2 text-lg font-semibold text-slate-900">Préstamo {prestamo.folio}</h2>
            <p className="text-sm text-slate-500">
              {prestamo.bienes.length} {prestamo.bienes.length === 1 ? 'bien' : 'bienes'} ·
              devolución estimada {formatearFechaSola(prestamo.fechaDevolucionEst)}
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 px-5 py-5">
          {vencidoPorFecha && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                La fecha estimada de devolución ya pasó. En la base de datos este préstamo todavía
                figura como <strong>activo</strong>; aquí se muestra como vencido.
              </p>
            </div>
          )}

          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Dato etiqueta="Solicitante" valor={prestamo.solicitanteNombre} />
            <Dato
              etiqueta={prestamo.tipo === 'entre_profesores' ? 'Profesor responsable del bien' : 'Receptor'}
              valor={prestamo.receptorNombre}
            />
            <Dato
              etiqueta="Motivo del movimiento"
              valor={prestamo.motivo ? (ETIQUETA_MOTIVO[prestamo.motivo] ?? prestamo.motivo) : null}
            />
            <Dato etiqueta="Espacio de origen" valor={prestamo.origenTexto} />
            <Dato
              etiqueta={prestamo.destinoExterno ? 'Destino externo' : 'Espacio de destino'}
              valor={prestamo.destinoTexto}
            />
            {prestamo.destinoExterno && (
              <Dato etiqueta="Responsable externo" valor={prestamo.responsableExterno} />
            )}
            <Dato etiqueta="Lugar de entrega" valor={prestamo.lugarEntrega} />
            <Dato etiqueta="Fecha de solicitud" valor={formatearFecha(prestamo.fechaSolicitud)} />
            <Dato etiqueta="Fecha de préstamo" valor={formatearFecha(prestamo.fechaPrestamo)} />
            <Dato
              etiqueta="Devolución estimada"
              valor={formatearFechaSola(prestamo.fechaDevolucionEst)}
            />
            <Dato
              etiqueta="Devolución real"
              valor={formatearFecha(prestamo.fechaDevolucionReal)}
            />
            <div className="sm:col-span-2 lg:col-span-3">
              <Dato etiqueta="Descripción de los bienes" valor={prestamo.descripcionBienes} />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Dato
                etiqueta={prestamo.tipo === 'entre_profesores' ? 'Motivo de la solicitud y observaciones' : 'Observaciones'}
                valor={prestamo.observaciones}
              />
            </div>
          </dl>

          <section>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Package className="h-4 w-4 text-slate-500" />
              Bienes del préstamo ({prestamo.bienes.length})
            </h3>
            {prestamo.bienes.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">Este préstamo no tiene bienes registrados.</p>
            ) : (
              <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Bien</th>
                      <th className="px-3 py-2">Cant.</th>
                      <th className="px-3 py-2">Condición de salida</th>
                      <th className="px-3 py-2">Condición de retorno</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {prestamo.bienes.map((b) => (
                      <tr key={b.id}>
                        <td className="px-3 py-2">
                          <p className="font-medium text-slate-900">{b.descripcion}</p>
                          <p className="text-xs text-slate-500">
                            {b.numInventario ?? 'Sin núm. de inventario'} · {b.numInventarioInterno}
                          </p>
                          {b.observaciones && (
                            <p className="mt-0.5 text-xs text-slate-500">{b.observaciones}</p>
                          )}
                        </td>
                        <td className="px-3 py-2 text-slate-700">{b.cantidad}</td>
                        <td className="px-3 py-2 text-slate-700">
                          {etiquetaCondicion(b.condicionSalida)}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          {etiquetaCondicion(b.condicionRetorno)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {(onDescargarPrestamo || onDescargarDevolucion) && (
            <section className="border-t border-slate-200 pt-4">
              <h3 className="text-sm font-semibold text-slate-900">Documentos</h3>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                {onDescargarPrestamo && (
                  <button
                    type="button"
                    onClick={onDescargarPrestamo}
                    disabled={generandoPdf}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <FileText className="h-4 w-4" />
                    {generandoPdf ? 'Generando PDF…' : 'Formato de préstamo (PDF)'}
                  </button>
                )}
                {onDescargarDevolucion && (
                  <button
                    type="button"
                    onClick={onDescargarDevolucion}
                    disabled={generandoPdf}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <FileText className="h-4 w-4" />
                    {generandoPdf ? 'Generando PDF…' : 'Formato de devolución (PDF)'}
                  </button>
                )}
              </div>
            </section>
          )}

          {(onActivar || onDevolver || onCancelar) && (
            <div className="flex flex-col gap-2 border-t border-slate-200 pt-4 sm:flex-row">
              {onActivar && (
                <button
                  type="button"
                  onClick={onActivar}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                >
                  <Check className="h-4 w-4" />
                  Activar préstamo
                </button>
              )}
              {onDevolver && (
                <button
                  type="button"
                  onClick={onDevolver}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                >
                  <ArrowRightLeft className="h-4 w-4" />
                  Registrar devolución
                </button>
              )}
              {onCancelar && (
                <button
                  type="button"
                  onClick={onCancelar}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
                >
                  <X className="h-4 w-4" />
                  Cancelar préstamo
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
