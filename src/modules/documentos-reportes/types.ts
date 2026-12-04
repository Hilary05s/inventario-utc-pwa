import type { ColumnaPdf, Dato } from './pdf/base';

export type TipoReporte =
  | 'inventario_general'
  | 'bienes_perdidos_baja'
  | 'prestamos_activos_vencidos'
  | 'resguardos_profesor';

/** Para el reporte de bienes perdidos o dados de baja. */
export type SituacionBaja = 'todos' | 'perdidos' | 'baja';

export interface FiltrosReporte {
  /** null = todos los edificios que el usuario puede consultar. */
  edificioId: number | null;
  /** null = todos los espacios (del edificio elegido, si hay uno). */
  espacioId: number | null;
  /** Solo en "Bienes perdidos o dados de baja". Por defecto "todos". */
  situacion?: SituacionBaja;
  /** Solo en "Resguardos por profesor". null = todos los profesores. */
  profesorId?: number | null;
}

export interface OpcionEdificio {
  id: number;
  nombre: string;
  clave: string | null;
}

export interface OpcionEspacio {
  id: number;
  edificioId: number;
  nombre: string;
  clave: string | null;
}

export interface OpcionProfesor {
  id: number;
  nombre: string;
}

/** Listas para llenar los filtros de la pantalla y para nombrar los filtros en el PDF. */
export interface OpcionesFiltros {
  edificios: OpcionEdificio[];
  espacios: OpcionEspacio[];
  /** Usuarios que hoy tienen al menos un resguardo vigente. */
  profesores: OpcionProfesor[];
}

/** Grupo de filas. `titulo` null = filas sin agrupar. */
export interface SeccionReporte {
  titulo: string | null;
  filas: string[][];
}

/**
 * Reporte ya armado: lo mismo sirve para la vista previa en pantalla y para el PDF,
 * así lo que se ve es exactamente lo que se descarga.
 */
export interface ReporteTabla {
  tipo: TipoReporte;
  /** Título en mayúsculas para el encabezado del PDF. */
  titulo: string;
  /** Base del nombre de archivo, sin fecha ni extensión. */
  archivoBase: string;
  columnas: ColumnaPdf[];
  secciones: SeccionReporte[];
  /** Filtros aplicados, con nombres legibles. */
  filtros: Dato[];
  /** Totales y conteos. */
  resumen: Dato[];
  totalFilas: number;
}
