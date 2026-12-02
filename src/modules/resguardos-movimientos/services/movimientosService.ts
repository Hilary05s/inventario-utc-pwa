import { supabase } from '../../../config/supabase';
import type {
  AlcanceResguardos,
  DatosMovimientos,
  FilaBienMovible,
  FilaEspacio,
  FilaMovimiento,
  FilaUsuario,
  MovimientoVista,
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

// movimientos_internos tiene DOS llaves hacia espacios (origen y destino), por eso
// se indica el nombre de cada llave con "!" para que Supabase sepa cuál usar.
// IMPORTANTE: nunca se pide password_hash.
const SELECT_MOVIMIENTO =
  'id,bien_id,espacio_origen_id,espacio_destino_id,usuario_id,motivo,fecha_movimiento,' +
  'bienes(id,num_inventario,num_inventario_interno,descripcion,responsable_id),' +
  'origen:espacios!movimientos_internos_espacio_origen_id_fkey(id,nombre,clave,edificios(nombre)),' +
  'destino:espacios!movimientos_internos_espacio_destino_id_fkey(id,nombre,clave,edificios(nombre)),' +
  'usuarios(id,nombre,apellidos)';

const SELECT_BIEN =
  'id,num_inventario,num_inventario_interno,descripcion,espacio_id,edificio_id,responsable_id,activo,dado_de_baja,perdido,edificios(nombre),espacios(nombre)';

const SELECT_ESPACIO = 'id,edificio_id,nombre,clave,activo,edificios(nombre)';
const SELECT_USUARIO = 'id,nombre,apellidos,activo,roles(nombre,permisos)';

/** Descarga de Supabase todo lo necesario para la pantalla de movimientos. */
export async function cargarDatosMovimientos(): Promise<DatosMovimientos> {
  const [movimientos, bienes, espacios, usuarios] = await Promise.all([
    traerTodo<FilaMovimiento>((desde, hasta) =>
      supabase
        .from('movimientos_internos')
        .select(SELECT_MOVIMIENTO)
        .order('fecha_movimiento', { ascending: false })
        .order('id', { ascending: false })
        .range(desde, hasta),
    ),
    traerTodo<FilaBienMovible>((desde, hasta) =>
      supabase.from('bienes').select(SELECT_BIEN).order('id').range(desde, hasta),
    ),
    traerTodo<FilaEspacio>((desde, hasta) =>
      supabase.from('espacios').select(SELECT_ESPACIO).order('nombre').range(desde, hasta),
    ),
    traerTodo<FilaUsuario>((desde, hasta) =>
      supabase.from('usuarios').select(SELECT_USUARIO).order('id').range(desde, hasta),
    ),
  ]);
  return { movimientos, bienes, espacios, usuarios };
}

function textoEspacio(
  e: { nombre: string; edificios: { nombre: string } | null } | null,
): string {
  if (!e) return 'Sin espacio';
  return e.edificios ? `${e.nombre} (${e.edificios.nombre})` : e.nombre;
}

export function armarMovimientos(datos: DatosMovimientos): MovimientoVista[] {
  const nombreDe = (id: number | null | undefined): string => {
    const u = datos.usuarios.find((x) => x.id === id);
    return u ? `${u.nombre} ${u.apellidos}` : 'Sin responsable';
  };
  return datos.movimientos.map((m) => ({
    id: m.id,
    fecha: m.fecha_movimiento,
    bienId: m.bien_id,
    numInventario: m.bienes?.num_inventario ?? null,
    numInventarioInterno: m.bienes?.num_inventario_interno ?? '—',
    descripcion: m.bienes?.descripcion ?? 'Bien no encontrado',
    bienResponsableId: m.bienes?.responsable_id ?? null,
    bienResponsableNombre: nombreDe(m.bienes?.responsable_id),
    origenId: m.espacio_origen_id,
    origenTexto: textoEspacio(m.origen),
    destinoId: m.espacio_destino_id,
    destinoTexto: textoEspacio(m.destino),
    usuarioId: m.usuario_id,
    usuarioNombre: m.usuarios ? `${m.usuarios.nombre} ${m.usuarios.apellidos}` : '—',
    motivo: m.motivo ?? '',
  }));
}

// --- Permisos (roles.permisos.bienes) ---------------------------------------
// El rol no tiene un permiso propio para "movimientos", así que se usa el de
// "bienes": crud = ver y registrar · read = solo ver · view_own = solo los
// movimientos de los bienes que tiene a su cargo · otro = nada.

function permisoBienes(usuario: FilaUsuario | null): unknown {
  const permisos = usuario?.roles?.permisos;
  if (!permisos || typeof permisos !== 'object') return null;
  return (permisos as Record<string, unknown>)['bienes'];
}

/** Reutiliza el tipo de alcance de resguardos: todos / propios / ninguno */
export function obtenerAlcanceMovimientos(usuario: FilaUsuario | null): AlcanceResguardos {
  const valor = permisoBienes(usuario);
  if (valor === 'crud' || valor === 'read') return 'todos';
  if (valor === 'view_own') return 'propios';
  return 'ninguno';
}

export function puedeRegistrarMovimientos(usuario: FilaUsuario | null): boolean {
  return permisoBienes(usuario) === 'crud';
}

/** Bienes que se pueden mover: activos, no dados de baja y no reportados como perdidos. */
export function bienesMovibles(datos: DatosMovimientos): FilaBienMovible[] {
  return datos.bienes.filter(
    (b) => b.activo !== false && b.dado_de_baja !== true && b.perdido !== true,
  );
}

/** Espacios activos que pueden recibir un bien. */
export function espaciosDestino(datos: DatosMovimientos): FilaEspacio[] {
  return datos.espacios.filter((e) => e.activo !== false);
}

// --- Escritura --------------------------------------------------------------

function traducir(e: { message: string; code?: string }): string {
  if (e.code === '42501' || /permission denied|row-level security/i.test(e.message)) {
    return 'La base de datos no permite esta operación (faltan permisos de escritura). Pide que se apliquen.';
  }
  return e.message;
}

/**
 * Registra un movimiento interno y actualiza el espacio (y edificio) del bien.
 *
 * Sin transacciones en el navegador, así que se hace en pasos:
 *   1) Se actualiza el bien SOLO si sigue en el espacio de origen que se vio en
 *      pantalla (si otra persona lo movió antes, no se hace nada).
 *   2) Se guarda el movimiento en el historial.
 *   3) Si el paso 2 falla, se devuelve el bien a su espacio y edificio anteriores.
 */
export async function registrarMovimiento(p: {
  bien: FilaBienMovible;
  destino: FilaEspacio;
  usuarioId: number;
  motivo: string;
  /** Fecha del movimiento en formato ISO */
  fecha: string;
}): Promise<void> {
  const { bien, destino } = p;
  const origenId = bien.espacio_id;
  const motivo = p.motivo.trim();

  if (motivo === '') throw new Error('El motivo del movimiento es obligatorio.');
  if (destino.id === origenId) {
    throw new Error('El espacio de destino debe ser distinto al de origen.');
  }

  // Paso 1: mover el bien (solo si sigue en el origen visto)
  let consulta = supabase
    .from('bienes')
    .update({
      espacio_id: destino.id,
      edificio_id: destino.edificio_id,
      actualizado_en: new Date().toISOString(),
    })
    .eq('id', bien.id);
  consulta =
    origenId === null ? consulta.is('espacio_id', null) : consulta.eq('espacio_id', origenId);

  const actualizacion = await consulta.select('id');
  if (actualizacion.error) throw new Error(traducir(actualizacion.error));
  if (!actualizacion.data || actualizacion.data.length === 0) {
    throw new Error(
      'No se pudo mover el bien: otra persona lo movió antes o faltan permisos. Actualiza la lista.',
    );
  }

  // Paso 2: guardar el movimiento en el historial
  const alta = await supabase.from('movimientos_internos').insert({
    bien_id: bien.id,
    espacio_origen_id: origenId,
    espacio_destino_id: destino.id,
    usuario_id: p.usuarioId,
    motivo,
    fecha_movimiento: p.fecha,
  });

  // Paso 3: si el historial no se guardó, devolver el bien a como estaba
  if (alta.error) {
    const reversion = await supabase
      .from('bienes')
      .update({
        espacio_id: origenId,
        edificio_id: bien.edificio_id,
        actualizado_en: new Date().toISOString(),
      })
      .eq('id', bien.id);
    const mensaje = `No se pudo guardar el movimiento: ${traducir(alta.error)}`;
    throw new Error(
      reversion.error
        ? `${mensaje} ATENCIÓN: no se pudo devolver el bien (id ${bien.id}) a su espacio anterior. Revísalo manualmente.`
        : mensaje,
    );
  }
}