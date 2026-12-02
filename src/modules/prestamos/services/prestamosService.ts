import { supabase } from '../../../config/supabase';
import type {
  DatosPrestamos,
  EstadoPrestamo,
  FilaBienPrestable,
  FilaEspacio,
  FilaPrestamo,
  FilaResguardoActivo,
  FilaUsuario,
  PermisosPrestamos,
  PrestamoVista,
  TipoPrestamo,
} from '../types';

// Supabase devuelve máximo 1000 filas por consulta, así que pedimos por páginas.
const TAMANO_PAGINA = 1000;

type RespuestaPagina = PromiseLike<{
  data: unknown[] | null;
  error: { message: string } | null;
}>;

async function traerTodo<T>(
  pedirPagina: (desde: number, hasta: number) => RespuestaPagina,
): Promise<T[]> {
  const todo: T[] = [];
  for (let desde = 0; ; desde += TAMANO_PAGINA) {
    const { data, error } = await pedirPagina(desde, desde + TAMANO_PAGINA - 1);
    if (error) throw new Error(error.message);
    const filas = (data ?? []) as T[];
    todo.push(...filas);
    if (filas.length < TAMANO_PAGINA) break;
  }
  return todo;
}

// prestamos tiene DOS llaves hacia usuarios (solicitante y receptor) y DOS hacia
// espacios (origen y destino): se indica cada llave con "!" para que Supabase sepa
// cuál usar. IMPORTANTE: nunca se pide password_hash.
const SELECT_PRESTAMO =
  'id,folio,tipo_prestamo,motivo_movimiento,solicitante_id,receptor_id,espacio_origen_id,espacio_destino_id,' +
  'destino_externo,destino_descripcion,responsable_externo,descripcion_bienes,lugar_entrega,' +
  'fecha_solicitud,fecha_prestamo,fecha_devolucion_est,fecha_devolucion_real,estado,observaciones,' +
  'solicitante:usuarios!prestamos_solicitante_id_fkey(id,nombre,apellidos),' +
  'receptor:usuarios!prestamos_receptor_id_fkey(id,nombre,apellidos),' +
  'origen:espacios!prestamos_espacio_origen_id_fkey(id,nombre,edificios(nombre)),' +
  'destino:espacios!prestamos_espacio_destino_id_fkey(id,nombre,edificios(nombre)),' +
  'prestamo_bienes(id,bien_id,cantidad,condicion_salida,condicion_retorno,observaciones,' +
  'bienes(id,num_inventario,num_inventario_interno,descripcion))';

const SELECT_USUARIO = 'id,nombre,apellidos,activo,roles(nombre,permisos)';

const SELECT_BIEN =
  'id,num_inventario,num_inventario_interno,descripcion,estado,espacio_id,edificio_id,responsable_id,activo,dado_de_baja,perdido,espacios(nombre),edificios(nombre)';
const SELECT_ESPACIO = 'id,edificio_id,nombre,clave,activo,edificios(nombre)';

/** Descarga de Supabase todo lo necesario para la pantalla de préstamos (solo lectura). */
export async function cargarDatosPrestamos(): Promise<DatosPrestamos> {
  const [prestamos, usuarios, bienes, espacios, resguardos] = await Promise.all([
    traerTodo<FilaPrestamo>((desde, hasta) =>
      supabase
        .from('prestamos')
        .select(SELECT_PRESTAMO)
        .order('fecha_solicitud', { ascending: false })
        .order('id', { ascending: false })
        .range(desde, hasta),
    ),
    traerTodo<FilaUsuario>((desde, hasta) =>
      supabase.from('usuarios').select(SELECT_USUARIO).order('id').range(desde, hasta),
    ),
    traerTodo<FilaBienPrestable>((desde, hasta) =>
      supabase.from('bienes').select(SELECT_BIEN).order('id').range(desde, hasta),
    ),
    traerTodo<FilaEspacio>((desde, hasta) =>
      supabase.from('espacios').select(SELECT_ESPACIO).order('nombre').range(desde, hasta),
    ),
    traerTodo<FilaResguardoActivo>((desde, hasta) =>
      supabase
        .from('resguardos')
        .select('bien_id,usuario_id')
        .eq('activo', true)
        .is('fecha_liberacion', null)
        .order('id')
        .range(desde, hasta),
    ),
  ]);
  return { prestamos, usuarios, bienes, espacios, resguardos };
}

const ESTADOS: EstadoPrestamo[] = ['pendiente', 'activo', 'devuelto', 'vencido', 'cancelado'];

function textoEspacio(
  e: { nombre: string; edificios: { nombre: string } | null } | null,
): string {
  if (!e) return 'Sin espacio';
  return e.edificios ? `${e.nombre} (${e.edificios.nombre})` : e.nombre;
}

function nombreDe(u: { nombre: string; apellidos: string } | null): string {
  return u ? `${u.nombre} ${u.apellidos}` : '—';
}

/**
 * Combina las filas de Supabase en "vistas" listas para mostrar.
 *
 * Estado: si la base no trae estado (puede venir vacío) se toma como "pendiente".
 * Vencido: un préstamo "activo" cuya fecha estimada de devolución ya pasó se MUESTRA
 * como "vencido" (estadoEfectivo) aunque en la base siga como "activo".
 * `hoy` es la fecha local en formato AAAA-MM-DD.
 */
export function armarPrestamos(datos: DatosPrestamos, hoy: string): PrestamoVista[] {
  return datos.prestamos.map((p) => {
    const estado: EstadoPrestamo = ESTADOS.includes(p.estado as EstadoPrestamo)
      ? (p.estado as EstadoPrestamo)
      : 'pendiente';
    const estadoEfectivo: EstadoPrestamo =
      estado === 'activo' && p.fecha_devolucion_est < hoy ? 'vencido' : estado;
    const externo = p.destino_externo === true;

    return {
      id: p.id,
      folio: p.folio,
      tipo: p.tipo_prestamo === 'entre_profesores' ? 'entre_profesores' : 'administrativo',
      motivo: p.motivo_movimiento,
      estado,
      estadoEfectivo,
      solicitanteId: p.solicitante_id,
      solicitanteNombre: nombreDe(p.solicitante),
      receptorId: p.receptor_id,
      receptorNombre: p.receptor ? nombreDe(p.receptor) : null,
      origenId: p.espacio_origen_id,
      origenTexto: textoEspacio(p.origen),
      destinoId: p.espacio_destino_id,
      destinoTexto: externo
        ? (p.destino_descripcion ?? 'Destino externo')
        : textoEspacio(p.destino),
      destinoExterno: externo,
      responsableExterno: p.responsable_externo,
      descripcionBienes: p.descripcion_bienes,
      lugarEntrega: p.lugar_entrega,
      fechaSolicitud: p.fecha_solicitud,
      fechaPrestamo: p.fecha_prestamo,
      fechaDevolucionEst: p.fecha_devolucion_est,
      fechaDevolucionReal: p.fecha_devolucion_real,
      observaciones: p.observaciones,
      bienes: p.prestamo_bienes.map((b) => ({
        id: b.id,
        bienId: b.bien_id,
        numInventario: b.bienes?.num_inventario ?? null,
        numInventarioInterno: b.bienes?.num_inventario_interno ?? '—',
        descripcion: b.bienes?.descripcion ?? 'Bien no encontrado',
        cantidad: b.cantidad ?? 1,
        condicionSalida: b.condicion_salida,
        condicionRetorno: b.condicion_retorno,
        observaciones: b.observaciones,
      })),
    };
  });
}

// --- Permisos (roles.permisos) ----------------------------------------------
//  prestamos_entre_profesores: crud / view_notify / create_view / none
//  prestamos_externos:         crud / none
// Suposiciones (a confirmar con el profesor):
//  - crud en entre_profesores      -> ve TODOS los préstamos entre profesores
//  - view_notify (director)        -> ve todos, solo lectura
//  - create_view (profesor)        -> ve solo los suyos (como solicitante o receptor)
//  - los préstamos ADMINISTRATIVOS  -> solo con prestamos_externos = crud

function permiso(usuario: FilaUsuario | null, clave: string): unknown {
  const permisos = usuario?.roles?.permisos;
  if (!permisos || typeof permisos !== 'object') return null;
  return (permisos as Record<string, unknown>)[clave];
}

export function obtenerPermisosPrestamos(usuario: FilaUsuario | null): PermisosPrestamos {
  const entre = permiso(usuario, 'prestamos_entre_profesores');
  const externos = permiso(usuario, 'prestamos_externos');
  return {
    entreProfesores:
      entre === 'crud' || entre === 'view_notify'
        ? 'todos'
        : entre === 'create_view'
          ? 'propios'
          : 'ninguno',
    administrativos: externos === 'crud',
    gestionaAdministrativos: externos === 'crud',
    gestionaEntreProfesores: entre === 'crud',
    puedeSolicitar: entre === 'crud' || entre === 'create_view',
  };
}

/** ¿Puede el usuario crear/activar/devolver/cancelar préstamos de este tipo? */
export function puedeGestionarTipo(permisos: PermisosPrestamos, tipo: TipoPrestamo): boolean {
  return tipo === 'administrativo' ? permisos.gestionaAdministrativos : permisos.gestionaEntreProfesores;
}

const ESTADOS_ABIERTOS: EstadoPrestamo[] = ['pendiente', 'activo', 'vencido'];

/** Bienes que ya están en un préstamo pendiente, activo o vencido (no se pueden prestar de nuevo). */
export function bienesOcupados(prestamos: PrestamoVista[]): Set<number> {
  return new Set(
    prestamos
      .filter((p) => ESTADOS_ABIERTOS.includes(p.estado))
      .flatMap((p) => p.bienes.map((b) => b.bienId)),
  );
}

/**
 * Bienes que se pueden prestar: activos, no dados de baja ni perdidos, con un espacio
 * de origen y que no estén ya en un préstamo abierto.
 */
export function bienesDisponiblesParaPrestamo(
  datos: DatosPrestamos,
  prestamos: PrestamoVista[],
): FilaBienPrestable[] {
  const ocupados = bienesOcupados(prestamos);
  return datos.bienes.filter(
    (b) =>
      b.activo !== false &&
      b.dado_de_baja !== true &&
      b.perdido !== true &&
      b.espacio_id !== null &&
      !ocupados.has(b.id),
  );
}

/** Deja solo los préstamos que el usuario tiene permitido ver. */
export function prestamosVisibles(
  prestamos: PrestamoVista[],
  usuario: FilaUsuario | null,
  permisos: PermisosPrestamos,
): PrestamoVista[] {
  return prestamos.filter((p) => {
    const tipo: TipoPrestamo = p.tipo;
    if (tipo === 'administrativo') return permisos.administrativos;
    if (permisos.entreProfesores === 'todos') return true;
    if (permisos.entreProfesores === 'propios' && usuario) {
      return p.solicitanteId === usuario.id || p.receptorId === usuario.id;
    }
    return false;
  });
}
