import type { Tables } from '../../types/database.types';

export type NotificacionRow = Tables<'notificaciones'>;

/** Notificación lista para mostrar en pantalla (nombres en camelCase y sin nulos ambiguos). */
export interface Notificacion {
  id: number;
  /** Texto libre que pone el módulo que la crea, por ejemplo "bien_perdido" o "prestamo_vencido". */
  tipo: string;
  titulo: string;
  mensaje: string;
  leida: boolean;
  fechaLeida: string | null;
  fechaRegistro: string | null;
  prestamoId: number | null;
  /** Folio del préstamo relacionado, si existe y el usuario puede verlo. */
  prestamoFolio: string | null;
}

export interface FiltrosNotificaciones {
  /** true: solo las que no se han leído. */
  soloNoLeidas?: boolean;
  /** Filtra por un tipo exacto. */
  tipo?: string | null;
  /** Máximo de filas a traer (por defecto 50). */
  limite?: number;
  /** Cuántas filas saltar, para paginar (por defecto 0). */
  desplazamiento?: number;
}
