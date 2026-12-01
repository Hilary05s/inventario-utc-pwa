// Operaciones que ESCRIBEN en Supabase: asignar, cambiar responsable y liberar.
//
// IMPORTANTE: desde el navegador no hay transacciones, así que cada operación se
// hace en pasos y, si un paso falla, se intenta DESHACER los anteriores:
//   1) Se "reserva" el bien con un UPDATE condicionado al responsable que se vio
//      en pantalla. Si otra persona lo cambió antes, el UPDATE no afecta ninguna
//      fila y la operación se detiene (evita asignaciones dobles).
//   2) Se cierra / crea el resguardo.
//   3) Si el paso 2 falla, se restaura el bien a como estaba.
// Si incluso el deshacer falla, el mensaje de error lo dice claramente.
import { supabase } from '../../../config/supabase';
import type { BienDisponible, ResguardoVista, ResponsableNuevo } from '../types';

interface EstadoBien {
  responsableId: number | null;
  numResguardo: string | null;
}

const ahora = () => new Date().toISOString();

function traducir(e: { message: string; code?: string }): string {
  if (e.code === '42501' || /permission denied|row-level security/i.test(e.message)) {
    return 'La base de datos no permite esta operación (faltan permisos de escritura). Pide que se apliquen.';
  }
  if (e.code === '23505') {
    return 'Ya existe un registro con ese valor único (por ejemplo, el número de resguardo). Intenta de nuevo.';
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

function conAviso(mensaje: string, restaurado: boolean, bienId: number): Error {
  return new Error(
    restaurado
      ? mensaje
      : `${mensaje} ATENCIÓN: no se pudo deshacer el cambio hecho al bien (id ${bienId}). Revisa ese bien manualmente.`,
  );
}

/** Siguiente número de resguardo: <clave de adscripción>-<núm. de profesor>-<consecutivo de 3 dígitos> */
async function siguienteNumResguardo(clave: string, numProfesor: number): Promise<string> {
  const prefijo = `${clave}-${numProfesor}-`;
  const { data, error } = await supabase
    .from('bienes')
    .select('num_resguardo')
    .like('num_resguardo', `${prefijo}%`);
  if (error) throw new Error(traducir(error));
  let maximo = 0;
  for (const fila of data ?? []) {
    const n = Number(fila.num_resguardo?.slice(prefijo.length));
    if (Number.isFinite(n) && n > maximo) maximo = n;
  }
  return `${prefijo}${String(maximo + 1).padStart(3, '0')}`;
}

async function verificarSinResguardoActivo(bienId: number): Promise<void> {
  const { data, error } = await supabase
    .from('resguardos')
    .select('id')
    .eq('bien_id', bienId)
    .eq('activo', true)
    .is('fecha_liberacion', null)
    .limit(1);
  if (error) throw new Error(traducir(error));
  if (data && data.length > 0) {
    throw new Error('Este bien ya tiene un resguardo activo. Actualiza la lista e inténtalo de nuevo.');
  }
}

/** UPDATE del bien solo si su responsable sigue siendo el esperado. */
async function actualizarBien(
  bienId: number,
  esperado: EstadoBien,
  nuevo: EstadoBien,
): Promise<void> {
  let consulta = supabase
    .from('bienes')
    .update({
      responsable_id: nuevo.responsableId,
      num_resguardo: nuevo.numResguardo,
      actualizado_en: ahora(),
    })
    .eq('id', bienId);
  consulta =
    esperado.responsableId === null
      ? consulta.is('responsable_id', null)
      : consulta.eq('responsable_id', esperado.responsableId);

  const { data, error } = await consulta.select('id');
  if (error) throw new Error(traducir(error));
  if (!data || data.length === 0) {
    throw new Error(
      'No se pudo actualizar el bien: otra persona lo modificó, su responsable no coincide con el resguardo, o faltan permisos. Actualiza la lista.',
    );
  }
}

/** Devuelve el bien a su estado anterior. Devuelve false si no se pudo. */
async function restaurarBien(bienId: number, estado: EstadoBien): Promise<boolean> {
  const { error } = await supabase
    .from('bienes')
    .update({
      responsable_id: estado.responsableId,
      num_resguardo: estado.numResguardo,
      actualizado_en: ahora(),
    })
    .eq('id', bienId);
  return !error;
}

// ---------------------------------------------------------------------------

/** Asigna un bien sin resguardo activo a un profesor. Devuelve el número de resguardo generado. */
export async function asignarResguardo(p: {
  bien: BienDisponible;
  responsable: ResponsableNuevo;
  observaciones: string;
}): Promise<string> {
  const { bien, responsable } = p;
  await verificarSinResguardoActivo(bien.id);

  const numResguardo = await siguienteNumResguardo(
    responsable.adscripcionClave,
    responsable.numProfesor,
  );
  const anterior: EstadoBien = {
    responsableId: bien.responsableActualId,
    numResguardo: bien.numResguardoActual,
  };

  await actualizarBien(bien.id, anterior, {
    responsableId: responsable.usuarioId,
    numResguardo,
  });

  const { error } = await supabase.from('resguardos').insert({
    bien_id: bien.id,
    usuario_id: responsable.usuarioId,
    activo: true,
    observaciones: combinar(p.observaciones),
  });
  if (error) {
    const ok = await restaurarBien(bien.id, anterior);
    throw conAviso(`No se pudo crear el resguardo: ${traducir(error)}`, ok, bien.id);
  }
  return numResguardo;
}

/** Cierra el resguardo actual y crea uno nuevo para otro profesor. Devuelve el nuevo número de resguardo. */
export async function cambiarResponsable(p: {
  resguardo: ResguardoVista;
  responsable: ResponsableNuevo;
  observaciones: string;
}): Promise<string> {
  const { resguardo, responsable } = p;
  if (responsable.usuarioId === resguardo.usuarioId) {
    throw new Error('El nuevo responsable debe ser distinto al actual.');
  }

  const numResguardo = await siguienteNumResguardo(
    responsable.adscripcionClave,
    responsable.numProfesor,
  );
  const anterior: EstadoBien = {
    responsableId: resguardo.usuarioId,
    numResguardo: resguardo.numResguardo,
  };

  // Paso 1: reservar el bien (solo funciona si sigue a nombre del responsable actual)
  await actualizarBien(resguardo.bienId, anterior, {
    responsableId: responsable.usuarioId,
    numResguardo,
  });

  // Paso 2: cerrar el resguardo anterior (se conserva para el historial)
  const cierre = await supabase
    .from('resguardos')
    .update({
      activo: false,
      fecha_liberacion: ahora(),
      observaciones: combinar(resguardo.observaciones, 'Liberado por cambio de responsable.'),
    })
    .eq('id', resguardo.id)
    .eq('activo', true)
    .is('fecha_liberacion', null)
    .select('id');
  if (cierre.error || !cierre.data || cierre.data.length === 0) {
    const ok = await restaurarBien(resguardo.bienId, anterior);
    throw conAviso(
      cierre.error
        ? `No se pudo cerrar el resguardo anterior: ${traducir(cierre.error)}`
        : 'El resguardo anterior ya no estaba activo. Actualiza la lista.',
      ok,
      resguardo.bienId,
    );
  }

  // Paso 3: crear el nuevo resguardo
  const alta = await supabase.from('resguardos').insert({
    bien_id: resguardo.bienId,
    usuario_id: responsable.usuarioId,
    activo: true,
    observaciones: combinar(p.observaciones),
  });
  if (alta.error) {
    // Deshacer: reabrir el resguardo anterior y restaurar el bien
    const reabierto = await supabase
      .from('resguardos')
      .update({
        activo: true,
        fecha_liberacion: null,
        observaciones: resguardo.observaciones,
      })
      .eq('id', resguardo.id);
    const bienOk = await restaurarBien(resguardo.bienId, anterior);
    throw conAviso(
      `No se pudo crear el nuevo resguardo: ${traducir(alta.error)}`,
      !reabierto.error && bienOk,
      resguardo.bienId,
    );
  }
  return numResguardo;
}

/** Cierra un resguardo activo. El bien queda sin responsable y sin número de resguardo. */
export async function liberarResguardo(p: {
  resguardo: ResguardoVista;
  observaciones: string;
}): Promise<void> {
  const { resguardo } = p;
  const anterior: EstadoBien = {
    responsableId: resguardo.usuarioId,
    numResguardo: resguardo.numResguardo,
  };

  await actualizarBien(resguardo.bienId, anterior, {
    responsableId: null,
    numResguardo: null,
  });

  const cierre = await supabase
    .from('resguardos')
    .update({
      activo: false,
      fecha_liberacion: ahora(),
      observaciones: combinar(resguardo.observaciones, p.observaciones),
    })
    .eq('id', resguardo.id)
    .eq('activo', true)
    .is('fecha_liberacion', null)
    .select('id');
  if (cierre.error || !cierre.data || cierre.data.length === 0) {
    const ok = await restaurarBien(resguardo.bienId, anterior);
    throw conAviso(
      cierre.error
        ? `No se pudo liberar el resguardo: ${traducir(cierre.error)}`
        : 'El resguardo ya no estaba activo. Actualiza la lista.',
      ok,
      resguardo.bienId,
    );
  }
}