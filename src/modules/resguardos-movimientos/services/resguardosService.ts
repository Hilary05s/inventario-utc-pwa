import { supabase } from '../../../config/supabase';
import type {
  AlcanceResguardos,
  BienDisponible,
  Candidato,
  Contexto,
  DatosResguardos,
  FilaBien,
  FilaCarrera,
  FilaEdificio,
  FilaIdentificador,
  FilaResguardo,
  FilaUsuario,
  ResguardoVista,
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

// IMPORTANTE: nunca se pide password_hash. Solo las columnas necesarias.
const SELECT_RESGUARDO =
  'id,bien_id,usuario_id,fecha_asignacion,fecha_liberacion,activo,observaciones,' +
  'bienes(id,num_inventario,num_inventario_interno,descripcion,contexto_resguardo,num_resguardo,edificio_id,espacio_id,edificios(id,nombre),espacios(id,nombre,clave)),' +
  'usuarios(id,nombre,apellidos)';

const SELECT_IDENTIFICADOR =
  'id,usuario_id,contexto,num_profesor,adscripcion_id,activo,adscripciones(clave,descripcion),folios_siia(folio)';

const SELECT_USUARIO = 'id,nombre,apellidos,activo,roles(nombre,permisos)';

const SELECT_BIEN =
  'id,num_inventario,num_inventario_interno,descripcion,contexto_resguardo,responsable_id,num_resguardo,edificio_id,espacio_id,activo,dado_de_baja,perdido,edificios(nombre),espacios(nombre)';

/** Descarga de Supabase todo lo necesario para la pantalla de resguardos (solo lectura). */
export async function cargarDatosResguardos(): Promise<DatosResguardos> {
  const [resguardos, identificadores, edificios, carreras, usuarios, bienes] =
    await Promise.all([
      traerTodo<FilaResguardo>((desde, hasta) =>
        supabase
          .from('resguardos')
          .select(SELECT_RESGUARDO)
          .order('fecha_asignacion', { ascending: false })
          .order('id', { ascending: false })
          .range(desde, hasta),
      ),
      traerTodo<FilaIdentificador>((desde, hasta) =>
        supabase
          .from('profesor_identificadores')
          .select(SELECT_IDENTIFICADOR)
          .order('id')
          .range(desde, hasta),
      ),
      traerTodo<FilaEdificio>((desde, hasta) =>
        supabase
          .from('edificios')
          .select('id,nombre,clave')
          .order('nombre')
          .range(desde, hasta),
      ),
      traerTodo<FilaCarrera>((desde, hasta) =>
        supabase
          .from('carreras')
          .select('id,nombre,adscripcion_id')
          .order('nombre')
          .range(desde, hasta),
      ),
      traerTodo<FilaUsuario>((desde, hasta) =>
        supabase
          .from('usuarios')
          .select(SELECT_USUARIO)
          .order('id')
          .range(desde, hasta),
      ),
      traerTodo<FilaBien>((desde, hasta) =>
        supabase
          .from('bienes')
          .select(SELECT_BIEN)
          .order('id')
          .range(desde, hasta),
      ),
    ]);

  return { resguardos, bienes, identificadores, edificios, carreras, usuarios };
}

/**
 * Combina las filas de Supabase en "vistas" listas para mostrar.
 *
 * Reglas (sin cambiar la base de datos):
 *  - Estado: un resguardo está LIBERADO si activo = false o tiene fecha_liberacion;
 *    en cualquier otro caso está ACTIVO.
 *  - Contexto: sale de bienes.contexto_resguardo.
 *  - Número de profesor, folio SIIA y adscripción: salen de profesor_identificadores
 *    buscando el mismo profesor y el mismo contexto del bien.
 *  - Carrera: si el contexto es "carrera", es la carrera cuya adscripción coincide
 *    con la adscripción del identificador del profesor.
 */
export function armarResguardos(datos: DatosResguardos): ResguardoVista[] {
  return datos.resguardos.map((fila) => {
    const bien = fila.bienes;
    const contexto: Contexto =
      bien?.contexto_resguardo === 'carrera' ? 'carrera' : 'edificio';

    // Si hubiera varios identificadores, preferimos el que esté activo.
    const candidatos = datos.identificadores.filter(
      (i) => i.usuario_id === fila.usuario_id && i.contexto === contexto,
    );
    const identificador =
      candidatos.find((i) => i.activo !== false) ?? candidatos[0] ?? null;

    const carrera =
      contexto === 'carrera' && identificador
        ? (datos.carreras.find(
            (c) => c.adscripcion_id === identificador.adscripcion_id,
          ) ?? null)
        : null;

    const liberado = fila.activo === false || fila.fecha_liberacion !== null;

    return {
      id: fila.id,
      estado: liberado ? 'liberado' : 'activo',
      contexto,
      fechaAsignacion: fila.fecha_asignacion,
      fechaLiberacion: fila.fecha_liberacion,
      observaciones: fila.observaciones,

      bienId: fila.bien_id,
      numInventario: bien?.num_inventario ?? null,
      numInventarioInterno: bien?.num_inventario_interno ?? '—',
      descripcion: bien?.descripcion ?? 'Bien no encontrado',
      // El número vive en el bien (no en el resguardo), así que solo es válido
      // para el resguardo vigente. En los liberados no se conserva.
      numResguardo: liberado ? null : (bien?.num_resguardo ?? null),
      edificioId: bien?.edificio_id ?? null,
      edificioNombre: bien?.edificios?.nombre ?? null,
      espacioNombre: bien?.espacios?.nombre ?? null,

      usuarioId: fila.usuario_id,
      profesorNombre: fila.usuarios
        ? `${fila.usuarios.nombre} ${fila.usuarios.apellidos}`
        : 'Sin responsable',
      numProfesor: identificador?.num_profesor ?? null,
      folioSiia: identificador?.folios_siia?.folio ?? null,
      adscripcionClave: identificador?.adscripciones?.clave ?? null,
      adscripcionNombre: identificador?.adscripciones?.descripcion ?? null,
      carreraId: carrera?.id ?? null,
      carreraNombre: carrera?.nombre ?? null,
    };
  });
}

/**
 * Traduce roles.permisos.resguardos a lo que puede ver el usuario:
 *  crud / read -> todos · view_own -> solo los suyos · cualquier otro -> ninguno.
 */
export function obtenerAlcance(usuario: FilaUsuario | null): AlcanceResguardos {
  const permisos = usuario?.roles?.permisos;
  if (!permisos || typeof permisos !== 'object') return 'ninguno';
  const valor = (permisos as Record<string, unknown>)['resguardos'];
  if (valor === 'crud' || valor === 'read') return 'todos';
  if (valor === 'view_own') return 'propios';
  return 'ninguno';
}

/** ¿Puede crear, cambiar y liberar resguardos? (roles.permisos.resguardos = "crud") */
export function puedeEscribirResguardos(usuario: FilaUsuario | null): boolean {
  const permisos = usuario?.roles?.permisos;
  if (!permisos || typeof permisos !== 'object') return false;
  return (permisos as Record<string, unknown>)['resguardos'] === 'crud';
}

/**
 * Bienes que se pueden asignar: no tienen resguardo activo y no están dados de
 * baja ni reportados como perdidos.
 */
export function bienesDisponibles(datos: DatosResguardos): BienDisponible[] {
  const conResguardoActivo = new Set(
    datos.resguardos
      .filter((r) => r.activo !== false && r.fecha_liberacion === null)
      .map((r) => r.bien_id),
  );
  return datos.bienes
    .filter(
      (b) =>
        b.activo !== false &&
        b.dado_de_baja !== true &&
        b.perdido !== true &&
        !conResguardoActivo.has(b.id),
    )
    .map((b) => ({
      id: b.id,
      numInventario: b.num_inventario,
      numInventarioInterno: b.num_inventario_interno,
      descripcion: b.descripcion,
      contexto: b.contexto_resguardo === 'carrera' ? 'carrera' : 'edificio',
      edificioNombre: b.edificios?.nombre ?? null,
      espacioNombre: b.espacios?.nombre ?? null,
      responsableActualId: b.responsable_id,
      numResguardoActual: b.num_resguardo,
    }));
}

/**
 * Profesores a los que se podría asignar un bien del contexto indicado.
 * Regla de negocio: sin identificador activo en ese contexto, NO se puede asignar.
 */
export function candidatosParaContexto(
  datos: DatosResguardos,
  contexto: Contexto,
): Candidato[] {
  return datos.usuarios
    .filter((u) => u.activo !== false && u.roles?.nombre === 'profesor')
    .map((u): Candidato => {
      const ident = datos.identificadores.find(
        (i) =>
          i.usuario_id === u.id &&
          i.contexto === contexto &&
          i.activo !== false &&
          i.adscripciones !== null,
      );
      return {
        usuarioId: u.id,
        nombre: `${u.nombre} ${u.apellidos}`,
        identificador:
          ident && ident.adscripciones
            ? {
                numProfesor: ident.num_profesor,
                adscripcionClave: ident.adscripciones.clave,
                adscripcionNombre: ident.adscripciones.descripcion,
                folio: ident.folios_siia?.folio ?? null,
              }
            : null,
      };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}