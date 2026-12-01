import type { Contexto, EstadoResguardo } from '../types';
import { ETIQUETA_CONTEXTO } from '../utils';

const ESTILO_ESTADO: Record<EstadoResguardo, string> = {
  activo: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  liberado: 'bg-slate-100 text-slate-600 ring-slate-500/20',
};

const ETIQUETA_ESTADO: Record<EstadoResguardo, string> = {
  activo: 'Activo',
  liberado: 'Liberado',
};

const ESTILO_CONTEXTO: Record<Contexto, string> = {
  edificio: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  carrera: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
};

const BASE =
  'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset';

export function InsigniaEstado({ estado }: { estado: EstadoResguardo }) {
  return (
    <span className={`${BASE} ${ESTILO_ESTADO[estado]}`}>
      {ETIQUETA_ESTADO[estado]}
    </span>
  );
}

export function InsigniaContexto({ contexto }: { contexto: Contexto }) {
  return (
    <span className={`${BASE} ${ESTILO_CONTEXTO[contexto]}`}>
      {ETIQUETA_CONTEXTO[contexto]}
    </span>
  );
}