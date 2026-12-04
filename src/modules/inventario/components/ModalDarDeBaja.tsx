import { useState } from 'react';
import { AlertCircle, ArchiveX, Loader2, ShieldAlert, X } from 'lucide-react';
import { darDeBajaBien } from '../services/inventarioService';
import type { BienVista } from '../types';

interface Props {
  bien: BienVista;
  onCerrar: () => void;
  onConfirmado: () => Promise<void>;
}

export function ModalDarDeBaja({ bien, onCerrar, onConfirmado }: Props) {
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bloqueadoPorPrestamo = Boolean(bien.prestamoActivo);

  const handleConfirmar = async () => {
    setError(null);
    setGuardando(true);
    try {
      await darDeBajaBien({ bien });
      await onConfirmado();
      onCerrar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo dar de baja el bien.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-baja-titulo"
    >
      <div className="w-full max-w-md rounded-2xl bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-100 text-red-700">
              <ArchiveX className="h-5 w-5" />
            </div>
            <div>
              <h2 id="modal-baja-titulo" className="text-base font-bold text-slate-900">
                Dar de baja bien
              </h2>
              <p className="text-xs text-slate-500">
                {bien.numInventario || bien.numInventarioInterno} · {bien.descripcion}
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

        <div className="space-y-4 px-5 py-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {bloqueadoPorPrestamo && bien.prestamoActivo ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="font-semibold">No se puede dar de baja este bien</p>
                <p className="mt-1 text-xs text-amber-800">
                  Actualmente se encuentra en el préstamo{' '}
                  <strong>{bien.prestamoActivo.folio}</strong> (estado:{' '}
                  <strong>{bien.prestamoActivo.estado}</strong>). Debe devolverse y regresar a
                  posesión del encargado antes de darle baja.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2 text-sm text-slate-600">
              <p>
                Al confirmar, el bien se marcará como <strong>dado de baja</strong> (
                <code>dado_de_baja = true</code>, <code>activo = false</code>) y dejará de estar
                disponible para préstamos y operación diaria.
              </p>
              {bien.resguardoActivo && (
                <p className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700">
                  Nota: Este bien tiene un resguardo vigente (#{bien.resguardoActivo.id}). Si la
                  base de datos exige liberar el resguardo primero, realiza la liberación desde el
                  módulo de Resguardos.
                </p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={onCerrar}
              disabled={guardando}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            {!bloqueadoPorPrestamo && (
              <button
                type="button"
                onClick={handleConfirmar}
                disabled={guardando}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
              >
                {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Confirmar baja</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

