// Historial de documentos generados (tabla documentos_generados).
// Por ahora NO se guarda el archivo: `archivo_ruta` lleva una referencia ("local:<nombre>")
// y `contenido_json` guarda el tipo de reporte y los filtros para poder regenerarlo.
import { supabase } from '../../../config/supabase';
import type { Json } from '../../../types/database.types';
import type { Dato } from '../pdf/base';
import type { FiltrosReporte, ReporteTabla, SituacionBaja, TipoReporte } from '../types';

/** Prefijo de `tipo_documento` para los reportes de este módulo ("reporte_inventario_general"…). */
const PREFIJO_TIPO = 'reporte_';
/** Prefijo de `archivo_ruta` cuando el archivo solo se descargó en el equipo del usuario. */
export const PREFIJO_RUTA_LOCAL = 'local:';

const TIPOS_REPORTE: TipoReporte[] = [
  'inventario_general',
  'bienes_perdidos_baja',
  'prestamos_activos_vencidos',
  'resguardos_profesor',
];
const SITUACIONES: SituacionBaja[] = ['todos', 'perdidos', 'baja'];

/** Lo que se guarda en contenido_json. `version` permite cambiar el formato más adelante. */
interface ContenidoReporte {
  version: 1;
  origen: 'reportes';
  tipoReporte: TipoReporte;
  filtros: FiltrosReporte;
  /** Filtros con nombres legibles al momento de generar (los nombres pueden cambiar después). */
  filtrosTexto: Dato[];
  totalFilas: number;
  formato: FormatoDocumento;
}

export type FormatoDocumento = 'pdf' | 'excel';

export interface DocumentoGenerado {
  id: number;
  titulo: string;
  tipoDocumento: string;
  archivoRuta: string;
  /** Nombre del archivo sin el prefijo "local:". */
  nombreArchivo: string;
  tamanioBytes: number | null;
  fechaRegistro: string | null;
  generadoPorId: number;
  generadoPorNombre: string;
  /** Por la extensión del archivo (o por contenido_json); null si no se reconoce. */
  formato: FormatoDocumento | null;
  /** Solo si es un reporte de este módulo y su contenido_json se puede leer. */
  reporte: { tipo: TipoReporte; filtros: FiltrosReporte; filtrosTexto: Dato[]; totalFilas: number } | null;
}

function traducir(e: { message: string; code?: string }): string {
  if (e.code === '42501' || /permission denied|row-level security/i.test(e.message)) {
    return 'La base de datos no permite esta operación en el historial de documentos (faltan permisos).';
  }
  if (/failed to fetch|network/i.test(e.message)) {
    return 'No hay conexión con el servidor.';
  }
  return e.message;
}

// ---------------------------------------------------------------------------
// Registrar
// ---------------------------------------------------------------------------

/** Registra en el historial un PDF o un Excel que se acaba de descargar. */
export async function registrarDocumentoReporte(p: {
  usuarioId: number;
  formato: FormatoDocumento;
  reporte: ReporteTabla;
  filtros: FiltrosReporte;
  nombreArchivo: string;
  tamanioBytes: number;
}): Promise<void> {
  const contenido: ContenidoReporte = {
    version: 1,
    origen: 'reportes',
    tipoReporte: p.reporte.tipo,
    // Se guardan explícitos (con null) para que al regenerar no falte ninguna clave.
    filtros: {
      edificioId: p.filtros.edificioId,
      espacioId: p.filtros.espacioId,
      situacion: p.filtros.situacion,
      profesorId: p.filtros.profesorId ?? null,
    },
    filtrosTexto: p.reporte.filtros,
    totalFilas: p.reporte.totalFilas,
    formato: p.formato,
  };
  const titulo = p.reporte.titulo.charAt(0) + p.reporte.titulo.slice(1).toLowerCase();
  const { error } = await supabase.from('documentos_generados').insert({
    titulo,
    tipo_documento: `${PREFIJO_TIPO}${p.reporte.tipo}`,
    archivo_ruta: `${PREFIJO_RUTA_LOCAL}${p.nombreArchivo}`,
    contenido_json: contenido as unknown as Json,
    tamanio_bytes: p.tamanioBytes,
    generado_por: p.usuarioId,
    prestamo_id: null,
    firmado: false,
    para_secretaria: false,
  });
  if (error) throw new Error(traducir(error));
}

// ---------------------------------------------------------------------------
// Listar
// ---------------------------------------------------------------------------

const esNumeroONulo = (v: unknown): v is number | null => v === null || v === undefined || typeof v === 'number';

/** Lee contenido_json con cuidado: puede venir de otra versión o de otro módulo. */
function leerContenido(valor: Json | null): DocumentoGenerado['reporte'] {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return null;
  const c = valor as Record<string, unknown>;
  if (c.origen !== 'reportes' || !TIPOS_REPORTE.includes(c.tipoReporte as TipoReporte)) return null;
  const f = (c.filtros ?? {}) as Record<string, unknown>;
  if (!esNumeroONulo(f.edificioId) || !esNumeroONulo(f.espacioId) || !esNumeroONulo(f.profesorId)) return null;
  const filtrosTexto = Array.isArray(c.filtrosTexto)
    ? (c.filtrosTexto as unknown[]).filter((d): d is Dato =>
        !!d && typeof d === 'object' && typeof (d as Dato).etiqueta === 'string' && typeof (d as Dato).valor === 'string')
    : [];
  return {
    tipo: c.tipoReporte as TipoReporte,
    filtros: {
      edificioId: f.edificioId ?? null,
      espacioId: f.espacioId ?? null,
      situacion: SITUACIONES.includes(f.situacion as SituacionBaja) ? (f.situacion as SituacionBaja) : undefined,
      profesorId: f.profesorId ?? null,
    },
    filtrosTexto,
    totalFilas: typeof c.totalFilas === 'number' ? c.totalFilas : 0,
  };
}

function formatoDe(f: { archivo_ruta: string; contenido_json: Json | null }): FormatoDocumento | null {
  const c = f.contenido_json;
  if (c && typeof c === 'object' && !Array.isArray(c) && (c.formato === 'pdf' || c.formato === 'excel')) return c.formato;
  if (/\.pdf$/i.test(f.archivo_ruta)) return 'pdf';
  if (/\.xlsx?$/i.test(f.archivo_ruta)) return 'excel';
  return null;
}

type FilaDocumento = {
  id: number;
  titulo: string;
  tipo_documento: string;
  archivo_ruta: string;
  tamanio_bytes: number | null;
  fecha_hora_registro: string | null;
  generado_por: number;
  contenido_json: Json | null;
  generador: { nombre: string; apellidos: string } | null;
};

/**
 * Documentos del historial, del más reciente al más antiguo.
 * `soloDe`: id del usuario cuyos documentos se listan; null = todos (solo administración y
 * secretaría; la base puede limitarlo además con sus reglas de acceso).
 */
export async function listarDocumentos(p: {
  soloDe: number | null;
  limite: number;
  desplazamiento: number;
}): Promise<DocumentoGenerado[]> {
  let q = supabase
    .from('documentos_generados')
    .select(
      'id,titulo,tipo_documento,archivo_ruta,tamanio_bytes,fecha_hora_registro,generado_por,contenido_json,' +
      'generador:usuarios!documentos_generados_generado_por_fkey(nombre,apellidos)',
    );
  if (p.soloDe !== null) q = q.eq('generado_por', p.soloDe);
  const { data, error } = await q
    .order('fecha_hora_registro', { ascending: false, nullsFirst: false })
    .order('id', { ascending: false })
    .range(p.desplazamiento, p.desplazamiento + p.limite - 1);
  if (error) throw new Error(traducir(error));

  return ((data ?? []) as unknown as FilaDocumento[]).map((f) => ({
    id: f.id,
    formato: formatoDe(f),
    titulo: f.titulo,
    tipoDocumento: f.tipo_documento,
    archivoRuta: f.archivo_ruta,
    nombreArchivo: f.archivo_ruta.startsWith(PREFIJO_RUTA_LOCAL)
      ? f.archivo_ruta.slice(PREFIJO_RUTA_LOCAL.length)
      : f.archivo_ruta,
    tamanioBytes: f.tamanio_bytes,
    fechaRegistro: f.fecha_hora_registro,
    generadoPorId: f.generado_por,
    generadoPorNombre: f.generador ? `${f.generador.nombre} ${f.generador.apellidos}`.trim() : `Usuario #${f.generado_por}`,
    reporte: leerContenido(f.contenido_json),
  }));
}
