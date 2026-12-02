import { useState } from 'react';
import type { ReactNode } from 'react';
import { ModalBase } from './ModalBase';
import { PieModal } from './PieModal';

const CAMPO =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-slate-900 disabled:bg-slate-100';

interface Props {
  titulo: string;
  subtitulo?: string;
  /** Texto que explica qué va a pasar */
  mensaje: ReactNode;
  textoConfirmar: string;
  peligro?: boolean;
  /** Etiqueta del campo de texto opcional (si no se pasa, no se muestra) */
  etiquetaNotas?: string;
  enLinea: boolean;
  onCerrar: () => void;
  onConfirmar: (notas: string) => Promise<void>;
}

/** Ventana de confirmación con un campo de notas opcional (para activar y cancelar). */
export function ModalConfirmar({
  titulo,
  subtitulo,
  mensaje,
  textoConfirmar,
  peligro = false,
  etiquetaNotas,
  enLinea,
  onCerrar,
  onConfirmar,
}: Props) {
  const [notas, setNotas] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirmar = async () => {
    setGuardando(true);
    setError(null);
    try {
      await onConfirmar(notas);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error desconocido');
      setGuardando(false);
    }
  };

  return (
    <ModalBase titulo={titulo} subtitulo={subtitulo} onCerrar={onCerrar} bloqueado={guardando}>
      <div className="space-y-4">
        <div className="text-sm text-slate-700">{mensaje}</div>
        {etiquetaNotas && (
          <div>
            <label htmlFor="notas-confirmar" className="block text-sm font-medium text-slate-900">
              {etiquetaNotas} <span className="font-normal text-slate-500">(opcional)</span>
            </label>
            <textarea
              id="notas-confirmar"
              rows={3}
              value={notas}
              disabled={guardando}
              onChange={(e) => setNotas(e.target.value)}
              className={`${CAMPO} mt-1`}
            />
          </div>
        )}
        <PieModal
          error={error}
          enLinea={enLinea}
          guardando={guardando}
          puedeConfirmar
          textoConfirmar={textoConfirmar}
          peligro={peligro}
          onCerrar={onCerrar}
          onConfirmar={() => void confirmar()}
        />
      </div>
    </ModalBase>
  );
}
