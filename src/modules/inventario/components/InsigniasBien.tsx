import type { ContextoResguardo, EstadoBien, EstadoFisicoOficial } from '../types';
import { etiquetaEstadoBien } from '../utils';

const ESTILOS_ESTADO: Record<EstadoBien, string> = {
  usable: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  sin_usar: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  necesita_cambio: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  obsoleto: 'bg-slate-100 text-slate-700 ring-slate-500/20',
};

export function InsigniaEstadoBien({ estado }: { estado: EstadoBien }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${ESTILOS_ESTADO[estado]}`}
    >
      {etiquetaEstadoBien(estado)}
    </span>
  );
}

const ESTILOS_FISICO: Record<EstadoFisicoOficial, string> = {
  B: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  R: 'bg-amber-50 text-amber-800 border-amber-200',
  M: 'bg-red-50 text-red-700 border-red-200',
};

export function InsigniaEstadoFisico({ codigo }: { codigo: EstadoFisicoOficial }) {
  return (
    <span
      title={`Estado físico oficial: ${codigo}`}
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${ESTILOS_FISICO[codigo]}`}
    >
      {codigo}
    </span>
  );
}

export function InsigniaContexto({ contexto }: { contexto: ContextoResguardo }) {
  const esEdificio = contexto === 'edificio';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
        esEdificio ? 'bg-indigo-50 text-indigo-700' : 'bg-violet-50 text-violet-700'
      }`}
    >
      {esEdificio ? 'Edificio' : 'Carrera'}
    </span>
  );
}

