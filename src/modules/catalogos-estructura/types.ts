import type { Tables } from '../../types/database.types';

export type AdscripcionRow = Tables<'adscripciones'>;
export type DireccionDepartamentoRow = Tables<'direcciones_departamentos'>;
export type CarreraRow = Tables<'carreras'>;
export type EdificioRow = Tables<'edificios'>;
export type EspacioRow = Tables<'espacios'>;

export type CatalogoSerieRow = Tables<'catalogo_series'>;
export type CatalogoFamiliaRow = Tables<'catalogo_familias'>;
export type CatalogoArticuloRow = Tables<'catalogo_articulos'>;
export type TipoBienRow = Tables<'tipos_bien'>;
export type MarcaRow = Tables<'marcas'>;
export type ModeloRow = Tables<'modelos'>;

export const TIPOS_ESPACIO = [
  { value: 'aula', label: 'Aula' },
  { value: 'laboratorio', label: 'Laboratorio' },
  { value: 'oficina', label: 'Oficina' },
  { value: 'bodega', label: 'Bodega' },
  { value: 'cubiculo', label: 'Cubículo' },
  { value: 'otro', label: 'Otro' },
] as const;

export type TipoEspacio = (typeof TIPOS_ESPACIO)[number]['value'];

export const NIVELES_ADSCRIPCION = [
  { value: 1, label: 'Nivel 1 — Institución' },
  { value: 2, label: 'Nivel 2 — Dirección / Departamento' },
  { value: 3, label: 'Nivel 3 — Carrera / Área' },
  { value: 4, label: 'Nivel 4 — Subárea / Nivel detalle' },
] as const;
