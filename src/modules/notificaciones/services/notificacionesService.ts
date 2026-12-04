// Lectura de las notificaciones del usuario que inició sesión y marcado como leídas.
// Las crean otros módulos (inventario, préstamos); aquí solo se consultan y se marcan.
// Todas las consultas filtran por destinatario_id además de lo que haga la base (RLS),
// para que nadie vea ni marque notificaciones ajenas aunque las reglas estén incompletas.
import { supabase } from '../../../config/supabase';
import type { FiltrosNotificaciones, Notificacion } from '../types';

const LIMITE_POR_DEFECTO = 50;

/** "No leída" incluye las filas viejas donde `leida` quedó en null. */
const FILTRO_NO_LEIDA = 'leida.is.null,leida.eq.false';

function traducir(e: { message: string; code?: string }): string {
  if (e.code === '42501' || /permission denied|row-level security/i.test(e.message)) {
    return 'La base de datos no permite esta operación con tus notificaciones (faltan permisos). Pide que se apliquen.';
  }
  if (/failed to fetch|network/i.test(e.message)) {
    return 'No hay conexión con el servidor. Intenta de nuevo en un momento.';
  }
  return e.message;
}

type FilaConPrestamo = {
  id: number;
  tipo: string;
  titulo: string;
  mensaje: string;
  leida: boolean | null;
  fecha_leida: string | null;
  fecha_hora_registro: string | null;
  prestamo_id: number | null;
  prestamos: { folio: string | null } | null;
};

function aVista(f: FilaConPrestamo): Notificacion {
  return {
    id: f.id,
    tipo: f.tipo,
    titulo: f.titulo,
    mensaje: f.mensaje,
    leida: f.leida === true,
    fechaLeida: f.fecha_leida,
    fechaRegistro: f.fecha_hora_registro,
    prestamoId: f.prestamo_id,
    prestamoFolio: f.prestamos?.folio ?? null,
  };
}

/** Notificaciones del usuario, de la más reciente a la más antigua. */
export async function listarNotificaciones(
  usuarioId: number,
  filtros: FiltrosNotificaciones = {},
): Promise<Notificacion[]> {
  const limite = filtros.limite ?? LIMITE_POR_DEFECTO;
  const desde = filtros.desplazamiento ?? 0;
  let consulta = supabase
    .from('notificaciones')
    .select('id, tipo, titulo, mensaje, leida, fecha_leida, fecha_hora_registro, prestamo_id, prestamos(folio)')
    .eq('destinatario_id', usuarioId);
  if (filtros.soloNoLeidas) consulta = consulta.or(FILTRO_NO_LEIDA);
  if (filtros.tipo) consulta = consulta.eq('tipo', filtros.tipo);

  const { data, error } = await consulta
    .order('fecha_hora_registro', { ascending: false, nullsFirst: false })
    .order('id', { ascending: false })
    .range(desde, desde + limite - 1);
  if (error) throw new Error(traducir(error));
  return (data ?? []).map((f) => aVista(f as FilaConPrestamo));
}

/** Cuántas notificaciones sin leer tiene el usuario (para la campana del menú). */
export async function contarNoLeidas(usuarioId: number): Promise<number> {
  const { count, error } = await supabase
    .from('notificaciones')
    .select('id', { count: 'exact', head: true })
    .eq('destinatario_id', usuarioId)
    .or(FILTRO_NO_LEIDA);
  if (error) throw new Error(traducir(error));
  return count ?? 0;
}

/** Marca una notificación como leída. No hace nada si ya lo estaba o no es del usuario. */
export async function marcarLeida(usuarioId: number, notificacionId: number): Promise<void> {
  const { error } = await supabase
    .from('notificaciones')
    .update({ leida: true, fecha_leida: new Date().toISOString() })
    .eq('id', notificacionId)
    .eq('destinatario_id', usuarioId)
    .or(FILTRO_NO_LEIDA);
  if (error) throw new Error(traducir(error));
}

/** Marca como leídas todas las notificaciones pendientes del usuario. Devuelve cuántas cambiaron. */
export async function marcarTodasLeidas(usuarioId: number): Promise<number> {
  const { data, error } = await supabase
    .from('notificaciones')
    .update({ leida: true, fecha_leida: new Date().toISOString() })
    .eq('destinatario_id', usuarioId)
    .or(FILTRO_NO_LEIDA)
    .select('id');
  if (error) throw new Error(traducir(error));
  return data?.length ?? 0;
}
