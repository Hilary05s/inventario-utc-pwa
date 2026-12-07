import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  DoorOpen,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  UserCheck,
  Users,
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
} from './offlineHelper';
import { useAuth } from './useAuth';
import {
  esAdministrador,
  esDirector,
  esProfesor,
  esSecretaria,
  type EdificioRow,
  type EspacioRow,
  type ResponsableEspacioRow,
  type UsuarioConRol,
  type UsuarioEdificioRow,
} from './types';

type TabActiva = 'edificios' | 'espacios';

interface ResponsableConUsuario extends ResponsableEspacioRow {
  usuario?: {
    id: number;
    nombre: string;
    apellidos: string;
    email: string;
  } | null;
}

interface AsignacionesCacheSnapshot {
  mappedUsers: UsuarioConRol[];
  edificiosList: EdificioRow[];
  espaciosList: EspacioRow[];
  ueList: UsuarioEdificioRow[];
  mappedResp: ResponsableConUsuario[];
}

const CACHE_KEY_ASIGNACIONES = 'asignaciones_modulo_snapshot';

function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function AsignacionesAdmin() {
  const { usuario: usuarioActual, rolNombre, refreshProfile } = useAuth();
  const isAdmin = esAdministrador(rolNombre);

  const [tab, setTab] = useState<TabActiva>(isAdmin ? 'edificios' : 'espacios');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [cacheInfo, setCacheInfo] = useState<string | null>(null);

  // Datos base
  const [usuarios, setUsuarios] = useState<UsuarioConRol[]>([]);
  const [edificios, setEdificios] = useState<EdificioRow[]>([]);
  const [espacios, setEspacios] = useState<EspacioRow[]>([]);
  const [usuariosEdificios, setUsuariosEdificios] = useState<UsuarioEdificioRow[]>([]);
  const [responsables, setResponsables] = useState<ResponsableConUsuario[]>([]);

  // Estado Tab 1: Alcance de edificios
  const [selectedGestorId, setSelectedGestorId] = useState<number | null>(null);
  const [busquedaGestor, setBusquedaGestor] = useState('');
  const [edificiosMarcados, setEdificiosMarcados] = useState<Set<number>>(new Set());
  const [savingEdificios, setSavingEdificios] = useState(false);

  // Estado Tab 2: Responsables de espacios
  const [filtroEdificioId, setFiltroEdificioId] = useState<string>('todos');
  const [busquedaEspacio, setBusquedaEspacio] = useState('');
  const [modalEspacio, setModalEspacio] = useState<EspacioRow | null>(null);
  const [profesorAsignarId, setProfesorAsignarId] = useState('');
  const [rolEnEspacio, setRolEnEspacio] = useState<'principal' | 'suplente'>('principal');
  const [fechaInicio, setFechaInicio] = useState(getTodayISO());
  const [fechaFin, setFechaFin] = useState('');
  const [savingResponsable, setSavingResponsable] = useState(false);

  const mostrarToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const fetchTodo = useCallback(async (): Promise<
    AsignacionesCacheSnapshot & { desdeCache: boolean; actualizadoEn: string | null }
  > => {
    if (estaSinConexion()) {
      const cached = await leerCacheLocal<AsignacionesCacheSnapshot>(CACHE_KEY_ASIGNACIONES);
      if (cached) {
        return { ...cached.datos, desdeCache: true, actualizadoEn: cached.actualizadoEn };
      }
      throw new Error('Sin conexión y sin copia local guardada de asignaciones.');
    }

    try {
      const [usersRes, edifRes, espRes, ueRes, respRes] = await Promise.all([
        supabase
          .from('usuarios')
          .select('*, roles(*)')
          .neq('activo', false)
          .order('apellidos', { ascending: true }),
        supabase
          .from('edificios')
          .select('*')
          .neq('activo', false)
          .order('nombre', { ascending: true }),
        supabase
          .from('espacios')
          .select('*')
          .neq('activo', false)
          .order('nombre', { ascending: true }),
        supabase.from('usuarios_edificios').select('*'),
        supabase
          .from('responsables_espacio')
          .select('*, usuarios(id, nombre, apellidos, email)')
          .neq('activo', false)
          .order('fecha_inicio', { ascending: false }),
      ]);

      if (usersRes.error) throw new Error(usersRes.error.message);
      if (edifRes.error) throw new Error(edifRes.error.message);
      if (espRes.error) throw new Error(espRes.error.message);
      if (ueRes.error) throw new Error(ueRes.error.message);
      if (respRes.error) throw new Error(respRes.error.message);

      const mappedUsers: UsuarioConRol[] = (usersRes.data ?? []).map((u) => {
        const rolObj = Array.isArray(u.roles) ? u.roles[0] : u.roles;
        const { roles: _ignored, ...rest } = u;
        void _ignored;
        return { ...rest, rol: rolObj ?? null };
      });

      const mappedResp: ResponsableConUsuario[] = (respRes.data ?? []).map((r) => {
        const usr = Array.isArray(r.usuarios) ? r.usuarios[0] : r.usuarios;
        const { usuarios: _ignored, ...rest } = r;
        void _ignored;
        return { ...rest, usuario: usr ?? null };
      });

      const snapshot: AsignacionesCacheSnapshot = {
        mappedUsers,
        edificiosList: edifRes.data ?? [],
        espaciosList: espRes.data ?? [],
        ueList: ueRes.data ?? [],
        mappedResp,
      };
      const actualizadoEn = await guardarCacheLocal(CACHE_KEY_ASIGNACIONES, snapshot);
      return { ...snapshot, desdeCache: false, actualizadoEn };
    } catch (err) {
      if (esErrorDeRed(err)) {
        const cached = await leerCacheLocal<AsignacionesCacheSnapshot>(CACHE_KEY_ASIGNACIONES);
        if (cached) {
          return { ...cached.datos, desdeCache: true, actualizadoEn: cached.actualizadoEn };
        }
      }
      throw err;
    }
  }, []);

  const cargarTodo = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTodo();
      setUsuarios(data.mappedUsers);
      setEdificios(data.edificiosList);
      setEspacios(data.espaciosList);
      setUsuariosEdificios(data.ueList);
      setResponsables(data.mappedResp);
      setCacheInfo(data.desdeCache ? data.actualizadoEn : null);
      if (selectedGestorId) {
        setEdificiosMarcados(
          new Set(
            data.ueList
              .filter((ue) => ue.usuario_id === selectedGestorId && ue.activo !== false)
              .map((ue) => ue.edificio_id),
          ),
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar las asignaciones.');
    } finally {
      setLoading(false);
    }
  }, [fetchTodo, selectedGestorId]);

  useEffect(() => {
    let cancelled = false;
    fetchTodo()
      .then((data) => {
        if (cancelled) return;
        setUsuarios(data.mappedUsers);
        setEdificios(data.edificiosList);
        setEspacios(data.espaciosList);
        setUsuariosEdificios(data.ueList);
        setResponsables(data.mappedResp);
        setCacheInfo(data.desdeCache ? data.actualizadoEn : null);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Error al cargar las asignaciones.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchTodo]);

  // Directores y Secretarias para Tab 1
  const gestores = useMemo(() => {
    const q = busquedaGestor.trim().toLowerCase();
    return usuarios.filter((u) => {
      const esGestor = esDirector(u.rol?.nombre) || esSecretaria(u.rol?.nombre);
      if (!esGestor) return false;
      if (!q) return true;
      return `${u.nombre} ${u.apellidos} ${u.email} ${u.rol?.nombre ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [usuarios, busquedaGestor]);

  // Profesores activos para Tab 2
  const profesores = useMemo(
    () => usuarios.filter((u) => esProfesor(u.rol?.nombre)),
    [usuarios],
  );

  const seleccionarGestor = (gestorId: number) => {
    setSelectedGestorId(gestorId);
    const asignados = new Set<number>(
      usuariosEdificios
        .filter((ue) => ue.usuario_id === gestorId && ue.activo !== false)
        .map((ue) => ue.edificio_id),
    );
    setEdificiosMarcados(asignados);
  };

  const toggleEdificio = (edificioId: number) => {
    setEdificiosMarcados((prev) => {
      const next = new Set(prev);
      if (next.has(edificioId)) {
        next.delete(edificioId);
      } else {
        next.add(edificioId);
      }
      return next;
    });
  };

  const handleGuardarEdificios = async () => {
    if (!selectedGestorId) return;
    setSavingEdificios(true);
    setError(null);
    try {
      const existentes = usuariosEdificios.filter((ue) => ue.usuario_id === selectedGestorId);
      const existentesPorEdificio = new Map(existentes.map((ue) => [ue.edificio_id, ue]));

      const paraInsertar: { usuario_id: number; edificio_id: number; activo: boolean }[] = [];
      const idsParaActivar: number[] = [];
      const idsParaDesactivar: number[] = [];

      for (const ed of edificios) {
        const marcado = edificiosMarcados.has(ed.id);
        const previo = existentesPorEdificio.get(ed.id);

        if (marcado && !previo) {
          paraInsertar.push({
            usuario_id: selectedGestorId,
            edificio_id: ed.id,
            activo: true,
          });
        } else if (marcado && previo && previo.activo === false) {
          idsParaActivar.push(previo.id);
        } else if (!marcado && previo && previo.activo !== false) {
          idsParaDesactivar.push(previo.id);
        }
      }

      if (estaSinConexion()) {
        for (const item of paraInsertar) {
          await encolarOperacionOffline({
            tabla: 'usuarios_edificios',
            accion: 'INSERT',
            payload: item,
            resumen: `Asignar edificio #${item.edificio_id} a usuario #${item.usuario_id}`,
          });
        }
        for (const id of idsParaActivar) {
          await encolarOperacionOffline({
            tabla: 'usuarios_edificios',
            accion: 'UPDATE',
            targetId: id,
            payload: { activo: true },
            resumen: `Reactivar asignación de edificio #${id}`,
          });
        }
        for (const id of idsParaDesactivar) {
          await encolarOperacionOffline({
            tabla: 'usuarios_edificios',
            accion: 'UPDATE',
            targetId: id,
            payload: { activo: false },
            resumen: `Desactivar asignación de edificio #${id}`,
          });
        }

        const nextUe: UsuarioEdificioRow[] = [
          ...usuariosEdificios.map((ue) => {
            if (idsParaActivar.includes(ue.id)) return { ...ue, activo: true };
            if (idsParaDesactivar.includes(ue.id)) return { ...ue, activo: false };
            return ue;
          }),
          ...paraInsertar.map((item, idx) => ({
            id: -(Date.now() + idx),
            usuario_id: item.usuario_id,
            edificio_id: item.edificio_id,
            activo: true,
            fecha_hora_registro: new Date().toISOString(),
          })),
        ];
        setUsuariosEdificios(nextUe);
        await guardarCacheLocal(CACHE_KEY_ASIGNACIONES, {
          mappedUsers: usuarios,
          edificiosList: edificios,
          espaciosList: espacios,
          ueList: nextUe,
          mappedResp: responsables,
        });
        mostrarToast('Alcance de edificios guardado sin conexión (pendiente de sincronizar).');
        return;
      }

      if (paraInsertar.length > 0) {
        const { error: insErr } = await supabase.from('usuarios_edificios').insert(paraInsertar);
        if (insErr) throw new Error(insErr.message);
      }

      if (idsParaActivar.length > 0) {
        const { error: actErr } = await supabase
          .from('usuarios_edificios')
          .update({ activo: true })
          .in('id', idsParaActivar);
        if (actErr) throw new Error(actErr.message);
      }

      if (idsParaDesactivar.length > 0) {
        const { error: desErr } = await supabase
          .from('usuarios_edificios')
          .update({ activo: false })
          .in('id', idsParaDesactivar);
        if (desErr) throw new Error(desErr.message);
      }

      await cargarTodo();
      if (usuarioActual?.id === selectedGestorId) {
        await refreshProfile();
      }
      mostrarToast('Edificios asignados actualizados correctamente.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar la asignación de edificios.');
    } finally {
      setSavingEdificios(false);
    }
  };

  // Espacios filtrados para Tab 2
  const edificiosMap = useMemo(
    () => new Map(edificios.map((e) => [e.id, e])),
    [edificios],
  );

  const espaciosFiltrados = useMemo(() => {
    const q = busquedaEspacio.trim().toLowerCase();
    return espacios.filter((esp) => {
      if (filtroEdificioId !== 'todos' && String(esp.edificio_id) !== filtroEdificioId) {
        return false;
      }
      if (!q) return true;
      const texto = `${esp.nombre} ${esp.clave ?? ''} ${esp.tipo ?? ''}`.toLowerCase();
      return texto.includes(q);
    });
  }, [espacios, filtroEdificioId, busquedaEspacio]);

  const abrirModalResponsable = (esp: EspacioRow) => {
    setModalEspacio(esp);
    setProfesorAsignarId('');
    setRolEnEspacio('principal');
    setFechaInicio(getTodayISO());
    setFechaFin('');
  };

  const handleAsignarResponsable = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!modalEspacio || !profesorAsignarId) return;

    setSavingResponsable(true);
    setError(null);
    try {
      const payload = {
        espacio_id: modalEspacio.id,
        usuario_id: Number(profesorAsignarId),
        rol_en_espacio: rolEnEspacio,
        fecha_inicio: fechaInicio,
        fecha_fin: fechaFin || null,
        activo: true,
      };

      if (estaSinConexion()) {
        await encolarOperacionOffline({
          tabla: 'responsables_espacio',
          accion: 'INSERT',
          payload,
          resumen: `Asignar responsable a ${modalEspacio.nombre}`,
        });
        const prof = usuarios.find((u) => u.id === payload.usuario_id);
        const tempResp: ResponsableConUsuario = {
          id: -Date.now(),
          ...payload,
          fecha_hora_registro: new Date().toISOString(),
          usuario: prof
            ? { id: prof.id, nombre: prof.nombre, apellidos: prof.apellidos, email: prof.email }
            : null,
        };
        const nextResp = [tempResp, ...responsables];
        setResponsables(nextResp);
        await guardarCacheLocal(CACHE_KEY_ASIGNACIONES, {
          mappedUsers: usuarios,
          edificiosList: edificios,
          espaciosList: espacios,
          ueList: usuariosEdificios,
          mappedResp: nextResp,
        });
        setModalEspacio(null);
        mostrarToast('Responsable guardado sin conexión (pendiente de sincronizar).');
        return;
      }

      const { error: insErr } = await supabase.from('responsables_espacio').insert(payload);

      if (insErr) throw new Error(insErr.message);

      setModalEspacio(null);
      await cargarTodo();
      mostrarToast('Responsable asignado al espacio correctamente.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al asignar responsable de espacio.');
    } finally {
      setSavingResponsable(false);
    }
  };

  const handleQuitarResponsable = async (asignacionId: number) => {
    setError(null);
    try {
      const payload = { activo: false, fecha_fin: getTodayISO() };

      if (estaSinConexion()) {
        await encolarOperacionOffline({
          tabla: 'responsables_espacio',
          accion: 'UPDATE',
          targetId: asignacionId,
          payload,
          resumen: `Finalizar asignación de responsable #${asignacionId}`,
        });
        const nextResp = responsables.filter((r) => r.id !== asignacionId);
        setResponsables(nextResp);
        await guardarCacheLocal(CACHE_KEY_ASIGNACIONES, {
          mappedUsers: usuarios,
          edificiosList: edificios,
          espaciosList: espacios,
          ueList: usuariosEdificios,
          mappedResp: nextResp,
        });
        mostrarToast('Baja de responsable guardada sin conexión (pendiente de sincronizar).');
        return;
      }

      const { error: updErr } = await supabase
        .from('responsables_espacio')
        .update(payload)
        .eq('id', asignacionId);

      if (updErr) throw new Error(updErr.message);

      await cargarTodo();
      mostrarToast('Asignación de responsable finalizada.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo finalizar la asignación.');
    }
  };

  const gestorSeleccionado = usuarios.find((u) => u.id === selectedGestorId) ?? null;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Asignación de Alcance y Espacios</h1>
          <p className="mt-1 text-sm text-slate-500">
            Administra los edificios asignados a Directores/Secretarias y los profesores responsables
            de aulas y laboratorios.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void cargarTodo()}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {/* Notificaciones */}
      {cacheInfo && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          Mostrando copia local de asignaciones (guardada: {formatearFechaCache(cacheInfo)}).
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
      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('edificios')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
            tab === 'edificios'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>Alcance de Edificios (Directores / Secretarias)</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('espacios')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
            tab === 'espacios'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <DoorOpen className="h-4 w-4" />
          <span>Responsables de Espacios (Profesores)</span>
        </button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-16 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin" />
          <p className="text-sm">Cargando información de asignaciones...</p>
        </div>
      ) : tab === 'edificios' ? (
        /* TAB 1: USUARIOS_EDIFICIOS */
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Lista de Directores y Secretarias */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Directores y Secretarias ({gestores.length})
              </h2>
            </div>

            <div className="relative mb-3">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={busquedaGestor}
                onChange={(e) => setBusquedaGestor(e.target.value)}
                placeholder="Buscar director o secretaria..."
                className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
              />
            </div>

            {gestores.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                No hay Directores o Secretarias activos registrados.
              </div>
            ) : (
              <div className="max-h-[460px] space-y-1.5 overflow-y-auto pr-1">
                {gestores.map((g) => {
                  const count = usuariosEdificios.filter(
                    (ue) => ue.usuario_id === g.id && ue.activo !== false,
                  ).length;
                  const seleccionado = selectedGestorId === g.id;

                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => seleccionarGestor(g.id)}
                      className={`flex w-full items-center justify-between rounded-lg border p-3 text-left transition ${
                        seleccionado
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {g.nombre} {g.apellidos}
                        </p>
                        <p
                          className={`truncate text-xs ${
                            seleccionado ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {g.rol?.nombre} • {g.email}
                        </p>
                      </div>
                      <span
                        className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                          seleccionado
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {count} edif.
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Panel de Edificios asignables */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
            {!gestorSeleccionado ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center text-slate-500">
                <Users className="mb-2 h-10 w-10 text-slate-300" />
                <p className="text-sm font-medium text-slate-700">
                  Selecciona un Director o Secretaria
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Elige un usuario de la lista para marcar qué edificios puede ver y gestionar.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-col gap-2 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {gestorSeleccionado.nombre} {gestorSeleccionado.apellidos}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {gestorSeleccionado.rol?.nombre} • Selecciona los edificios permitidos
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingEdificios}
                    onClick={() => void handleGuardarEdificios()}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {savingEdificios ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    <span>Guardar alcance</span>
                  </button>
                </div>

                {edificios.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">
                    No hay edificios activos registrados en el catálogo.
                  </p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {edificios.map((ed) => {
                      const checked = edificiosMarcados.has(ed.id);
                      return (
                        <label
                          key={ed.id}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                            checked
                              ? 'border-slate-900 bg-slate-50'
                              : 'border-slate-200 hover:bg-slate-50/70'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleEdificio(ed.id)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900">
                              {ed.clave ? `${ed.clave} - ` : ''}
                              {ed.nombre}
                            </p>
                            {ed.direccion && (
                              <p className="truncate text-xs text-slate-500">{ed.direccion}</p>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* TAB 2: RESPONSABLES_ESPACIO */
        <div className="space-y-4">
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={busquedaEspacio}
                onChange={(e) => setBusquedaEspacio(e.target.value)}
                placeholder="Buscar aula, laboratorio o clave..."
                className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
              />
            </div>

            <select
              value={filtroEdificioId}
              onChange={(e) => setFiltroEdificioId(e.target.value)}
              aria-label="Filtrar por edificio"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
            >
              <option value="todos">Todos los edificios</option>
              {edificios.map((ed) => (
                <option key={ed.id} value={String(ed.id)}>
                  {ed.clave ? `${ed.clave} - ` : ''}
                  {ed.nombre}
                </option>
              ))}
            </select>
          </div>

          {espaciosFiltrados.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white py-14 text-center text-sm text-slate-500">
              No se encontraron aulas o laboratorios con los filtros seleccionados.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {espaciosFiltrados.map((esp) => {
                const ed = edificiosMap.get(esp.edificio_id);
                const respEspacio = responsables.filter((r) => r.espacio_id === esp.id);

                return (
                  <div
                    key={esp.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">
                            {esp.clave ? `${esp.clave} - ` : ''}
                            {esp.nombre}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {ed?.nombre ?? `Edificio #${esp.edificio_id}`}
                            {esp.tipo ? ` • ${esp.tipo}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => abrirModalResponsable(esp)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Asignar</span>
                        </button>
                      </div>

                      <div className="mt-4 space-y-2">
                        {respEspacio.length === 0 ? (
                          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-400">
                            Sin profesor responsable asignado.
                          </p>
                        ) : (
                          respEspacio.map((r) => {
                            const esPrincipal =
                              (r.rol_en_espacio ?? '').toLowerCase() === 'principal';
                            return (
                              <div
                                key={r.id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
                                        esPrincipal
                                          ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                                          : 'bg-slate-200 text-slate-700'
                                      }`}
                                    >
                                      {r.rol_en_espacio || 'Responsable'}
                                    </span>
                                    <span className="truncate text-xs font-medium text-slate-900">
                                      {r.usuario
                                        ? `${r.usuario.nombre} ${r.usuario.apellidos}`
                                        : `Usuario #${r.usuario_id}`}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-[11px] text-slate-500">
                                    Desde {r.fecha_inicio}
                                    {r.fecha_fin ? ` hasta ${r.fecha_fin}` : ''}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleQuitarResponsable(r.id)}
                                  className="rounded-md p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                                  title="Finalizar asignación"
                                  aria-label="Finalizar asignación"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal asignar profesor responsable a un espacio */}
      {modalEspacio && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-slate-700" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Asignar Responsable</h2>
                  <p className="text-xs text-slate-500">{modalEspacio.nombre}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalEspacio(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAsignarResponsable} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Profesor *
                </label>
                <select
                  required
                  value={profesorAsignarId}
                  onChange={(e) => setProfesorAsignarId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
                >
                  <option value="">Selecciona un profesor...</option>
                  {profesores.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.nombre} {p.apellidos} ({p.email})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Tipo de responsabilidad *
                </label>
                <select
                  required
                  value={rolEnEspacio}
                  onChange={(e) => setRolEnEspacio(e.target.value as 'principal' | 'suplente')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
                >
                  <option value="principal">Responsable Principal</option>
                  <option value="suplente">Responsable Suplente</option>
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Fecha inicio *
                  </label>
                  <input
                    type="date"
                    required
                    value={fechaInicio}
                    onChange={(e) => setFechaInicio(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Fecha fin (opcional)
                  </label>
                  <input
                    type="date"
                    value={fechaFin}
                    onChange={(e) => setFechaFin(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={savingResponsable}
                  onClick={() => setModalEspacio(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingResponsable}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {savingResponsable && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Guardar asignación</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
