import type { Tables, TablesInsert, TablesUpdate } from '../../types/database.types';

export type BienRow = Tables<'bienes'>;
export type BienInsert = TablesInsert<'bienes'>;
export type BienUpdate = TablesUpdate<'bienes'>;

export type EdificioRow = Tables<'edificios'>;
export type EspacioRow = Tables<'espacios'>;
export type CatalogoArticuloRow = Tables<'catalogo_articulos'>;
export type CatalogoFamiliaRow = Tables<'catalogo_familias'>;
export type CatalogoSerieRow = Tables<'catalogo_series'>;
export type MarcaRow = Tables<'marcas'>;
export type ModeloRow = Tables<'modelos'>;
export type TipoBienRow = Tables<'tipos_bien'>;

export type EstadoBien = 'usable' | 'sin_usar' | 'obsoleto' | 'necesita_cambio';
export type EstadoFisicoOficial = 'B' | 'R' | 'M';
export type ContextoResguardo = 'edificio' | 'carrera';

export interface UsuarioResumen {
  id: number;
  nombre: string;
  apellidos: string;
  puesto: string | null;
  activo: boolean | null;
  rolNombre: string | null;
}

export interface PrestamoActivoBien {
  prestamoId: number;
  folio: string;
  estado: 'pendiente' | 'activo' | 'vencido';
  fechaDevolucionEst: string;
}

export interface ResguardoActivoBien {
  id: number;
  usuarioId: number;
  fechaAsignacion: string | null;
}

export interface CatalogosInventario {
  edificios: EdificioRow[];
  espacios: EspacioRow[];
  articulos: CatalogoArticuloRow[];
  familias: CatalogoFamiliaRow[];
  series: CatalogoSerieRow[];
  marcas: MarcaRow[];
  modelos: ModeloRow[];
  tiposBien: TipoBienRow[];
  usuarios: UsuarioResumen[];
}

export interface BienVista {
  id: number;
  localTempId?: string;
  pendienteSincronizar?: boolean;
  ultimoErrorSync?: string;
  fotoPendientePreview?: string;

  numInventario: string | null;
  numInventarioInterno: string;
  numResguardo: string | null;
  numSerie: string | null;

  articuloId: number;
  articuloCodigo: string | null;
  articuloNombre: string | null;
  descripcion: string;

  marcaId: number | null;
  marcaNombre: string | null;
  modeloId: number | null;
  modeloNombre: string | null;

  costo: number | null;
  numFactura: string | null;
  tipoBienId: number;
  tipoBienNombre: string | null;

  estado: EstadoBien;
  estadoFisicoOficial: EstadoFisicoOficial;

  edificioId: number;
  edificioNombre: string | null;
  edificioClave: string | null;
  espacioId: number | null;
  espacioNombre: string | null;
  espacioClave: string | null;

  responsableId: number | null;
  responsableNombre: string | null;
  contextoResguardo: ContextoResguardo;

  imagenRuta: string | null;
  qrCodigo: string | null;
  codigoBarras: string | null;
  nfcUid: string | null;

  perdido: boolean;
  fechaReportePerdida: string | null;
  reportadoPorId: number | null;
  reportadoPorNombre: string | null;
  observacionesPerdida: string | null;

  activo: boolean;
  dadoDeBaja: boolean;
  registradoPor: number | null;
  creadoEn: string | null;
  actualizadoEn: string | null;

  prestamoActivo: PrestamoActivoBien | null;
  resguardoActivo: ResguardoActivoBien | null;
}

export interface DatosInventario {
  bienes: BienVista[];
  catalogos: CatalogosInventario;
  espaciosResponsableIds: number[];
  advertencias: string[];
  desdeCache: boolean;
  cacheActualizadoEn: string | null;
}

export interface BienFormularioValues {
  articuloId: number;
  descripcion: string;
  numInventarioInterno: string;
  contextoResguardo: ContextoResguardo;
  edificioId: number;
  espacioId: number | null;
  responsableId: number | null;
  marcaId: number | null;
  modeloId: number | null;
  numSerie: string;
  costo: number | null;
  numFactura: string;
  tipoBienId: number;
  estado: EstadoBien;
  estadoFisicoOficial: EstadoFisicoOficial;
  imagenRuta: string;
  qrCodigo: string;
  codigoBarras: string;
  nfcUid: string;
}

export interface ResultadoGuardadoBien {
  modo: 'online' | 'offline';
  bien?: BienRow;
  localTempId?: string;
  advertencias: string[];
}

