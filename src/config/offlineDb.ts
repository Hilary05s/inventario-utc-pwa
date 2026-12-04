import Dexie, { type Table } from 'dexie';
import type { TablesInsert } from '../types/database.types';

export interface OperacionPendiente {
  id?: number;
  tabla: string;
  accion: 'INSERT' | 'UPDATE';
  payload: Record<string, unknown>;
  creadoEn: string;
  targetId?: number;
  localTempId?: string;
  fotoPendienteId?: number;
  resumen?: string;
  ultimoError?: string;
  notificacionesPendientes?: TablesInsert<'notificaciones'>[];
  soloNotificaciones?: boolean;
}

export interface CacheInventarioEntry {
  clave: string;
  datos: unknown;
  actualizadoEn: string;
}

export interface FotoPendiente {
  id?: number;
  blob: Blob;
  fileName: string;
  mimeType: string;
  previewDataUrl: string;
  creadoEn: string;
}

export interface FotoBienLocal extends Omit<FotoPendiente, 'id' | 'creadoEn'> {
  clave: string;
  actualizadoEn: string;
}

export class InventarioOfflineDB extends Dexie {
  colaSincronizacion!: Table<OperacionPendiente>;
  cacheInventario!: Table<CacheInventarioEntry>;
  fotosPendientes!: Table<FotoPendiente>;
  fotosBienesLocales!: Table<FotoBienLocal>;

  constructor() {
    super('InventarioUTCOffline');
    this.version(1).stores({
      colaSincronizacion: '++id, tabla, creadoEn',
    });
    this.version(2).stores({
      colaSincronizacion: '++id, tabla, creadoEn, localTempId',
      cacheInventario: 'clave, actualizadoEn',
      fotosPendientes: '++id, creadoEn',
    });
    this.version(3).stores({
      colaSincronizacion: '++id, tabla, creadoEn, localTempId',
      cacheInventario: 'clave, actualizadoEn',
      fotosPendientes: '++id, creadoEn',
      fotosBienesLocales: 'clave, actualizadoEn',
    });
  }
}

export const offlineDb = new InventarioOfflineDB();
