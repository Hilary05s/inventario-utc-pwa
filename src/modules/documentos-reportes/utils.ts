// Utilidades del módulo Documentos y Reportes (copiadas de préstamos para no depender de él).

/** Quita acentos y mayúsculas para comparar textos al buscar. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** Fecha con hora (timestamptz) en formato legible. */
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

/** Fecha que puede venir solo como día (AAAA-MM-DD) o con hora: se formatea sin correr el día. */
export function formatearFechaFlexible(texto: string | null): string {
  if (!texto) return '—';
  return /^\d{4}-\d{2}-\d{2}$/.test(texto) ? formatearFechaSola(texto) : formatearFecha(texto);
}

/** Fecha local de hoy como AAAA-MM-DD (igual que la usa préstamos para saber si algo venció). */
export function hoyLocal(fecha = new Date()): string {
  const dd = (n: number) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${dd(fecha.getMonth() + 1)}-${dd(fecha.getDate())}`;
}

/** Días completos de `desde` a `hasta` (ambos AAAA-MM-DD). Negativo si `hasta` es anterior. */
export function diasEntre(desde: string, hasta: string): number {
  const aFecha = (t: string) => {
    const [a, m, d] = t.slice(0, 10).split('-').map(Number);
    return Date.UTC(a, m - 1, d);
  };
  return Math.round((aFecha(hasta) - aFecha(desde)) / 86_400_000);
}

export function nombreCompleto(u: { nombre: string; apellidos: string } | null | undefined): string {
  return u ? `${u.nombre} ${u.apellidos}`.trim() : '';
}

const ETIQUETA_ESTADO_BIEN: Record<string, string> = {
  usable: 'Usable',
  sin_usar: 'Sin usar',
  necesita_cambio: 'Necesita cambio',
  obsoleto: 'Obsoleto',
};

export function etiquetaEstadoBien(estado: string | null | undefined): string {
  if (!estado) return '—';
  return ETIQUETA_ESTADO_BIEN[estado] ?? estado;
}

const ETIQUETA_ESTADO_FISICO: Record<string, string> = { B: 'Bueno', R: 'Regular', M: 'Malo' };

export function etiquetaEstadoFisico(codigo: string | null | undefined): string {
  if (!codigo) return '—';
  return ETIQUETA_ESTADO_FISICO[codigo] ? `${codigo} · ${ETIQUETA_ESTADO_FISICO[codigo]}` : codigo;
}

export const ETIQUETA_TIPO_PRESTAMO: Record<string, string> = {
  administrativo: 'Administrativo',
  entre_profesores: 'Entre profesores',
};

export const ETIQUETA_CONTEXTO_RESGUARDO: Record<string, string> = {
  edificio: 'Edificio',
  carrera: 'Carrera',
};
