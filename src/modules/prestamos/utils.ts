import type { CondicionBien, EstadoPrestamo, MotivoMovimiento, TipoPrestamo } from './types';

export const ETIQUETA_ESTADO: Record<EstadoPrestamo, string> = {
  pendiente: 'Pendiente',
  activo: 'Activo',
  devuelto: 'Devuelto',
  vencido: 'Vencido',
  cancelado: 'Cancelado',
};

export const ETIQUETA_TIPO: Record<TipoPrestamo, string> = {
  administrativo: 'Administrativo',
  entre_profesores: 'Entre profesores',
};

export const ETIQUETA_MOTIVO: Record<string, string> = {
  prestamo: 'Préstamo',
  cambio_usuario: 'Cambio de usuario',
  revision: 'Revisión',
  reparacion: 'Reparación',
  otro: 'Otro',
};

export const MOTIVOS: MotivoMovimiento[] = [
  'prestamo',
  'cambio_usuario',
  'revision',
  'reparacion',
  'otro',
];

export const CONDICIONES: CondicionBien[] = ['usable', 'sin_usar', 'obsoleto', 'necesita_cambio'];

export const ETIQUETA_CONDICION: Record<CondicionBien, string> = {
  usable: 'Usable',
  sin_usar: 'Sin usar',
  obsoleto: 'Obsoleto',
  necesita_cambio: 'Necesita cambio',
};

/** Quita acentos y mayúsculas para que "Mendoza" coincida con "mendóza" al buscar */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Fecha con hora (timestamptz) en formato legible */
export function formatearFecha(iso: string | null): string {
  if (!iso) return '—';
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '—';
  return fecha.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Fecha SIN hora (AAAA-MM-DD). No se usa new Date("2026-12-15") directamente porque
 * se interpreta como UTC y en México podría mostrarse un día antes.
 */
export function formatearFechaSola(texto: string | null): string {
  if (!texto) return '—';
  const [anio, mes, dia] = texto.slice(0, 10).split('-').map(Number);
  if (!anio || !mes || !dia) return '—';
  return new Date(anio, mes - 1, dia).toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function etiquetaCondicion(valor: string | null): string {
  if (!valor) return '—';
  return ETIQUETA_CONDICION[valor as CondicionBien] ?? valor;
}

/** Convierte el texto de la base a una condición válida (si no es válida, "usable"). */
export function condicionValida(valor: string | null): CondicionBien {
  return CONDICIONES.includes(valor as CondicionBien) ? (valor as CondicionBien) : 'usable';
}
