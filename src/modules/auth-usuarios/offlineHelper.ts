import { useSyncExternalStore } from 'react';
import { offlineDb, type OperacionPendiente } from '../../config/offlineDb';
import { supabase } from '../../config/supabase';

export const EVENTO_COLA_OFFLINE = 'inventario-utc:cola-offline-cambio';

export const TABLAS_OFFLINE_MODULOS_BASE = [
  'usuarios',
  'usuarios_edificios',
  'responsables_espacio',
  'adscripciones',
  'direcciones_departamentos',
  'carreras',
  'edificios',
  'espacios',
  'catalogo_series',
  'catalogo_familias',
  'catalogo_articulos',
  'marcas',
  'modelos',
] as const;

export type TablaOfflineBase = (typeof TABLAS_OFFLINE_MODULOS_BASE)[number];

function suscribirEstadoRed(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    suscribirEstadoRed,
    () => (typeof navigator !== 'undefined' ? navigator.onLine : true),
    () => true,
  );
}

export function estaSinConexion(): boolean {
  return typeof navigator !== 'undefined' && !navigator.onLine;
}

export function esErrorDeRed(err: unknown): boolean {
  if (estaSinConexion()) return true;
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('fetch') && msg.includes('error') ||
    msg.includes('err_internet_disconnected')
  );
}

export async function guardarCacheLocal(clave: string, datos: unknown): Promise<string> {
  const actualizadoEn = new Date().toISOString();
  try {
    await offlineDb.cacheInventario.put({
      clave,
      datos,
      actualizadoEn,
    });
  } catch (err) {
    console.warn(`No se pudo guardar caché local (${clave}):`, err);
  }
  return actualizadoEn;
}

export async function leerCacheLocal<T>(
  clave: string,
): Promise<{ datos: T; actualizadoEn: string } | null> {
  try {
    const entry = await offlineDb.cacheInventario.get(clave);
    if (!entry) return null;
    return {
      datos: entry.datos as T,
      actualizadoEn: entry.actualizadoEn,
    };
  } catch (err) {
    console.warn(`No se pudo leer caché local (${clave}):`, err);
    return null;
  }
}

export function emitirCambioColaOffline(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENTO_COLA_OFFLINE));
  }
}

export async function encolarOperacionOffline(params: {
  tabla: TablaOfflineBase;
  accion: 'INSERT' | 'UPDATE';
  payload: Record<string, unknown>;
  targetId?: number;
  resumen: string;
}): Promise<void> {
  await offlineDb.colaSincronizacion.add({
    tabla: params.tabla,
    accion: params.accion,
    payload: params.payload,
    targetId: params.targetId,
    resumen: params.resumen,
    creadoEn: new Date().toISOString(),
  });
  emitirCambioColaOffline();
}

export async function listarPendientesModulosBase(): Promise<OperacionPendiente[]> {
  const todas = await offlineDb.colaSincronizacion.orderBy('id').toArray();
  const setTablas = new Set<string>(TABLAS_OFFLINE_MODULOS_BASE);
  return todas.filter((op) => setTablas.has(op.tabla));
}

export async function sincronizarModulosBaseOffline(): Promise<{
  sincronizadas: number;
  fallidas: number;
  errores: string[];
}> {
  if (estaSinConexion()) {
    return { sincronizadas: 0, fallidas: 0, errores: [] };
  }

  const pendientes = await listarPendientesModulosBase();
  let sincronizadas = 0;
  let fallidas = 0;
  const errores: string[] = [];

  for (const op of pendientes) {
    if (op.id === undefined) continue;
    try {
      const tabla = op.tabla as TablaOfflineBase;
      if (op.accion === 'INSERT') {
        const { error } = await supabase
          .from(tabla)
          .insert(op.payload as never);
        if (error) throw new Error(error.message);
      } else if (op.accion === 'UPDATE' && op.targetId !== undefined) {
        const { error } = await supabase
          .from(tabla)
          .update(op.payload as never)
          .eq('id', op.targetId);
        if (error) throw new Error(error.message);
      }
      await offlineDb.colaSincronizacion.delete(op.id);
      sincronizadas += 1;
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : 'Error al sincronizar';
      fallidas += 1;
      errores.push(`${op.resumen ?? op.tabla}: ${mensaje}`);
      await offlineDb.colaSincronizacion.update(op.id, { ultimoError: mensaje });
      if (esErrorDeRed(err)) {
        break;
      }
    }
  }

  if (sincronizadas > 0 || fallidas > 0) {
    emitirCambioColaOffline();
  }

  return { sincronizadas, fallidas, errores };
}

export function formatearFechaCache(iso: string | null): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('es-MX', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
