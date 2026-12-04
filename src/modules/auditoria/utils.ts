import type { Json } from '../../types/database.types';
import type { AccionAuditoria, CambioCampo, RegistroAuditoria, TablaAuditada } from './types';

export const ETIQUETA_TABLA: Record<TablaAuditada, string> = {
  bienes: 'Bienes',
  prestamos: 'Préstamos',
  resguardos: 'Resguardos',
  usuarios: 'Usuarios',
};

export const ETIQUETA_ACCION: Record<AccionAuditoria, string> = {
  INSERT: 'Alta',
  UPDATE: 'Modificación',
  DELETE: 'Eliminación',
};

export const COLOR_ACCION: Record<AccionAuditoria, string> = {
  INSERT: 'bg-emerald-100 text-emerald-800',
  UPDATE: 'bg-blue-100 text-blue-800',
  DELETE: 'bg-red-100 text-red-800',
};

export function etiquetaTabla(tabla: string): string {
  return ETIQUETA_TABLA[tabla as TablaAuditada] ?? tabla;
}

export function etiquetaAccion(accion: string | null): string {
  if (!accion) return '—';
  return ETIQUETA_ACCION[accion as AccionAuditoria] ?? accion;
}

/** Objeto JSON o null (los datos de una fila siempre son objeto). */
function comoObjeto(valor: Json | null): Record<string, Json | undefined> | null {
  return valor && typeof valor === 'object' && !Array.isArray(valor) ? valor : null;
}

/** Texto legible de un valor JSON para la tabla de comparación. */
export function textoValor(valor: Json | undefined): string {
  if (valor === undefined) return '';
  if (valor === null) return '—';
  if (typeof valor === 'string') return valor === '' ? '(vacío)' : valor;
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
  if (typeof valor === 'number') return String(valor);
  return JSON.stringify(valor);
}

/** Igualdad de dos valores JSON (los objetos se comparan por contenido). */
function iguales(a: Json | undefined, b: Json | undefined): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined || a === null || b === null) return false;
  if (typeof a !== 'object' || typeof b !== 'object') return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Compara datos_anteriores con datos_nuevos campo por campo.
 * Orden: primero los campos que cambiaron (en orden alfabético), luego los iguales.
 */
export function compararDatos(antes: Json | null, despues: Json | null): CambioCampo[] {
  const a = comoObjeto(antes) ?? {};
  const d = comoObjeto(despues) ?? {};
  const hayAntes = comoObjeto(antes) !== null;
  const hayDespues = comoObjeto(despues) !== null;
  const campos = [...new Set([...Object.keys(a), ...Object.keys(d)])];

  const lista = campos.map((campo): CambioCampo => {
    const va = a[campo];
    const vd = d[campo];
    let tipo: CambioCampo['tipo'];
    if (!hayAntes || (va === undefined && vd !== undefined)) tipo = 'agregado';
    else if (!hayDespues || (vd === undefined && va !== undefined)) tipo = 'eliminado';
    else tipo = iguales(va, vd) ? 'igual' : 'modificado';
    return { campo, antes: textoValor(va), despues: textoValor(vd), tipo };
  });

  const peso = (t: CambioCampo['tipo']) => (t === 'igual' ? 1 : 0);
  return lista.sort((x, y) => peso(x.tipo) - peso(y.tipo) || x.campo.localeCompare(y.campo, 'es'));
}

/** Nombres de los campos que cambiaron en un UPDATE (para el resumen de la lista). */
export function camposModificados(r: RegistroAuditoria): string[] {
  if (r.accion !== 'UPDATE') return [];
  return compararDatos(r.datosAnteriores, r.datosNuevos)
    .filter((c) => c.tipo !== 'igual')
    .map((c) => c.campo);
}

/** Descripción corta del registro afectado: "UTC-0012 · Proyector", "PRE-000003", "Ana López"… */
export function describirRegistro(r: RegistroAuditoria): string {
  const fila = comoObjeto(r.datosNuevos) ?? comoObjeto(r.datosAnteriores) ?? {};
  const texto = (k: string) => (typeof fila[k] === 'string' || typeof fila[k] === 'number' ? String(fila[k]) : '');
  switch (r.tabla) {
    case 'bienes':
      return [texto('num_inventario') || texto('num_inventario_interno'), texto('descripcion')].filter(Boolean).join(' · ');
    case 'prestamos':
      return texto('folio');
    case 'usuarios':
      return [`${texto('nombre')} ${texto('apellidos')}`.trim(), texto('email')].filter(Boolean).join(' · ');
    case 'resguardos':
      return [texto('bien_id') && `Bien #${texto('bien_id')}`, texto('usuario_id') && `Usuario #${texto('usuario_id')}`]
        .filter(Boolean).join(' · ');
    default:
      return '';
  }
}

export function formatearFechaHora(iso: string | null): string {
  if (!iso) return '—';
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '—';
  return fecha.toLocaleString('es-MX', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

/**
 * Inicio (incluido) y fin (excluido) en ISO de un rango de fechas LOCALES AAAA-MM-DD.
 * "hasta" incluye el día completo: el límite es el inicio del día siguiente.
 */
export function rangoFechas(desde: string, hasta: string): { desdeIso: string | null; hastaIso: string | null } {
  const inicioDia = (texto: string, sumarDias = 0) => {
    const [a, m, d] = texto.split('-').map(Number);
    if (!a || !m || !d) return null;
    return new Date(a, m - 1, d + sumarDias).toISOString();
  };
  return {
    desdeIso: desde ? inicioDia(desde) : null,
    hastaIso: hasta ? inicioDia(hasta, 1) : null,
  };
}
