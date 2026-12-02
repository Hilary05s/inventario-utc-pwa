import type { Contexto } from './types';

export const ETIQUETA_CONTEXTO: Record<Contexto, string> = {
  edificio: 'Edificio',
  carrera: 'Carrera',
};

/** Quita acentos y mayúsculas para que "Mendoza" coincida con "mendóza" al buscar */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function formatearFecha(iso: string | null): string {
  if (!iso) return '—';
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '—';
  return fecha.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function nombreCompleto(
  usuario: { nombre: string; apellidos: string } | null,
): string {
  return usuario ? `${usuario.nombre} ${usuario.apellidos}` : 'Sin responsable';
}