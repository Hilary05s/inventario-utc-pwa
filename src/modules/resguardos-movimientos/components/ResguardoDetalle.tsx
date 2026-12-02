import { useEffect } from 'react';
import { ArrowRightLeft, History, LogOut, Package, Printer, X } from 'lucide-react';
import type { ResguardoVista } from '../types';
import { formatearFecha } from '../utils';
import { InsigniaContexto, InsigniaEstado } from './Insignias';

interface Props {
  resguardo: ResguardoVista;
  /** Todos los resguardos cargados (para sacar el historial y los bienes del profesor) */
  todos: ResguardoVista[];
  onCerrar: () => void;
  /** Si se pasan, aparecen los botones (solo para resguardos activos y usuarios con permiso) */
  onCambiar?: () => void;
  onLiberar?: () => void;
  /** Genera el PDF del resguardo (lo ve cualquier usuario que pueda ver el detalle) */
  onImprimir?: () => void;
  imprimiendo?: boolean;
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

export function ResguardoDetalle({
  resguardo,
  todos,
  onCerrar,
  onCambiar,
  onLiberar,
  onImprimir,
  imprimiendo = false,
}: Props) {
  // Cerrar con la tecla Escape
  useEffect(() => {
    const alPresionar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', alPresionar);
    return () => window.removeEventListener('keydown', alPresionar);
  }, [onCerrar]);

  const historialDelBien = todos.filter((r) => r.bienId === resguardo.bienId);
  const bienesDelProfesor = todos.filter(
    (r) => r.usuarioId === resguardo.usuarioId && r.estado === 'activo',
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      onClick={onCerrar}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Detalle del resguardo"
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:max-w-3xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <InsigniaEstado estado={resguardo.estado} />
              <InsigniaContexto contexto={resguardo.contexto} />
            </div>
            <h2 className="mt-2 text-lg font-semibold text-slate-900">
              {resguardo.descripcion}
            </h2>
            <p className="text-sm text-slate-500">
              Inventario {resguardo.numInventario ?? 'sin asignar'} · Interno{' '}
              {resguardo.numInventarioInterno}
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
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Dato etiqueta="Responsable" valor={resguardo.profesorNombre} />
            <Dato etiqueta="Número de resguardo" valor={resguardo.numResguardo} />
            <Dato
              etiqueta="Número de profesor"
              valor={resguardo.numProfesor?.toString() ?? null}
            />
            <Dato etiqueta="Folio SIIA" valor={resguardo.folioSiia} />
            <Dato
              etiqueta="Adscripción"
              valor={
                resguardo.adscripcionClave
                  ? `${resguardo.adscripcionClave} · ${resguardo.adscripcionNombre ?? ''}`
                  : null
              }
            />
            <Dato etiqueta="Carrera" valor={resguardo.carreraNombre} />
            <Dato etiqueta="Edificio" valor={resguardo.edificioNombre} />
            <Dato etiqueta="Espacio" valor={resguardo.espacioNombre} />
            <Dato
              etiqueta="Fecha de asignación"
              valor={formatearFecha(resguardo.fechaAsignacion)}
            />
            <Dato
              etiqueta="Fecha de liberación"
              valor={formatearFecha(resguardo.fechaLiberacion)}
            />
            <div className="sm:col-span-2 lg:col-span-3">
              <Dato etiqueta="Observaciones" valor={resguardo.observaciones} />
            </div>
          </dl>

          <section>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <History className="h-4 w-4 text-slate-500" />
              Historial de este bien ({historialDelBien.length})
            </h3>
            <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {historialDelBien.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                >
                  <span className="font-medium text-slate-900">
                    {r.profesorNombre}
                  </span>
                  <span className="flex items-center gap-3 text-slate-500">
                    {formatearFecha(r.fechaAsignacion)} →{' '}
                    {r.fechaLiberacion
                      ? formatearFecha(r.fechaLiberacion)
                      : 'vigente'}
                    <InsigniaEstado estado={r.estado} />
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Package className="h-4 w-4 text-slate-500" />
              Bienes activos de {resguardo.profesorNombre} (
              {bienesDelProfesor.length})
            </h3>
            {bienesDelProfesor.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">
                Este profesor no tiene resguardos activos.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                {bienesDelProfesor.map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                  >
                    <span className="text-slate-900">{r.descripcion}</span>
                    <span className="flex items-center gap-2 text-slate-500">
                      {r.numInventario ?? r.numInventarioInterno}
                      <InsigniaContexto contexto={r.contexto} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {(onImprimir || (resguardo.estado === 'activo' && (onCambiar || onLiberar))) && (
            <div className="flex flex-col gap-2 border-t border-slate-200 pt-4 sm:flex-row">
              {onImprimir && (
                <button
                  type="button"
                  onClick={onImprimir}
                  disabled={imprimiendo}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Printer className="h-4 w-4" />
                  {imprimiendo ? 'Generando PDF…' : 'Imprimir resguardo'}
                </button>
              )}
              {resguardo.estado === 'activo' && onCambiar && (
                <button
                  type="button"
                  onClick={onCambiar}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ArrowRightLeft className="h-4 w-4" />
                  Cambiar responsable
                </button>
              )}
              {resguardo.estado === 'activo' && onLiberar && (
                <button
                  type="button"
                  onClick={onLiberar}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" />
                  Liberar resguardo
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}