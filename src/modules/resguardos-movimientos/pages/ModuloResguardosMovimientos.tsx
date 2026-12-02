import { useState } from 'react';
import { MovimientosPage } from './MovimientosPage';
import { ResguardosPage } from './ResguardosPage';

type Pestana = 'resguardos' | 'movimientos';

const PESTANAS: { valor: Pestana; etiqueta: string }[] = [
  { valor: 'resguardos', etiqueta: 'Resguardos' },
  { valor: 'movimientos', etiqueta: 'Movimientos internos' },
];

/**
 * Pantalla del módulo: pestañas Resguardos / Movimientos internos.
 * Aquí vive también el usuario de prueba (temporal) para que las dos pestañas
 * usen el mismo hasta que exista el login real.
 */
interface Props {
  /** Usuario del login real. Si no se pasa, se usa el selector de prueba (solo en desarrollo). */
  usuarioRealId?: number | null;
}

export function ModuloResguardosMovimientos({ usuarioRealId }: Props = {}) {
  const [pestana, setPestana] = useState<Pestana>('resguardos');
  const [usuarioSimuladoId, setUsuarioSimuladoId] = useState<number | null>(null);

  return (
    <div>
      <nav
        aria-label="Secciones del módulo"
        className="mx-auto flex max-w-7xl gap-1 border-b border-slate-200 px-4 pt-4 sm:px-6 sm:pt-6"
      >
        {PESTANAS.map((p) => (
          <button
            key={p.valor}
            type="button"
            aria-current={pestana === p.valor ? 'page' : undefined}
            onClick={() => setPestana(p.valor)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
              pestana === p.valor
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            {p.etiqueta}
          </button>
        ))}
      </nav>

      {pestana === 'resguardos' ? (
        <ResguardosPage
          usuarioSimuladoId={usuarioSimuladoId}
          onUsuarioSimuladoChange={setUsuarioSimuladoId}
          usuarioRealId={usuarioRealId}
        />
      ) : (
        <MovimientosPage
          usuarioSimuladoId={usuarioSimuladoId}
          onUsuarioSimuladoChange={setUsuarioSimuladoId}
          usuarioRealId={usuarioRealId}
        />
      )}
    </div>
  );
}