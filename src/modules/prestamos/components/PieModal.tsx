import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react';

interface Props {
  error: string | null;
  enLinea: boolean;
  guardando: boolean;
  puedeConfirmar: boolean;
  textoConfirmar: string;
  /** Botón rojo, para acciones que no se pueden deshacer (cancelar) */
  peligro?: boolean;
  onCerrar: () => void;
  onConfirmar: () => void;
}

/** Avisos de conexión y de error, y los botones Cancelar / Confirmar de las ventanas. */
export function PieModal({
  error,
  enLinea,
  guardando,
  puedeConfirmar,
  textoConfirmar,
  peligro = false,
  onCerrar,
  onConfirmar,
}: Props) {
  return (
    <div className="space-y-3">
      {!enLinea && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
          <p>Sin conexión: esta operación necesita internet y no se puede guardar ahora.</p>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCerrar}
          disabled={guardando}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onConfirmar}
          disabled={!puedeConfirmar || guardando || !enLinea}
          className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50 ${
            peligro ? 'bg-red-700 hover:bg-red-800' : 'bg-slate-900 hover:bg-slate-800'
          }`}
        >
          {guardando && <RefreshCw className="h-4 w-4 animate-spin" />}
          {guardando ? 'Guardando…' : textoConfirmar}
        </button>
      </div>
    </div>
  );
}
