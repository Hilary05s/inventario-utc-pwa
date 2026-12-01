// Tipos del módulo Resguardos y Movimientos Internos.
// Las "Fila*" describen lo que devuelve Supabase (solo las columnas que pedimos).
// Las "*Vista" son los datos ya combinados que usa la interfaz.

export type Contexto = 'edificio' | 'carrera';
export type EstadoResguardo = 'activo' | 'liberado';

/** Qué resguardos puede ver el usuario actual, según roles.permisos.resguardos */
export type AlcanceResguardos = 'todos' | 'propios' | 'ninguno';

export interface FilaResguardo {
  id: number;
  bien_id: number;
  usuario_id: number;
  fecha_asignacion: string | null;
  fecha_liberacion: string | null;
  activo: boolean | null;
  observaciones: string | null;
  bienes: {
    id: number;
    num_inventario: string | null;
    num_inventario_interno: string;
    descripcion: string;
    contexto_resguardo: string;
    num_resguardo: string | null;
    edificio_id: number;
    espacio_id: number | null;
    edificios: { id: number; nombre: string } | null;
    espacios: { id: number; nombre: string; clave: string | null } | null;
  } | null;
  usuarios: { id: number; nombre: string; apellidos: string } | null;
}

export interface FilaIdentificador {
  id: number;
  usuario_id: number;
  contexto: string;
  num_profesor: number;
  adscripcion_id: number;
  activo: boolean | null;
  adscripciones: { clave: string; descripcion: string } | null;
  folios_siia: { folio: string } | null;
}

export interface FilaEdificio {
  id: number;
  nombre: string;
  clave: string | null;
}

export interface FilaCarrera {
  id: number;
  nombre: string;
  adscripcion_id: number;
}

export interface FilaUsuario {
  id: number;
  nombre: string;
  apellidos: string;
  activo: boolean | null;
  roles: { nombre: string; permisos: unknown } | null;
}

export interface FilaBien {
  id: number;
  num_inventario: string | null;
  num_inventario_interno: string;
  descripcion: string;
  contexto_resguardo: string;
  responsable_id: number | null;
  num_resguardo: string | null;
  edificio_id: number;
  espacio_id: number | null;
  activo: boolean | null;
  dado_de_baja: boolean | null;
  perdido: boolean | null;
  edificios: { nombre: string } | null;
  espacios: { nombre: string } | null;
}

/** Todo lo que se descarga de Supabase en una sola carga */
export interface DatosResguardos {
  resguardos: FilaResguardo[];
  bienes: FilaBien[];
  identificadores: FilaIdentificador[];
  edificios: FilaEdificio[];
  carreras: FilaCarrera[];
  usuarios: FilaUsuario[];
}

/** Un resguardo con todos los datos listos para mostrar */
export interface ResguardoVista {
  id: number;
  estado: EstadoResguardo;
  contexto: Contexto;
  fechaAsignacion: string | null;
  fechaLiberacion: string | null;
  observaciones: string | null;

  bienId: number;
  numInventario: string | null;
  numInventarioInterno: string;
  descripcion: string;
  numResguardo: string | null;
  edificioId: number | null;
  edificioNombre: string | null;
  espacioNombre: string | null;

  usuarioId: number;
  profesorNombre: string;
  numProfesor: number | null;
  folioSiia: string | null;
  adscripcionClave: string | null;
  adscripcionNombre: string | null;
  carreraId: number | null;
  carreraNombre: string | null;
}

/** Un bien que se puede asignar (no tiene resguardo activo) */
export interface BienDisponible {
  id: number;
  numInventario: string | null;
  numInventarioInterno: string;
  descripcion: string;
  contexto: Contexto;
  edificioNombre: string | null;
  espacioNombre: string | null;
  /** Lo que el bien tiene hoy guardado como responsable (puede ser null) */
  responsableActualId: number | null;
  numResguardoActual: string | null;
}

/** Un profesor que podría recibir un resguardo, con su identificador del contexto */
export interface Candidato {
  usuarioId: number;
  nombre: string;
  /** null = el profesor NO tiene identificador activo en ese contexto (no se le puede asignar) */
  identificador: {
    numProfesor: number;
    adscripcionClave: string;
    adscripcionNombre: string;
    folio: string | null;
  } | null;
}

/** Los datos del nuevo responsable que necesita el servicio de escritura */
export interface ResponsableNuevo {
  usuarioId: number;
  nombre: string;
  numProfesor: number;
  adscripcionClave: string;
}

// ---------------------------------------------------------------------------
// Movimientos internos
// ---------------------------------------------------------------------------

export interface FilaEspacio {
  id: number;
  edificio_id: number;
  nombre: string;
  clave: string | null;
  activo: boolean | null;
  edificios: { nombre: string } | null;
}

/** Un bien con lo necesario para poder moverlo */
export interface FilaBienMovible {
  id: number;
  num_inventario: string | null;
  num_inventario_interno: string;
  descripcion: string;
  espacio_id: number | null;
  edificio_id: number;
  responsable_id: number | null;
  activo: boolean | null;
  dado_de_baja: boolean | null;
  perdido: boolean | null;
  edificios: { nombre: string } | null;
  espacios: { nombre: string } | null;
}

interface EspacioConEdificio {
  id: number;
  nombre: string;
  clave: string | null;
  edificios: { nombre: string } | null;
}

export interface FilaMovimiento {
  id: number;
  bien_id: number;
  espacio_origen_id: number | null;
  espacio_destino_id: number | null;
  usuario_id: number | null;
  motivo: string | null;
  fecha_movimiento: string | null;
  bienes: {
    id: number;
    num_inventario: string | null;
    num_inventario_interno: string;
    descripcion: string;
    responsable_id: number | null;
  } | null;
  origen: EspacioConEdificio | null;
  destino: EspacioConEdificio | null;
  usuarios: { id: number; nombre: string; apellidos: string } | null;
}

export interface DatosMovimientos {
  movimientos: FilaMovimiento[];
  bienes: FilaBienMovible[];
  espacios: FilaEspacio[];
  usuarios: FilaUsuario[];
}

/** Un movimiento listo para mostrar */
export interface MovimientoVista {
  id: number;
  fecha: string | null;
  bienId: number;
  numInventario: string | null;
  numInventarioInterno: string;
  descripcion: string;
  /** Responsable ACTUAL del bien (para limitar lo que ve un profesor) */
  bienResponsableId: number | null;
  bienResponsableNombre: string;
  origenId: number | null;
  origenTexto: string;
  destinoId: number | null;
  destinoTexto: string;
  usuarioId: number | null;
  usuarioNombre: string;
  motivo: string;
}