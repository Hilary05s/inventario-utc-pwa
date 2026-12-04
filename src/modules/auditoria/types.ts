import type { Json } from '../../types/database.types';

/** Tablas que registran los triggers de supabase/sql/auditoria_triggers.sql. */
export type TablaAuditada = 'bienes' | 'prestamos' | 'resguardos' | 'usuarios';
export type AccionAuditoria = 'INSERT' | 'UPDATE' | 'DELETE';

/** Valor especial del filtro de usuario: cambios sin usuario identificado. */
export const SIN_USUARIO = 'sin_usuario' as const;

export interface FiltrosAuditoria {
  tabla: TablaAuditada | null;
  /** id de usuarios, SIN_USUARIO o null (todos). */
  usuario: number | typeof SIN_USUARIO | null;
  accion: AccionAuditoria | null;
  /** Fecha local AAAA-MM-DD (incluida), o '' sin límite. */
  desde: string;
  /** Fecha local AAAA-MM-DD (incluida), o '' sin límite. */
  hasta: string;
  /** id del registro afectado dentro de la tabla, o null. */
  registroId: number | null;
}

export interface RegistroAuditoria {
  id: number;
  tabla: string;
  registroId: number | null;
  accion: string | null;
  datosAnteriores: Json | null;
  datosNuevos: Json | null;
  usuarioId: number | null;
  usuarioNombre: string | null;
  ipOrigen: string | null;
  fecha: string | null;
}

export interface PaginaAuditoria {
  registros: RegistroAuditoria[];
  /** Total de registros que cumplen los filtros (para la paginación). */
  total: number;
}

export interface OpcionUsuario {
  id: number;
  nombre: string;
  email: string;
}

export type TipoCambio = 'agregado' | 'eliminado' | 'modificado' | 'igual';

/** Un campo en la comparación antes / después. */
export interface CambioCampo {
  campo: string;
  antes: string;
  despues: string;
  tipo: TipoCambio;
}
