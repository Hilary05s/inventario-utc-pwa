import type { ContextoResguardo, EstadoBien, EstadoFisicoOficial } from './types';

export const ESTADOS_BIEN: { valor: EstadoBien; etiqueta: string }[] = [
  { valor: 'usable', etiqueta: 'Usable' },
  { valor: 'sin_usar', etiqueta: 'Sin usar' },
  { valor: 'necesita_cambio', etiqueta: 'Necesita cambio' },
  { valor: 'obsoleto', etiqueta: 'Obsoleto' },
];

export const ESTADOS_FISICOS_OFICIALES: { valor: EstadoFisicoOficial; etiqueta: string }[] = [
  { valor: 'B', etiqueta: 'B · Bueno' },
  { valor: 'R', etiqueta: 'R · Regular' },
  { valor: 'M', etiqueta: 'M · Malo' },
];

export const CONTEXTOS_RESGUARDO: { valor: ContextoResguardo; etiqueta: string }[] = [
  { valor: 'edificio', etiqueta: 'Edificio' },
  { valor: 'carrera', etiqueta: 'Carrera' },
];

export function etiquetaEstadoBien(estado: string | null | undefined): string {
  switch (estado) {
    case 'usable':
      return 'Usable';
    case 'sin_usar':
      return 'Sin usar';
    case 'necesita_cambio':
      return 'Necesita cambio';
    case 'obsoleto':
      return 'Obsoleto';
    default:
      return estado || 'Sin definir';
  }
}

export function etiquetaEstadoFisico(codigo: string | null | undefined): string {
  switch (codigo) {
    case 'B':
      return 'B (Bueno)';
    case 'R':
      return 'R (Regular)';
    case 'M':
      return 'M (Malo)';
    default:
      return codigo || '—';
  }
}

export function normalizarEstadoBien(valor: string | null | undefined): EstadoBien {
  if (
    valor === 'usable' ||
    valor === 'sin_usar' ||
    valor === 'obsoleto' ||
    valor === 'necesita_cambio'
  ) {
    return valor;
  }
  return 'usable';
}

export function normalizarEstadoFisico(valor: string | null | undefined): EstadoFisicoOficial {
  if (valor === 'B' || valor === 'R' || valor === 'M') {
    return valor;
  }
  return 'B';
}

export function normalizarContexto(valor: string | null | undefined): ContextoResguardo {
  return valor === 'carrera' ? 'carrera' : 'edificio';
}

export function validarNumInventarioInterno(valor: string): boolean {
  return /^09\d{5}$/.test(valor.trim());
}

export function normalizarTexto(texto: string | null | undefined): string {
  if (!texto) return '';
  return texto
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function formatearMoneda(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return '—';
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
  }).format(valor);
}

export function formatearFechaHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return iso;
  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(fecha);
}

export function nombreCompletoUsuario(
  u: { nombre: string; apellidos: string } | null | undefined,
): string {
  if (!u) return 'Sin asignar';
  return `${u.nombre} ${u.apellidos}`.trim();
}

export function textoONull(valor: string | null | undefined): string | null {
  const limpio = valor?.trim() ?? '';
  return limpio === '' ? null : limpio;
}

export function traducirErrorSupabase(err: { message: string; code?: string; details?: string }): string {
  const msg = err.message ?? '';
  const details = err.details ?? '';
  if (err.code === '42501' || /permission denied|row-level security/i.test(msg)) {
    return 'La base de datos no permite esta operación para tu rol o sesión actual (RLS).';
  }
  if (err.code === '23505') {
    const combinado = `${msg} ${details}`.toLowerCase();
    if (combinado.includes('num_inventario_interno')) {
      return 'Ya existe un bien con ese número de inventario interno.';
    }
    if (combinado.includes('num_inventario')) {
      return 'Ya existe un bien con ese número de inventario.';
    }
    if (combinado.includes('qr_codigo')) {
      return 'Ese código QR ya está vinculado a otro bien.';
    }
    if (combinado.includes('codigo_barras')) {
      return 'Ese código de barras ya está vinculado a otro bien.';
    }
    if (combinado.includes('nfc_uid')) {
      return 'Esa etiqueta NFC ya está vinculada a otro bien.';
    }
    if (combinado.includes('num_resguardo')) {
      return 'El número de resguardo generado ya existe. Intenta nuevamente.';
    }
    return 'Ya existe un registro con alguno de los códigos únicos capturados.';
  }
  if (err.code === '23514') {
    if (/num_inventario_interno/i.test(`${msg} ${details}`)) {
      return 'El número de inventario interno debe tener formato 09XXXXX (7 dígitos iniciando en 09).';
    }
    return 'Uno de los valores no cumple con las restricciones de la base de datos.';
  }
  return msg || 'Ocurrió un error al comunicarse con Supabase.';
}

