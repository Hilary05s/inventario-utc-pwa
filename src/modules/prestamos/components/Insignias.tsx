import type { EstadoPrestamo, TipoPrestamo } from '../types';
import { ETIQUETA_ESTADO, ETIQUETA_TIPO } from '../utils';

const ESTILO_ESTADO: Record<EstadoPrestamo, string> = {
  pendiente: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  activo: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  devuelto: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  vencido: 'bg-red-50 text-red-700 ring-red-600/20',
  cancelado: 'bg-zinc-100 text-zinc-500 ring-zinc-500/20',
};

const ESTILO_TIPO: Record<TipoPrestamo, string> = {
  administrativo: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  entre_profesores: 'bg-sky-50 text-sky-700 ring-sky-600/20',
};

const BASE =
  'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset';

export function InsigniaEstado({ estado }: { estado: EstadoPrestamo }) {
  return <span className={`${BASE} ${ESTILO_ESTADO[estado]}`}>{ETIQUETA_ESTADO[estado]}</span>;
}

export function InsigniaTipo({ tipo }: { tipo: TipoPrestamo }) {
  return <span className={`${BASE} ${ESTILO_TIPO[tipo]}`}>{ETIQUETA_TIPO[tipo]}</span>;
}
