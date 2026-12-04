// Consultas y armado de los reportes. Solo lectura: no escribe nada en la base.
// Cada reporte tiene dos partes:
//   consultar*  -> pide a Supabase las filas ya filtradas por edificio/espacio cuando se puede.
//   armar*      -> convierte esas filas en un ReporteTabla (puro, sin red; se puede probar aparte).
// El mismo ReporteTabla sirve para la vista previa y para el PDF.
import { supabase } from '../../../config/supabase';
import type { Dato } from '../pdf/base';
import type {
  FiltrosReporte,
  OpcionesFiltros,
  ReporteTabla,
  SeccionReporte,
  SituacionBaja,
  TipoReporte,
} from '../types';
import {
  diasEntre,
  ETIQUETA_CONTEXTO_RESGUARDO,
  ETIQUETA_TIPO_PRESTAMO,
  etiquetaEstadoBien,
  etiquetaEstadoFisico,
  formatearFecha,
  formatearFechaFlexible,
  formatearFechaSola,
  hoyLocal,
  nombreCompleto,
} from '../utils';

/** Nombre y descripción de cada reporte, en el orden en que se ofrecen. */
export const CATALOGO_REPORTES: { tipo: TipoReporte; nombre: string; descripcion: string }[] = [
  {
    tipo: 'inventario_general',
    nombre: 'Inventario general',
    descripcion: 'Bienes vigentes agrupados por ubicación, con su estado de uso, estado físico y responsable.',
  },
  {
    tipo: 'bienes_perdidos_baja',
    nombre: 'Bienes perdidos o dados de baja',
    descripcion: 'Bienes reportados como perdidos o dados de baja, con la fecha y quién reportó la pérdida.',
  },
  {
    tipo: 'prestamos_activos_vencidos',
    nombre: 'Préstamos activos y vencidos',
    descripcion: 'Préstamos que siguen fuera, primero los vencidos, con los días de atraso.',
  },
  {
    tipo: 'resguardos_profesor',
    nombre: 'Resguardos por profesor',
    descripcion: 'Bienes bajo resguardo vigente, agrupados por el profesor responsable.',
  },
];

export const ETIQUETA_SITUACION: Record<SituacionBaja, string> = {
  todos: 'Perdidos y dados de baja',
  perdidos: 'Solo perdidos',
  baja: 'Solo dados de baja',
};

// ---------------------------------------------------------------------------
// Utilidades de consulta
// ---------------------------------------------------------------------------

// Supabase devuelve máximo 1000 filas por consulta, así que se pide por páginas.
const TAMANO_PAGINA = 1000;

type RespuestaPagina = PromiseLike<{
  data: unknown[] | null;
  error: { message: string; code?: string } | null;
}>;

function traducir(e: { message: string; code?: string }): string {
  if (e.code === '42501' || /permission denied|row-level security/i.test(e.message)) {
    return 'La base de datos no permite consultar estos datos con tu usuario (faltan permisos).';
  }
  if (/failed to fetch|network/i.test(e.message)) {
    return 'No hay conexión con el servidor. Los reportes necesitan internet para consultar los datos.';
  }
  return e.message;
}

async function traerTodo<T>(
  pedirPagina: (desde: number, hasta: number) => RespuestaPagina,
): Promise<T[]> {
  const todo: T[] = [];
  for (let desde = 0; ; desde += TAMANO_PAGINA) {
    const { data, error } = await pedirPagina(desde, desde + TAMANO_PAGINA - 1);
    if (error) throw new Error(traducir(error));
    const filas = (data ?? []) as T[];
    todo.push(...filas);
    if (filas.length < TAMANO_PAGINA) break;
  }
  return todo;
}

const porTexto = (a: string, b: string) => a.localeCompare(b, 'es', { numeric: true, sensitivity: 'base' });

type Persona = { nombre: string; apellidos: string } | null;
type Nombre = { nombre: string } | null;

function numeroBien(b: { num_inventario: string | null; num_inventario_interno: string }): string {
  return b.num_inventario || b.num_inventario_interno;
}

function ubicacion(edificio: Nombre, espacio: Nombre): string {
  return [edificio?.nombre, espacio?.nombre ?? 'Sin espacio'].filter(Boolean).join(' · ');
}

/** Filtros con nombres legibles, para el PDF y la vista previa. */
function datosFiltros(filtros: FiltrosReporte, opciones: OpcionesFiltros, extra: Dato[] = []): Dato[] {
  const edificio = opciones.edificios.find((e) => e.id === filtros.edificioId);
  const espacio = opciones.espacios.find((e) => e.id === filtros.espacioId);
  return [
    { etiqueta: 'Edificio', valor: edificio ? edificio.nombre : 'Todos los edificios' },
    { etiqueta: 'Espacio', valor: espacio ? espacio.nombre : 'Todos los espacios' },
    ...extra,
  ];
}

// ---------------------------------------------------------------------------
// Opciones de los filtros
// ---------------------------------------------------------------------------

export async function cargarOpcionesFiltros(): Promise<OpcionesFiltros> {
  type FilaEdificio = { id: number; nombre: string; clave: string | null; activo: boolean | null };
  type FilaEspacio = { id: number; edificio_id: number; nombre: string; clave: string | null; activo: boolean | null };
  type FilaResguardo = { usuario_id: number; usuarios: Persona };

  const [edificios, espacios, resguardos] = await Promise.all([
    traerTodo<FilaEdificio>((d, h) =>
      supabase.from('edificios').select('id,nombre,clave,activo').order('nombre').range(d, h)),
    traerTodo<FilaEspacio>((d, h) =>
      supabase.from('espacios').select('id,edificio_id,nombre,clave,activo').order('nombre').range(d, h)),
    traerTodo<FilaResguardo>((d, h) =>
      supabase
        .from('resguardos')
        .select('usuario_id,usuarios(nombre,apellidos)')
        .is('fecha_liberacion', null)
        .or('activo.is.null,activo.eq.true')
        .order('id')
        .range(d, h)),
  ]);

  const profesores = new Map<number, string>();
  for (const r of resguardos) {
    if (!profesores.has(r.usuario_id)) {
      profesores.set(r.usuario_id, nombreCompleto(r.usuarios) || `Usuario #${r.usuario_id}`);
    }
  }

  return {
    edificios: edificios
      .filter((e) => e.activo !== false)
      .map((e) => ({ id: e.id, nombre: e.nombre, clave: e.clave })),
    espacios: espacios
      .filter((e) => e.activo !== false)
      .map((e) => ({ id: e.id, edificioId: e.edificio_id, nombre: e.nombre, clave: e.clave })),
    profesores: [...profesores]
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => porTexto(a.nombre, b.nombre)),
  };
}

// ---------------------------------------------------------------------------
// 1. Inventario general
// ---------------------------------------------------------------------------

export type FilaBienInventario = {
  id: number;
  num_inventario: string | null;
  num_inventario_interno: string;
  descripcion: string;
  num_serie: string | null;
  estado: string | null;
  estado_fisico_oficial: string | null;
  perdido: boolean | null;
  edificios: Nombre;
  espacios: Nombre;
  catalogo_articulos: Nombre;
  marcas: Nombre;
  modelos: Nombre;
  responsable: Persona;
};

const SELECT_INVENTARIO =
  'id,num_inventario,num_inventario_interno,descripcion,num_serie,estado,estado_fisico_oficial,perdido,' +
  'edificios(nombre),espacios(nombre),catalogo_articulos(nombre),marcas(nombre),modelos(nombre),' +
  'responsable:usuarios!bienes_responsable_id_fkey(nombre,apellidos)';

async function consultarInventario(f: FiltrosReporte): Promise<FilaBienInventario[]> {
  return traerTodo<FilaBienInventario>((d, h) => {
    // Vigentes: no dados de baja y no desactivados. Los perdidos sí se incluyen, marcados.
    let q = supabase
      .from('bienes')
      .select(SELECT_INVENTARIO)
      .or('dado_de_baja.is.null,dado_de_baja.eq.false')
      .or('activo.is.null,activo.eq.true');
    if (f.edificioId !== null) q = q.eq('edificio_id', f.edificioId);
    if (f.espacioId !== null) q = q.eq('espacio_id', f.espacioId);
    return q.order('id').range(d, h);
  });
}

export function armarInventario(
  filas: FilaBienInventario[],
  filtros: FiltrosReporte,
  opciones: OpcionesFiltros,
): ReporteTabla {
  const grupos = new Map<string, FilaBienInventario[]>();
  for (const b of filas) {
    const clave = ubicacion(b.edificios, b.espacios);
    grupos.set(clave, [...(grupos.get(clave) ?? []), b]);
  }

  const secciones: SeccionReporte[] = [...grupos.entries()]
    .sort(([a], [b]) => porTexto(a, b))
    .map(([lugar, bienes]) => ({
      titulo: `${lugar} (${bienes.length} ${bienes.length === 1 ? 'bien' : 'bienes'})`,
      filas: bienes
        .sort((a, b) => porTexto(numeroBien(a), numeroBien(b)))
        .map((b) => [
          numeroBien(b),
          b.descripcion,
          b.catalogo_articulos?.nombre ?? '—',
          [b.marcas?.nombre, b.modelos?.nombre].filter(Boolean).join(' ') || '—',
          b.num_serie || '—',
          nombreCompleto(b.responsable) || 'Sin responsable',
          b.perdido ? `${etiquetaEstadoBien(b.estado)} · PERDIDO` : etiquetaEstadoBien(b.estado),
          etiquetaEstadoFisico(b.estado_fisico_oficial),
        ]),
    }));

  const cuenta = (codigo: string | null) => filas.filter((b) => (b.estado_fisico_oficial ?? null) === codigo).length;
  return {
    tipo: 'inventario_general',
    titulo: 'INVENTARIO GENERAL',
    archivoBase: 'inventario-general',
    columnas: [
      { titulo: 'Núm. inventario', ancho: 30 },
      { titulo: 'Descripción' },
      { titulo: 'Artículo', ancho: 30 },
      { titulo: 'Marca / modelo', ancho: 32 },
      { titulo: 'Serie', ancho: 26 },
      { titulo: 'Responsable', ancho: 34 },
      { titulo: 'Estado de uso', ancho: 24 },
      { titulo: 'Estado físico', ancho: 20 },
    ],
    secciones,
    filtros: datosFiltros(filtros, opciones),
    resumen: [
      { etiqueta: 'Total de bienes', valor: String(filas.length) },
      { etiqueta: 'Ubicaciones', valor: String(secciones.length) },
      { etiqueta: 'Estado físico B / R / M', valor: `${cuenta('B')} / ${cuenta('R')} / ${cuenta('M')}` },
      { etiqueta: 'Sin estado físico', valor: String(cuenta(null)) },
      { etiqueta: 'Reportados como perdidos', valor: String(filas.filter((b) => b.perdido).length) },
      { etiqueta: 'Sin responsable', valor: String(filas.filter((b) => !b.responsable).length) },
    ],
    totalFilas: filas.length,
  };
}

// ---------------------------------------------------------------------------
// 2. Bienes perdidos o dados de baja
// ---------------------------------------------------------------------------

export type FilaBienBaja = {
  id: number;
  num_inventario: string | null;
  num_inventario_interno: string;
  descripcion: string;
  perdido: boolean | null;
  dado_de_baja: boolean | null;
  fecha_reporte_perdida: string | null;
  observaciones_perdida: string | null;
  edificios: Nombre;
  espacios: Nombre;
  responsable: Persona;
  reportado: Persona;
};

const SELECT_BAJA =
  'id,num_inventario,num_inventario_interno,descripcion,perdido,dado_de_baja,fecha_reporte_perdida,observaciones_perdida,' +
  'edificios(nombre),espacios(nombre),' +
  'responsable:usuarios!bienes_responsable_id_fkey(nombre,apellidos),' +
  'reportado:usuarios!bienes_reportado_por_id_fkey(nombre,apellidos)';

async function consultarBajas(f: FiltrosReporte): Promise<FilaBienBaja[]> {
  const situacion = f.situacion ?? 'todos';
  return traerTodo<FilaBienBaja>((d, h) => {
    let q = supabase.from('bienes').select(SELECT_BAJA);
    if (situacion === 'perdidos') q = q.eq('perdido', true);
    else if (situacion === 'baja') q = q.eq('dado_de_baja', true);
    else q = q.or('perdido.eq.true,dado_de_baja.eq.true');
    if (f.edificioId !== null) q = q.eq('edificio_id', f.edificioId);
    if (f.espacioId !== null) q = q.eq('espacio_id', f.espacioId);
    return q.order('id').range(d, h);
  });
}

function situacionBien(b: FilaBienBaja): string {
  if (b.perdido && b.dado_de_baja) return 'Perdido y dado de baja';
  return b.perdido ? 'Perdido' : 'Dado de baja';
}

export function armarBajas(
  filas: FilaBienBaja[],
  filtros: FiltrosReporte,
  opciones: OpcionesFiltros,
): ReporteTabla {
  // Primero los reportes de pérdida más recientes; los que no tienen fecha, al final.
  const ordenadas = [...filas].sort((a, b) => {
    const fa = a.fecha_reporte_perdida ?? '';
    const fb = b.fecha_reporte_perdida ?? '';
    if (fa !== fb) return fb.localeCompare(fa);
    return porTexto(numeroBien(a), numeroBien(b));
  });
  const situacion = filtros.situacion ?? 'todos';

  return {
    tipo: 'bienes_perdidos_baja',
    titulo: 'BIENES PERDIDOS O DADOS DE BAJA',
    archivoBase: 'bienes-perdidos-baja',
    columnas: [
      { titulo: 'Núm. inventario', ancho: 28 },
      { titulo: 'Descripción' },
      { titulo: 'Ubicación', ancho: 38 },
      { titulo: 'Responsable', ancho: 32 },
      { titulo: 'Situación', ancho: 24 },
      { titulo: 'Reporte de pérdida', ancho: 24 },
      { titulo: 'Reportado por', ancho: 30 },
      { titulo: 'Observaciones', ancho: 44 },
    ],
    secciones: [{
      titulo: null,
      filas: ordenadas.map((b) => [
        numeroBien(b),
        b.descripcion,
        ubicacion(b.edificios, b.espacios),
        nombreCompleto(b.responsable) || 'Sin responsable',
        situacionBien(b),
        b.perdido ? formatearFecha(b.fecha_reporte_perdida) : '—',
        b.perdido ? nombreCompleto(b.reportado) || '—' : '—',
        b.observaciones_perdida?.trim() || '—',
      ]),
    }],
    filtros: datosFiltros(filtros, opciones, [{ etiqueta: 'Situación', valor: ETIQUETA_SITUACION[situacion] }]),
    resumen: [
      { etiqueta: 'Total de bienes', valor: String(filas.length) },
      { etiqueta: 'Perdidos', valor: String(filas.filter((b) => b.perdido).length) },
      { etiqueta: 'Dados de baja', valor: String(filas.filter((b) => b.dado_de_baja).length) },
      { etiqueta: 'Perdidos y dados de baja', valor: String(filas.filter((b) => b.perdido && b.dado_de_baja).length) },
    ],
    totalFilas: filas.length,
  };
}

// ---------------------------------------------------------------------------
// 3. Préstamos activos y vencidos
// ---------------------------------------------------------------------------

type BienPrestado = {
  num_inventario: string | null;
  num_inventario_interno: string;
  descripcion: string;
  edificio_id: number;
  espacio_id: number | null;
};

export type FilaPrestamo = {
  id: number;
  folio: string;
  tipo_prestamo: string;
  estado: string | null;
  fecha_prestamo: string | null;
  fecha_devolucion_est: string;
  destino_externo: boolean | null;
  destino_descripcion: string | null;
  responsable_externo: string | null;
  solicitante: Persona;
  receptor: Persona;
  origen: { id: number; nombre: string; edificio_id: number; edificios: Nombre } | null;
  destino: { nombre: string; edificios: Nombre } | null;
  prestamo_bienes: { bienes: BienPrestado | null }[];
};

// prestamos tiene dos llaves hacia usuarios y dos hacia espacios: se indica cuál con "!".
const SELECT_PRESTAMO =
  'id,folio,tipo_prestamo,estado,fecha_prestamo,fecha_devolucion_est,destino_externo,destino_descripcion,responsable_externo,' +
  'solicitante:usuarios!prestamos_solicitante_id_fkey(nombre,apellidos),' +
  'receptor:usuarios!prestamos_receptor_id_fkey(nombre,apellidos),' +
  'origen:espacios!prestamos_espacio_origen_id_fkey(id,nombre,edificio_id,edificios(nombre)),' +
  'destino:espacios!prestamos_espacio_destino_id_fkey(nombre,edificios(nombre)),' +
  'prestamo_bienes(bienes(num_inventario,num_inventario_interno,descripcion,edificio_id,espacio_id))';

async function consultarPrestamos(): Promise<FilaPrestamo[]> {
  // El filtro por edificio/espacio se aplica al armar: depende del origen o de los bienes.
  return traerTodo<FilaPrestamo>((d, h) =>
    supabase
      .from('prestamos')
      .select(SELECT_PRESTAMO)
      .in('estado', ['activo', 'vencido'])
      .order('id')
      .range(d, h));
}

/**
 * El préstamo cuenta para un edificio/espacio por su espacio de ORIGEN (de dónde salieron
 * los bienes). Si no tiene origen registrado, cuenta si alguno de sus bienes está ahí.
 */
function prestamoEnUbicacion(p: FilaPrestamo, f: FiltrosReporte): boolean {
  if (f.edificioId === null && f.espacioId === null) return true;
  const coincide = (edificioId: number, espacioId: number | null) =>
    (f.edificioId === null || edificioId === f.edificioId) &&
    (f.espacioId === null || espacioId === f.espacioId);
  if (p.origen) return coincide(p.origen.edificio_id, p.origen.id);
  return p.prestamo_bienes.some((pb) => pb.bienes && coincide(pb.bienes.edificio_id, pb.bienes.espacio_id));
}

function destinoPrestamo(p: FilaPrestamo): string {
  if (p.destino_externo) {
    return [p.destino_descripcion, p.responsable_externo && `Resp.: ${p.responsable_externo}`]
      .filter(Boolean).join(' · ') || 'Externo';
  }
  return p.destino ? ubicacion(p.destino.edificios, p.destino) : '—';
}

export function armarPrestamos(
  filas: FilaPrestamo[],
  filtros: FiltrosReporte,
  opciones: OpcionesFiltros,
  hoy = hoyLocal(),
): ReporteTabla {
  // Igual que en préstamos: un "activo" cuya devolución estimada ya pasó se muestra vencido.
  const vistos = filas
    .filter((p) => prestamoEnUbicacion(p, filtros))
    .map((p) => {
      const atraso = diasEntre(p.fecha_devolucion_est, hoy);
      const vencido = p.estado === 'vencido' || atraso > 0;
      return { p, vencido, atraso: Math.max(0, atraso) };
    });

  const fila = ({ p, atraso }: (typeof vistos)[number]) => [
    p.folio,
    ETIQUETA_TIPO_PRESTAMO[p.tipo_prestamo] ?? p.tipo_prestamo,
    nombreCompleto(p.solicitante) || '—',
    nombreCompleto(p.receptor) || p.responsable_externo || '—',
    p.prestamo_bienes
      .map((pb) => pb.bienes && `${numeroBien(pb.bienes)} ${pb.bienes.descripcion}`)
      .filter(Boolean)
      .join('\n') || '—',
    p.origen ? ubicacion(p.origen.edificios, p.origen) : '—',
    destinoPrestamo(p),
    formatearFechaFlexible(p.fecha_prestamo),
    formatearFechaSola(p.fecha_devolucion_est),
    atraso > 0 ? `${atraso} ${atraso === 1 ? 'día' : 'días'}` : '—',
  ];

  const vencidos = vistos.filter((v) => v.vencido)
    .sort((a, b) => b.atraso - a.atraso || porTexto(a.p.folio, b.p.folio));
  const activos = vistos.filter((v) => !v.vencido)
    .sort((a, b) => a.p.fecha_devolucion_est.localeCompare(b.p.fecha_devolucion_est) || porTexto(a.p.folio, b.p.folio));

  const secciones: SeccionReporte[] = [];
  if (vencidos.length) secciones.push({ titulo: `Vencidos (${vencidos.length})`, filas: vencidos.map(fila) });
  if (activos.length) secciones.push({ titulo: `Activos (${activos.length})`, filas: activos.map(fila) });

  return {
    tipo: 'prestamos_activos_vencidos',
    titulo: 'PRÉSTAMOS ACTIVOS Y VENCIDOS',
    archivoBase: 'prestamos-activos-vencidos',
    columnas: [
      { titulo: 'Folio', ancho: 22 },
      { titulo: 'Tipo', ancho: 22 },
      { titulo: 'Solicitante', ancho: 28 },
      { titulo: 'A cargo de', ancho: 28 },
      { titulo: 'Bienes' },
      { titulo: 'Origen', ancho: 30 },
      { titulo: 'Destino', ancho: 30 },
      { titulo: 'Préstamo', ancho: 20 },
      { titulo: 'Devolución est.', ancho: 21 },
      { titulo: 'Atraso', ancho: 15, alinear: 'right' },
    ],
    secciones,
    filtros: datosFiltros(filtros, opciones, [{ etiqueta: 'Fecha de corte', valor: formatearFechaSola(hoy) }]),
    resumen: [
      { etiqueta: 'Total de préstamos', valor: String(vistos.length) },
      { etiqueta: 'Vencidos', valor: String(vencidos.length) },
      { etiqueta: 'Activos al corriente', valor: String(activos.length) },
      { etiqueta: 'Entre profesores', valor: String(vistos.filter((v) => v.p.tipo_prestamo === 'entre_profesores').length) },
    ],
    totalFilas: vistos.length,
  };
}

// ---------------------------------------------------------------------------
// 4. Resguardos por profesor
// ---------------------------------------------------------------------------

export type FilaResguardo = {
  id: number;
  usuario_id: number;
  fecha_asignacion: string | null;
  usuarios: Persona;
  bienes: {
    num_inventario: string | null;
    num_inventario_interno: string;
    descripcion: string;
    contexto_resguardo: string;
    num_resguardo: string | null;
    perdido: boolean | null;
    dado_de_baja: boolean | null;
    edificios: Nombre;
    espacios: Nombre;
  } | null;
};

// "!inner" hace que el filtro por edificio/espacio del bien deje fuera el resguardo completo.
const SELECT_RESGUARDO =
  'id,usuario_id,fecha_asignacion,usuarios(nombre,apellidos),' +
  'bienes!inner(num_inventario,num_inventario_interno,descripcion,contexto_resguardo,num_resguardo,perdido,dado_de_baja,edificios(nombre),espacios(nombre))';

async function consultarResguardos(f: FiltrosReporte): Promise<FilaResguardo[]> {
  return traerTodo<FilaResguardo>((d, h) => {
    // Vigentes: igual que en el módulo de resguardos (no liberados y no desactivados).
    let q = supabase
      .from('resguardos')
      .select(SELECT_RESGUARDO)
      .is('fecha_liberacion', null)
      .or('activo.is.null,activo.eq.true');
    if (f.edificioId !== null) q = q.eq('bienes.edificio_id', f.edificioId);
    if (f.espacioId !== null) q = q.eq('bienes.espacio_id', f.espacioId);
    if (f.profesorId) q = q.eq('usuario_id', f.profesorId);
    return q.order('id').range(d, h);
  });
}

export function armarResguardos(
  filas: FilaResguardo[],
  filtros: FiltrosReporte,
  opciones: OpcionesFiltros,
): ReporteTabla {
  const grupos = new Map<number, FilaResguardo[]>();
  for (const r of filas) grupos.set(r.usuario_id, [...(grupos.get(r.usuario_id) ?? []), r]);

  const secciones: SeccionReporte[] = [...grupos.values()]
    .map((lista) => ({ nombre: nombreCompleto(lista[0].usuarios) || `Usuario #${lista[0].usuario_id}`, lista }))
    .sort((a, b) => porTexto(a.nombre, b.nombre))
    .map(({ nombre, lista }) => ({
      titulo: `${nombre} (${lista.length} ${lista.length === 1 ? 'bien' : 'bienes'})`,
      filas: lista
        .sort((a, b) => porTexto(a.bienes ? numeroBien(a.bienes) : '', b.bienes ? numeroBien(b.bienes) : ''))
        .map((r) => {
          const b = r.bienes;
          const marcas = [b?.perdido && 'PERDIDO', b?.dado_de_baja && 'DADO DE BAJA'].filter(Boolean).join(', ');
          return [
            b ? numeroBien(b) : '—',
            b ? (marcas ? `${b.descripcion} (${marcas})` : b.descripcion) : '—',
            b ? ubicacion(b.edificios, b.espacios) : '—',
            b?.num_resguardo || '—',
            b ? ETIQUETA_CONTEXTO_RESGUARDO[b.contexto_resguardo] ?? b.contexto_resguardo : '—',
            formatearFechaFlexible(r.fecha_asignacion),
          ];
        }),
    }));

  const profesor = opciones.profesores.find((p) => p.id === filtros.profesorId);
  return {
    tipo: 'resguardos_profesor',
    titulo: 'RESGUARDOS POR PROFESOR',
    archivoBase: 'resguardos-por-profesor',
    columnas: [
      { titulo: 'Núm. inventario', ancho: 28 },
      { titulo: 'Descripción' },
      { titulo: 'Ubicación', ancho: 42 },
      { titulo: 'Núm. resguardo', ancho: 26 },
      { titulo: 'Contexto', ancho: 18 },
      { titulo: 'Asignado', ancho: 21 },
    ],
    secciones,
    filtros: datosFiltros(filtros, opciones, [
      { etiqueta: 'Profesor', valor: profesor ? profesor.nombre : 'Todos los profesores' },
    ]),
    resumen: [
      { etiqueta: 'Profesores', valor: String(secciones.length) },
      { etiqueta: 'Bienes en resguardo', valor: String(filas.length) },
    ],
    totalFilas: filas.length,
  };
}

// ---------------------------------------------------------------------------
// Punto de entrada
// ---------------------------------------------------------------------------

/** Consulta y arma el reporte pedido con los filtros dados. */
export async function generarReporte(
  tipo: TipoReporte,
  filtros: FiltrosReporte,
  opciones: OpcionesFiltros,
): Promise<ReporteTabla> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Sin conexión: los reportes necesitan internet para consultar los datos actuales.');
  }
  switch (tipo) {
    case 'inventario_general':
      return armarInventario(await consultarInventario(filtros), filtros, opciones);
    case 'bienes_perdidos_baja':
      return armarBajas(await consultarBajas(filtros), filtros, opciones);
    case 'prestamos_activos_vencidos':
      return armarPrestamos(await consultarPrestamos(), filtros, opciones);
    case 'resguardos_profesor':
      return armarResguardos(await consultarResguardos(filtros), filtros, opciones);
  }
}
