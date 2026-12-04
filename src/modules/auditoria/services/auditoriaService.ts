// Consulta de solo lectura del historial de auditoría (tabla historial_auditoria),
// que llenan los triggers de supabase/sql/auditoria_triggers.sql.
// Filtros y paginación se resuelven en el servidor: nunca se descarga el historial completo.
import { supabase } from '../../../config/supabase';
import type { Json } from '../../../types/database.types';
import { SIN_USUARIO, type FiltrosAuditoria, type OpcionUsuario, type PaginaAuditoria } from '../types';
import { rangoFechas } from '../utils';

function traducir(e: { message: string; code?: string }): string {
  if (e.code === '42501' || /permission denied|row-level security/i.test(e.message)) {
    return 'La base de datos no permite consultar el historial de auditoría con tu usuario (faltan permisos de lectura).';
  }
  if (/failed to fetch|network/i.test(e.message)) {
    return 'No hay conexión con el servidor. La auditoría necesita internet para consultarse.';
  }
  return e.message;
}

type FilaAuditoria = {
  id: number;
  tabla_afectada: string;
  registro_id: number | null;
  accion: string | null;
  datos_anteriores: Json | null;
  datos_nuevos: Json | null;
  usuario_id: number | null;
  ip_origen: string | null;
  fecha_hora_registro: string | null;
  usuario: { nombre: string; apellidos: string } | null;
};

const SELECT_AUDITORIA =
  'id,tabla_afectada,registro_id,accion,datos_anteriores,datos_nuevos,usuario_id,ip_origen,fecha_hora_registro,' +
  'usuario:usuarios!historial_auditoria_usuario_id_fkey(nombre,apellidos)';

/**
 * Una página del historial, del cambio más reciente al más antiguo.
 * `pagina` empieza en 0. Devuelve también el total para calcular cuántas páginas hay.
 */
export async function listarAuditoria(
  filtros: FiltrosAuditoria,
  pagina: number,
  tamPagina: number,
): Promise<PaginaAuditoria> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Sin conexión: la auditoría necesita internet para consultarse.');
  }
  const { desdeIso, hastaIso } = rangoFechas(filtros.desde, filtros.hasta);

  let q = supabase.from('historial_auditoria').select(SELECT_AUDITORIA, { count: 'exact' });
  if (filtros.tabla) q = q.eq('tabla_afectada', filtros.tabla);
  if (filtros.accion) q = q.eq('accion', filtros.accion);
  if (filtros.usuario === SIN_USUARIO) q = q.is('usuario_id', null);
  else if (filtros.usuario !== null) q = q.eq('usuario_id', filtros.usuario);
  if (filtros.registroId !== null) q = q.eq('registro_id', filtros.registroId);
  if (desdeIso) q = q.gte('fecha_hora_registro', desdeIso);
  if (hastaIso) q = q.lt('fecha_hora_registro', hastaIso);

  const desde = pagina * tamPagina;
  const { data, error, count } = await q
    .order('fecha_hora_registro', { ascending: false, nullsFirst: false })
    .order('id', { ascending: false })
    .range(desde, desde + tamPagina - 1);
  if (error) throw new Error(traducir(error));

  return {
    total: count ?? 0,
    registros: ((data ?? []) as unknown as FilaAuditoria[]).map((f) => ({
      id: f.id,
      tabla: f.tabla_afectada,
      registroId: f.registro_id,
      accion: f.accion,
      datosAnteriores: f.datos_anteriores,
      datosNuevos: f.datos_nuevos,
      usuarioId: f.usuario_id,
      usuarioNombre: f.usuario ? `${f.usuario.nombre} ${f.usuario.apellidos}`.trim() : null,
      ipOrigen: f.ip_origen,
      fecha: f.fecha_hora_registro,
    })),
  };
}

/** Usuarios para el filtro (nunca se pide password_hash). */
export async function cargarUsuariosFiltro(): Promise<OpcionUsuario[]> {
  const { data, error } = await supabase
    .from('usuarios')
    .select('id,nombre,apellidos,email')
    .order('nombre')
    .order('apellidos')
    .limit(1000);
  if (error) throw new Error(traducir(error));
  return (data ?? []).map((u) => ({ id: u.id, nombre: `${u.nombre} ${u.apellidos}`.trim(), email: u.email }));
}
