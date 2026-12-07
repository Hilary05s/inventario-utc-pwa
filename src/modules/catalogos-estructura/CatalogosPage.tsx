import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Boxes,
  CheckCircle2,
  Cpu,
  Edit3,
  FolderTree,
  Layers,
  Loader2,
  Package,
  Plus,
  Power,
  RefreshCw,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { supabase } from '../../config/supabase';
import {
  encolarOperacionOffline,
  esErrorDeRed,
  estaSinConexion,
  formatearFechaCache,
  guardarCacheLocal,
  leerCacheLocal,
} from '../auth-usuarios/offlineHelper';
import { useAuth } from '../auth-usuarios/useAuth';
import type {
  CatalogoArticuloRow,
  CatalogoFamiliaRow,
  CatalogoSerieRow,
  MarcaRow,
  ModeloRow,
  TipoBienRow,
} from './types';

type TabCatalogos = 'series-familias-articulos' | 'marcas-modelos';

interface SerieForm {
  codigo: string;
  nombre: string;
  descripcion: string;
  activo: boolean;
}

interface FamiliaForm {
  serieId: string;
  codigo: string;
  nombre: string;
  activo: boolean;
}

interface ArticuloForm {
  familiaId: string;
  codigo: string;
  nombre: string;
  tipoBienId: string;
  precio: string;
  numFactura: string;
  imagenRuta: string;
}

interface MarcaForm {
  nombre: string;
  descripcion: string;
  activo: boolean;
}

interface ModeloForm {
  marcaId: string;
  nombre: string;
  descripcion: string;
  activo: boolean;
}

function formatPrecio(valor: number | null): string {
  if (valor === null || Number.isNaN(valor)) return '—';
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
  }).format(valor);
}

interface CatalogosCacheSnapshot {
  seriesList: CatalogoSerieRow[];
  familiasList: CatalogoFamiliaRow[];
  articulosList: CatalogoArticuloRow[];
  tiposBienList: TipoBienRow[];
  marcasList: MarcaRow[];
  modelosList: ModeloRow[];
}

const CACHE_KEY_CATALOGOS_BIENES = 'catalogos_bienes_snapshot';

export function CatalogosPage() {
  const { hasPermission } = useAuth();
  const puedeSeriesArticulos = hasPermission('series_familias_articulos');
  const puedeMarcasModelos = hasPermission('marcas_modelos_tipos');

  const [tab, setTab] = useState<TabCatalogos>(
    puedeSeriesArticulos ? 'series-familias-articulos' : 'marcas-modelos',
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [cacheInfo, setCacheInfo] = useState<string | null>(null);

  // Datos
  const [series, setSeries] = useState<CatalogoSerieRow[]>([]);
  const [familias, setFamilias] = useState<CatalogoFamiliaRow[]>([]);
  const [articulos, setArticulos] = useState<CatalogoArticuloRow[]>([]);
  const [tiposBien, setTiposBien] = useState<TipoBienRow[]>([]);
  const [marcas, setMarcas] = useState<MarcaRow[]>([]);
  const [modelos, setModelos] = useState<ModeloRow[]>([]);

  // Filtros en cascada Series -> Familias -> Artículos
  const [serieSelId, setSerieSelId] = useState<string>('todas');
  const [familiaSelId, setFamiliaSelId] = useState<string>('todas');
  const [busquedaArticulo, setBusquedaArticulo] = useState('');

  // Filtros Marcas -> Modelos
  const [marcaSelId, setMarcaSelId] = useState<string>('todas');
  const [busquedaMarca, setBusquedaMarca] = useState('');
  const [busquedaModelo, setBusquedaModelo] = useState('');

  // Modales
  const [serieModalOpen, setSerieModalOpen] = useState(false);
  const [editingSerie, setEditingSerie] = useState<CatalogoSerieRow | null>(null);
  const [serieForm, setSerieForm] = useState<SerieForm>({
    codigo: '',
    nombre: '',
    descripcion: '',
    activo: true,
  });

  const [familiaModalOpen, setFamiliaModalOpen] = useState(false);
  const [editingFamilia, setEditingFamilia] = useState<CatalogoFamiliaRow | null>(null);
  const [familiaForm, setFamiliaForm] = useState<FamiliaForm>({
    serieId: '',
    codigo: '',
    nombre: '',
    activo: true,
  });

  const [articuloModalOpen, setArticuloModalOpen] = useState(false);
  const [editingArticulo, setEditingArticulo] = useState<CatalogoArticuloRow | null>(null);
  const [articuloForm, setArticuloForm] = useState<ArticuloForm>({
    familiaId: '',
    codigo: '',
    nombre: '',
    tipoBienId: '',
    precio: '',
    numFactura: '',
    imagenRuta: '',
  });

  const [marcaModalOpen, setMarcaModalOpen] = useState(false);
  const [editingMarca, setEditingMarca] = useState<MarcaRow | null>(null);
  const [marcaForm, setMarcaForm] = useState<MarcaForm>({
    nombre: '',
    descripcion: '',
    activo: true,
  });

  const [modeloModalOpen, setModeloModalOpen] = useState(false);
  const [editingModelo, setEditingModelo] = useState<ModeloRow | null>(null);
  const [modeloForm, setModeloForm] = useState<ModeloForm>({
    marcaId: '',
    nombre: '',
    descripcion: '',
    activo: true,
  });

  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const mostrarToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const fetchTodo = useCallback(async (): Promise<
    CatalogosCacheSnapshot & { desdeCache: boolean; actualizadoEn: string | null }
  > => {
    if (estaSinConexion()) {
      const cached = await leerCacheLocal<CatalogosCacheSnapshot>(CACHE_KEY_CATALOGOS_BIENES);
      if (cached) {
        return { ...cached.datos, desdeCache: true, actualizadoEn: cached.actualizadoEn };
      }
      throw new Error('Sin conexión y sin copia local guardada de catálogos.');
    }

    try {
      const [serRes, famRes, artRes, tbRes, marRes, modRes] = await Promise.all([
        supabase.from('catalogo_series').select('*').order('codigo', { ascending: true }),
        supabase.from('catalogo_familias').select('*').order('codigo', { ascending: true }),
        supabase.from('catalogo_articulos').select('*').order('codigo', { ascending: true }),
        supabase.from('tipos_bien').select('*').neq('activo', false).order('nombre', { ascending: true }),
        supabase.from('marcas').select('*').order('nombre', { ascending: true }),
        supabase.from('modelos').select('*').order('nombre', { ascending: true }),
      ]);

      if (serRes.error) throw new Error(`Series: ${serRes.error.message}`);
      if (famRes.error) throw new Error(`Familias: ${famRes.error.message}`);
      if (artRes.error) throw new Error(`Artículos: ${artRes.error.message}`);
      if (tbRes.error) throw new Error(`Tipos de bien: ${tbRes.error.message}`);
      if (marRes.error) throw new Error(`Marcas: ${marRes.error.message}`);
      if (modRes.error) throw new Error(`Modelos: ${modRes.error.message}`);

      const snapshot: CatalogosCacheSnapshot = {
        seriesList: serRes.data ?? [],
        familiasList: famRes.data ?? [],
        articulosList: artRes.data ?? [],
        tiposBienList: tbRes.data ?? [],
        marcasList: marRes.data ?? [],
        modelosList: modRes.data ?? [],
      };
      const actualizadoEn = await guardarCacheLocal(CACHE_KEY_CATALOGOS_BIENES, snapshot);
      return { ...snapshot, desdeCache: false, actualizadoEn };
    } catch (err) {
      if (esErrorDeRed(err)) {
        const cached = await leerCacheLocal<CatalogosCacheSnapshot>(CACHE_KEY_CATALOGOS_BIENES);
        if (cached) {
          return { ...cached.datos, desdeCache: true, actualizadoEn: cached.actualizadoEn };
        }
      }
      throw err;
    }
  }, []);

  const recargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTodo();
      setSeries(data.seriesList);
      setFamilias(data.familiasList);
      setArticulos(data.articulosList);
      setTiposBien(data.tiposBienList);
      setMarcas(data.marcasList);
      setModelos(data.modelosList);
      setCacheInfo(data.desdeCache ? data.actualizadoEn : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar los catálogos.');
    } finally {
      setLoading(false);
    }
  }, [fetchTodo]);

  useEffect(() => {
    let cancelled = false;
    fetchTodo()
      .then((data) => {
        if (cancelled) return;
        setSeries(data.seriesList);
        setFamilias(data.familiasList);
        setArticulos(data.articulosList);
        setTiposBien(data.tiposBienList);
        setMarcas(data.marcasList);
        setModelos(data.modelosList);
        setCacheInfo(data.desdeCache ? data.actualizadoEn : null);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Error al cargar los catálogos.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchTodo]);

  // Mapas auxiliares
  const seriesMap = useMemo(() => new Map(series.map((s) => [s.id, s])), [series]);
  const familiasMap = useMemo(() => new Map(familias.map((f) => [f.id, f])), [familias]);
  const tiposBienMap = useMemo(() => new Map(tiposBien.map((t) => [t.id, t])), [tiposBien]);
  const marcasMap = useMemo(() => new Map(marcas.map((m) => [m.id, m])), [marcas]);

  // Cascada filtrada
  const familiasFiltradas = useMemo(() => {
    if (serieSelId === 'todas') return familias;
    return familias.filter((f) => String(f.serie_id) === serieSelId);
  }, [familias, serieSelId]);

  const articulosFiltrados = useMemo(() => {
    const q = busquedaArticulo.trim().toLowerCase();
    return articulos.filter((art) => {
      if (familiaSelId !== 'todas' && String(art.familia_id) !== familiaSelId) {
        return false;
      }
      if (familiaSelId === 'todas' && serieSelId !== 'todas') {
        const fam = familiasMap.get(art.familia_id);
        if (!fam || String(fam.serie_id) !== serieSelId) return false;
      }
      if (!q) return true;
      return `${art.codigo} ${art.nombre} ${art.num_factura ?? ''}`.toLowerCase().includes(q);
    });
  }, [articulos, familiaSelId, serieSelId, familiasMap, busquedaArticulo]);

  const marcasFiltradas = useMemo(() => {
    const q = busquedaMarca.trim().toLowerCase();
    if (!q) return marcas;
    return marcas.filter((m) => `${m.nombre} ${m.descripcion ?? ''}`.toLowerCase().includes(q));
  }, [marcas, busquedaMarca]);

  const modelosFiltrados = useMemo(() => {
    const q = busquedaModelo.trim().toLowerCase();
    return modelos.filter((mod) => {
      if (marcaSelId !== 'todas' && String(mod.marca_id) !== marcaSelId) return false;
      if (!q) return true;
      return `${mod.nombre} ${mod.descripcion ?? ''}`.toLowerCase().includes(q);
    });
  }, [modelos, marcaSelId, busquedaModelo]);

  type TablaCatalogo =
    | 'catalogo_series'
    | 'catalogo_familias'
    | 'catalogo_articulos'
    | 'marcas'
    | 'modelos';

  const guardarEnTablaCatalogo = async (
    tabla: TablaCatalogo,
    payload: Record<string, unknown>,
    editingId: number | null,
    resumen: string,
  ): Promise<'online' | 'offline'> => {
    if (estaSinConexion()) {
      await encolarOperacionOffline({
        tabla,
        accion: editingId !== null ? 'UPDATE' : 'INSERT',
        targetId: editingId ?? undefined,
        payload,
        resumen,
      });

      const nowIso = new Date().toISOString();
      const applyLocal = <T extends { id: number }>(lista: T[]): T[] => {
        if (editingId !== null) {
          return lista.map((item) => (item.id === editingId ? { ...item, ...payload } : item));
        }
        return [
          ...lista,
          { id: -Date.now(), fecha_hora_registro: nowIso, ...payload } as unknown as T,
        ];
      };

      const nextSnapshot: CatalogosCacheSnapshot = {
        seriesList: tabla === 'catalogo_series' ? applyLocal(series) : series,
        familiasList: tabla === 'catalogo_familias' ? applyLocal(familias) : familias,
        articulosList: tabla === 'catalogo_articulos' ? applyLocal(articulos) : articulos,
        tiposBienList: tiposBien,
        marcasList: tabla === 'marcas' ? applyLocal(marcas) : marcas,
        modelosList: tabla === 'modelos' ? applyLocal(modelos) : modelos,
      };
      setSeries(nextSnapshot.seriesList);
      setFamilias(nextSnapshot.familiasList);
      setArticulos(nextSnapshot.articulosList);
      setMarcas(nextSnapshot.marcasList);
      setModelos(nextSnapshot.modelosList);
      await guardarCacheLocal(CACHE_KEY_CATALOGOS_BIENES, nextSnapshot);
      return 'offline';
    }

    if (editingId !== null) {
      const { error: err } = await supabase
        .from(tabla)
        .update(payload as never)
        .eq('id', editingId);
      if (err) throw new Error(err.message);
    } else {
      const { error: err } = await supabase.from(tabla).insert(payload as never);
      if (err) throw new Error(err.message);
    }
    return 'online';
  };

  // ==================== HANDLERS SERIES ====================
  const abrirModalSerie = (row?: CatalogoSerieRow) => {
    setModalError(null);
    if (row) {
      setEditingSerie(row);
      setSerieForm({
        codigo: row.codigo,
        nombre: row.nombre,
        descripcion: row.descripcion ?? '',
        activo: row.activo !== false,
      });
    } else {
      setEditingSerie(null);
      setSerieForm({ codigo: '', nombre: '', descripcion: '', activo: true });
    }
    setSerieModalOpen(true);
  };

  const guardarSerie = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalError(null);
    const codigo = serieForm.codigo.trim();
    if (!/^\d{2}$/.test(codigo)) {
      setModalError('El código de la serie debe tener exactamente 2 dígitos (ej. 51).');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        codigo,
        nombre: serieForm.nombre.trim(),
        descripcion: serieForm.descripcion.trim() || null,
        activo: serieForm.activo,
      };
      const modo = await guardarEnTablaCatalogo(
        'catalogo_series',
        payload,
        editingSerie?.id ?? null,
        `${editingSerie ? 'Editar' : 'Crear'} serie ${payload.codigo}`,
      );
      setSerieModalOpen(false);
      if (modo === 'online') await recargar();
      mostrarToast(
        modo === 'offline'
          ? 'Serie guardada sin conexión (pendiente de sincronizar).'
          : editingSerie
            ? 'Serie actualizada.'
            : 'Serie registrada.',
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Error al guardar serie.');
    } finally {
      setSaving(false);
    }
  };

  // ==================== HANDLERS FAMILIAS ====================
  const abrirModalFamilia = (row?: CatalogoFamiliaRow) => {
    setModalError(null);
    if (row) {
      setEditingFamilia(row);
      setFamiliaForm({
        serieId: String(row.serie_id),
        codigo: row.codigo,
        nombre: row.nombre,
        activo: row.activo !== false,
      });
    } else {
      setEditingFamilia(null);
      setFamiliaForm({
        serieId: serieSelId !== 'todas' ? serieSelId : '',
        codigo: '',
        nombre: '',
        activo: true,
      });
    }
    setFamiliaModalOpen(true);
  };

  const guardarFamilia = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalError(null);
    const codigo = familiaForm.codigo.trim();
    if (!familiaForm.serieId) {
      setModalError('Selecciona una serie.');
      return;
    }
    if (!/^\d{2}$/.test(codigo)) {
      setModalError('El código de la familia debe tener exactamente 2 dígitos (ej. 01).');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        serie_id: Number(familiaForm.serieId),
        codigo,
        nombre: familiaForm.nombre.trim(),
        activo: familiaForm.activo,
      };
      const modo = await guardarEnTablaCatalogo(
        'catalogo_familias',
        payload,
        editingFamilia?.id ?? null,
        `${editingFamilia ? 'Editar' : 'Crear'} familia ${payload.codigo}`,
      );
      setFamiliaModalOpen(false);
      if (modo === 'online') await recargar();
      mostrarToast(
        modo === 'offline'
          ? 'Familia guardada sin conexión (pendiente de sincronizar).'
          : editingFamilia
            ? 'Familia actualizada.'
            : 'Familia registrada.',
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Error al guardar familia.');
    } finally {
      setSaving(false);
    }
  };

  // ==================== HANDLERS ARTÍCULOS ====================
  const abrirModalArticulo = (row?: CatalogoArticuloRow) => {
    setModalError(null);
    if (row) {
      setEditingArticulo(row);
      setArticuloForm({
        familiaId: String(row.familia_id),
        codigo: row.codigo,
        nombre: row.nombre,
        tipoBienId: row.tipo_bien_id ? String(row.tipo_bien_id) : '',
        precio: row.precio !== null ? String(row.precio) : '',
        numFactura: row.num_factura ?? '',
        imagenRuta: row.imagen_ruta ?? '',
      });
    } else {
      setEditingArticulo(null);
      setArticuloForm({
        familiaId: familiaSelId !== 'todas' ? familiaSelId : '',
        codigo: '',
        nombre: '',
        tipoBienId: tiposBien[0] ? String(tiposBien[0].id) : '',
        precio: '',
        numFactura: '',
        imagenRuta: '',
      });
    }
    setArticuloModalOpen(true);
  };

  const guardarArticulo = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalError(null);
    const codigo = articuloForm.codigo.trim();
    if (!articuloForm.familiaId) {
      setModalError('Selecciona una familia.');
      return;
    }
    if (!/^\d{4}$/.test(codigo)) {
      setModalError('El código del artículo debe tener exactamente 4 dígitos (ej. 0001).');
      return;
    }
    setSaving(true);
    try {
      const precioNum = articuloForm.precio.trim() ? Number(articuloForm.precio) : null;
      const payload = {
        familia_id: Number(articuloForm.familiaId),
        codigo,
        nombre: articuloForm.nombre.trim(),
        tipo_bien_id: articuloForm.tipoBienId ? Number(articuloForm.tipoBienId) : null,
        precio: precioNum !== null && !Number.isNaN(precioNum) ? precioNum : null,
        num_factura: articuloForm.numFactura.trim() || null,
        imagen_ruta: articuloForm.imagenRuta.trim() || null,
      };
      const modo = await guardarEnTablaCatalogo(
        'catalogo_articulos',
        payload,
        editingArticulo?.id ?? null,
        `${editingArticulo ? 'Editar' : 'Crear'} artículo ${payload.codigo}`,
      );
      setArticuloModalOpen(false);
      if (modo === 'online') await recargar();
      mostrarToast(
        modo === 'offline'
          ? 'Artículo guardado sin conexión (pendiente de sincronizar).'
          : editingArticulo
            ? 'Artículo actualizado.'
            : 'Artículo registrado.',
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Error al guardar artículo.');
    } finally {
      setSaving(false);
    }
  };

  // ==================== HANDLERS MARCAS ====================
  const abrirModalMarca = (row?: MarcaRow) => {
    setModalError(null);
    if (row) {
      setEditingMarca(row);
      setMarcaForm({
        nombre: row.nombre,
        descripcion: row.descripcion ?? '',
        activo: row.activo !== false,
      });
    } else {
      setEditingMarca(null);
      setMarcaForm({ nombre: '', descripcion: '', activo: true });
    }
    setMarcaModalOpen(true);
  };

  const guardarMarca = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalError(null);
    setSaving(true);
    try {
      const payload = {
        nombre: marcaForm.nombre.trim(),
        descripcion: marcaForm.descripcion.trim() || null,
        activo: marcaForm.activo,
      };
      const modo = await guardarEnTablaCatalogo(
        'marcas',
        payload,
        editingMarca?.id ?? null,
        `${editingMarca ? 'Editar' : 'Crear'} marca ${payload.nombre}`,
      );
      setMarcaModalOpen(false);
      if (modo === 'online') await recargar();
      mostrarToast(
        modo === 'offline'
          ? 'Marca guardada sin conexión (pendiente de sincronizar).'
          : editingMarca
            ? 'Marca actualizada.'
            : 'Marca registrada.',
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Error al guardar marca.');
    } finally {
      setSaving(false);
    }
  };

  // ==================== HANDLERS MODELOS ====================
  const abrirModalModelo = (row?: ModeloRow) => {
    setModalError(null);
    if (row) {
      setEditingModelo(row);
      setModeloForm({
        marcaId: String(row.marca_id),
        nombre: row.nombre,
        descripcion: row.descripcion ?? '',
        activo: row.activo !== false,
      });
    } else {
      setEditingModelo(null);
      setModeloForm({
        marcaId: marcaSelId !== 'todas' ? marcaSelId : '',
        nombre: '',
        descripcion: '',
        activo: true,
      });
    }
    setModeloModalOpen(true);
  };

  const guardarModelo = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalError(null);
    if (!modeloForm.marcaId) {
      setModalError('Selecciona la marca a la que pertenece el modelo.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        marca_id: Number(modeloForm.marcaId),
        nombre: modeloForm.nombre.trim(),
        descripcion: modeloForm.descripcion.trim() || null,
        activo: modeloForm.activo,
      };
      const modo = await guardarEnTablaCatalogo(
        'modelos',
        payload,
        editingModelo?.id ?? null,
        `${editingModelo ? 'Editar' : 'Crear'} modelo ${payload.nombre}`,
      );
      setModeloModalOpen(false);
      if (modo === 'online') await recargar();
      mostrarToast(
        modo === 'offline'
          ? 'Modelo guardado sin conexión (pendiente de sincronizar).'
          : editingModelo
            ? 'Modelo actualizado.'
            : 'Modelo registrado.',
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Error al guardar modelo.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActivo = async (
    tabla: 'catalogo_series' | 'catalogo_familias' | 'marcas' | 'modelos',
    id: number,
    actualActivo: boolean | null,
  ) => {
    setError(null);
    const nuevo = actualActivo === false;
    try {
      const modo = await guardarEnTablaCatalogo(
        tabla,
        { activo: nuevo },
        id,
        `${nuevo ? 'Activar' : 'Desactivar'} registro #${id} en ${tabla}`,
      );
      if (modo === 'online') await recargar();
      mostrarToast(
        modo === 'offline'
          ? 'Cambio de estado guardado sin conexión (pendiente de sincronizar).'
          : nuevo
            ? 'Registro activado.'
            : 'Registro desactivado.',
      );
    } catch (err) {
      setError(
        `No se pudo cambiar el estado: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  };

  // Vista previa del código de inventario en el modal de artículos
  const prefijoPreview = useMemo(() => {
    if (!articuloForm.familiaId) return null;
    const fam = familiasMap.get(Number(articuloForm.familiaId));
    const ser = fam ? seriesMap.get(fam.serie_id) : undefined;
    if (!ser || !fam) return null;
    const artCod = articuloForm.codigo.padEnd(4, '_');
    return `${ser.codigo}${fam.codigo}${artCod}09XXXXX`;
  }, [articuloForm.familiaId, articuloForm.codigo, familiasMap, seriesMap]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Catálogos de Bienes</h1>
          <p className="mt-1 text-sm text-slate-500">
            Administra series, familias, artículos, marcas y modelos para el alta de inventario.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void recargar()}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {/* Notificaciones */}
      {cacheInfo && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          Mostrando copia local de catálogos (guardada: {formatearFechaCache(cacheInfo)}).
        </div>
      )}

      {toast && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Pestañas según permisos del rol */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        {puedeSeriesArticulos && (
          <button
            type="button"
            onClick={() => setTab('series-familias-articulos')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
              tab === 'series-familias-articulos'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FolderTree className="h-4 w-4" />
            <span>
              Series, Familias y Artículos ({series.length} / {familias.length} / {articulos.length})
            </span>
          </button>
        )}
        {puedeMarcasModelos && (
          <button
            type="button"
            onClick={() => setTab('marcas-modelos')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
              tab === 'marcas-modelos'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Tag className="h-4 w-4" />
            <span>
              Marcas y Modelos ({marcas.length} / {modelos.length})
            </span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-16 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin" />
          <p className="text-sm">Cargando catálogos...</p>
        </div>
      ) : tab === 'series-familias-articulos' && puedeSeriesArticulos ? (
        /* ==================== TAB 1: SERIES -> FAMILIAS -> ARTÍCULOS ==================== */
        <div className="space-y-6">
          {/* Fila superior: Series (izq) y Familias (der) */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Series */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-slate-700" />
                  <h2 className="text-sm font-semibold text-slate-900">
                    1. Series (Código 2 dígitos)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => abrirModalSerie()}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Nueva Serie</span>
                </button>
              </div>

              <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                <button
                  type="button"
                  onClick={() => {
                    setSerieSelId('todas');
                    setFamiliaSelId('todas');
                  }}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-medium ${
                    serieSelId === 'todas'
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>Todas las series</span>
                  <span>{series.length}</span>
                </button>

                {series.map((s) => {
                  const sel = serieSelId === String(s.id);
                  const activo = s.activo !== false;
                  return (
                    <div
                      key={s.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 transition ${
                        sel ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:bg-slate-50/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSerieSelId(String(s.id));
                          setFamiliaSelId('todas');
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-xs font-semibold text-white">
                            {s.codigo}
                          </span>
                          <span className="truncate text-sm font-medium text-slate-900">
                            {s.nombre}
                          </span>
                        </div>
                        {s.descripcion && (
                          <p className="mt-0.5 truncate text-xs text-slate-500">{s.descripcion}</p>
                        )}
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => abrirModalSerie(s)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Editar serie"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleActivo('catalogo_series', s.id, s.activo)}
                          className={`rounded-lg border p-1.5 ${
                            activo
                              ? 'border-red-200 text-red-600 hover:bg-red-50'
                              : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                          }`}
                          title={activo ? 'Desactivar' : 'Activar'}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Familias */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Boxes className="h-4 w-4 text-slate-700" />
                  <h2 className="text-sm font-semibold text-slate-900">
                    2. Familias (Código 2 dígitos)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => abrirModalFamilia()}
                  disabled={series.length === 0}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Nueva Familia</span>
                </button>
              </div>

              <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                <button
                  type="button"
                  onClick={() => setFamiliaSelId('todas')}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-medium ${
                    familiaSelId === 'todas'
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>Todas las familias mostradas</span>
                  <span>{familiasFiltradas.length}</span>
                </button>

                {familiasFiltradas.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    {series.length === 0
                      ? 'Crea primero una Serie para agregar familias.'
                      : 'No hay familias registradas para esta serie.'}
                  </p>
                ) : (
                  familiasFiltradas.map((f) => {
                    const ser = seriesMap.get(f.serie_id);
                    const sel = familiaSelId === String(f.id);
                    const activo = f.activo !== false;
                    return (
                      <div
                        key={f.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 transition ${
                          sel
                            ? 'border-slate-900 bg-slate-50'
                            : 'border-slate-200 hover:bg-slate-50/70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setFamiliaSelId(String(f.id))}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-blue-700 ring-1 ring-blue-200">
                              {ser?.codigo ?? '??'}-{f.codigo}
                            </span>
                            <span className="truncate text-sm font-medium text-slate-900">
                              {f.nombre}
                            </span>
                          </div>
                        </button>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => abrirModalFamilia(f)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Editar familia"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleActivo('catalogo_familias', f.id, f.activo)}
                            className={`rounded-lg border p-1.5 ${
                              activo
                                ? 'border-red-200 text-red-600 hover:bg-red-50'
                                : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                            }`}
                            title={activo ? 'Desactivar' : 'Activar'}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Fila inferior: Artículos */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <Package className="h-5 w-5 text-slate-700" />
                <h2 className="text-base font-semibold text-slate-900">
                  3. Artículos del Catálogo (Código 4 dígitos)
                </h2>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={busquedaArticulo}
                    onChange={(e) => setBusquedaArticulo(e.target.value)}
                    placeholder="Buscar artículo, código o factura..."
                    className="w-full rounded-lg border border-slate-300 py-1.5 pr-3 pl-9 text-sm focus:border-slate-900 focus:outline-none sm:w-64"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => abrirModalArticulo()}
                  disabled={familias.length === 0}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>Nuevo Artículo</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3">Código Completo</th>
                    <th className="px-4 py-3">Nombre del Artículo</th>
                    <th className="px-4 py-3">Tipo de Bien</th>
                    <th className="px-4 py-3">Precio</th>
                    <th className="hidden px-4 py-3 md:table-cell">Núm. Factura</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {articulosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                        {familias.length === 0
                          ? 'Crea primero una Serie y una Familia para registrar artículos.'
                          : 'No se encontraron artículos con los filtros seleccionados.'}
                      </td>
                    </tr>
                  ) : (
                    articulosFiltrados.map((art) => {
                      const fam = familiasMap.get(art.familia_id);
                      const ser = fam ? seriesMap.get(fam.serie_id) : undefined;
                      const tb = art.tipo_bien_id ? tiposBienMap.get(art.tipo_bien_id) : undefined;
                      const prefijo = `${ser?.codigo ?? '??'}${fam?.codigo ?? '??'}${art.codigo}`;

                      return (
                        <tr key={art.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <span className="font-mono text-xs font-semibold text-slate-900">
                              {prefijo}
                            </span>
                            <div className="text-[11px] text-slate-400">
                              {ser?.nombre ?? ''} / {fam?.nombre ?? ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-900">{art.nombre}</td>
                          <td className="px-4 py-3">
                            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                              {tb?.nombre ?? 'Sin definir'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-slate-700">
                            {formatPrecio(art.precio)}
                          </td>
                          <td className="hidden px-4 py-3 font-mono text-xs text-slate-500 md:table-cell">
                            {art.num_factura || '—'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => abrirModalArticulo(art)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                              title="Editar artículo"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* ==================== TAB 2: MARCAS -> MODELOS ==================== */
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Columna Marcas */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Tag className="h-4 w-4 text-slate-700" />
                <h2 className="text-sm font-semibold text-slate-900">Marcas ({marcas.length})</h2>
              </div>
              <button
                type="button"
                onClick={() => abrirModalMarca()}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nueva Marca</span>
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={busquedaMarca}
                onChange={(e) => setBusquedaMarca(e.target.value)}
                placeholder="Buscar marca..."
                className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="max-h-[460px] space-y-1.5 overflow-y-auto pr-1">
              <button
                type="button"
                onClick={() => setMarcaSelId('todas')}
                className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-medium ${
                  marcaSelId === 'todas'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>Todas las marcas</span>
                <span>{modelos.length} modelos</span>
              </button>

              {marcasFiltradas.map((m) => {
                const countMod = modelos.filter((mod) => mod.marca_id === m.id).length;
                const sel = marcaSelId === String(m.id);
                const activo = m.activo !== false;
                return (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 transition ${
                      sel ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:bg-slate-50/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setMarcaSelId(String(m.id))}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-sm font-medium text-slate-900">{m.nombre}</p>
                      <p className="truncate text-xs text-slate-500">
                        {countMod} modelo(s)
                        {m.descripcion ? ` • ${m.descripcion}` : ''}
                      </p>
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => abrirModalMarca(m)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Editar marca"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleActivo('marcas', m.id, m.activo)}
                        className={`rounded-lg border p-1.5 ${
                          activo
                            ? 'border-red-200 text-red-600 hover:bg-red-50'
                            : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                        }`}
                        title={activo ? 'Desactivar' : 'Activar'}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Columna Modelos */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-7">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-slate-700" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Modelos ({modelosFiltrados.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => abrirModalModelo()}
                disabled={marcas.length === 0}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nuevo Modelo</span>
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={busquedaModelo}
                onChange={(e) => setBusquedaModelo(e.target.value)}
                placeholder="Buscar modelo..."
                className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3">Modelo</th>
                    <th className="px-4 py-3">Marca</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {modelosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-10 text-center text-slate-500">
                        {marcas.length === 0
                          ? 'Registra primero una marca para poder agregar modelos.'
                          : 'No se encontraron modelos.'}
                      </td>
                    </tr>
                  ) : (
                    modelosFiltrados.map((mod) => {
                      const marca = marcasMap.get(mod.marca_id);
                      const activo = mod.activo !== false;
                      return (
                        <tr key={mod.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900">{mod.nombre}</div>
                            {mod.descripcion && (
                              <div className="text-xs text-slate-500">{mod.descripcion}</div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                              {marca?.nombre ?? `Marca #${mod.marca_id}`}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                activo
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {activo ? 'Activo' : 'Inactivo'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => abrirModalModelo(mod)}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                                title="Editar modelo"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void toggleActivo('modelos', mod.id, mod.activo)}
                                className={`rounded-lg border p-1.5 ${
                                  activo
                                    ? 'border-red-200 text-red-600 hover:bg-red-50'
                                    : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                                }`}
                                title={activo ? 'Desactivar' : 'Activar'}
                              >
                                <Power className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL SERIE ==================== */}
      {serieModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingSerie ? 'Editar Serie' : 'Nueva Serie'}
              </h2>
              <button
                type="button"
                onClick={() => setSerieModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={guardarSerie} className="space-y-4 p-6">
              {modalError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {modalError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Código (2 dígitos) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={2}
                  value={serieForm.codigo}
                  onChange={(e) =>
                    setSerieForm({ ...serieForm, codigo: e.target.value.replace(/\D/g, '') })
                  }
                  placeholder="Ej. 51"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Nombre *</label>
                <input
                  type="text"
                  required
                  value={serieForm.nombre}
                  onChange={(e) => setSerieForm({ ...serieForm, nombre: e.target.value })}
                  placeholder="Ej. Mobiliario y Equipo de Administración"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Descripción</label>
                <textarea
                  rows={2}
                  value={serieForm.descripcion}
                  onChange={(e) => setSerieForm({ ...serieForm, descripcion: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={serieForm.activo}
                  onChange={(e) => setSerieForm({ ...serieForm, activo: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <span>Activo</span>
              </label>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setSerieModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Guardar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL FAMILIA ==================== */}
      {familiaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingFamilia ? 'Editar Familia' : 'Nueva Familia'}
              </h2>
              <button
                type="button"
                onClick={() => setFamiliaModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={guardarFamilia} className="space-y-4 p-6">
              {modalError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {modalError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Serie *</label>
                <select
                  required
                  value={familiaForm.serieId}
                  onChange={(e) => setFamiliaForm({ ...familiaForm, serieId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                >
                  <option value="">Selecciona una serie...</option>
                  {series.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.codigo} - {s.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Código (2 dígitos) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={2}
                  value={familiaForm.codigo}
                  onChange={(e) =>
                    setFamiliaForm({ ...familiaForm, codigo: e.target.value.replace(/\D/g, '') })
                  }
                  placeholder="Ej. 01"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Nombre *</label>
                <input
                  type="text"
                  required
                  value={familiaForm.nombre}
                  onChange={(e) => setFamiliaForm({ ...familiaForm, nombre: e.target.value })}
                  placeholder="Ej. Equipo de Cómputo"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={familiaForm.activo}
                  onChange={(e) => setFamiliaForm({ ...familiaForm, activo: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <span>Activo</span>
              </label>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setFamiliaModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Guardar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL ARTÍCULO ==================== */}
      {articuloModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingArticulo ? 'Editar Artículo' : 'Nuevo Artículo'}
              </h2>
              <button
                type="button"
                onClick={() => setArticuloModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={guardarArticulo} className="space-y-4 p-6">
              {modalError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {modalError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Familia *</label>
                <select
                  required
                  value={articuloForm.familiaId}
                  onChange={(e) => setArticuloForm({ ...articuloForm, familiaId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                >
                  <option value="">Selecciona una familia...</option>
                  {familias.map((f) => {
                    const ser = seriesMap.get(f.serie_id);
                    return (
                      <option key={f.id} value={String(f.id)}>
                        [{ser?.codigo ?? '??'}-{f.codigo}] {f.nombre}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Código (4 dígitos) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={4}
                    value={articuloForm.codigo}
                    onChange={(e) =>
                      setArticuloForm({
                        ...articuloForm,
                        codigo: e.target.value.replace(/\D/g, ''),
                      })
                    }
                    placeholder="Ej. 0001"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Tipo de Bien
                  </label>
                  <select
                    value={articuloForm.tipoBienId}
                    onChange={(e) =>
                      setArticuloForm({ ...articuloForm, tipoBienId: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  >
                    <option value="">Selecciona tipo...</option>
                    {tiposBien.map((tb) => (
                      <option key={tb.id} value={String(tb.id)}>
                        {tb.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {prefijoPreview && (
                <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  Vista previa de número de inventario:{' '}
                  <span className="font-mono font-semibold text-slate-900">{prefijoPreview}</span>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Nombre *</label>
                <input
                  type="text"
                  required
                  value={articuloForm.nombre}
                  onChange={(e) => setArticuloForm({ ...articuloForm, nombre: e.target.value })}
                  placeholder="Ej. Computadora de Escritorio"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Precio referencial (MXN)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={articuloForm.precio}
                    onChange={(e) => setArticuloForm({ ...articuloForm, precio: e.target.value })}
                    placeholder="Ej. 18500.00"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Número de Factura
                  </label>
                  <input
                    type="text"
                    value={articuloForm.numFactura}
                    onChange={(e) =>
                      setArticuloForm({ ...articuloForm, numFactura: e.target.value })
                    }
                    placeholder="Ej. FAC-2026-0142"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setArticuloModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Guardar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL MARCA ==================== */}
      {marcaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingMarca ? 'Editar Marca' : 'Nueva Marca'}
              </h2>
              <button
                type="button"
                onClick={() => setMarcaModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={guardarMarca} className="space-y-4 p-6">
              {modalError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {modalError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Nombre *</label>
                <input
                  type="text"
                  required
                  value={marcaForm.nombre}
                  onChange={(e) => setMarcaForm({ ...marcaForm, nombre: e.target.value })}
                  placeholder="Ej. Dell, HP, Lenovo, Epson"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Descripción</label>
                <textarea
                  rows={2}
                  value={marcaForm.descripcion}
                  onChange={(e) => setMarcaForm({ ...marcaForm, descripcion: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={marcaForm.activo}
                  onChange={(e) => setMarcaForm({ ...marcaForm, activo: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <span>Activo</span>
              </label>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setMarcaModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Guardar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL MODELO ==================== */}
      {modeloModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingModelo ? 'Editar Modelo' : 'Nuevo Modelo'}
              </h2>
              <button
                type="button"
                onClick={() => setModeloModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={guardarModelo} className="space-y-4 p-6">
              {modalError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {modalError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Marca *</label>
                <select
                  required
                  value={modeloForm.marcaId}
                  onChange={(e) => setModeloForm({ ...modeloForm, marcaId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                >
                  <option value="">Selecciona una marca...</option>
                  {marcas.map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      {m.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Nombre *</label>
                <input
                  type="text"
                  required
                  value={modeloForm.nombre}
                  onChange={(e) => setModeloForm({ ...modeloForm, nombre: e.target.value })}
                  placeholder="Ej. OptiPlex 7090, PowerLite E20"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Descripción</label>
                <textarea
                  rows={2}
                  value={modeloForm.descripcion}
                  onChange={(e) => setModeloForm({ ...modeloForm, descripcion: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={modeloForm.activo}
                  onChange={(e) => setModeloForm({ ...modeloForm, activo: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <span>Activo</span>
              </label>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModeloModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Guardar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
