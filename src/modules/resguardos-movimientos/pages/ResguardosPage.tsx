import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  Check,
  Eye,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import { InsigniaContexto, InsigniaEstado } from '../components/Insignias';
import { ModalAsignar, ModalCambiar, ModalLiberar } from '../components/ModalesResguardo';
import { ResguardoDetalle } from '../components/ResguardoDetalle';
import { SelectorUsuarioPrueba } from '../components/SelectorUsuarioPrueba';
import { useResguardos } from '../hooks/useResguardos';
import { generarResguardoPdf } from '../pdf/resguardoPdf';
import {
  asignarResguardo,
  cambiarResponsable,
  liberarResguardo,
} from '../services/resguardosEscritura';
import {
  bienesDisponibles,
  obtenerAlcance,
  puedeEscribirResguardos,
} from '../services/resguardosService';
import type { Contexto, ResguardoVista } from '../types';
import { formatearFecha, normalizar } from '../utils';

interface Props {
  /** Usuario con el que se prueba (temporal; lo guarda el contenedor del módulo) */
  usuarioSimuladoId: number | null;
  onUsuarioSimuladoChange: (id: number) => void;
  /**
   * Usuario del login real. Si se pasa (aunque sea null), se ignora el modo de prueba
   * y el selector no aparece. Si no se pasa, todo funciona como antes.
   */
  usuarioRealId?: number | null;
}

type FiltroEstado = 'activo' | 'liberado' | 'todos';
type ModalActivo =
  | { tipo: 'asignar' }
  | { tipo: 'cambiar'; id: number }
  | { tipo: 'liberar'; id: number };
type Aviso = { tipo: 'exito' | 'error'; texto: string };

const CAMPO =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-slate-900';

// --- Detector de conexión (la app es una PWA y puede quedarse sin internet) ---
function suscribirConexion(avisar: () => void) {
  window.addEventListener('online', avisar);
  window.addEventListener('offline', avisar);
  return () => {
    window.removeEventListener('online', avisar);
    window.removeEventListener('offline', avisar);
  };
}
function useEnLinea() {
  return useSyncExternalStore(
    suscribirConexion,
    () => navigator.onLine,
    () => true,
  );
}

export function ResguardosPage({
  usuarioSimuladoId,
  onUsuarioSimuladoChange,
  usuarioRealId,
}: Props) {
  const { datos, resguardos, cargando, error, recargar } = useResguardos();
  const enLinea = useEnLinea();

  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState<FiltroEstado>('activo');
  const [contexto, setContexto] = useState<'' | Contexto>('');
  const [edificioId, setEdificioId] = useState('');
  const [carreraId, setCarreraId] = useState('');
  const [seleccionadoId, setSeleccionadoId] = useState<number | null>(null);
  const [modal, setModal] = useState<ModalActivo | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [imprimiendo, setImprimiendo] = useState(false);

  const usuariosActivos = useMemo(
    () => datos?.usuarios.filter((u) => u.activo !== false) ?? [],
    [datos],
  );
  // Con login real (usuarioRealId definido) NO hay respaldo: si el usuario no aparece
  // entre los activos, no tiene acceso. El respaldo (secretaria) es solo del modo de prueba.
  const conLogin = usuarioRealId !== undefined;
  const usuarioActual = conLogin
    ? (usuariosActivos.find((u) => u.id === usuarioRealId) ?? null)
    : (usuariosActivos.find((u) => u.id === usuarioSimuladoId) ??
      usuariosActivos.find((u) => u.roles?.nombre === 'secretaria') ??
      usuariosActivos[0] ??
      null);
  const alcance = obtenerAlcance(usuarioActual);
  const puedeEscribir = puedeEscribirResguardos(usuarioActual);

  // Lo que el usuario actual tiene permitido ver
  const visibles = useMemo(() => {
    if (alcance === 'todos') return resguardos;
    if (alcance === 'propios' && usuarioActual) {
      return resguardos.filter((r) => r.usuarioId === usuarioActual.id);
    }
    return [];
  }, [alcance, resguardos, usuarioActual]);

  // Filtros y búsqueda (todos menos el de estado, para poder contar las pestañas)
  const sinFiltroEstado = useMemo(() => {
    const q = normalizar(busqueda);
    return visibles.filter((r) => {
      if (contexto && r.contexto !== contexto) return false;
      if (edificioId && String(r.edificioId) !== edificioId) return false;
      if (carreraId && String(r.carreraId) !== carreraId) return false;
      if (!q) return true;
      const textos = [
        r.numInventario ?? '',
        r.numInventarioInterno,
        r.numResguardo ?? '',
        r.descripcion,
        r.profesorNombre,
      ].join(' ');
      return normalizar(textos).includes(q);
    });
  }, [visibles, busqueda, contexto, edificioId, carreraId]);

  const conteo = {
    activo: sinFiltroEstado.filter((r) => r.estado === 'activo').length,
    liberado: sinFiltroEstado.filter((r) => r.estado === 'liberado').length,
    todos: sinFiltroEstado.length,
  };
  const filas: ResguardoVista[] =
    estado === 'todos'
      ? sinFiltroEstado
      : sinFiltroEstado.filter((r) => r.estado === estado);

  const hayFiltros = busqueda !== '' || contexto !== '' || edificioId !== '' || carreraId !== '';
  const limpiarFiltros = () => {
    setBusqueda('');
    setContexto('');
    setEdificioId('');
    setCarreraId('');
  };

  const seleccionado = visibles.find((r) => r.id === seleccionadoId) ?? null;
  const disponibles = useMemo(() => (datos ? bienesDisponibles(datos) : []), [datos]);
  const resguardoModal =
    modal && modal.tipo !== 'asignar'
      ? (visibles.find((r) => r.id === modal.id) ?? null)
      : null;

  const imprimir = async (r: ResguardoVista) => {
    setImprimiendo(true);
    try {
      await generarResguardoPdf(r);
    } catch (e) {
      setAviso({
        tipo: 'error',
        texto: `No se pudo generar el PDF: ${e instanceof Error ? e.message : 'error desconocido'}`,
      });
    } finally {
      setImprimiendo(false);
    }
  };

  // Al terminar una operación: cerrar ventanas, avisar y volver a cargar desde Supabase
  const terminar = (texto: string) => {
    setModal(null);
    setSeleccionadoId(null);
    setAviso({ tipo: 'exito', texto });
    recargar();
  };

  const pestanas: { valor: FiltroEstado; etiqueta: string }[] = [
    { valor: 'activo', etiqueta: 'Activos' },
    { valor: 'liberado', etiqueta: 'Liberados' },
    { valor: 'todos', etiqueta: 'Todos' },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      {/* Encabezado */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Resguardos</h1>
          <p className="text-sm text-slate-500">
            Consulta de bienes asignados a profesores, activos e históricos.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {puedeEscribir && (
            <button
              type="button"
              onClick={() => setModal({ tipo: 'asignar' })}
              disabled={!datos}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Nuevo resguardo
            </button>
          )}
          <button
            type="button"
            onClick={recargar}
            disabled={cargando || !enLinea}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
      </div>

      {aviso && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            aviso.tipo === 'exito'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <p className="flex items-start gap-2">
            {aviso.tipo === 'exito' ? (
              <Check className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            {aviso.texto}
          </p>
          <button type="button" onClick={() => setAviso(null)} aria-label="Cerrar aviso">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {!enLinea && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Estás sin conexión. Se muestran los últimos datos cargados y no se
            pueden actualizar hasta que regrese internet.
          </p>
        </div>
      )}

      {!conLogin && (
        <SelectorUsuarioPrueba
          usuarios={usuariosActivos}
          valor={usuarioActual?.id ?? null}
          onCambiar={(id) => {
                onUsuarioSimuladoChange(id);
                setAviso(null);
              }}
        />
      )}

      {/* Pestañas de estado */}
      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
        {pestanas.map((p) => (
          <button
            key={p.valor}
            type="button"
            aria-pressed={estado === p.valor}
            onClick={() => setEstado(p.valor)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${
              estado === p.valor
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {p.etiqueta}{' '}
            <span className={estado === p.valor ? 'text-slate-300' : 'text-slate-400'}>
              {conteo[p.valor]}
            </span>
          </button>
        ))}
      </div>

      {/* Búsqueda y filtros */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2 lg:col-span-4">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por número de inventario, número de resguardo, profesor o descripción"
            aria-label="Buscar resguardos"
            className={`${CAMPO} pl-9`}
          />
        </div>
        <select
          value={contexto}
          onChange={(e) => setContexto(e.target.value as '' | Contexto)}
          aria-label="Filtrar por contexto"
          className={CAMPO}
        >
          <option value="">Todos los contextos</option>
          <option value="edificio">Edificio</option>
          <option value="carrera">Carrera</option>
        </select>
        <select
          value={edificioId}
          onChange={(e) => setEdificioId(e.target.value)}
          aria-label="Filtrar por edificio"
          className={CAMPO}
        >
          <option value="">Todos los edificios</option>
          {datos?.edificios.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nombre}
            </option>
          ))}
        </select>
        <select
          value={carreraId}
          onChange={(e) => setCarreraId(e.target.value)}
          aria-label="Filtrar por carrera"
          className={CAMPO}
        >
          <option value="">Todas las carreras</option>
          {datos?.carreras.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={limpiarFiltros}
          disabled={!hayFiltros}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <X className="h-4 w-4" />
          Limpiar filtros
        </button>
      </div>

      {/* Contenido */}
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">No se pudieron cargar los resguardos.</p>
            <p className="mt-1">{error}</p>
            <p className="mt-1 text-red-800">
              Revisa tu conexión y que las variables de Supabase estén en
              <code className="mx-1 rounded bg-red-100 px-1">.env.local</code>.
            </p>
            <button
              type="button"
              onClick={recargar}
              className="mt-3 rounded-md bg-red-700 px-3 py-1.5 text-white hover:bg-red-800"
            >
              Intentar de nuevo
            </button>
          </div>
        </div>
      ) : cargando && !datos ? (
        <p className="py-12 text-center text-sm text-slate-500">
          Cargando resguardos…
        </p>
      ) : alcance === 'ninguno' ? (
        <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <p>Tu rol no tiene permiso para consultar resguardos.</p>
        </div>
      ) : filas.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm font-medium text-slate-900">
            {hayFiltros
              ? 'Ningún resguardo coincide con la búsqueda.'
              : estado === 'todos'
                ? 'Todavía no hay resguardos registrados.'
                : `No hay resguardos ${estado === 'activo' ? 'activos' : 'liberados'}.`}
          </p>
          {hayFiltros && (
            <button
              type="button"
              onClick={limpiarFiltros}
              className="mt-3 text-sm font-medium text-slate-700 underline"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      ) : (
        <>
          <p className="text-xs text-slate-500">
            {filas.length} {filas.length === 1 ? 'resguardo' : 'resguardos'}
          </p>

          {/* Tabla: tablets y computadoras */}
          <div className="hidden overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm md:block">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Bien</th>
                  <th className="px-4 py-3">Responsable</th>
                  <th className="px-4 py-3">Contexto</th>
                  <th className="px-4 py-3">Ubicación</th>
                  <th className="px-4 py-3">Resguardo</th>
                  <th className="px-4 py-3">Asignado</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filas.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{r.descripcion}</p>
                      <p className="text-xs text-slate-500">
                        {r.numInventario ?? 'Sin núm. de inventario'} · {r.numInventarioInterno}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{r.profesorNombre}</td>
                    <td className="px-4 py-3">
                      <InsigniaContexto contexto={r.contexto} />
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <p>{r.edificioNombre ?? '—'}</p>
                      <p className="text-xs text-slate-500">{r.espacioNombre ?? 'Sin espacio'}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{r.numResguardo ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-700">{formatearFecha(r.fechaAsignacion)}</td>
                    <td className="px-4 py-3">
                      <InsigniaEstado estado={r.estado} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSeleccionadoId(r.id)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Ver
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Tarjetas: celulares */}
          <ul className="space-y-3 md:hidden">
            {filas.map((r) => (
              <li
                key={r.id}
                className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <InsigniaEstado estado={r.estado} />
                  <InsigniaContexto contexto={r.contexto} />
                </div>
                <p className="mt-2 font-medium text-slate-900">{r.descripcion}</p>
                <p className="text-xs text-slate-500">
                  {r.numInventario ?? 'Sin núm. de inventario'} · {r.numInventarioInterno}
                </p>
                <p className="mt-2 text-sm text-slate-700">{r.profesorNombre}</p>
                <p className="text-xs text-slate-500">
                  {r.edificioNombre ?? '—'} · {r.espacioNombre ?? 'Sin espacio'}
                </p>
                <button
                  type="button"
                  onClick={() => setSeleccionadoId(r.id)}
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  <Eye className="h-4 w-4" />
                  Ver detalle
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {seleccionado && (
        <ResguardoDetalle
          resguardo={seleccionado}
          todos={visibles}
          onCerrar={() => setSeleccionadoId(null)}
          onImprimir={() => void imprimir(seleccionado)}
          imprimiendo={imprimiendo}
          onCambiar={
            puedeEscribir
              ? () => setModal({ tipo: 'cambiar', id: seleccionado.id })
              : undefined
          }
          onLiberar={
            puedeEscribir
              ? () => setModal({ tipo: 'liberar', id: seleccionado.id })
              : undefined
          }
        />
      )}

      {datos && modal?.tipo === 'asignar' && (
        <ModalAsignar
          bienes={disponibles}
          datos={datos}
          enLinea={enLinea}
          onCerrar={() => setModal(null)}
          onConfirmar={async (p) => {
            const numero = await asignarResguardo(p);
            terminar(`Resguardo asignado a ${p.responsable.nombre}. Número de resguardo: ${numero}.`);
          }}
        />
      )}

      {datos && modal?.tipo === 'cambiar' && resguardoModal && (
        <ModalCambiar
          resguardo={resguardoModal}
          datos={datos}
          enLinea={enLinea}
          onCerrar={() => setModal(null)}
          onConfirmar={async (p) => {
            const numero = await cambiarResponsable(p);
            terminar(`Responsable cambiado a ${p.responsable.nombre}. Nuevo número de resguardo: ${numero}.`);
          }}
        />
      )}

      {modal?.tipo === 'liberar' && resguardoModal && (
        <ModalLiberar
          resguardo={resguardoModal}
          enLinea={enLinea}
          onCerrar={() => setModal(null)}
          onConfirmar={async (p) => {
            await liberarResguardo(p);
            terminar('Resguardo liberado. El bien quedó sin responsable.');
          }}
        />
      )}
    </div>
  );
}