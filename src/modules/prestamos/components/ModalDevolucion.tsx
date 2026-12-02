import { useState } from 'react';
import type { CondicionBien, PrestamoVista } from '../types';
import { CONDICIONES, ETIQUETA_CONDICION, condicionValida } from '../utils';
import { ModalBase } from './ModalBase';
import { PieModal } from './PieModal';

const CAMPO =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-slate-900 disabled:bg-slate-100';

interface Props {
  prestamo: PrestamoVista;
  enLinea: boolean;
  onCerrar: () => void;
  onConfirmar: (condiciones: Record<number, CondicionBien>, observaciones: string) => Promise<void>;
}

/** Registro de la devolución: condición de retorno de cada bien. */
export function ModalDevolucion({ prestamo, enLinea, onCerrar, onConfirmar }: Props) {
  // Por defecto, la condición de retorno es la misma con la que salió el bien
  const [condiciones, setCondiciones] = useState<Record<number, CondicionBien>>(() =>
    Object.fromEntries(prestamo.bienes.map((b) => [b.id, condicionValida(b.condicionSalida)])),
  );
  const [observaciones, setObservaciones] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirmar = async () => {
    setGuardando(true);
    setError(null);
    try {
      await onConfirmar(condiciones, observaciones);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error desconocido');
      setGuardando(false);
    }
  };

  return (
    <ModalBase
      titulo="Registrar devolución"
      subtitulo={`Préstamo ${prestamo.folio}`}
      onCerrar={onCerrar}
      bloqueado={guardando}
      ancho="amplio"
    >
      <div className="space-y-4">
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
          Los bienes regresarán a <strong>{prestamo.origenTexto}</strong> y a su responsable según el
          resguardo vigente (si no tienen resguardo, quedarán sin responsable).
        </p>

        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {prestamo.bienes.map((b) => (
            <li key={b.id} className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900">{b.descripcion}</p>
                <p className="text-xs text-slate-500">
                  {b.numInventario ?? b.numInventarioInterno} · salió{' '}
                  {ETIQUETA_CONDICION[condicionValida(b.condicionSalida)].toLowerCase()}
                </p>
              </div>
              <div className="sm:w-48">
                <label htmlFor={`cond-${b.id}`} className="sr-only">
                  Condición de retorno de {b.descripcion}
                </label>
                <select
                  id={`cond-${b.id}`}
                  value={condiciones[b.id]}
                  disabled={guardando}
                  onChange={(e) =>
                    setCondiciones((c) => ({ ...c, [b.id]: e.target.value as CondicionBien }))
                  }
                  className={CAMPO}
                >
                  {CONDICIONES.map((c) => (
                    <option key={c} value={c}>
                      {ETIQUETA_CONDICION[c]}
                    </option>
                  ))}
                </select>
              </div>
            </li>
          ))}
        </ul>

        <div>
          <label htmlFor="obs-devolucion" className="block text-sm font-medium text-slate-900">
            Observaciones <span className="font-normal text-slate-500">(opcional)</span>
          </label>
          <textarea
            id="obs-devolucion"
            rows={3}
            value={observaciones}
            disabled={guardando}
            onChange={(e) => setObservaciones(e.target.value)}
            className={`${CAMPO} mt-1`}
          />
        </div>

        <PieModal
          error={error}
          enLinea={enLinea}
          guardando={guardando}
          puedeConfirmar
          textoConfirmar="Registrar devolución"
          onCerrar={onCerrar}
          onConfirmar={() => void confirmar()}
        />
      </div>
    </ModalBase>
  );
}
