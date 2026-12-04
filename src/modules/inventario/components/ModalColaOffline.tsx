import { useState } from 'react';
import {
  AlertCircle,
  CloudOff,
  Loader2,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type { OperacionPendiente } from '../../../config/offlineDb';
import { descartarOperacionPendiente } from '../services/inventarioOfflineService';
import { formatearFechaHora } from '../utils';

interface Props {
  pendientes: OperacionPendiente[];
  enLinea: boolean;
  sincronizando: boolean;
  onSincronizar: () => Promise<void>;
  onRecargar: () => Promise<void>;
  onCerrar: () => void;
}

export function ModalColaOffline({
  pendientes,
  enLinea,
  sincronizando,
  onSincronizar,
  onRecargar,
  onCerrar,
}: Props) {
  const [descartandoId, setDescartandoId] = useState<number | null>(null);

  const handleDescartar = async (opId: number) => {
    setDescartandoId(opId);
    try {
      await descartarOperacionPendiente(opId);
      await onRecargar();
    } finally {
      setDescartandoId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-cola-titulo"
    >
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <CloudOff className="h-5 w-5" />
            </div>
            <div>
              <h2 id="modal-cola-titulo" className="text-base font-bold text-slate-900">
                Cola de sincronización offline ({pendientes.length})
              </h2>
              <p className="text-xs text-slate-500">
                Cambios guardados en IndexedDB pendientes de subir a Supabase.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-4">
          {pendientes.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No hay operaciones pendientes en este dispositivo.
            </p>
          ) : (
            pendientes.map((op) => (
              <div
                key={op.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                          op.accion === 'INSERT'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {op.accion === 'INSERT' ? 'ALTA' : 'EDICIÓN'}
                      </span>
                      <span className="text-xs text-slate-500">
                        {formatearFechaHora(op.creadoEn)}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                      {op.resumen || `Bien #${op.targetId ?? 'nuevo'}`}
                    </p>
                  </div>
                  {op.id !== undefined && (
                    <button
                      type="button"
                      onClick={() => handleDescartar(op.id!)}
                      disabled={descartandoId === op.id || sincronizando}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      title="Descartar de la cola local"
                    >
                      {descartandoId === op.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  )}
                </div>

                {op.ultimoError && (
                  <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{op.ultimoError}</span>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <span className="text-xs text-slate-500">
            {enLinea ? 'Conexión disponible' : 'Sin conexión a internet'}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onCerrar}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Cerrar
            </button>
            {pendientes.length > 0 && (
              <button
                type="button"
                onClick={onSincronizar}
                disabled={!enLinea || sincronizando}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {sincronizando ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                <span>Sincronizar ahora</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

