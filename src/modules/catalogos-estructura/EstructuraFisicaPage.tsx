import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  DoorOpen,
  Edit3,
  GitBranch,
  GraduationCap,
  Layers,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Search,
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
import {
  NIVELES_ADSCRIPCION,
  TIPOS_ESPACIO,
  type AdscripcionRow,
  type CarreraRow,
  type DireccionDepartamentoRow,
  type EdificioRow,
  type EspacioRow,
  type TipoEspacio,
} from './types';

type TabEstructura = 'adscripciones' | 'direcciones-carreras' | 'edificios-espacios';

interface AdscripcionForm {
  clave: string;
  descripcion: string;
  nivel: string;
  adscripcionPadreId: string;
  esHoja: boolean;
  activo: boolean;
}

interface DireccionForm {
  nombre: string;
  claveCorta: string;
  adscripcionId: string;
  activo: boolean;
}

interface CarreraForm {
  nombre: string;
  claveCorta: string;
  direccionDepartamentoId: string;
  adscripcionId: string;
  activo: boolean;
}

interface EdificioForm {
  nombre: string;
  clave: string;
  direccion: string;
  direccionDepartamentoId: string;
  adscripcionId: string;
  numAdscripcion: string;
  activo: boolean;
}

interface EspacioForm {
  edificioId: string;
  nombre: string;
  clave: string;
  tipo: TipoEspacio;
  capacidad: string;
  descripcion: string;
  activo: boolean;
}

interface EstructuraCacheSnapshot {
  ads: AdscripcionRow[];
  dirs: DireccionDepartamentoRow[];
  cars: CarreraRow[];
  edifs: EdificioRow[];
  esps: EspacioRow[];
}

const CACHE_KEY_ESTRUCTURA = 'estructura_fisica_snapshot';

export function EstructuraFisicaPage() {
  const [tab, setTab] = useState<TabEstructura>('adscripciones');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [cacheInfo, setCacheInfo] = useState<string | null>(null);

  // Datos
  const [adscripciones, setAdscripciones] = useState<AdscripcionRow[]>([]);
  const [direcciones, setDirecciones] = useState<DireccionDepartamentoRow[]>([]);
  const [carreras, setCarreras] = useState<CarreraRow[]>([]);
  const [edificios, setEdificios] = useState<EdificioRow[]>([]);
  const [espacios, setEspacios] = useState<EspacioRow[]>([]);

  // Filtros Adscripciones
  const [busquedaAds, setBusquedaAds] = useState('');
  const [filtroNivel, setFiltroNivel] = useState<string>('todos');

  // Filtros Direcciones / Carreras
  const [filtroDirCarrera, setFiltroDirCarrera] = useState<string>('todos');

  // Filtros Edificios / Espacios
  const [edificioSeleccionadoId, setEdificioSeleccionadoId] = useState<string>('todos');
  const [filtroTipoEspacio, setFiltroTipoEspacio] = useState<string>('todos');
  const [busquedaEspacio, setBusquedaEspacio] = useState('');

  // Modal Adscripción
  const [adsModalOpen, setAdsModalOpen] = useState(false);
  const [editingAds, setEditingAds] = useState<AdscripcionRow | null>(null);
  const [adsForm, setAdsForm] = useState<AdscripcionForm>({
    clave: '',
    descripcion: '',
    nivel: '1',
    adscripcionPadreId: '',
    esHoja: false,
    activo: true,
  });

  // Modal Dirección/Departamento
  const [dirModalOpen, setDirModalOpen] = useState(false);
  const [editingDir, setEditingDir] = useState<DireccionDepartamentoRow | null>(null);
  const [dirForm, setDirForm] = useState<DireccionForm>({
    nombre: '',
    claveCorta: '',
    adscripcionId: '',
    activo: true,
  });

  // Modal Carrera
  const [carreraModalOpen, setCarreraModalOpen] = useState(false);
  const [editingCarrera, setEditingCarrera] = useState<CarreraRow | null>(null);
  const [carreraForm, setCarreraForm] = useState<CarreraForm>({
    nombre: '',
    claveCorta: '',
    direccionDepartamentoId: '',
    adscripcionId: '',
    activo: true,
  });

  // Modal Edificio
  const [edifModalOpen, setEdifModalOpen] = useState(false);
  const [editingEdif, setEditingEdif] = useState<EdificioRow | null>(null);
  const [edifForm, setEdifForm] = useState<EdificioForm>({
    nombre: '',
    clave: '',
    direccion: '',
    direccionDepartamentoId: '',
    adscripcionId: '',
    numAdscripcion: '',
    activo: true,
  });

  // Modal Espacio
  const [espModalOpen, setEspModalOpen] = useState(false);
  const [editingEsp, setEditingEsp] = useState<EspacioRow | null>(null);
  const [espForm, setEspForm] = useState<EspacioForm>({
    edificioId: '',
    nombre: '',
    clave: '',
    tipo: 'aula',
    capacidad: '',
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
    EstructuraCacheSnapshot & { desdeCache: boolean; actualizadoEn: string | null }
  > => {
    if (estaSinConexion()) {
      const cached = await leerCacheLocal<EstructuraCacheSnapshot>(CACHE_KEY_ESTRUCTURA);
      if (cached) {
        return { ...cached.datos, desdeCache: true, actualizadoEn: cached.actualizadoEn };
      }
      throw new Error('Sin conexión y sin copia local guardada de estructura física.');
    }

    try {
      const [adsRes, dirRes, carRes, edifRes, espRes] = await Promise.all([
        supabase.from('adscripciones').select('*').order('clave', { ascending: true }),
        supabase.from('direcciones_departamentos').select('*').order('nombre', { ascending: true }),
        supabase.from('carreras').select('*').order('nombre', { ascending: true }),
        supabase.from('edificios').select('*').order('nombre', { ascending: true }),
        supabase.from('espacios').select('*').order('nombre', { ascending: true }),
      ]);

      if (adsRes.error) throw new Error(`Adscripciones: ${adsRes.error.message}`);
      if (dirRes.error) throw new Error(`Direcciones: ${dirRes.error.message}`);
      if (carRes.error) throw new Error(`Carreras: ${carRes.error.message}`);
      if (edifRes.error) throw new Error(`Edificios: ${edifRes.error.message}`);
      if (espRes.error) throw new Error(`Espacios: ${espRes.error.message}`);

      const snapshot: EstructuraCacheSnapshot = {
        ads: adsRes.data ?? [],
        dirs: dirRes.data ?? [],
        cars: carRes.data ?? [],
        edifs: edifRes.data ?? [],
        esps: espRes.data ?? [],
      };
      const actualizadoEn = await guardarCacheLocal(CACHE_KEY_ESTRUCTURA, snapshot);
      return { ...snapshot, desdeCache: false, actualizadoEn };
    } catch (err) {
      if (esErrorDeRed(err)) {
        const cached = await leerCacheLocal<EstructuraCacheSnapshot>(CACHE_KEY_ESTRUCTURA);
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
      setAdscripciones(data.ads);
      setDirecciones(data.dirs);
      setCarreras(data.cars);
      setEdificios(data.edifs);
      setEspacios(data.esps);
      setCacheInfo(data.desdeCache ? data.actualizadoEn : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar la estructura física.');
    } finally {
      setLoading(false);
    }
  }, [fetchTodo]);

  useEffect(() => {
    let cancelled = false;
    fetchTodo()
      .then((data) => {
        if (cancelled) return;
        setAdscripciones(data.ads);
        setDirecciones(data.dirs);
        setCarreras(data.cars);
        setEdificios(data.edifs);
        setEspacios(data.esps);
        setCacheInfo(data.desdeCache ? data.actualizadoEn : null);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Error al cargar la estructura física.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchTodo]);

  // Mapas auxiliares
  const adsMap = useMemo(() => new Map(adscripciones.map((a) => [a.id, a])), [adscripciones]);
  const dirMap = useMemo(() => new Map(direcciones.map((d) => [d.id, d])), [direcciones]);
  const edifMap = useMemo(() => new Map(edificios.map((e) => [e.id, e])), [edificios]);

  // Listas filtradas
  const adscripcionesFiltradas = useMemo(() => {
    const q = busquedaAds.trim().toLowerCase();
    return adscripciones.filter((a) => {
      if (filtroNivel !== 'todos' && String(a.nivel) !== filtroNivel) return false;
      if (!q) return true;
      return `${a.clave} ${a.descripcion}`.toLowerCase().includes(q);
    });
  }, [adscripciones, busquedaAds, filtroNivel]);

  const carrerasFiltradas = useMemo(() => {
    if (filtroDirCarrera === 'todos') return carreras;
    return carreras.filter((c) => String(c.direccion_departamento_id) === filtroDirCarrera);
  }, [carreras, filtroDirCarrera]);

  const espaciosFiltrados = useMemo(() => {
    const q = busquedaEspacio.trim().toLowerCase();
    return espacios.filter((esp) => {
      if (
        edificioSeleccionadoId !== 'todos' &&
        String(esp.edificio_id) !== edificioSeleccionadoId
      ) {
        return false;
      }
      if (filtroTipoEspacio !== 'todos' && (esp.tipo ?? '') !== filtroTipoEspacio) {
        return false;
      }
      if (!q) return true;
      return `${esp.nombre} ${esp.clave ?? ''} ${esp.descripcion ?? ''}`.toLowerCase().includes(q);
    });
  }, [espacios, edificioSeleccionadoId, filtroTipoEspacio, busquedaEspacio]);

  type TablaEstructura =
    | 'adscripciones'
    | 'direcciones_departamentos'
    | 'carreras'
    | 'edificios'
    | 'espacios';

  const guardarEnTablaEstructura = async (
    tabla: TablaEstructura,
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

      const nextSnapshot: EstructuraCacheSnapshot = {
        ads: tabla === 'adscripciones' ? applyLocal(adscripciones) : adscripciones,
        dirs: tabla === 'direcciones_departamentos' ? applyLocal(direcciones) : direcciones,
        cars: tabla === 'carreras' ? applyLocal(carreras) : carreras,
        edifs: tabla === 'edificios' ? applyLocal(edificios) : edificios,
        esps: tabla === 'espacios' ? applyLocal(espacios) : espacios,
      };
      setAdscripciones(nextSnapshot.ads);
      setDirecciones(nextSnapshot.dirs);
      setCarreras(nextSnapshot.cars);
      setEdificios(nextSnapshot.edifs);
      setEspacios(nextSnapshot.esps);
      await guardarCacheLocal(CACHE_KEY_ESTRUCTURA, nextSnapshot);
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

  // ==================== HANDLERS ADSCRIPCIONES ====================
  const abrirModalAds = (row?: AdscripcionRow) => {
    setModalError(null);
    if (row) {
      setEditingAds(row);
      setAdsForm({
        clave: row.clave,
        descripcion: row.descripcion,
        nivel: String(row.nivel),
        adscripcionPadreId: row.adscripcion_padre_id ? String(row.adscripcion_padre_id) : '',
        esHoja: Boolean(row.es_hoja),
        activo: row.activo !== false,
      });
    } else {
      setEditingAds(null);
      setAdsForm({
        clave: '',
        descripcion: '',
        nivel: '2',
        adscripcionPadreId: '',
        esHoja: false,
        activo: true,
      });
    }
    setAdsModalOpen(true);
  };

  const guardarAds = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalError(null);
    const clave = adsForm.clave.trim();
    const nivel = Number(adsForm.nivel);

    if (!/^\d{8}$/.test(clave)) {
      setModalError('La clave de adscripción debe contener exactamente 8 dígitos numéricos.');
      return;
    }
    if (nivel < 1 || nivel > 4) {
      setModalError('El nivel debe estar entre 1 y 4.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        clave,
        descripcion: adsForm.descripcion.trim(),
        nivel,
        adscripcion_padre_id: adsForm.adscripcionPadreId
          ? Number(adsForm.adscripcionPadreId)
          : null,
        es_hoja: adsForm.esHoja,
        activo: adsForm.activo,
      };

      const modo = await guardarEnTablaEstructura(
        'adscripciones',
        payload,
        editingAds?.id ?? null,
        `${editingAds ? 'Editar' : 'Crear'} adscripción ${payload.clave}`,
      );
      setAdsModalOpen(false);
      if (modo === 'online') await recargar();
      mostrarToast(
        modo === 'offline'
          ? 'Adscripción guardada sin conexión (pendiente de sincronizar).'
          : editingAds
            ? 'Adscripción actualizada.'
            : 'Adscripción registrada.',
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Error al guardar adscripción.');
    } finally {
      setSaving(false);
    }
  };

  // ==================== HANDLERS DIRECCIONES ====================
  const abrirModalDir = (row?: DireccionDepartamentoRow) => {
    setModalError(null);
    if (row) {
      setEditingDir(row);
      setDirForm({
        nombre: row.nombre,
        claveCorta: row.clave_corta ?? '',
        adscripcionId: String(row.adscripcion_id),
        activo: row.activo !== false,
      });
    } else {
      setEditingDir(null);
      setDirForm({ nombre: '', claveCorta: '', adscripcionId: '', activo: true });
    }
    setDirModalOpen(true);
  };

  const guardarDir = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalError(null);
    if (!dirForm.adscripcionId) {
      setModalError('Selecciona una adscripción.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        nombre: dirForm.nombre.trim(),
        clave_corta: dirForm.claveCorta.trim().toUpperCase() || null,
        adscripcion_id: Number(dirForm.adscripcionId),
        activo: dirForm.activo,
      };
      const modo = await guardarEnTablaEstructura(
        'direcciones_departamentos',
        payload,
        editingDir?.id ?? null,
        `${editingDir ? 'Editar' : 'Crear'} dirección ${payload.nombre}`,
      );
      setDirModalOpen(false);
      if (modo === 'online') await recargar();
      mostrarToast(
        modo === 'offline'
          ? 'Dirección guardada sin conexión (pendiente de sincronizar).'
          : editingDir
            ? 'Dirección / Departamento actualizado.'
            : 'Dirección / Departamento registrado.',
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Error al guardar dirección.');
    } finally {
      setSaving(false);
    }
  };

  // ==================== HANDLERS CARRERAS ====================
  const abrirModalCarrera = (row?: CarreraRow) => {
    setModalError(null);
    if (row) {
      setEditingCarrera(row);
      setCarreraForm({
        nombre: row.nombre,
        claveCorta: row.clave_corta ?? '',
        direccionDepartamentoId: String(row.direccion_departamento_id),
        adscripcionId: String(row.adscripcion_id),
        activo: row.activo !== false,
      });
    } else {
      setEditingCarrera(null);
      setCarreraForm({
        nombre: '',
        claveCorta: '',
        direccionDepartamentoId: filtroDirCarrera !== 'todos' ? filtroDirCarrera : '',
        adscripcionId: '',
        activo: true,
      });
    }
    setCarreraModalOpen(true);
  };

  const guardarCarrera = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalError(null);
    if (!carreraForm.direccionDepartamentoId || !carreraForm.adscripcionId) {
      setModalError('Selecciona la dirección/departamento y la adscripción.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        nombre: carreraForm.nombre.trim(),
        clave_corta: carreraForm.claveCorta.trim().toUpperCase() || null,
        direccion_departamento_id: Number(carreraForm.direccionDepartamentoId),
        adscripcion_id: Number(carreraForm.adscripcionId),
        activo: carreraForm.activo,
      };
      const modo = await guardarEnTablaEstructura(
        'carreras',
        payload,
        editingCarrera?.id ?? null,
        `${editingCarrera ? 'Editar' : 'Crear'} carrera ${payload.nombre}`,
      );
      setCarreraModalOpen(false);
      if (modo === 'online') await recargar();
      mostrarToast(
        modo === 'offline'
          ? 'Carrera guardada sin conexión (pendiente de sincronizar).'
          : editingCarrera
            ? 'Carrera actualizada.'
            : 'Carrera registrada.',
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Error al guardar carrera.');
    } finally {
      setSaving(false);
    }
  };

  // ==================== HANDLERS EDIFICIOS ====================
  const abrirModalEdif = (row?: EdificioRow) => {
    setModalError(null);
    if (row) {
      setEditingEdif(row);
      setEdifForm({
        nombre: row.nombre,
        clave: row.clave ?? '',
        direccion: row.direccion ?? '',
        direccionDepartamentoId: row.direccion_departamento_id
          ? String(row.direccion_departamento_id)
          : '',
        adscripcionId: row.adscripcion_id ? String(row.adscripcion_id) : '',
        numAdscripcion: row.num_adscripcion ?? '',
        activo: row.activo !== false,
      });
    } else {
      setEditingEdif(null);
      setEdifForm({
        nombre: '',
        clave: '',
        direccion: '',
        direccionDepartamentoId: '',
        adscripcionId: '',
        numAdscripcion: '',
        activo: true,
      });
    }
    setEdifModalOpen(true);
  };

  const guardarEdif = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalError(null);
    setSaving(true);
    try {
      const payload = {
        nombre: edifForm.nombre.trim(),
        clave: edifForm.clave.trim().toUpperCase() || null,
        direccion: edifForm.direccion.trim() || null,
        direccion_departamento_id: edifForm.direccionDepartamentoId
          ? Number(edifForm.direccionDepartamentoId)
          : null,
        adscripcion_id: edifForm.adscripcionId ? Number(edifForm.adscripcionId) : null,
        num_adscripcion: edifForm.numAdscripcion.trim() || null,
        activo: edifForm.activo,
      };
      const modo = await guardarEnTablaEstructura(
        'edificios',
        payload,
        editingEdif?.id ?? null,
        `${editingEdif ? 'Editar' : 'Crear'} edificio ${payload.nombre}`,
      );
      setEdifModalOpen(false);
      if (modo === 'online') await recargar();
      mostrarToast(
        modo === 'offline'
          ? 'Edificio guardado sin conexión (pendiente de sincronizar).'
          : editingEdif
            ? 'Edificio actualizado.'
            : 'Edificio registrado.',
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Error al guardar edificio.');
    } finally {
      setSaving(false);
    }
  };

  // ==================== HANDLERS ESPACIOS ====================
  const abrirModalEsp = (row?: EspacioRow) => {
    setModalError(null);
    if (row) {
      setEditingEsp(row);
      setEspForm({
        edificioId: String(row.edificio_id),
        nombre: row.nombre,
        clave: row.clave ?? '',
        tipo: (row.tipo as TipoEspacio) || 'aula',
        capacidad: row.capacidad !== null ? String(row.capacidad) : '',
        descripcion: row.descripcion ?? '',
        activo: row.activo !== false,
      });
    } else {
      setEditingEsp(null);
      setEspForm({
        edificioId: edificioSeleccionadoId !== 'todos' ? edificioSeleccionadoId : '',
        nombre: '',
        clave: '',
        tipo: 'aula',
        capacidad: '',
        descripcion: '',
        activo: true,
      });
    }
    setEspModalOpen(true);
  };

  const guardarEsp = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalError(null);
    if (!espForm.edificioId) {
      setModalError('Selecciona el edificio al que pertenece el espacio.');
      return;
    }
    setSaving(true);
    try {
      const cap = espForm.capacidad.trim() ? Number(espForm.capacidad) : null;
      const payload = {
        edificio_id: Number(espForm.edificioId),
        nombre: espForm.nombre.trim(),
        clave: espForm.clave.trim().toUpperCase() || null,
        tipo: espForm.tipo,
        capacidad: cap !== null && !Number.isNaN(cap) ? cap : null,
        descripcion: espForm.descripcion.trim() || null,
        activo: espForm.activo,
      };
      const modo = await guardarEnTablaEstructura(
        'espacios',
        payload,
        editingEsp?.id ?? null,
        `${editingEsp ? 'Editar' : 'Crear'} espacio ${payload.nombre}`,
      );
      setEspModalOpen(false);
      if (modo === 'online') await recargar();
      mostrarToast(
        modo === 'offline'
          ? 'Espacio guardado sin conexión (pendiente de sincronizar).'
          : editingEsp
            ? 'Espacio actualizado.'
            : 'Espacio registrado.',
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Error al guardar espacio.');
    } finally {
      setSaving(false);
    }
  };

  // Toggle genérico de estado activo
  const toggleActivo = async (
    tabla: TablaEstructura,
    id: number,
    actualActivo: boolean | null,
  ) => {
    setError(null);
    const nuevo = actualActivo === false;
    try {
      const modo = await guardarEnTablaEstructura(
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
        `No se pudo actualizar el estado: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Estructura Física e Institucional</h1>
          <p className="mt-1 text-sm text-slate-500">
            Administra adscripciones, direcciones/departamentos, carreras, edificios y espacios
            físicos de la UTC.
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
          Mostrando copia local de estructura física (guardada: {formatearFechaCache(cacheInfo)}).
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

      {/* Pestañas */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('adscripciones')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
            tab === 'adscripciones'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <GitBranch className="h-4 w-4" />
          <span>Adscripciones ({adscripciones.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('direcciones-carreras')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
            tab === 'direcciones-carreras'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <GraduationCap className="h-4 w-4" />
          <span>
            Direcciones y Carreras ({direcciones.length} / {carreras.length})
          </span>
        </button>
        <button
          type="button"
          onClick={() => setTab('edificios-espacios')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
            tab === 'edificios-espacios'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>
            Edificios y Espacios ({edificios.length} / {espacios.length})
          </span>
        </button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-16 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin" />
          <p className="text-sm">Cargando estructura institucional...</p>
        </div>
      ) : tab === 'adscripciones' ? (
        /* ==================== TAB 1: ADSCRIPCIONES ==================== */
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid flex-1 gap-3 sm:grid-cols-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={busquedaAds}
                  onChange={(e) => setBusquedaAds(e.target.value)}
                  placeholder="Buscar por clave (8 dígitos) o descripción..."
                  className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
                />
              </div>
              <select
                value={filtroNivel}
                onChange={(e) => setFiltroNivel(e.target.value)}
                aria-label="Filtrar por nivel"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
              >
                <option value="todos">Todos los niveles (1 al 4)</option>
                {NIVELES_ADSCRIPCION.map((n) => (
                  <option key={n.value} value={String(n.value)}>
                    {n.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => abrirModalAds()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              <span>Nueva Adscripción</span>
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3">Clave</th>
                    <th className="px-4 py-3">Descripción</th>
                    <th className="px-4 py-3">Nivel</th>
                    <th className="hidden px-4 py-3 md:table-cell">Adscripción Padre</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {adscripcionesFiltradas.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                        No se encontraron adscripciones.
                      </td>
                    </tr>
                  ) : (
                    adscripcionesFiltradas.map((a) => {
                      const padre = a.adscripcion_padre_id
                        ? adsMap.get(a.adscripcion_padre_id)
                        : null;
                      const activo = a.activo !== false;
                      return (
                        <tr key={a.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                            {a.clave}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900">{a.descripcion}</div>
                            {a.es_hoja && (
                              <span className="mt-0.5 inline-flex rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-700">
                                Nodo hoja
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                              Nivel {a.nivel}
                            </span>
                          </td>
                          <td className="hidden px-4 py-3 text-xs text-slate-600 md:table-cell">
                            {padre ? `${padre.clave} - ${padre.descripcion}` : '— (Raíz)'}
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
                                onClick={() => abrirModalAds(a)}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                title="Editar"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void toggleActivo('adscripciones', a.id, a.activo)}
                                className={`rounded-lg border p-1.5 ${
                                  activo
                                    ? 'border-red-200 text-red-600 hover:bg-red-50'
                                    : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                                }`}
                                title={activo ? 'Desactivar' : 'Activar'}
                              >
                                <Power className="h-4 w-4" />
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
      ) : tab === 'direcciones-carreras' ? (
        /* ==================== TAB 2: DIRECCIONES Y CARRERAS ==================== */
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Panel Direcciones / Departamentos */}
          <div className="space-y-4 lg:col-span-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="h-5 w-5 text-slate-700" />
                <h2 className="text-base font-semibold text-slate-900">
                  Direcciones / Departamentos
                </h2>
              </div>
              <button
                type="button"
                onClick={() => abrirModalDir()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nueva Dirección</span>
              </button>
            </div>

            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
              {direcciones.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  No hay direcciones o departamentos registrados.
                </p>
              ) : (
                direcciones.map((d) => {
                  const ads = adsMap.get(d.adscripcion_id);
                  const activo = d.activo !== false;
                  const seleccionada = filtroDirCarrera === String(d.id);
                  return (
                    <div
                      key={d.id}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition ${
                        seleccionada
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200 hover:bg-slate-50/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setFiltroDirCarrera(seleccionada ? 'todos' : String(d.id))
                        }
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          {d.clave_corta && (
                            <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                              {d.clave_corta}
                            </span>
                          )}
                          <span className="truncate text-sm font-medium text-slate-900">
                            {d.nombre}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-500">
                          Adscripción: {ads ? `${ads.clave} - ${ads.descripcion}` : `#${d.adscripcion_id}`}
                        </p>
                      </button>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            activo
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {activo ? 'Activo' : 'Inactivo'}
                        </span>
                        <button
                          type="button"
                          onClick={() => abrirModalDir(d)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Editar"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void toggleActivo('direcciones_departamentos', d.id, d.activo)
                          }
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

          {/* Panel Carreras */}
          <div className="space-y-4 lg:col-span-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-slate-700" />
                <h2 className="text-base font-semibold text-slate-900">Carreras</h2>
                {filtroDirCarrera !== 'todos' && (
                  <button
                    type="button"
                    onClick={() => setFiltroDirCarrera('todos')}
                    className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-200"
                  >
                    Ver todas ×
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => abrirModalCarrera()}
                disabled={direcciones.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nueva Carrera</span>
              </button>
            </div>

            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
              {carrerasFiltradas.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  {direcciones.length === 0
                    ? 'Registra primero una Dirección / Departamento para poder agregar carreras.'
                    : 'No hay carreras registradas para este filtro.'}
                </p>
              ) : (
                carrerasFiltradas.map((c) => {
                  const dir = dirMap.get(c.direccion_departamento_id);
                  const ads = adsMap.get(c.adscripcion_id);
                  const activo = c.activo !== false;
                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50/60"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {c.clave_corta && (
                            <span className="rounded bg-blue-50 px-2 py-0.5 font-mono text-xs font-semibold text-blue-700 ring-1 ring-blue-200">
                              {c.clave_corta}
                            </span>
                          )}
                          <span className="truncate text-sm font-medium text-slate-900">
                            {c.nombre}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-500">
                          Dirección: {dir?.clave_corta || dir?.nombre || `#${c.direccion_departamento_id}`}{' '}
                          • Adscripción: {ads?.clave ?? `#${c.adscripcion_id}`}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            activo
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {activo ? 'Activo' : 'Inactivo'}
                        </span>
                        <button
                          type="button"
                          onClick={() => abrirModalCarrera(c)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Editar"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleActivo('carreras', c.id, c.activo)}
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
      ) : (
        /* ==================== TAB 3: EDIFICIOS Y ESPACIOS ==================== */
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Columna Edificios */}
          <div className="space-y-4 lg:col-span-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-slate-700" />
                <h2 className="text-base font-semibold text-slate-900">Edificios</h2>
              </div>
              <button
                type="button"
                onClick={() => abrirModalEdif()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nuevo Edificio</span>
              </button>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
              <button
                type="button"
                onClick={() => setEdificioSeleccionadoId('todos')}
                className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                  edificioSeleccionadoId === 'todos'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>Todos los edificios</span>
                <span>{espacios.length} espacios</span>
              </button>

              {edificios.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No hay edificios registrados.
                </p>
              ) : (
                edificios.map((ed) => {
                  const countEsp = espacios.filter((e) => e.edificio_id === ed.id).length;
                  const activo = ed.activo !== false;
                  const sel = edificioSeleccionadoId === String(ed.id);

                  return (
                    <div
                      key={ed.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-3 transition ${
                        sel ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:bg-slate-50/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setEdificioSeleccionadoId(String(ed.id))}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          {ed.clave && (
                            <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                              {ed.clave}
                            </span>
                          )}
                          <span className="truncate text-sm font-medium text-slate-900">
                            {ed.nombre}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {countEsp} espacio(s)
                          {ed.num_adscripcion ? ` • Ads: ${ed.num_adscripcion}` : ''}
                        </p>
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => abrirModalEdif(ed)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Editar edificio"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleActivo('edificios', ed.id, ed.activo)}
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

          {/* Columna Espacios */}
          <div className="space-y-4 lg:col-span-7">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <DoorOpen className="h-5 w-5 text-slate-700" />
                <h2 className="text-base font-semibold text-slate-900">
                  Espacios (Aulas, Laboratorios, Oficinas...)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => abrirModalEsp()}
                disabled={edificios.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nuevo Espacio</span>
              </button>
            </div>

            <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={busquedaEspacio}
                  onChange={(e) => setBusquedaEspacio(e.target.value)}
                  placeholder="Buscar espacio o clave..."
                  className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
                />
              </div>
              <select
                value={filtroTipoEspacio}
                onChange={(e) => setFiltroTipoEspacio(e.target.value)}
                aria-label="Filtrar por tipo de espacio"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
              >
                <option value="todos">Todos los tipos</option>
                {TIPOS_ESPACIO.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-3">Espacio</th>
                      <th className="px-4 py-3">Tipo</th>
                      <th className="px-4 py-3">Capacidad</th>
                      <th className="px-4 py-3">Estado</th>
                      <th className="px-4 py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {espaciosFiltrados.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                          {edificios.length === 0
                            ? 'Registra primero un edificio para agregar espacios.'
                            : 'No se encontraron espacios.'}
                        </td>
                      </tr>
                    ) : (
                      espaciosFiltrados.map((esp) => {
                        const ed = edifMap.get(esp.edificio_id);
                        const activo = esp.activo !== false;
                        return (
                          <tr key={esp.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3">
                              <div className="font-medium text-slate-900">
                                {esp.clave ? `${esp.clave} - ` : ''}
                                {esp.nombre}
                              </div>
                              <div className="text-xs text-slate-500">
                                {ed?.nombre ?? `Edificio #${esp.edificio_id}`}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                                {esp.tipo || 'Sin tipo'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              {esp.capacidad !== null ? `${esp.capacidad} pers.` : '—'}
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
                                  onClick={() => abrirModalEsp(esp)}
                                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                                  title="Editar espacio"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void toggleActivo('espacios', esp.id, esp.activo)}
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
        </div>
      )}

      {/* ==================== MODAL ADSCRIPCIÓN ==================== */}
      {adsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingAds ? 'Editar Adscripción' : 'Nueva Adscripción'}
              </h2>
              <button
                type="button"
                onClick={() => setAdsModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={guardarAds} className="space-y-4 p-6">
              {modalError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {modalError}
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Clave (8 dígitos) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={8}
                    value={adsForm.clave}
                    onChange={(e) =>
                      setAdsForm({ ...adsForm, clave: e.target.value.replace(/\D/g, '') })
                    }
                    placeholder="Ej. 73111100"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nivel *</label>
                  <select
                    required
                    value={adsForm.nivel}
                    onChange={(e) => setAdsForm({ ...adsForm, nivel: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  >
                    {NIVELES_ADSCRIPCION.map((n) => (
                      <option key={n.value} value={String(n.value)}>
                        {n.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Descripción *
                </label>
                <input
                  type="text"
                  required
                  value={adsForm.descripcion}
                  onChange={(e) => setAdsForm({ ...adsForm, descripcion: e.target.value })}
                  placeholder="Ej. CARRERA ACUICULTURA"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Adscripción padre (opcional)
                </label>
                <select
                  value={adsForm.adscripcionPadreId}
                  onChange={(e) => setAdsForm({ ...adsForm, adscripcionPadreId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                >
                  <option value="">Sin padre (raíz)</option>
                  {adscripciones
                    .filter((a) => !editingAds || a.id !== editingAds.id)
                    .map((a) => (
                      <option key={a.id} value={String(a.id)}>
                        [N{a.nivel}] {a.clave} - {a.descripcion}
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={adsForm.esHoja}
                    onChange={(e) => setAdsForm({ ...adsForm, esHoja: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span>Es nodo hoja</span>
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={adsForm.activo}
                    onChange={(e) => setAdsForm({ ...adsForm, activo: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span>Activo</span>
                </label>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setAdsModalOpen(false)}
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

      {/* ==================== MODAL DIRECCIÓN / DEPARTAMENTO ==================== */}
      {dirModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingDir ? 'Editar Dirección / Departamento' : 'Nueva Dirección / Departamento'}
              </h2>
              <button
                type="button"
                onClick={() => setDirModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={guardarDir} className="space-y-4 p-6">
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
                  value={dirForm.nombre}
                  onChange={(e) => setDirForm({ ...dirForm, nombre: e.target.value })}
                  placeholder="Ej. Dirección de Ciencias Agropecuarias"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Clave corta</label>
                <input
                  type="text"
                  maxLength={20}
                  value={dirForm.claveCorta}
                  onChange={(e) => setDirForm({ ...dirForm, claveCorta: e.target.value })}
                  placeholder="Ej. DCA, DN, RECTO"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Adscripción *
                </label>
                <select
                  required
                  value={dirForm.adscripcionId}
                  onChange={(e) => setDirForm({ ...dirForm, adscripcionId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                >
                  <option value="">Selecciona una adscripción...</option>
                  {adscripciones.map((a) => (
                    <option key={a.id} value={String(a.id)}>
                      {a.clave} - {a.descripcion}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={dirForm.activo}
                  onChange={(e) => setDirForm({ ...dirForm, activo: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <span>Activo</span>
              </label>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setDirModalOpen(false)}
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

      {/* ==================== MODAL CARRERA ==================== */}
      {carreraModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingCarrera ? 'Editar Carrera' : 'Nueva Carrera'}
              </h2>
              <button
                type="button"
                onClick={() => setCarreraModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={guardarCarrera} className="space-y-4 p-6">
              {modalError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {modalError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nombre de la carrera *
                </label>
                <input
                  type="text"
                  required
                  value={carreraForm.nombre}
                  onChange={(e) => setCarreraForm({ ...carreraForm, nombre: e.target.value })}
                  placeholder="Ej. Acuicultura"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Clave corta</label>
                <input
                  type="text"
                  maxLength={20}
                  value={carreraForm.claveCorta}
                  onChange={(e) => setCarreraForm({ ...carreraForm, claveCorta: e.target.value })}
                  placeholder="Ej. ACU, PAB, TA"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Dirección / Departamento *
                </label>
                <select
                  required
                  value={carreraForm.direccionDepartamentoId}
                  onChange={(e) =>
                    setCarreraForm({ ...carreraForm, direccionDepartamentoId: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                >
                  <option value="">Selecciona una dirección...</option>
                  {direcciones.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.clave_corta ? `${d.clave_corta} - ` : ''}
                      {d.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Adscripción *
                </label>
                <select
                  required
                  value={carreraForm.adscripcionId}
                  onChange={(e) =>
                    setCarreraForm({ ...carreraForm, adscripcionId: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                >
                  <option value="">Selecciona una adscripción...</option>
                  {adscripciones.map((a) => (
                    <option key={a.id} value={String(a.id)}>
                      {a.clave} - {a.descripcion}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={carreraForm.activo}
                  onChange={(e) => setCarreraForm({ ...carreraForm, activo: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <span>Activo</span>
              </label>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setCarreraModalOpen(false)}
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

      {/* ==================== MODAL EDIFICIO ==================== */}
      {edifModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingEdif ? 'Editar Edificio' : 'Nuevo Edificio'}
              </h2>
              <button
                type="button"
                onClick={() => setEdifModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={guardarEdif} className="space-y-4 p-6">
              {modalError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {modalError}
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nombre *</label>
                  <input
                    type="text"
                    required
                    value={edifForm.nombre}
                    onChange={(e) => setEdifForm({ ...edifForm, nombre: e.target.value })}
                    placeholder="Ej. Edificio III"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Clave</label>
                  <input
                    type="text"
                    maxLength={20}
                    value={edifForm.clave}
                    onChange={(e) => setEdifForm({ ...edifForm, clave: e.target.value })}
                    placeholder="Ej. ED-III"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Dirección / Ubicación
                </label>
                <input
                  type="text"
                  value={edifForm.direccion}
                  onChange={(e) => setEdifForm({ ...edifForm, direccion: e.target.value })}
                  placeholder="Ej. Campus Principal, Zona Sur"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Dirección / Departamento
                </label>
                <select
                  value={edifForm.direccionDepartamentoId}
                  onChange={(e) =>
                    setEdifForm({ ...edifForm, direccionDepartamentoId: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                >
                  <option value="">Ninguno</option>
                  {direcciones.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.clave_corta ? `${d.clave_corta} - ` : ''}
                      {d.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Adscripción
                  </label>
                  <select
                    value={edifForm.adscripcionId}
                    onChange={(e) => {
                      const val = e.target.value;
                      const ads = val ? adsMap.get(Number(val)) : undefined;
                      setEdifForm({
                        ...edifForm,
                        adscripcionId: val,
                        numAdscripcion: ads ? ads.clave : edifForm.numAdscripcion,
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  >
                    <option value="">Ninguna</option>
                    {adscripciones.map((a) => (
                      <option key={a.id} value={String(a.id)}>
                        {a.clave} - {a.descripcion}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Núm. Adscripción
                  </label>
                  <input
                    type="text"
                    maxLength={8}
                    value={edifForm.numAdscripcion}
                    onChange={(e) => setEdifForm({ ...edifForm, numAdscripcion: e.target.value })}
                    placeholder="Ej. 73113000"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={edifForm.activo}
                  onChange={(e) => setEdifForm({ ...edifForm, activo: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <span>Activo</span>
              </label>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setEdifModalOpen(false)}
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

      {/* ==================== MODAL ESPACIO ==================== */}
      {espModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingEsp ? 'Editar Espacio' : 'Nuevo Espacio'}
              </h2>
              <button
                type="button"
                onClick={() => setEspModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={guardarEsp} className="space-y-4 p-6">
              {modalError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {modalError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Edificio *</label>
                <select
                  required
                  value={espForm.edificioId}
                  onChange={(e) => setEspForm({ ...espForm, edificioId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                >
                  <option value="">Selecciona un edificio...</option>
                  {edificios.map((ed) => (
                    <option key={ed.id} value={String(ed.id)}>
                      {ed.clave ? `${ed.clave} - ` : ''}
                      {ed.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nombre *</label>
                  <input
                    type="text"
                    required
                    value={espForm.nombre}
                    onChange={(e) => setEspForm({ ...espForm, nombre: e.target.value })}
                    placeholder="Ej. Laboratorio de Redes"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Clave</label>
                  <input
                    type="text"
                    maxLength={30}
                    value={espForm.clave}
                    onChange={(e) => setEspForm({ ...espForm, clave: e.target.value })}
                    placeholder="Ej. LAB-01"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Tipo *</label>
                  <select
                    required
                    value={espForm.tipo}
                    onChange={(e) => setEspForm({ ...espForm, tipo: e.target.value as TipoEspacio })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  >
                    {TIPOS_ESPACIO.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Capacidad</label>
                  <input
                    type="number"
                    min={0}
                    value={espForm.capacidad}
                    onChange={(e) => setEspForm({ ...espForm, capacidad: e.target.value })}
                    placeholder="Ej. 30"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Descripción
                </label>
                <textarea
                  rows={2}
                  value={espForm.descripcion}
                  onChange={(e) => setEspForm({ ...espForm, descripcion: e.target.value })}
                  placeholder="Detalles adicionales del aula, laboratorio u oficina..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={espForm.activo}
                  onChange={(e) => setEspForm({ ...espForm, activo: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <span>Activo</span>
              </label>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setEspModalOpen(false)}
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
