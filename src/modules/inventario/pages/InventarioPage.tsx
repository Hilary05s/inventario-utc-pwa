import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArchiveX,
  CheckCircle2,
  CloudOff,
  Edit3,
  Eye,
  FilterX,
  ImageOff,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Search,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { esAdministrador, esSecretaria } from '../../auth-usuarios/types';
import { useAuth } from '../../auth-usuarios/useAuth';
import { BienDetalleModal } from '../components/BienDetalleModal';
import { BienFormularioModal } from '../components/BienFormularioModal';
import {
  InsigniaContexto,
  InsigniaEstadoBien,
  InsigniaEstadoFisico,
} from '../components/InsigniasBien';
import { ModalColaOffline } from '../components/ModalColaOffline';
import { ModalDarDeBaja } from '../components/ModalDarDeBaja';
import { ModalReportarPerdida } from '../components/ModalReportarPerdida';
import { useInventario } from '../hooks/useInventario';
import type { BienVista, EstadoBien } from '../types';
import {
  ESTADOS_BIEN,
  formatearFechaHora,
  nombreCompletoUsuario,
  normalizarTexto,
} from '../utils';

type FiltroSituacion = 'activos' | 'perdidos' | 'dados_de_baja' | 'todos';

const SELECT_CLASS =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-slate-900 focus:outline-none';

export function InventarioPage() {
  const { usuario, rolNombre, permisos } = useAuth();
  const {
    datos,
    pendientes,
    cargando,
    sincronizando,
    enLinea,
    error,
    avisoSync,
    limpiarAvisoSync,
    recargar,
    sincronizarAhora,
  } = useInventario(usuario?.id ?? null);

  const permisoBienes = String(permisos?.bienes ?? '').toLowerCase();
  const puedeEditar =
    permisoBienes === 'crud' || esAdministrador(rolNombre) || esSecretaria(rolNombre);
  const soloPropios = permisoBienes === 'view_own' && !puedeEditar;

  const [busqueda, setBusqueda] = useState('');
  const [edificioId, setEdificioId] = useState('');
  const [espacioId, setEspacioId] = useState('');
  const [responsableId, setResponsableId] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState<'' | EstadoBien>('');
  const [situacion, setSituacion] = useState<FiltroSituacion>('activos');

  const [bienDetalle, setBienDetalle] = useState<BienVista | null>(null);
  const [modalForm, setModalForm] = useState<{ abierto: boolean; bien: BienVista | null }>({
    abierto: false,
    bien: null,
  });
  const [bienPerdida, setBienPerdida] = useState<BienVista | null>(null);
  const [bienBaja, setBienBaja] = useState<BienVista | null>(null);
  const [colaAbierta, setColaAbierta] = useState(false);
  const [toast, setToast] = useState<{ tipo: 'ok' | 'aviso'; texto: string } | null>(null);

  const bienesBase = useMemo(() => {
    const todos = datos?.bienes ?? [];
    if (!soloPropios || !usuario) return todos;
    const misEspacios = new Set(datos?.espaciosResponsableIds ?? []);
    return todos.filter(
      (b) =>
        b.responsableId === usuario.id ||
        (b.espacioId !== null && misEspacios.has(b.espacioId)),
    );
  }, [datos, soloPropios, usuario]);

  const espaciosFiltro = useMemo(() => {
    const todos = datos?.catalogos.espacios ?? [];
    if (!edificioId) return todos;
    return todos.filter((e) => e.edificio_id === Number(edificioId));
  }, [datos, edificioId]);

  const conteos = useMemo(() => {
    const activos = bienesBase.filter((b) => !b.dadoDeBaja);
    return {
      activos: activos.length,
      usables: activos.filter((b) => b.estado === 'usable' && !b.perdido).length,
      atencion: activos.filter(
        (b) => b.estado === 'necesita_cambio' || b.estado === 'obsoleto' || b.estado === 'sin_usar',
      ).length,
      perdidos: bienesBase.filter((b) => b.perdido && !b.dadoDeBaja).length,
      dadosDeBaja: bienesBase.filter((b) => b.dadoDeBaja).length,
    };
  }, [bienesBase]);

  const bienesFiltrados = useMemo(() => {
    const q = normalizarTexto(busqueda);
    return bienesBase.filter((b) => {
      if (situacion === 'activos' && b.dadoDeBaja) return false;
      if (situacion === 'perdidos' && (!b.perdido || b.dadoDeBaja)) return false;
      if (situacion === 'dados_de_baja' && !b.dadoDeBaja) return false;

      if (edificioId && b.edificioId !== Number(edificioId)) return false;
      if (espacioId && b.espacioId !== Number(espacioId)) return false;
      if (responsableId === 'sin_asignar' && b.responsableId !== null) return false;
      if (
        responsableId &&
        responsableId !== 'sin_asignar' &&
        b.responsableId !== Number(responsableId)
      ) {
        return false;
      }
      if (estadoFiltro && b.estado !== estadoFiltro) return false;

      if (!q) return true;
      const texto = normalizarTexto(
        [
          b.numInventario,
          b.numInventarioInterno,
          b.numResguardo,
          b.descripcion,
          b.numSerie,
          b.qrCodigo,
          b.codigoBarras,
          b.nfcUid,
          b.articuloNombre,
          b.articuloCodigo,
          b.marcaNombre,
          b.modeloNombre,
          b.edificioNombre,
          b.espacioNombre,
          b.responsableNombre,
        ]
          .filter(Boolean)
          .join(' '),
      );
      return texto.includes(q);
    });
  }, [bienesBase, situacion, edificioId, espacioId, responsableId, estadoFiltro, busqueda]);

  const hayFiltrosActivos = Boolean(
    busqueda || edificioId || espacioId || responsableId || estadoFiltro || situacion !== 'activos',
  );

  const limpiarFiltros = () => {
    setBusqueda('');
    setEdificioId('');
    setEspacioId('');
    setResponsableId('');
    setEstadoFiltro('');
    setSituacion('activos');
  };

  const abrirEdicion = (bien: BienVista) => {
    setBienDetalle(null);
    setModalForm({ abierto: true, bien });
  };

  const abrirPerdida = (bien: BienVista) => {
    setBienDetalle(null);
    setBienPerdida(bien);
  };

  const abrirBaja = (bien: BienVista) => {
    setBienDetalle(null);
    setBienBaja(bien);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* Cabecera */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inventario de Bienes</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {soloPropios
              ? 'Consulta de bienes bajo tu resguardo o en espacios asignados.'
              : 'Gestión, control patrimonial y seguimiento offline de bienes institucionales.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
              enLinea
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20'
                : 'bg-amber-50 text-amber-800 ring-1 ring-amber-600/20'
            }`}
          >
            {enLinea ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            <span>{enLinea ? 'En línea' : 'Sin conexión'}</span>
          </span>

          {pendientes.length > 0 && (
            <button
              type="button"
              onClick={() => setColaAbierta(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
            >
              {sincronizando ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CloudOff className="h-3.5 w-3.5" />
              )}
              <span>Cola offline ({pendientes.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void recargar()}
            disabled={cargando}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>

          {puedeEditar && (
            <button
              type="button"
              onClick={() => setModalForm({ abierto: true, bien: null })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              <span>Registrar bien</span>
            </button>
          )}
        </div>
      </div>

      {/* Avisos de sincronización / caché / advertencias */}
      {avisoSync && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>{avisoSync}</span>
          </div>
          <button
            type="button"
            onClick={limpiarAvisoSync}
            className="text-xs font-semibold text-emerald-800 hover:underline"
          >
            Ocultar
          </button>
        </div>
      )}

      {toast && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            toast.tipo === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <span>{toast.texto}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs font-semibold hover:underline"
          >
            Cerrar
          </button>
        </div>
      )}

      {datos?.desdeCache && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Trabajando con copia local (IndexedDB)</p>
            <p className="mt-0.5 text-amber-800">
              Última sincronización: {formatearFechaHora(datos.cacheActualizadoEn)}. Puedes
              consultar, registrar y editar bienes; se subirán automáticamente al volver internet.
            </p>
          </div>
        </div>
      )}

      {datos && datos.advertencias.length > 0 && !datos.desdeCache && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {datos.advertencias.map((adv, i) => (
            <p key={i}>{adv}</p>
          ))}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">No se pudo cargar el inventario</p>
            <p className="mt-0.5 text-xs">{error}</p>
          </div>
        </div>
      )}

      {/* Resumen KPI */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <button
          type="button"
          onClick={() => {
            setSituacion('activos');
            setEstadoFiltro('');
          }}
          className={`rounded-xl border p-3.5 text-left transition ${
            situacion === 'activos' && !estadoFiltro
              ? 'border-slate-900 bg-white ring-1 ring-slate-900'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Bienes activos</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{conteos.activos}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSituacion('activos');
            setEstadoFiltro('usable');
          }}
          className={`rounded-xl border p-3.5 text-left transition ${
            estadoFiltro === 'usable'
              ? 'border-emerald-600 bg-emerald-50/40 ring-1 ring-emerald-600'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Usables</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{conteos.usables}</p>
        </button>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-xs font-medium text-slate-500">Sin usar / Cambio / Obs.</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">{conteos.atencion}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setSituacion('perdidos');
            setEstadoFiltro('');
          }}
          className={`rounded-xl border p-3.5 text-left transition ${
            situacion === 'perdidos'
              ? 'border-red-600 bg-red-50/40 ring-1 ring-red-600'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Perdidos</p>
          <p className="mt-1 text-2xl font-bold text-red-700">{conteos.perdidos}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSituacion('dados_de_baja');
            setEstadoFiltro('');
          }}
          className={`col-span-2 rounded-xl border p-3.5 text-left transition sm:col-span-1 ${
            situacion === 'dados_de_baja'
              ? 'border-slate-700 bg-slate-100 ring-1 ring-slate-700'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Dados de baja</p>
          <p className="mt-1 text-2xl font-bold text-slate-700">{conteos.dadosDeBaja}</p>
        </button>
      </div>

      {/* Barra de búsqueda y filtros */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por núm. inventario, 09XXXXX, resguardo, descripción, serie, QR o NFC..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={situacion}
              onChange={(e) => setSituacion(e.target.value as FiltroSituacion)}
              aria-label="Filtrar por situación"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-slate-900 focus:outline-none"
            >
              <option value="activos">Solo activos</option>
              <option value="perdidos">Reportados perdidos</option>
              <option value="dados_de_baja">Dados de baja</option>
              <option value="todos">Todos los bienes</option>
            </select>

            {hayFiltrosActivos && (
              <button
                type="button"
                onClick={limpiarFiltros}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <FilterX className="h-3.5 w-3.5" />
                <span>Limpiar</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={edificioId}
            onChange={(e) => {
              setEdificioId(e.target.value);
              setEspacioId('');
            }}
            aria-label="Filtrar por edificio"
            className={SELECT_CLASS}
          >
            <option value="">Todos los edificios</option>
            {(datos?.catalogos.edificios ?? []).map((ed) => (
              <option key={ed.id} value={ed.id}>
                {ed.clave ? `${ed.clave} — ` : ''}
                {ed.nombre}
              </option>
            ))}
          </select>

          <select
            value={espacioId}
            onChange={(e) => setEspacioId(e.target.value)}
            aria-label="Filtrar por espacio"
            className={SELECT_CLASS}
          >
            <option value="">Todos los espacios</option>
            {espaciosFiltro.map((esp) => (
              <option key={esp.id} value={esp.id}>
                {esp.clave ? `${esp.clave} · ` : ''}
                {esp.nombre}
              </option>
            ))}
          </select>

          <select
            value={responsableId}
            onChange={(e) => setResponsableId(e.target.value)}
            aria-label="Filtrar por responsable"
            className={SELECT_CLASS}
          >
            <option value="">Todos los responsables</option>
            <option value="sin_asignar">Sin responsable asignado</option>
            {(datos?.catalogos.usuarios ?? []).map((u) => (
              <option key={u.id} value={u.id}>
                {nombreCompletoUsuario(u)}
              </option>
            ))}
          </select>

          <select
            value={estadoFiltro}
            onChange={(e) => setEstadoFiltro(e.target.value as '' | EstadoBien)}
            aria-label="Filtrar por estado"
            className={SELECT_CLASS}
          >
            <option value="">Todos los estados</option>
            {ESTADOS_BIEN.map((est) => (
              <option key={est.valor} value={est.valor}>
                {est.etiqueta}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Estado de carga / vacío / listado */}
      {cargando && !datos ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white py-16 text-slate-500">
          <Loader2 className="h-8 w-8 animate-spin text-slate-800" />
          <p className="text-sm font-medium">Cargando inventario...</p>
        </div>
      ) : bienesFiltrados.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-14 text-center">
          <Package className="h-10 w-10 text-slate-300" />
          <h2 className="text-base font-semibold text-slate-800">
            No se encontraron bienes con los filtros actuales
          </h2>
          <p className="text-sm text-slate-500">
            {hayFiltrosActivos
              ? 'Prueba limpiando los filtros o cambiando los términos de búsqueda.'
              : 'Aún no hay bienes registrados.'}
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Mostrando <strong>{bienesFiltrados.length}</strong>{' '}
              {bienesFiltrados.length === 1 ? 'bien' : 'bienes'}
            </span>
          </div>

          {/* Tabla Desktop */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Bien</th>
                    <th className="px-4 py-3">Códigos</th>
                    <th className="px-4 py-3">Ubicación</th>
                    <th className="px-4 py-3">Responsable</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bienesFiltrados.map((bien) => {
                    const img = bien.fotoPendientePreview || bien.imagenRuta;
                    return (
                      <tr
                        key={bien.localTempId ?? bien.id}
                        className={`transition hover:bg-slate-50/80 ${
                          bien.dadoDeBaja ? 'bg-slate-50/60 opacity-75' : ''
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                              {img ? (
                                <img
                                  src={img}
                                  alt={bien.descripcion}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <ImageOff className="h-4 w-4 text-slate-400" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900 max-w-xs">
                                {bien.descripcion}
                              </p>
                              <p className="truncate text-xs text-slate-500 max-w-xs">
                                {[bien.articuloNombre, bien.marcaNombre, bien.modeloNombre]
                                  .filter(Boolean)
                                  .join(' · ') || 'Sin ficha'}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3 font-mono text-xs">
                          <div className="font-semibold text-slate-900">
                            {bien.numInventario || 'Trigger pendiente'}
                          </div>
                          <div className="text-slate-500">Int: {bien.numInventarioInterno}</div>
                          {bien.numResguardo && (
                            <div className="text-[11px] text-slate-500">
                              Resg: {bien.numResguardo}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3 text-xs">
                          <p className="font-medium text-slate-900">
                            {bien.edificioNombre || `Edificio #${bien.edificioId}`}
                          </p>
                          <p className="text-slate-500">
                            {bien.espacioNombre || 'Sin espacio'}
                          </p>
                        </td>

                        <td className="px-4 py-3 text-xs">
                          <p className="font-medium text-slate-900">
                            {bien.responsableNombre || 'Sin asignar'}
                          </p>
                          <div className="mt-1">
                            <InsigniaContexto contexto={bien.contextoResguardo} />
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <InsigniaEstadoBien estado={bien.estado} />
                            <InsigniaEstadoFisico codigo={bien.estadoFisicoOficial} />
                            {bien.pendienteSincronizar && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                                <CloudOff className="h-3 w-3" />
                                Offline
                              </span>
                            )}
                            {bien.perdido && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                                <AlertTriangle className="h-3 w-3" />
                                Perdido
                              </span>
                            )}
                            {bien.dadoDeBaja && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                <ArchiveX className="h-3 w-3" />
                                Baja
                              </span>
                            )}
                            {bien.prestamoActivo && (
                              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                                Prestado ({bien.prestamoActivo.folio})
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setBienDetalle(bien)}
                              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                              title="Ver detalle"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {puedeEditar && !bien.dadoDeBaja && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => abrirEdicion(bien)}
                                  className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                                  title="Editar"
                                >
                                  <Edit3 className="h-4 w-4" />
                                </button>
                                {!bien.perdido && !bien.localTempId && (
                                  <button
                                    type="button"
                                    onClick={() => abrirPerdida(bien)}
                                    className="rounded-lg p-1.5 text-amber-600 transition hover:bg-amber-50"
                                    title="Reportar pérdida"
                                  >
                                    <AlertTriangle className="h-4 w-4" />
                                  </button>
                                )}
                                {!bien.localTempId && (
                                  <button
                                    type="button"
                                    onClick={() => abrirBaja(bien)}
                                    disabled={Boolean(bien.prestamoActivo)}
                                    className="rounded-lg p-1.5 text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                                    title={
                                      bien.prestamoActivo
                                        ? `En préstamo ${bien.prestamoActivo.folio}`
                                        : 'Dar de baja'
                                    }
                                  >
                                    <ArchiveX className="h-4 w-4" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tarjetas Mobile */}
          <div className="grid gap-3 md:hidden">
            {bienesFiltrados.map((bien) => {
              const img = bien.fotoPendientePreview || bien.imagenRuta;
              return (
                <div
                  key={bien.localTempId ?? bien.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                      {img ? (
                        <img
                          src={img}
                          alt={bien.descripcion}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <ImageOff className="h-5 w-5 text-slate-400" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                          {bien.numInventario || 'Trigger pendiente'}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {bien.numInventarioInterno}
                        </span>
                      </div>
                      <h3 className="mt-1 font-semibold text-slate-900">{bien.descripcion}</h3>
                      <p className="text-xs text-slate-500">
                        {bien.edificioNombre}
                        {bien.espacioNombre ? ` · ${bien.espacioNombre}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <InsigniaEstadoBien estado={bien.estado} />
                    <InsigniaEstadoFisico codigo={bien.estadoFisicoOficial} />
                    <InsigniaContexto contexto={bien.contextoResguardo} />
                    {bien.pendienteSincronizar && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                        <CloudOff className="h-3 w-3" />
                        Offline
                      </span>
                    )}
                    {bien.perdido && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                        Perdido
                      </span>
                    )}
                    {bien.dadoDeBaja && (
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        Baja
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                    <span className="truncate text-slate-600">
                      {bien.responsableNombre || 'Sin responsable'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setBienDetalle(bien)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Ver
                      </button>
                      {puedeEditar && !bien.dadoDeBaja && (
                        <button
                          type="button"
                          onClick={() => abrirEdicion(bien)}
                          className="rounded-lg bg-slate-900 px-2.5 py-1 font-medium text-white hover:bg-slate-800"
                        >
                          Editar
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Modales */}
      {bienDetalle && (
        <BienDetalleModal
          bien={bienDetalle}
          puedeEditar={puedeEditar}
          onCerrar={() => setBienDetalle(null)}
          onEditar={abrirEdicion}
          onReportarPerdida={abrirPerdida}
          onDarDeBaja={abrirBaja}
        />
      )}

      {modalForm.abierto && datos && (
        <BienFormularioModal
          bienEditando={modalForm.bien}
          catalogos={datos.catalogos}
          actorId={usuario?.id ?? null}
          enLinea={enLinea}
          onCerrar={() => setModalForm({ abierto: false, bien: null })}
          onGuardado={recargar}
        />
      )}

      {bienPerdida && datos && (
        <ModalReportarPerdida
          bien={bienPerdida}
          usuarios={datos.catalogos.usuarios}
          actorId={usuario?.id ?? null}
          onCerrar={() => setBienPerdida(null)}
          onGuardado={async (advertencias) => {
            await recargar();
            setToast({
              tipo: advertencias.length > 0 ? 'aviso' : 'ok',
              texto:
                advertencias.length > 0
                  ? advertencias[0]
                  : 'Bien marcado como perdido y notificación enviada.',
            });
          }}
        />
      )}

      {bienBaja && (
        <ModalDarDeBaja
          bien={bienBaja}
          onCerrar={() => setBienBaja(null)}
          onConfirmado={async () => {
            await recargar();
            setToast({ tipo: 'ok', texto: 'El bien fue dado de baja correctamente.' });
          }}
        />
      )}

      {colaAbierta && (
        <ModalColaOffline
          pendientes={pendientes}
          enLinea={enLinea}
          sincronizando={sincronizando}
          onSincronizar={sincronizarAhora}
          onRecargar={recargar}
          onCerrar={() => setColaAbierta(false)}
        />
      )}
    </div>
  );
}

