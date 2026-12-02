// Operaciones que ESCRIBEN en Supabase: crear, activar, devolver, cancelar y marcar vencidos.
//
// IMPORTANTE: desde el navegador no hay transacciones, así que cada operación se hace
// en pasos y, si un paso falla, se intenta DESHACER los anteriores:
//   - Al mover un bien se usa un UPDATE condicionado al estado que se vio en pantalla;
//     si otra persona lo cambió antes, no se afecta ninguna fila y la operación se detiene.
//   - Si algo falla a medias, los bienes se devuelven a como estaban.
//   - El historial de movimientos (movimientos_internos) se guarda al final: si falla,
//     el préstamo queda bien y se avisa con una advertencia.
// Si incluso el deshacer falla, el mensaje de error lo dice claramente.
import { supabase } from '../../../config/supabase';
import type {
  CondicionBien,
  FilaBienPrestable,
  FilaEspacio,
  FilaResguardoActivo,
  FilaUsuario,
  MotivoMovimiento,
  PrestamoVista,
} from '../types';
import { etiquetaCondicion } from '../utils';

interface EstadoBien {
  espacioId: number | null;
  edificioId: number;
  responsableId: number | null;
}

const ahora = () => new Date().toISOString();

function traducir(e: { message: string; code?: string }): string {
  if (e.code === '42501' || /permission denied|row-level security/i.test(e.message)) {
    return 'La base de datos no permite esta operación (faltan permisos de escritura). Pide que se apliquen.';
  }
  if (e.code === '23505') {
    return 'Ya existe un registro con ese valor único (por ejemplo, el folio). Intenta de nuevo.';
  }
  return e.message;
}

function combinar(...partes: (string | null | undefined)[]): string | null {
  const texto = partes
    .map((p) => p?.trim())
    .filter((p): p is string => !!p)
    .join(' · ');
  return texto === '' ? null : texto;
}

// --- Lecturas de comprobación (siempre contra la base, no contra lo que hay en pantalla) ---

interface BienActual {
  id: number;
  descripcion: string;
  espacio_id: number | null;
  edificio_id: number;
  responsable_id: number | null;
}

async function leerBienes(ids: number[]): Promise<BienActual[]> {
  const { data, error } = await supabase
    .from('bienes')
    .select('id,descripcion,espacio_id,edificio_id,responsable_id')
    .in('id', ids);
  if (error) throw new Error(traducir(error));
  if (!data || data.length !== ids.length) {
    throw new Error('No se encontraron todos los bienes del préstamo. Actualiza la lista.');
  }
  return data;
}

// Se concatena para que Supabase no intente validar el texto como tipo (lleva un filtro anidado)
const SELECT_ABIERTOS = 'bien_id,prestamo_id,' + 'prestamos!inner(estado)';

/** Verifica que ningún bien esté ya en otro préstamo pendiente, activo o vencido. */
async function verificarSinOtroPrestamoAbierto(
  bienIds: number[],
  excluirPrestamoId: number | null,
): Promise<void> {
  const { data, error } = await supabase
    .from('prestamo_bienes')
    .select(SELECT_ABIERTOS)
    .in('bien_id', bienIds)
    .in('prestamos.estado', ['pendiente', 'activo', 'vencido']);
  if (error) throw new Error(traducir(error));
  const filas = (data ?? []) as unknown as { bien_id: number; prestamo_id: number }[];
  if (filas.some((f) => f.prestamo_id !== excluirPrestamoId)) {
    throw new Error(
      'Alguno de los bienes ya está en otro préstamo pendiente, activo o vencido. Actualiza la lista.',
    );
  }
}

/** Siguiente folio: PRE-<año>-<consecutivo de 4 dígitos>. La base exige que sea único. */
async function siguienteFolio(): Promise<string> {
  const prefijo = `PRE-${new Date().getFullYear()}-`;
  const { data, error } = await supabase
    .from('prestamos')
    .select('folio')
    .like('folio', `${prefijo}%`);
  if (error) throw new Error(traducir(error));
  let maximo = 0;
  for (const fila of data ?? []) {
    const n = Number(fila.folio.slice(prefijo.length));
    if (Number.isFinite(n) && n > maximo) maximo = n;
  }
  return `${prefijo}${String(maximo + 1).padStart(4, '0')}`;
}

// --- Cambios a los bienes (con reversión) ---

/** UPDATE del bien solo si su responsable (y espacio, si se indica) siguen siendo los esperados. */
async function actualizarBien(
  bienId: number,
  esperado: { responsableId: number | null; espacioId?: number | null },
  nuevo: EstadoBien,
): Promise<void> {
  let consulta = supabase
    .from('bienes')
    .update({
      espacio_id: nuevo.espacioId,
      edificio_id: nuevo.edificioId,
      responsable_id: nuevo.responsableId,
      actualizado_en: ahora(),
    })
    .eq('id', bienId);
  consulta =
    esperado.responsableId === null
      ? consulta.is('responsable_id', null)
      : consulta.eq('responsable_id', esperado.responsableId);
  if (esperado.espacioId !== undefined) {
    consulta =
      esperado.espacioId === null
        ? consulta.is('espacio_id', null)
        : consulta.eq('espacio_id', esperado.espacioId);
  }
  const { data, error } = await consulta.select('id');
  if (error) throw new Error(traducir(error));
  if (!data || data.length === 0) {
    throw new Error(
      'No se pudo actualizar un bien: otra persona lo modificó o faltan permisos. Actualiza la lista.',
    );
  }
}

async function restaurarBien(bienId: number, estado: EstadoBien): Promise<boolean> {
  const { error } = await supabase
    .from('bienes')
    .update({
      espacio_id: estado.espacioId,
      edificio_id: estado.edificioId,
      responsable_id: estado.responsableId,
      actualizado_en: ahora(),
    })
    .eq('id', bienId);
  return !error;
}

interface Hecho {
  bienId: number;
  anterior: EstadoBien;
}

/** Devuelve los bienes ya cambiados a su estado anterior. true = todo se pudo deshacer. */
async function revertir(hechos: Hecho[]): Promise<boolean> {
  let todoBien = true;
  for (const h of hechos) {
    if (!(await restaurarBien(h.bienId, h.anterior))) todoBien = false;
  }
  return todoBien;
}

function conAviso(mensaje: string, deshecho: boolean): Error {
  return new Error(
    deshecho
      ? mensaje
      : `${mensaje} ATENCIÓN: no se pudo deshacer por completo el cambio hecho a los bienes. Revisa su ubicación y responsable manualmente.`,
  );
}

/** Mueve todos los bienes; si alguno falla, devuelve los ya movidos y lanza el error. */
async function moverBienes(
  actuales: BienActual[],
  nuevoDe: (actual: BienActual) => EstadoBien,
  esperarEspacio: boolean,
): Promise<Hecho[]> {
  const hechos: Hecho[] = [];
  for (const a of actuales) {
    const anterior: EstadoBien = {
      espacioId: a.espacio_id,
      edificioId: a.edificio_id,
      responsableId: a.responsable_id,
    };
    try {
      await actualizarBien(
        a.id,
        esperarEspacio
          ? { responsableId: a.responsable_id, espacioId: a.espacio_id }
          : { responsableId: a.responsable_id },
        nuevoDe(a),
      );
      hechos.push({ bienId: a.id, anterior });
    } catch (e) {
      const deshecho = await revertir(hechos);
      throw conAviso(e instanceof Error ? e.message : 'Error desconocido', deshecho);
    }
  }
  return hechos;
}

// ---------------------------------------------------------------------------
// CREAR (préstamo administrativo, queda "pendiente")
// ---------------------------------------------------------------------------

export interface NuevoPrestamoAdministrativo {
  motivo: MotivoMovimiento;
  solicitanteId: number;
  receptorId: number | null;
  origen: FilaEspacio;
  bienes: { bien: FilaBienPrestable; condicionSalida: CondicionBien }[];
  destino:
    | { tipo: 'interno'; espacio: FilaEspacio }
    | { tipo: 'externo'; descripcion: string; responsableExterno: string };
  /** AAAA-MM-DD */
  fechaDevolucionEst: string;
  observaciones: string;
}

/** Crea un préstamo administrativo como PENDIENTE. Devuelve el folio generado. */
export async function crearPrestamoAdministrativo(n: NuevoPrestamoAdministrativo): Promise<string> {
  if (n.bienes.length === 0) throw new Error('Selecciona al menos un bien.');
  if (n.destino.tipo === 'interno' && n.destino.espacio.id === n.origen.id) {
    throw new Error('El espacio de destino debe ser distinto al de origen.');
  }
  if (
    n.destino.tipo === 'externo' &&
    (n.destino.descripcion.trim() === '' || n.destino.responsableExterno.trim() === '')
  ) {
    throw new Error('Para un destino externo indica la descripción y el responsable externo.');
  }
  const hoy = new Date().toLocaleDateString('en-CA');
  if (n.fechaDevolucionEst < hoy) {
    throw new Error('La fecha estimada de devolución no puede ser anterior a hoy.');
  }

  // Comprobaciones contra la base
  const ids = n.bienes.map((b) => b.bien.id);
  const actuales = await leerBienes(ids);
  if (actuales.some((a) => a.espacio_id !== n.origen.id)) {
    throw new Error('Alguno de los bienes ya no está en el espacio de origen. Actualiza la lista.');
  }
  await verificarSinOtroPrestamoAbierto(ids, null);

  // Insertar el préstamo (si el folio choca con otro, se reintenta con el siguiente)
  let id = 0;
  let folio = '';
  for (let intento = 0; intento < 3; intento++) {
    folio = await siguienteFolio();
    const { data, error } = await supabase
      .from('prestamos')
      .insert({
        folio,
        tipo_prestamo: 'administrativo',
        motivo_movimiento: n.motivo,
        solicitante_id: n.solicitanteId,
        receptor_id: n.receptorId,
        espacio_origen_id: n.origen.id,
        espacio_destino_id: n.destino.tipo === 'interno' ? n.destino.espacio.id : null,
        edificio_destino_id: n.destino.tipo === 'interno' ? n.destino.espacio.edificio_id : null,
        destino_externo: n.destino.tipo === 'externo',
        destino_descripcion: n.destino.tipo === 'externo' ? n.destino.descripcion.trim() : null,
        responsable_externo: n.destino.tipo === 'externo' ? n.destino.responsableExterno.trim() : null,
        fecha_devolucion_est: n.fechaDevolucionEst,
        estado: 'pendiente',
        observaciones: combinar(n.observaciones),
      })
      .select('id,folio')
      .single();
    if (!error && data) {
      id = data.id;
      break;
    }
    if (error && error.code !== '23505') throw new Error(traducir(error));
    if (intento === 2) throw new Error('No se pudo generar un folio único. Intenta de nuevo.');
  }

  // Insertar los bienes del préstamo
  const { error } = await supabase.from('prestamo_bienes').insert(
    n.bienes.map((b) => ({
      prestamo_id: id,
      bien_id: b.bien.id,
      cantidad: 1,
      condicion_salida: b.condicionSalida,
    })),
  );
  if (error) {
    // No se puede borrar desde la app: el préstamo se deja CANCELADO para que no estorbe
    await supabase
      .from('prestamos')
      .update({ estado: 'cancelado', observaciones: 'Cancelado automáticamente: no se pudieron registrar los bienes.' })
      .eq('id', id);
    throw new Error(
      `No se pudieron registrar los bienes del préstamo ${folio}: ${traducir(error)} El préstamo quedó cancelado.`,
    );
  }
  return folio;
}


// ---------------------------------------------------------------------------
// SOLICITUD ENTRE PROFESORES (queda "pendiente") + NOTIFICACIONES
// ---------------------------------------------------------------------------

export interface NuevaSolicitudEntreProfesores {
  solicitante: { id: number; nombre: string };
  bien: FilaBienPrestable;
  /** Profesor responsable del bien (el del resguardo vigente) */
  receptor: { id: number; nombre: string };
  destino: FilaEspacio;
  /** AAAA-MM-DD */
  fechaDevolucionEst: string;
  motivo: string;
  lugarEntrega: string;
  /** Usuarios del sistema: de aquí salen los destinatarios de las notificaciones */
  usuarios: FilaUsuario[];
}

export interface ResultadoSolicitud {
  folio: string;
  advertencias: string[];
}

function fechaLegible(aaaammdd: string): string {
  const [anio, mes, dia] = aaaammdd.split('-');
  return `${dia}/${mes}/${anio}`;
}

/**
 * Registra una solicitud de préstamo entre profesores como PENDIENTE y avisa:
 *   secretaria    -> tipo "prestamo_entre_profesores" (debe gestionarla)
 *   administrador -> tipo "nuevo_prestamo" (informativa)
 *   director      -> tipo "aviso_director" (solo para su conocimiento, sin autorizar)
 * Si las notificaciones fallan, la solicitud queda registrada y se devuelve una advertencia.
 */
export async function crearSolicitudEntreProfesores(
  n: NuevaSolicitudEntreProfesores,
): Promise<ResultadoSolicitud> {
  const { bien } = n;
  if (n.solicitante.id === n.receptor.id) {
    throw new Error('El solicitante y el profesor responsable del bien deben ser distintos.');
  }
  if (bien.espacio_id === null) throw new Error('El bien no tiene un espacio de origen.');
  if (n.destino.id === bien.espacio_id) {
    throw new Error('El espacio de destino debe ser distinto al de origen.');
  }
  if (n.motivo.trim() === '') throw new Error('Escribe el motivo de la solicitud.');
  if (n.fechaDevolucionEst < new Date().toLocaleDateString('en-CA')) {
    throw new Error('La fecha estimada de devolución no puede ser anterior a hoy.');
  }

  // Comprobaciones contra la base
  const [actual] = await leerBienes([bien.id]);
  if (actual.espacio_id !== bien.espacio_id) {
    throw new Error('El bien cambió de lugar. Actualiza la lista.');
  }
  const resg = await supabase
    .from('resguardos')
    .select('usuario_id')
    .eq('bien_id', bien.id)
    .eq('activo', true)
    .is('fecha_liberacion', null);
  if (resg.error) throw new Error(traducir(resg.error));
  if (!resg.data || resg.data.length === 0 || resg.data[0].usuario_id !== n.receptor.id) {
    throw new Error('El bien ya no está a cargo de ese profesor. Actualiza la lista.');
  }
  await verificarSinOtroPrestamoAbierto([bien.id], null);

  // Insertar el préstamo (si el folio choca con otro, se reintenta con el siguiente)
  let id = 0;
  let folio = '';
  for (let intento = 0; intento < 3; intento++) {
    folio = await siguienteFolio();
    const { data, error } = await supabase
      .from('prestamos')
      .insert({
        folio,
        tipo_prestamo: 'entre_profesores',
        motivo_movimiento: 'prestamo',
        solicitante_id: n.solicitante.id,
        receptor_id: n.receptor.id,
        espacio_origen_id: bien.espacio_id,
        espacio_destino_id: n.destino.id,
        edificio_destino_id: n.destino.edificio_id,
        destino_externo: false,
        lugar_entrega: combinar(n.lugarEntrega),
        fecha_devolucion_est: n.fechaDevolucionEst,
        estado: 'pendiente',
        observaciones: n.motivo.trim(),
      })
      .select('id,folio')
      .single();
    if (!error && data) {
      id = data.id;
      break;
    }
    if (error && error.code !== '23505') throw new Error(traducir(error));
    if (intento === 2) throw new Error('No se pudo generar un folio único. Intenta de nuevo.');
  }

  const detalle = await supabase.from('prestamo_bienes').insert({
    prestamo_id: id,
    bien_id: bien.id,
    cantidad: 1,
    condicion_salida: bien.estado,
  });
  if (detalle.error) {
    await supabase
      .from('prestamos')
      .update({ estado: 'cancelado', observaciones: 'Cancelado automáticamente: no se pudo registrar el bien.' })
      .eq('id', id);
    throw new Error(
      `No se pudo registrar el bien de la solicitud ${folio}: ${traducir(detalle.error)} La solicitud quedó cancelada.`,
    );
  }

  // Notificaciones (si fallan, la solicitud ya quedó registrada)
  const advertencias: string[] = [];
  const resumen =
    `${n.solicitante.nombre} solicita "${bien.descripcion}" (${bien.num_inventario ?? bien.num_inventario_interno}), ` +
    `a cargo de ${n.receptor.nombre}. Destino: ${n.destino.nombre}. ` +
    `Devolución estimada: ${fechaLegible(n.fechaDevolucionEst)}. Motivo: ${n.motivo.trim()}`;

  const filas = n.usuarios
    .filter((u) => u.activo !== false)
    .flatMap((u) => {
      switch (u.roles?.nombre) {
        case 'secretaria':
          return [{
            prestamo_id: id,
            destinatario_id: u.id,
            tipo: 'prestamo_entre_profesores',
            titulo: `Nueva solicitud de préstamo ${folio}`,
            mensaje: `${resumen}. Revísala para gestionarla e imprimir el formato.`,
          }];
        case 'administrador':
          return [{
            prestamo_id: id,
            destinatario_id: u.id,
            tipo: 'nuevo_prestamo',
            titulo: `Solicitud de préstamo ${folio} (informativa)`,
            mensaje: `Para su información. ${resumen}.`,
          }];
        case 'director':
          return [{
            prestamo_id: id,
            destinatario_id: u.id,
            tipo: 'aviso_director',
            titulo: `Aviso: solicitud de préstamo ${folio}`,
            mensaje: `Para su conocimiento; no requiere su autorización. ${resumen}.`,
          }];
        default:
          return [];
      }
    });

  if (filas.length === 0) {
    advertencias.push(
      'La solicitud se registró, pero no hay usuarios activos con rol de secretaria, administrador o director a quienes avisar.',
    );
  } else {
    const avisos = await supabase.from('notificaciones').insert(filas);
    if (avisos.error) {
      advertencias.push(
        `La solicitud se registró, pero no se pudieron crear las notificaciones: ${traducir(avisos.error)}`,
      );
    }
  }
  return { folio, advertencias };
}

// ---------------------------------------------------------------------------
// ACTIVAR (pendiente -> activo): los bienes salen al destino
// ---------------------------------------------------------------------------

/** Activa un préstamo pendiente. Devuelve advertencias (por ejemplo, si no se pudo guardar el historial). */
export async function activarPrestamo(
  p: PrestamoVista,
  espacios: FilaEspacio[],
): Promise<string[]> {
  if (p.estado !== 'pendiente') throw new Error('Solo se puede activar un préstamo pendiente.');
  if (p.origenId === null) throw new Error('El préstamo no tiene espacio de origen.');
  if (p.bienes.length === 0) throw new Error('El préstamo no tiene bienes.');

  const destino = p.destinoExterno ? null : (espacios.find((e) => e.id === p.destinoId) ?? null);
  if (!p.destinoExterno && !destino) {
    throw new Error('El préstamo no tiene un espacio de destino válido.');
  }
  // Quién queda como responsable mientras dura el préstamo:
  //  - destino externo                 -> el solicitante
  //  - préstamo ENTRE PROFESORES       -> el solicitante (el "receptor" guardado es el dueño del bien)
  //  - administrativo con receptor     -> el receptor; sin receptor -> el solicitante
  const nuevoResponsable =
    p.destinoExterno || p.tipo === 'entre_profesores'
      ? p.solicitanteId
      : (p.receptorId ?? p.solicitanteId);

  const ids = p.bienes.map((b) => b.bienId);
  const actuales = await leerBienes(ids);
  const fuera = actuales.find((a) => a.espacio_id !== p.origenId);
  if (fuera) {
    throw new Error(`El bien "${fuera.descripcion}" ya no está en el espacio de origen. Actualiza la lista.`);
  }
  await verificarSinOtroPrestamoAbierto(ids, p.id);

  // Paso 1: mover los bienes
  const hechos = await moverBienes(
    actuales,
    (a) => ({
      espacioId: destino ? destino.id : null,
      edificioId: destino ? destino.edificio_id : a.edificio_id,
      responsableId: nuevoResponsable,
    }),
    true,
  );

  // Paso 2: pasar el préstamo a activo (solo si sigue pendiente)
  const cambio = await supabase
    .from('prestamos')
    .update({ estado: 'activo', fecha_prestamo: ahora() })
    .eq('id', p.id)
    .eq('estado', 'pendiente')
    .select('id');
  if (cambio.error || !cambio.data || cambio.data.length === 0) {
    const deshecho = await revertir(hechos);
    throw conAviso(
      cambio.error
        ? `No se pudo activar el préstamo: ${traducir(cambio.error)}`
        : 'El préstamo ya no estaba pendiente. Actualiza la lista.',
      deshecho,
    );
  }

  // Paso 3: historial de movimientos (si falla, el préstamo queda bien y se avisa)
  const advertencias: string[] = [];
  const historial = await supabase.from('movimientos_internos').insert(
    actuales.map((a) => ({
      bien_id: a.id,
      espacio_origen_id: p.origenId,
      espacio_destino_id: destino ? destino.id : null,
      usuario_id: p.solicitanteId,
      motivo: `Préstamo ${p.folio}: salida`,
      fecha_movimiento: ahora(),
    })),
  );
  if (historial.error) {
    advertencias.push(
      `El préstamo se activó, pero no se pudo guardar el historial de movimientos: ${traducir(historial.error)}`,
    );
  }
  return advertencias;
}

/**
 * Avisa a la(s) secretaria(s) que el formato de un préstamo ENTRE PROFESORES ya está listo
 * para imprimir y firmar (tipo "formato_secretaria"). Se llama después de activar.
 * Devuelve advertencias: si falla, el préstamo ya quedó activo y no se deshace nada.
 */
export async function avisarFormatoSecretaria(
  p: PrestamoVista,
  usuarios: FilaUsuario[],
): Promise<string[]> {
  if (p.tipo !== 'entre_profesores') return [];
  const secretarias = usuarios.filter((u) => u.activo !== false && u.roles?.nombre === 'secretaria');
  if (secretarias.length === 0) {
    return ['No hay una secretaria activa a quien avisar que el formato está listo.'];
  }
  const bienes = p.bienes.map((b) => b.descripcion).join(', ');
  const { error } = await supabase.from('notificaciones').insert(
    secretarias.map((u) => ({
      prestamo_id: p.id,
      destinatario_id: u.id,
      tipo: 'formato_secretaria',
      titulo: `Formato listo para imprimir: préstamo ${p.folio}`,
      mensaje:
        `El préstamo ${p.folio} (${bienes}) ya está activo. Descarga el formato de préstamo ` +
        `desde el detalle, imprímelo y recaba las firmas de ${p.solicitanteNombre}` +
        `${p.receptorNombre ? ` y de ${p.receptorNombre}` : ''}.`,
    })),
  );
  return error
    ? [`El préstamo se activó, pero no se pudo avisar a la secretaría: ${traducir(error)}`]
    : [];
}

// ---------------------------------------------------------------------------
// DEVOLVER (activo/vencido -> devuelto): los bienes regresan al origen
// ---------------------------------------------------------------------------

/**
 * Registra la devolución. Cada bien regresa al espacio de origen del préstamo y a su
 * responsable según el resguardo vigente (si no tiene resguardo, queda sin responsable).
 */
export async function registrarDevolucion(
  p: PrestamoVista,
  espacios: FilaEspacio[],
  condiciones: Record<number, CondicionBien>,
  observaciones: string,
): Promise<string[]> {
  if (p.estado !== 'activo' && p.estado !== 'vencido') {
    throw new Error('Solo se puede devolver un préstamo activo o vencido.');
  }
  const origen = espacios.find((e) => e.id === p.origenId) ?? null;
  if (!origen) throw new Error('No se encontró el espacio de origen del préstamo.');
  if (p.bienes.some((b) => !condiciones[b.id])) {
    throw new Error('Indica la condición de retorno de todos los bienes.');
  }

  const ids = p.bienes.map((b) => b.bienId);
  const actuales = await leerBienes(ids);

  // Responsable de retorno: el del resguardo vigente de cada bien
  const resg = await supabase
    .from('resguardos')
    .select('bien_id,usuario_id')
    .in('bien_id', ids)
    .eq('activo', true)
    .is('fecha_liberacion', null);
  if (resg.error) throw new Error(traducir(resg.error));
  const responsables = new Map<number, number>(
    ((resg.data ?? []) as FilaResguardoActivo[]).map((r) => [r.bien_id, r.usuario_id]),
  );

  // Paso 1: regresar los bienes al origen
  const hechos = await moverBienes(
    actuales,
    (a) => ({
      espacioId: origen.id,
      edificioId: origen.edificio_id,
      responsableId: responsables.get(a.id) ?? null,
    }),
    false,
  );

  // Paso 2: condición de retorno de cada bien
  for (const b of p.bienes) {
    const r = await supabase
      .from('prestamo_bienes')
      .update({ condicion_retorno: condiciones[b.id] })
      .eq('id', b.id);
    if (r.error) {
      const deshecho = await revertir(hechos);
      throw conAviso(`No se pudo guardar la condición de retorno: ${traducir(r.error)}`, deshecho);
    }
  }

  // Paso 3: pasar el préstamo a devuelto (solo si sigue activo o vencido)
  const cambio = await supabase
    .from('prestamos')
    .update({
      estado: 'devuelto',
      fecha_devolucion_real: ahora(),
      observaciones: combinar(p.observaciones, observaciones),
    })
    .eq('id', p.id)
    .in('estado', ['activo', 'vencido'])
    .select('id');
  if (cambio.error || !cambio.data || cambio.data.length === 0) {
    const deshecho = await revertir(hechos);
    await supabase
      .from('prestamo_bienes')
      .update({ condicion_retorno: null })
      .in('id', p.bienes.map((b) => b.id));
    throw conAviso(
      cambio.error
        ? `No se pudo registrar la devolución: ${traducir(cambio.error)}`
        : 'El préstamo ya no estaba activo. Actualiza la lista.',
      deshecho,
    );
  }

  // Paso 4: historial de movimientos
  const advertencias: string[] = [];
  const historial = await supabase.from('movimientos_internos').insert(
    actuales.map((a) => ({
      bien_id: a.id,
      espacio_origen_id: p.destinoExterno ? null : p.destinoId,
      espacio_destino_id: origen.id,
      usuario_id: p.solicitanteId,
      motivo: `Devolución ${p.folio}`,
      fecha_movimiento: ahora(),
    })),
  );
  if (historial.error) {
    advertencias.push(
      `La devolución se registró, pero no se pudo guardar el historial de movimientos: ${traducir(historial.error)}`,
    );
  }
  return advertencias;
}

// ---------------------------------------------------------------------------
// CANCELAR (solo pendientes) y MARCAR VENCIDOS
// ---------------------------------------------------------------------------

/** Cancela un préstamo pendiente (todavía no salió ningún bien, así que no se mueve nada). */
export async function cancelarPrestamo(p: PrestamoVista, motivo: string): Promise<void> {
  if (p.estado !== 'pendiente') throw new Error('Solo se puede cancelar un préstamo pendiente.');
  const { data, error } = await supabase
    .from('prestamos')
    .update({
      estado: 'cancelado',
      observaciones: combinar(p.observaciones, motivo.trim() === '' ? 'Cancelado' : `Cancelado: ${motivo}`),
    })
    .eq('id', p.id)
    .eq('estado', 'pendiente')
    .select('id');
  if (error) throw new Error(traducir(error));
  if (!data || data.length === 0) {
    throw new Error('El préstamo ya no estaba pendiente. Actualiza la lista.');
  }
}

/**
 * Guarda como "vencido" los préstamos activos cuya fecha estimada ya pasó y avisa a los
 * involucrados. Devuelve cuántos se marcaron y las advertencias (por ejemplo, si no se
 * pudieron crear las notificaciones: el cambio de estado ya quedó hecho y no se deshace).
 */
export async function marcarVencidos(
  prestamos: PrestamoVista[],
  usuarios: FilaUsuario[],
  actorId: number | null,
): Promise<{ marcados: number; advertencias: string[] }> {
  if (prestamos.length === 0) return { marcados: 0, advertencias: [] };
  const { data, error } = await supabase
    .from('prestamos')
    .update({ estado: 'vencido' })
    .in('id', prestamos.map((p) => p.id))
    .eq('estado', 'activo')
    .select('id');
  if (error) throw new Error(traducir(error));

  // Solo se avisa de los que realmente se marcaron (otra persona pudo cambiarlos antes)
  const idsMarcados = new Set((data ?? []).map((f: { id: number }) => f.id));
  const marcados = prestamos.filter((p) => idsMarcados.has(p.id));
  const advertencias: string[] = [];
  for (const p of marcados) {
    advertencias.push(...(await avisarVencido(p, usuarios, actorId)));
  }
  return { marcados: marcados.length, advertencias: [...new Set(advertencias)] };
}

// ---------------------------------------------------------------------------
// NOTIFICACIONES DE DEVOLUCIÓN Y VENCIDO
// ---------------------------------------------------------------------------
// Destinatarios (se evita avisarle a quien hizo la acción, y nadie recibe dos veces):
//   devuelto: secretaria y administrador; en entre profesores, también el profesor
//             responsable del bien (el dueño del resguardo).
//   vencido:  secretaria, administrador y el solicitante; en entre profesores, también
//             el profesor responsable del bien.
// Las notificaciones son informativas: si fallan, la operación ya quedó hecha.

function idsConRol(usuarios: FilaUsuario[], roles: string[]): number[] {
  return usuarios
    .filter((u) => u.activo !== false && roles.includes(u.roles?.nombre ?? ''))
    .map((u) => u.id);
}

async function insertarAvisos(
  prestamoId: number,
  destinatarios: number[],
  actorId: number | null,
  tipo: 'prestamo_devuelto' | 'prestamo_vencido',
  titulo: string,
  mensaje: string,
): Promise<string[]> {
  const ids = [...new Set(destinatarios)].filter((id) => id !== actorId);
  if (ids.length === 0) return [];
  const { error } = await supabase.from('notificaciones').insert(
    ids.map((destinatarioId) => ({
      prestamo_id: prestamoId,
      destinatario_id: destinatarioId,
      tipo,
      titulo,
      mensaje,
    })),
  );
  return error ? [`No se pudieron crear las notificaciones: ${traducir(error)}`] : [];
}

function nombresBienes(p: PrestamoVista): string {
  return p.bienes.map((b) => b.descripcion).join(', ');
}

/** Avisa que un préstamo fue devuelto. `condiciones` es la condición de retorno por cada línea del préstamo. */
export async function avisarDevolucion(
  p: PrestamoVista,
  usuarios: FilaUsuario[],
  actorId: number | null,
  condiciones: Record<number, CondicionBien>,
): Promise<string[]> {
  const destinatarios = idsConRol(usuarios, ['secretaria', 'administrador']);
  if (p.tipo === 'entre_profesores' && p.receptorId !== null) destinatarios.push(p.receptorId);

  const retorno = p.bienes
    .map((b) => `${b.descripcion}: ${etiquetaCondicion(condiciones[b.id] ?? null)}`)
    .join('; ');
  const hoy = fechaLegible(new Date().toLocaleDateString('en-CA'));
  return insertarAvisos(
    p.id,
    destinatarios,
    actorId,
    'prestamo_devuelto',
    `Préstamo ${p.folio} devuelto`,
    `El préstamo ${p.folio} de ${p.solicitanteNombre} fue devuelto el ${hoy} a ${p.origenTexto}. ` +
      `Condición de retorno: ${retorno}.`,
  );
}

/** Avisa que un préstamo pasó a vencido. */
async function avisarVencido(
  p: PrestamoVista,
  usuarios: FilaUsuario[],
  actorId: number | null,
): Promise<string[]> {
  const destinatarios = [...idsConRol(usuarios, ['secretaria', 'administrador']), p.solicitanteId];
  if (p.tipo === 'entre_profesores' && p.receptorId !== null) destinatarios.push(p.receptorId);

  return insertarAvisos(
    p.id,
    destinatarios,
    actorId,
    'prestamo_vencido',
    `Préstamo ${p.folio} vencido`,
    `El préstamo ${p.folio} (${nombresBienes(p)}), a nombre de ${p.solicitanteNombre}, ` +
      `debía devolverse el ${fechaLegible(p.fechaDevolucionEst)} y sigue sin devolverse. ` +
      `Destino: ${p.destinoTexto}.`,
  );
}
