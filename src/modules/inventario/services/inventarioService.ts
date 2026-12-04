import type { OperacionPendiente } from '../../../config/offlineDb';
import { offlineDb } from '../../../config/offlineDb';
import type { TablesInsert } from '../../../types/database.types';
import { supabase } from '../../../config/supabase';
import type {
  BienInsert,
  BienRow,
  BienUpdate,
  BienVista,
  CatalogoArticuloRow,
  CatalogoFamiliaRow,
  CatalogoSerieRow,
  CatalogosInventario,
  DatosInventario,
  EdificioRow,
  EspacioRow,
  MarcaRow,
  ModeloRow,
  PrestamoActivoBien,
  ResguardoActivoBien,
  ResultadoGuardadoBien,
  TipoBienRow,
  UsuarioResumen,
  BienFormularioValues,
} from '../types';
import {
  normalizarContexto,
  normalizarEstadoBien,
  normalizarEstadoFisico,
  nombreCompletoUsuario,
  textoONull,
  traducirErrorSupabase,
  validarNumInventarioInterno,
} from '../utils';
import {
  guardarFotoPendienteOffline,
  subirFotoADrive,
} from './driveFotoService';
import {
  actualizarAltaPendienteOffline,
  CLAVE_CACHE_BIENES,
  encolarAltaBienOffline,
  encolarEdicionBienOffline,
  guardarCacheInventario,
  guardarCatalogosCache,
  leerCacheInventario,
  leerCatalogosCache,
  listarOperacionesPendientesBienes,
  obtenerMapaFotosPendientes,
  type SnapshotBienesCache,
} from './inventarioOfflineService';

const TAMANO_PAGINA = 1000;

type RespuestaPagina = PromiseLike<{
  data: unknown[] | null;
  error: { message: string; code?: string } | null;
}>;

async function traerTodo<T>(
  pedirPagina: (desde: number, hasta: number) => RespuestaPagina,
): Promise<T[]> {
  const todo: T[] = [];
  for (let desde = 0; ; desde += TAMANO_PAGINA) {
    const { data, error } = await pedirPagina(desde, desde + TAMANO_PAGINA - 1);
    if (error) throw new Error(traducirErrorSupabase(error));
    const filas = (data ?? []) as T[];
    todo.push(...filas);
    if (filas.length < TAMANO_PAGINA) break;
  }
  return todo;
}

function esErrorDeRed(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (err instanceof TypeError && /fetch|network/i.test(err.message)) return true;
  if (err instanceof Error && /failed to fetch|networkerror|network request failed/i.test(err.message)) {
    return true;
  }
  return false;
}

function construirBienVista(
  raw: Record<string, unknown>,
  catalogos: CatalogosInventario,
  prestamosActivosPorBien: Record<number, PrestamoActivoBien>,
  resguardosActivosPorBien: Record<number, ResguardoActivoBien>,
): BienVista {
  const id = Number(raw.id ?? 0);
  const articuloId = Number(raw.articulo_id ?? 0);
  const marcaId = raw.marca_id !== null && raw.marca_id !== undefined ? Number(raw.marca_id) : null;
  const modeloId =
    raw.modelo_id !== null && raw.modelo_id !== undefined ? Number(raw.modelo_id) : null;
  const tipoBienId = Number(raw.tipo_bien_id ?? 0);
  const edificioId = Number(raw.edificio_id ?? 0);
  const espacioId =
    raw.espacio_id !== null && raw.espacio_id !== undefined ? Number(raw.espacio_id) : null;
  const responsableId =
    raw.responsable_id !== null && raw.responsable_id !== undefined
      ? Number(raw.responsable_id)
      : null;
  const reportadoPorId =
    raw.reportado_por_id !== null && raw.reportado_por_id !== undefined
      ? Number(raw.reportado_por_id)
      : null;

  const articulo = catalogos.articulos.find((a) => a.id === articuloId);
  const marca = marcaId ? catalogos.marcas.find((m) => m.id === marcaId) : undefined;
  const modelo = modeloId ? catalogos.modelos.find((m) => m.id === modeloId) : undefined;
  const tipoBien = catalogos.tiposBien.find((t) => t.id === tipoBienId);
  const edificio = catalogos.edificios.find((e) => e.id === edificioId);
  const espacio = espacioId ? catalogos.espacios.find((e) => e.id === espacioId) : undefined;
  const responsable = responsableId
    ? catalogos.usuarios.find((u) => u.id === responsableId)
    : undefined;
  const reportadoPor = reportadoPorId
    ? catalogos.usuarios.find((u) => u.id === reportadoPorId)
    : undefined;

  return {
    id,
    numInventario: (raw.num_inventario as string | null) ?? null,
    numInventarioInterno: String(raw.num_inventario_interno ?? ''),
    numResguardo: (raw.num_resguardo as string | null) ?? null,
    numSerie: (raw.num_serie as string | null) ?? null,

    articuloId,
    articuloCodigo: articulo?.codigo ?? null,
    articuloNombre: articulo?.nombre ?? null,
    descripcion: String(raw.descripcion ?? ''),

    marcaId,
    marcaNombre: marca?.nombre ?? null,
    modeloId,
    modeloNombre: modelo?.nombre ?? null,

    costo:
      raw.costo !== null && raw.costo !== undefined && !Number.isNaN(Number(raw.costo))
        ? Number(raw.costo)
        : null,
    numFactura: (raw.num_factura as string | null) ?? null,
    tipoBienId,
    tipoBienNombre: tipoBien?.nombre ?? null,

    estado: normalizarEstadoBien(raw.estado as string | null),
    estadoFisicoOficial: normalizarEstadoFisico(raw.estado_fisico_oficial as string | null),

    edificioId,
    edificioNombre: edificio?.nombre ?? null,
    edificioClave: edificio?.clave ?? null,
    espacioId,
    espacioNombre: espacio?.nombre ?? null,
    espacioClave: espacio?.clave ?? null,

    responsableId,
    responsableNombre: responsable ? nombreCompletoUsuario(responsable) : null,
    contextoResguardo: normalizarContexto(raw.contexto_resguardo as string | null),

    imagenRuta: (raw.imagen_ruta as string | null) ?? null,
    qrCodigo: (raw.qr_codigo as string | null) ?? null,
    codigoBarras: (raw.codigo_barras as string | null) ?? null,
    nfcUid: (raw.nfc_uid as string | null) ?? null,

    perdido: Boolean(raw.perdido),
    fechaReportePerdida: (raw.fecha_reporte_perdida as string | null) ?? null,
    reportadoPorId,
    reportadoPorNombre: reportadoPor ? nombreCompletoUsuario(reportadoPor) : null,
    observacionesPerdida: (raw.observaciones_perdida as string | null) ?? null,

    activo: raw.activo !== false,
    dadoDeBaja: Boolean(raw.dado_de_baja),
    registradoPor:
      raw.registrado_por !== null && raw.registrado_por !== undefined
        ? Number(raw.registrado_por)
        : null,
    creadoEn: (raw.creado_en as string | null) ?? null,
    actualizadoEn: (raw.actualizado_en as string | null) ?? null,

    prestamoActivo: id > 0 ? (prestamosActivosPorBien[id] ?? null) : null,
    resguardoActivo: id > 0 ? (resguardosActivosPorBien[id] ?? null) : null,
  };
}

async function mezclarConColaOffline(
  snapshot: SnapshotBienesCache,
  catalogos: CatalogosInventario,
): Promise<BienVista[]> {
  const pendientes = await listarOperacionesPendientesBienes();
  const fotoIds = pendientes
    .map((p) => p.fotoPendienteId)
    .filter((id): id is number => id !== undefined);
  const fotosMap = await obtenerMapaFotosPendientes(fotoIds);

  const updatesPorId = new Map<number, OperacionPendiente>();
  const insertsPendientes: OperacionPendiente[] = [];

  for (const op of pendientes) {
    if (op.accion === 'UPDATE' && op.targetId) {
      updatesPorId.set(op.targetId, op);
    } else if (op.accion === 'INSERT') {
      insertsPendientes.push(op);
    }
  }

  const lista: BienVista[] = snapshot.bienesRaw.map((raw) => {
    const id = Number(raw.id);
    const pendingUpdate = updatesPorId.get(id);
    if (!pendingUpdate) {
      return construirBienVista(
        raw,
        catalogos,
        snapshot.prestamosActivosPorBien,
        snapshot.resguardosActivosPorBien,
      );
    }
    const fusionado = { ...raw, ...pendingUpdate.payload };
    const vista = construirBienVista(
      fusionado,
      catalogos,
      snapshot.prestamosActivosPorBien,
      snapshot.resguardosActivosPorBien,
    );
    const foto = pendingUpdate.fotoPendienteId
      ? fotosMap.get(pendingUpdate.fotoPendienteId)
      : undefined;
    return {
      ...vista,
      pendienteSincronizar: true,
      ultimoErrorSync: pendingUpdate.ultimoError,
      fotoPendientePreview: foto?.previewDataUrl,
    };
  });

  // Agregar altas pendientes offline al principio para visibilidad inmediata
  const altasVista = insertsPendientes
    .map((op, idx) => {
      const vista = construirBienVista(
        { id: -(idx + 1), activo: true, dado_de_baja: false, perdido: false, ...op.payload },
        catalogos,
        {},
        {},
      );
      const foto = op.fotoPendienteId ? fotosMap.get(op.fotoPendienteId) : undefined;
      return {
        ...vista,
        localTempId: op.localTempId,
        pendienteSincronizar: true,
        ultimoErrorSync: op.ultimoError,
        fotoPendientePreview: foto?.previewDataUrl,
      };
    })
    .reverse();

  return [...altasVista, ...lista];
}

export async function cargarDatosInventario(
  usuarioId: number | null,
): Promise<DatosInventario> {
  const advertencias: string[] = [];

  const intentarDesdeCache = async (motivoOffline?: string): Promise<DatosInventario> => {
    const [cacheBienes, cacheCatalogos] = await Promise.all([
      leerCacheInventario<SnapshotBienesCache>(CLAVE_CACHE_BIENES),
      leerCatalogosCache(),
    ]);

    if (!cacheBienes || !cacheCatalogos) {
      throw new Error(
        motivoOffline ||
          'Sin conexión a internet y no hay una copia local del inventario almacenada todavía.',
      );
    }

    const bienes = await mezclarConColaOffline(cacheBienes.datos, cacheCatalogos);
    if (motivoOffline) advertencias.push(motivoOffline);

    return {
      bienes,
      catalogos: cacheCatalogos,
      espaciosResponsableIds: cacheBienes.datos.espaciosResponsableIds,
      advertencias,
      desdeCache: true,
      cacheActualizadoEn: cacheBienes.actualizadoEn,
    };
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return intentarDesdeCache('Modo sin conexión: mostrando la última copia guardada en el dispositivo.');
  }

  try {
    const bienesRaw = await traerTodo<Record<string, unknown>>((desde, hasta) =>
      supabase
        .from('bienes')
        .select('*')
        .order('id', { ascending: false })
        .range(desde, hasta),
    );

    const seguro = async <T,>(
      etiqueta: string,
      fn: () => Promise<T[]>,
    ): Promise<T[]> => {
      try {
        return await fn();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error desconocido';
        advertencias.push(`No se pudo cargar ${etiqueta}: ${msg}`);
        return [];
      }
    };

    const [
      edificios,
      espacios,
      articulos,
      familias,
      series,
      marcas,
      modelos,
      tiposBien,
      usuariosRaw,
      prestamoBienesRaw,
      resguardosRaw,
      espaciosRespRaw,
    ] = await Promise.all([
      seguro('edificios', () =>
        traerTodo<EdificioRow>((d, h) =>
          supabase.from('edificios').select('*').order('nombre').range(d, h),
        ),
      ),
      seguro('espacios', () =>
        traerTodo<EspacioRow>((d, h) =>
          supabase.from('espacios').select('*').order('nombre').range(d, h),
        ),
      ),
      seguro('catálogo de artículos', () =>
        traerTodo<CatalogoArticuloRow>((d, h) =>
          supabase.from('catalogo_articulos').select('*').order('nombre').range(d, h),
        ),
      ),
      seguro('familias', () =>
        traerTodo<CatalogoFamiliaRow>((d, h) =>
          supabase.from('catalogo_familias').select('*').order('nombre').range(d, h),
        ),
      ),
      seguro('series', () =>
        traerTodo<CatalogoSerieRow>((d, h) =>
          supabase.from('catalogo_series').select('*').order('nombre').range(d, h),
        ),
      ),
      seguro('marcas', () =>
        traerTodo<MarcaRow>((d, h) =>
          supabase.from('marcas').select('*').order('nombre').range(d, h),
        ),
      ),
      seguro('modelos', () =>
        traerTodo<ModeloRow>((d, h) =>
          supabase.from('modelos').select('*').order('nombre').range(d, h),
        ),
      ),
      seguro('tipos de bien', () =>
        traerTodo<TipoBienRow>((d, h) =>
          supabase.from('tipos_bien').select('*').order('nombre').range(d, h),
        ),
      ),
      seguro('usuarios', () =>
        traerTodo<{
          id: number;
          nombre: string;
          apellidos: string;
          puesto: string | null;
          activo: boolean | null;
          roles: { nombre: string } | { nombre: string }[] | null;
        }>((d, h) =>
          supabase
            .from('usuarios')
            .select('id,nombre,apellidos,puesto,activo,roles(nombre)')
            .order('nombre')
            .range(d, h),
        ),
      ),
      seguro('préstamos activos', () =>
        traerTodo<{
          bien_id: number;
          prestamo_id: number;
          prestamos:
            | { id: number; folio: string; estado: string | null; fecha_devolucion_est: string }
            | { id: number; folio: string; estado: string | null; fecha_devolucion_est: string }[]
            | null;
        }>((d, h) =>
          supabase
            .from('prestamo_bienes')
            .select('bien_id,prestamo_id,prestamos(id,folio,estado,fecha_devolucion_est)')
            .range(d, h),
        ),
      ),
      seguro('resguardos vigentes', () =>
        traerTodo<{
          id: number;
          bien_id: number;
          usuario_id: number;
          fecha_asignacion: string | null;
        }>((d, h) =>
          supabase
            .from('resguardos')
            .select('id,bien_id,usuario_id,fecha_asignacion')
            .eq('activo', true)
            .is('fecha_liberacion', null)
            .range(d, h),
        ),
      ),
      usuarioId
        ? seguro('espacios asignados', () =>
            traerTodo<{ espacio_id: number }>((d, h) =>
              supabase
                .from('responsables_espacio')
                .select('espacio_id')
                .eq('usuario_id', usuarioId)
                .neq('activo', false)
                .range(d, h),
            ),
          )
        : Promise.resolve([]),
    ]);

    const usuarios: UsuarioResumen[] = usuariosRaw.map((u) => {
      const rol = Array.isArray(u.roles) ? u.roles[0] : u.roles;
      return {
        id: u.id,
        nombre: u.nombre,
        apellidos: u.apellidos,
        puesto: u.puesto,
        activo: u.activo,
        rolNombre: rol?.nombre ?? null,
      };
    });

    const prestamosActivosPorBien: SnapshotBienesCache['prestamosActivosPorBien'] = {};
    for (const row of prestamoBienesRaw) {
      const p = Array.isArray(row.prestamos) ? row.prestamos[0] : row.prestamos;
      if (!p) continue;
      if (p.estado === 'pendiente' || p.estado === 'activo' || p.estado === 'vencido') {
        prestamosActivosPorBien[row.bien_id] = {
          prestamoId: p.id,
          folio: p.folio,
          estado: p.estado,
          fechaDevolucionEst: p.fecha_devolucion_est,
        };
      }
    }

    const resguardosActivosPorBien: SnapshotBienesCache['resguardosActivosPorBien'] = {};
    for (const r of resguardosRaw) {
      resguardosActivosPorBien[r.bien_id] = {
        id: r.id,
        usuarioId: r.usuario_id,
        fechaAsignacion: r.fecha_asignacion,
      };
    }

    const catalogos: CatalogosInventario = {
      edificios,
      espacios,
      articulos,
      familias,
      series,
      marcas,
      modelos,
      tiposBien,
      usuarios,
    };

    const espaciosResponsableIds = espaciosRespRaw.map((r) => r.espacio_id);

    const snapshot: SnapshotBienesCache = {
      bienesRaw,
      prestamosActivosPorBien,
      resguardosActivosPorBien,
      espaciosResponsableIds,
    };

    await Promise.all([
      guardarCacheInventario(CLAVE_CACHE_BIENES, snapshot),
      guardarCatalogosCache(catalogos),
    ]);

    const bienes = await mezclarConColaOffline(snapshot, catalogos);

    return {
      bienes,
      catalogos,
      espaciosResponsableIds,
      advertencias,
      desdeCache: false,
      cacheActualizadoEn: new Date().toISOString(),
    };
  } catch (err) {
    if (esErrorDeRed(err)) {
      return intentarDesdeCache(
        'No se pudo conectar con Supabase; se muestra la copia local guardada.',
      );
    }
    throw err;
  }
}

function construirPayloadDesdeFormulario(
  values: BienFormularioValues,
  actorId: number | null,
  esNuevo: boolean,
): BienInsert {
  const interno = values.numInventarioInterno.trim();
  if (!validarNumInventarioInterno(interno)) {
    throw new Error('El número de inventario interno debe iniciar con 09 y tener 7 dígitos (ej. 0900123).');
  }
  if (!values.articuloId) throw new Error('Selecciona un artículo del catálogo.');
  if (!values.descripcion.trim()) throw new Error('Ingresa la descripción del bien.');
  if (!values.tipoBienId) throw new Error('Selecciona el tipo de bien.');
  if (!values.edificioId) throw new Error('Selecciona el edificio donde se ubica el bien.');

  const ahora = new Date().toISOString();
  const base: BienInsert = {
    articulo_id: values.articuloId,
    descripcion: values.descripcion.trim(),
    num_inventario_interno: interno,
    contexto_resguardo: values.contextoResguardo,
    edificio_id: values.edificioId,
    espacio_id: values.espacioId,
    responsable_id: values.responsableId,
    marca_id: values.marcaId,
    modelo_id: values.modeloId,
    num_serie: textoONull(values.numSerie),
    costo: values.costo !== null && !Number.isNaN(values.costo) ? values.costo : null,
    num_factura: textoONull(values.numFactura),
    tipo_bien_id: values.tipoBienId,
    estado: values.estado,
    estado_fisico_oficial: values.estadoFisicoOficial,
    imagen_ruta: textoONull(values.imagenRuta),
    qr_codigo: textoONull(values.qrCodigo),
    codigo_barras: textoONull(values.codigoBarras),
    nfc_uid: textoONull(values.nfcUid),
    actualizado_en: ahora,
  };

  if (esNuevo) {
    base.activo = true;
    base.dado_de_baja = false;
    base.perdido = false;
    base.registrado_por = actorId;
  }

  return base;
}

export interface FotoLocalCapturada {
  blob: Blob;
  fileName: string;
  mimeType: string;
  previewDataUrl: string;
}

export async function crearBien(p: {
  values: BienFormularioValues;
  actorId: number | null;
  fotoLocal?: FotoLocalCapturada | null;
}): Promise<ResultadoGuardadoBien> {
  const payload = construirPayloadDesdeFormulario(p.values, p.actorId, true);
  const advertencias: string[] = [];

  const guardarOffline = async (fotoId?: number): Promise<ResultadoGuardadoBien> => {
    let fotoPendienteId = fotoId;
    if (!fotoPendienteId && p.fotoLocal) {
      fotoPendienteId = await guardarFotoPendienteOffline(p.fotoLocal);
    }
    const localTempId = await encolarAltaBienOffline({
      payload,
      resumen: `${payload.num_inventario_interno} · ${payload.descripcion}`,
      fotoPendienteId,
    });
    return {
      modo: 'offline',
      localTempId,
      advertencias: [
        'Sin conexión: el bien se guardó en IndexedDB y se sincronizará automáticamente al volver internet.',
        ...advertencias,
      ],
    };
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return guardarOffline();
  }

  let fotoPendienteId: number | undefined;
  if (p.fotoLocal) {
    const resDrive = await subirFotoADrive(p.fotoLocal.blob, p.fotoLocal.fileName);
    if (resDrive.ok && resDrive.url) {
      payload.imagen_ruta = resDrive.url;
    } else if (resDrive.pendiente) {
      fotoPendienteId = await guardarFotoPendienteOffline(p.fotoLocal);
      advertencias.push(
        resDrive.motivo ??
          'Edge Function de Google Drive pendiente: la foto quedó guardada localmente.',
      );
    } else if (resDrive.motivo) {
      fotoPendienteId = await guardarFotoPendienteOffline(p.fotoLocal);
      advertencias.push(
        `No se pudo subir la foto a Drive (${resDrive.motivo}); se conservó en el dispositivo.`,
      );
    }
  }

  try {
    const { data, error } = await supabase
      .from('bienes')
      .insert(payload)
      .select('*')
      .single();

    if (error) {
      throw new Error(traducirErrorSupabase(error));
    }

    return {
      modo: 'online',
      bien: data as BienRow,
      advertencias,
    };
  } catch (err) {
    if (esErrorDeRed(err)) {
      return guardarOffline(fotoPendienteId);
    }
    throw err;
  }
}

export async function actualizarBien(p: {
  bien: BienVista;
  values: BienFormularioValues;
  actorId: number | null;
  fotoLocal?: FotoLocalCapturada | null;
}): Promise<ResultadoGuardadoBien> {
  const payload = construirPayloadDesdeFormulario(p.values, p.actorId, false);
  const advertencias: string[] = [];

  // Si es un registro aún pendiente de sincronizar (alta offline), actualizamos su entrada en Dexie
  if (p.bien.localTempId) {
    let fotoPendienteId: number | undefined;
    if (p.fotoLocal) {
      fotoPendienteId = await guardarFotoPendienteOffline(p.fotoLocal);
    }
    const existentePayload = {
      ...payload,
      activo: true,
      dado_de_baja: false,
      perdido: false,
      registrado_por: p.bien.registradoPor ?? p.actorId,
    };
    const ok = await actualizarAltaPendienteOffline({
      localTempId: p.bien.localTempId,
      payload: existentePayload,
      resumen: `${payload.num_inventario_interno} · ${payload.descripcion}`,
      fotoPendienteId,
    });
    if (!ok) {
      throw new Error('No se encontró la operación pendiente en la cola local.');
    }
    return {
      modo: 'offline',
      localTempId: p.bien.localTempId,
      advertencias: ['Registro pendiente actualizado en la cola local.'],
    };
  }

  const updatePayload: BienUpdate = {
    ...payload,
  };

  const guardarOffline = async (fotoId?: number): Promise<ResultadoGuardadoBien> => {
    let fotoPendienteId = fotoId;
    if (!fotoPendienteId && p.fotoLocal) {
      fotoPendienteId = await guardarFotoPendienteOffline(p.fotoLocal);
    }
    await encolarEdicionBienOffline({
      bienId: p.bien.id,
      payload: updatePayload,
      resumen: `${p.values.numInventarioInterno} · ${p.values.descripcion}`,
      fotoPendienteId,
    });
    return {
      modo: 'offline',
      advertencias: [
        'Sin conexión: los cambios se guardaron en IndexedDB y se sincronizarán al recuperar internet.',
        ...advertencias,
      ],
    };
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return guardarOffline();
  }

  let fotoPendienteId: number | undefined;
  if (p.fotoLocal) {
    const resDrive = await subirFotoADrive(p.fotoLocal.blob, p.fotoLocal.fileName);
    if (resDrive.ok && resDrive.url) {
      updatePayload.imagen_ruta = resDrive.url;
    } else {
      fotoPendienteId = await guardarFotoPendienteOffline(p.fotoLocal);
      if (resDrive.motivo) {
        advertencias.push(resDrive.motivo);
      }
    }
  }

  try {
    const { data, error } = await supabase
      .from('bienes')
      .update(updatePayload)
      .eq('id', p.bien.id)
      .select('*')
      .single();

    if (error) {
      throw new Error(traducirErrorSupabase(error));
    }

    return {
      modo: 'online',
      bien: data as BienRow,
      advertencias,
    };
  } catch (err) {
    if (esErrorDeRed(err)) {
      return guardarOffline(fotoPendienteId);
    }
    throw err;
  }
}

/** Vincula un identificador leído a un bien, usando la cola local si no hay red. */
export async function vincularCodigoBien(p: {
  bien: BienVista;
  campo: 'qr_codigo' | 'codigo_barras' | 'nfc_uid';
  valor: string;
}): Promise<'online' | 'offline'> {
  const valor = p.valor.trim();
  if (!valor) throw new Error('El código está vacío.');
  const payload: BienUpdate = { [p.campo]: valor };
  if (p.bien.localTempId) {
    const op = await offlineDb.colaSincronizacion.where('localTempId').equals(p.bien.localTempId).first();
    if (!op?.id) throw new Error('No se encontró el bien pendiente en la cola local.');
    await offlineDb.colaSincronizacion.update(op.id, {
      payload: { ...op.payload, ...payload }, ultimoError: undefined,
    });
    return 'offline';
  }
  const guardarOffline = async () => {
    await encolarEdicionBienOffline({ bienId: p.bien.id, payload, resumen: `${p.bien.numInventarioInterno} · código vinculado` });
    return 'offline' as const;
  };
  if (!navigator.onLine) return guardarOffline();
  try {
    const { error } = await supabase.from('bienes').update(payload).eq('id', p.bien.id);
    if (error) throw new Error(traducirErrorSupabase(error));
    return 'online';
  } catch (err) {
    if (esErrorDeRed(err)) return guardarOffline();
    throw err;
  }
}

export async function marcarBienPerdido(p: {
  bien: BienVista;
  fechaReporteIso: string;
  reportadoPorId: number;
  observaciones: string;
  usuarios: UsuarioResumen[];
  actorId: number | null;
}): Promise<{ advertencias: string[] }> {
  if (p.bien.localTempId || p.bien.id <= 0) {
    throw new Error('Primero sincroniza el bien con el servidor antes de reportar su pérdida.');
  }
  if (!p.observaciones.trim()) {
    throw new Error('Ingresa las observaciones del reporte de pérdida.');
  }
  const ahora = new Date().toISOString();
  const payload: BienUpdate = {
    perdido: true,
    fecha_reporte_perdida: p.fechaReporteIso || ahora,
    reportado_por_id: p.reportadoPorId,
    observaciones_perdida: p.observaciones.trim(),
    actualizado_en: ahora,
  };
  const destinatarios = new Set<number>();
  for (const u of p.usuarios) {
    if (u.activo === false) continue;
    const rol = u.rolNombre?.trim().toLowerCase() ?? '';
    if (rol === 'administrador' || rol === 'admin' || rol === 'secretaria' || rol === 'director') {
      if (u.id !== p.actorId) destinatarios.add(u.id);
    }
  }
  if (p.bien.responsableId && p.bien.responsableId !== p.actorId) {
    destinatarios.add(p.bien.responsableId);
  }

  const codigo = p.bien.numInventario || p.bien.numInventarioInterno;
  const reporta = p.usuarios.find((u) => u.id === p.reportadoPorId);
  const nombreReporta = reporta ? nombreCompletoUsuario(reporta) : `Usuario #${p.reportadoPorId}`;
  const ubicacion = [p.bien.edificioNombre, p.bien.espacioNombre].filter(Boolean).join(' · ');
  const notificacionesPendientes: TablesInsert<'notificaciones'>[] = [...destinatarios].map(
    (destinatarioId) => ({
      destinatario_id: destinatarioId,
      prestamo_id: null,
      tipo: 'bien_perdido',
      titulo: `Bien reportado como perdido: ${codigo}`,
      mensaje: `El bien "${p.bien.descripcion}" (${codigo})${ubicacion ? ` ubicado en ${ubicacion}` : ''} fue reportado como perdido por ${nombreReporta}. Observaciones: ${p.observaciones.trim()}`,
    }),
  );

  const guardarPendiente = async (soloNotificaciones = false) => {
    await encolarEdicionBienOffline({
      bienId: p.bien.id,
      payload: soloNotificaciones ? {} : payload,
      resumen: `${codigo} · reporte de pérdida`,
      notificacionesPendientes,
      soloNotificaciones,
    });
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await guardarPendiente();
    return { advertencias: ['Sin conexión: el reporte de pérdida y sus notificaciones se guardaron localmente para sincronizarse al reconectar.'] };
  }

  try {
    const { error } = await supabase.from('bienes').update(payload).eq('id', p.bien.id);
    if (error) throw new Error(traducirErrorSupabase(error));
  } catch (err) {
    if (!esErrorDeRed(err)) throw err;
    await guardarPendiente();
    return { advertencias: ['Se perdió la conexión: el reporte de pérdida y sus notificaciones se guardaron localmente para sincronizarse al reconectar.'] };
  }

  const advertencias: string[] = [];
  if (notificacionesPendientes.length > 0) {
    const { error } = await supabase.from('notificaciones').insert(notificacionesPendientes);
    if (error) {
      if (esErrorDeRed(error)) {
        await guardarPendiente(true);
        advertencias.push('El bien se marcó como perdido. Las notificaciones quedaron en la cola local y se enviarán al reconectar.');
      } else {
        advertencias.push(`El bien se marcó como perdido, pero no se pudieron enviar las notificaciones (${traducirErrorSupabase(error)}).`);
      }
    }
  }

  return { advertencias };
}

export async function darDeBajaBien(p: {
  bien: BienVista;
}): Promise<void> {
  if (p.bien.localTempId || p.bien.id <= 0) {
    throw new Error('Primero sincroniza el bien con el servidor antes de darlo de baja.');
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Se requiere conexión a internet para validar préstamos y dar de baja el bien.');
  }

  // Verificar en tiempo real que no se encuentre en ningún préstamo pendiente, activo o vencido
  const { data: prestamoRows, error: errPrestamo } = await supabase
    .from('prestamo_bienes')
    .select('prestamo_id,prestamos(folio,estado)')
    .eq('bien_id', p.bien.id);

  if (errPrestamo) {
    throw new Error(traducirErrorSupabase(errPrestamo));
  }

  for (const fila of prestamoRows ?? []) {
    const pres = Array.isArray(fila.prestamos) ? fila.prestamos[0] : fila.prestamos;
    if (pres && (pres.estado === 'pendiente' || pres.estado === 'activo' || pres.estado === 'vencido')) {
      throw new Error(
        `No se puede dar de baja porque el bien está en el préstamo ${pres.folio} (estado: ${pres.estado}). Debe ser devuelto al encargado primero.`,
      );
    }
  }

  const { error } = await supabase
    .from('bienes')
    .update({
      dado_de_baja: true,
      activo: false,
      actualizado_en: new Date().toISOString(),
    })
    .eq('id', p.bien.id);

  if (error) {
    throw new Error(traducirErrorSupabase(error));
  }
}

