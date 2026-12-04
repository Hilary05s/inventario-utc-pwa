import {
  offlineDb,
  type FotoPendiente,
  type OperacionPendiente,
} from '../../../config/offlineDb';
import { supabase } from '../../../config/supabase';
import type { BienInsert, BienUpdate, CatalogosInventario } from '../types';
import { traducirErrorSupabase } from '../utils';
import {
  eliminarFotoPendiente,
  obtenerFotoPendiente,
  subirFotoADrive,
} from './driveFotoService';

export const CLAVE_CACHE_BIENES = 'bienes_snapshot';
export const CLAVE_CACHE_CATALOGOS = 'catalogos_snapshot';

export interface SnapshotBienesCache {
  bienesRaw: Record<string, unknown>[];
  prestamosActivosPorBien: Record<
    number,
    { prestamoId: number; folio: string; estado: 'pendiente' | 'activo' | 'vencido'; fechaDevolucionEst: string }
  >;
  resguardosActivosPorBien: Record<
    number,
    { id: number; usuarioId: number; fechaAsignacion: string | null }
  >;
  espaciosResponsableIds: number[];
}

export async function guardarCacheInventario(
  clave: string,
  datos: unknown,
): Promise<string> {
  const actualizadoEn = new Date().toISOString();
  await offlineDb.cacheInventario.put({
    clave,
    datos,
    actualizadoEn,
  });
  return actualizadoEn;
}

export async function leerCacheInventario<T>(
  clave: string,
): Promise<{ datos: T; actualizadoEn: string } | null> {
  const entry = await offlineDb.cacheInventario.get(clave);
  if (!entry) return null;
  return {
    datos: entry.datos as T,
    actualizadoEn: entry.actualizadoEn,
  };
}

export async function guardarCatalogosCache(catalogos: CatalogosInventario): Promise<void> {
  await guardarCacheInventario(CLAVE_CACHE_CATALOGOS, catalogos);
}

export async function leerCatalogosCache(): Promise<CatalogosInventario | null> {
  const entry = await leerCacheInventario<CatalogosInventario>(CLAVE_CACHE_CATALOGOS);
  return entry?.datos ?? null;
}

export async function listarOperacionesPendientesBienes(): Promise<OperacionPendiente[]> {
  const todas = await offlineDb.colaSincronizacion
    .where('tabla')
    .equals('bienes')
    .sortBy('id');
  return todas;
}

export async function obtenerMapaFotosPendientes(
  ids: number[],
): Promise<Map<number, FotoPendiente>> {
  const mapa = new Map<number, FotoPendiente>();
  if (ids.length === 0) return mapa;
  const unicos = [...new Set(ids)];
  const fotos = await offlineDb.fotosPendientes.bulkGet(unicos);
  for (const foto of fotos) {
    if (foto?.id !== undefined) {
      mapa.set(foto.id, foto);
    }
  }
  return mapa;
}

export async function encolarAltaBienOffline(p: {
  payload: BienInsert;
  resumen: string;
  fotoPendienteId?: number;
}): Promise<string> {
  const localTempId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  await offlineDb.colaSincronizacion.add({
    tabla: 'bienes',
    accion: 'INSERT',
    payload: p.payload as unknown as Record<string, unknown>,
    creadoEn: new Date().toISOString(),
    localTempId,
    fotoPendienteId: p.fotoPendienteId,
    resumen: p.resumen,
  });
  return localTempId;
}

export async function actualizarAltaPendienteOffline(p: {
  localTempId: string;
  payload: BienInsert;
  resumen: string;
  fotoPendienteId?: number;
}): Promise<boolean> {
  const existente = await offlineDb.colaSincronizacion
    .where('localTempId')
    .equals(p.localTempId)
    .first();
  if (!existente?.id) return false;
  await offlineDb.colaSincronizacion.update(existente.id, {
    payload: p.payload as unknown as Record<string, unknown>,
    resumen: p.resumen,
    fotoPendienteId: p.fotoPendienteId ?? existente.fotoPendienteId,
    ultimoError: undefined,
  });
  return true;
}

export async function encolarEdicionBienOffline(p: {
  bienId: number;
  payload: BienUpdate;
  resumen: string;
  fotoPendienteId?: number;
  notificacionesPendientes?: NonNullable<OperacionPendiente['notificacionesPendientes']>;
  soloNotificaciones?: boolean;
}): Promise<void> {
  // Si ya había un UPDATE pendiente para este mismo bien, lo fusionamos para mantener el orden lógico.
  const pendientes = await listarOperacionesPendientesBienes();
  const updatePrevio = pendientes.find(
    (op) => op.accion === 'UPDATE' && op.targetId === p.bienId,
  );
  if (updatePrevio?.id) {
    await offlineDb.colaSincronizacion.update(updatePrevio.id, {
      payload: {
        ...updatePrevio.payload,
        ...(p.payload as unknown as Record<string, unknown>),
      },
      notificacionesPendientes: [
        ...(updatePrevio.notificacionesPendientes ?? []),
        ...(p.notificacionesPendientes ?? []),
      ],
      soloNotificaciones: updatePrevio.soloNotificaciones === true && p.soloNotificaciones === true,
      resumen: p.resumen,
      fotoPendienteId: p.fotoPendienteId ?? updatePrevio.fotoPendienteId,
      ultimoError: undefined,
    });
    return;
  }

  await offlineDb.colaSincronizacion.add({
    tabla: 'bienes',
    accion: 'UPDATE',
    targetId: p.bienId,
    payload: p.payload as unknown as Record<string, unknown>,
    creadoEn: new Date().toISOString(),
    fotoPendienteId: p.fotoPendienteId,
    resumen: p.resumen,
    notificacionesPendientes: p.notificacionesPendientes,
    soloNotificaciones: p.soloNotificaciones,
  });
}

export async function descartarOperacionPendiente(opId: number): Promise<void> {
  const op = await offlineDb.colaSincronizacion.get(opId);
  if (op?.fotoPendienteId) {
    await eliminarFotoPendiente(op.fotoPendienteId);
  }
  await offlineDb.colaSincronizacion.delete(opId);
}

export interface ResultadoSincronizacion {
  sincronizados: number;
  fallidos: number;
  advertencias: string[];
}

export async function sincronizarColaInventario(): Promise<ResultadoSincronizacion> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      sincronizados: 0,
      fallidos: 0,
      advertencias: ['No hay conexión a internet para sincronizar.'],
    };
  }

  const pendientes = await listarOperacionesPendientesBienes();
  let sincronizados = 0;
  let fallidos = 0;
  const advertencias: string[] = [];

  for (const op of pendientes) {
    if (op.id === undefined) continue;
    const payload = { ...op.payload };

    // Intentar subir la foto pendiente si existe y la Edge Function de Drive está configurada
    let fotoEliminable: number | null = null;
    if (op.fotoPendienteId) {
      const foto = await obtenerFotoPendiente(op.fotoPendienteId);
      if (foto) {
        const resDrive = await subirFotoADrive(foto.blob, foto.fileName);
        if (resDrive.ok && resDrive.url) {
          payload.imagen_ruta = resDrive.url;
          fotoEliminable = op.fotoPendienteId;
        } else if (resDrive.pendiente) {
          advertencias.push(
            `Bien "${op.resumen ?? 'sin descripción'}": sincronizado en BD, pero la fotografía sigue pendiente porque Google Drive Edge Function no está configurada.`,
          );
        } else if (resDrive.motivo) {
          advertencias.push(resDrive.motivo);
        }
      }
    }

    try {
      if (op.accion === 'INSERT') {
        const { error } = await supabase
          .from('bienes')
          .insert(payload as unknown as BienInsert)
          .select('id')
          .single();
        if (error) throw new Error(traducirErrorSupabase(error));
      } else {
        if (!op.targetId) {
          throw new Error('Falta el ID del bien a actualizar en la cola offline.');
        }
        if (!op.soloNotificaciones) {
          const { error } = await supabase
            .from('bienes')
            .update(payload as unknown as BienUpdate)
            .eq('id', op.targetId);
          if (error) throw new Error(traducirErrorSupabase(error));
        }
      }

      if (op.notificacionesPendientes?.length) {
        const { error } = await supabase.from('notificaciones').insert(op.notificacionesPendientes);
        if (error) throw new Error(traducirErrorSupabase(error));
      }

      await offlineDb.colaSincronizacion.delete(op.id);
      if (fotoEliminable !== null) {
        await eliminarFotoPendiente(fotoEliminable);
      }
      sincronizados += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al sincronizar operación.';
      await offlineDb.colaSincronizacion.update(op.id, { ultimoError: msg });
      fallidos += 1;
    }
  }

  return {
    sincronizados,
    fallidos,
    advertencias: [...new Set(advertencias)],
  };
}

