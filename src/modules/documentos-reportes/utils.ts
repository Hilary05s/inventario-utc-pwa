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
