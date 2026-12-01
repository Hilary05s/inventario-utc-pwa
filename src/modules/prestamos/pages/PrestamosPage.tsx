import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  Eye,
  RefreshCw,
  Search,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import { InsigniaEstado, InsigniaTipo } from '../components/Insignias';
import { PrestamoDetalle } from '../components/PrestamoDetalle';
import { SelectorUsuarioPrueba } from '../components/SelectorUsuarioPrueba';
import { usePrestamos } from '../hooks/usePrestamos';
import { obtenerPermisosPrestamos, prestamosVisibles } from '../services/prestamosService';
import type { EstadoPrestamo, TipoPrestamo } from '../types';
import { ETIQUETA_ESTADO, formatearFechaSola, normalizar } from '../utils';

type FiltroEstado = 'todos' | EstadoPrestamo;

const PESTANAS: { valor: FiltroEstado; etiqueta: string }[] = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'pendiente', etiqueta: 'Pendientes' },
  { valor: 'activo', etiqueta: 'Activos' },
  { valor: 'vencido', etiqueta: 'Vencidos' },
  { valor: 'devuelto', etiqueta: 'Devueltos' },
  { valor: 'cancelado', etiqueta: 'Cancelados' },
];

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

export function PrestamosPage() {
  const { datos, prestamos, cargando, error, recargar } = usePrestamos();
  const enLinea = useEnLinea();

  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState<FiltroEstado>('todos');
  const [tipo, setTipo] = useState<'' | TipoPrestamo>('');
  const [seleccionadoId, setSeleccionadoId] = useState<number | null>(null);

  // TEMPORAL: usuario con el que se prueba mientras no exista el login
  const [usuarioSimuladoId, setUsuarioSimuladoId] = useState<number | null>(null);

  const usuariosActivos = useMemo(
    () => datos?.usuarios.filter((u) => u.activo !== false) ?? [],
    [datos],
  );
  const usuarioActual =
    usuariosActivos.find((u) => u.id === usuarioSimuladoId) ??
    usuariosActivos.find((u) => u.roles?.nombre === 'secretaria') ??
    usuariosActivos[0] ??
    null;
  const permisos = obtenerPermisosPrestamos(usuarioActual);
  const sinAcceso = permisos.entreProfesores === 'ninguno' && !permisos.administrativos;

  // Lo que el usuario actual tiene permitido ver
  const visibles = useMemo(
    () => prestamosVisibles(prestamos, usuarioActual, obtenerPermisosPrestamos(usuarioActual)),
    [prestamos, usuarioActual],
  );

  // Filtros y búsqueda (todos menos el de estado, para poder contar las pestañas)
  const sinFiltroEstado = useMemo(() => {
    const q = normalizar(busqueda);
    return visibles.filter((p) => {
      if (tipo && p.tipo !== tipo) return false;
      if (!q) return true;
      const textos = [
        p.folio,
        p.solicitanteNombre,
        p.receptorNombre ?? '',
        p.destinoTexto,
        p.origenTexto,
        ...p.bienes.flatMap((b) => [b.numInventario ?? '', b.numInventarioInterno, b.descripcion]),
      ].join(' ');
      return normalizar(textos).includes(q);
    });
  }, [visibles, busqueda, tipo]);

  const conteo: Record<FiltroEstado, number> = {
    todos: sinFiltroEstado.length,
    pendiente: sinFiltroEstado.filter((p) => p.estadoEfectivo === 'pendiente').length,
    activo: sinFiltroEstado.filter((p) => p.estadoEfectivo === 'activo').length,
    vencido: sinFiltroEstado.filter((p) => p.estadoEfectivo === 'vencido').length,
    devuelto: sinFiltroEstado.filter((p) => p.estadoEfectivo === 'devuelto').length,
    cancelado: sinFiltroEstado.filter((p) => p.estadoEfectivo === 'cancelado').length,
  };
  const filas =
    estado === 'todos'
      ? sinFiltroEstado
      : sinFiltroEstado.filter((p) => p.estadoEfectivo === estado);

  const hayFiltros = busqueda !== '' || tipo !== '';
  const limpiarFiltros = () => {
    setBusqueda('');
    setTipo('');
  };

  const seleccionado = visibles.find((p) => p.id === seleccionadoId) ?? null;

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      {/* Encabezado */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Préstamos</h1>
          <p className="text-sm text-slate-500">
            Consulta de préstamos administrativos y entre profesores.
          </p>
        </div>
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

      {!enLinea && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Estás sin conexión. Se muestran los últimos datos cargados y no se pueden actualizar
            hasta que regrese internet.
          </p>
        </div>
      )}

      <SelectorUsuarioPrueba
        usuarios={usuariosActivos}
        valor={usuarioActual?.id ?? null}
        onCambiar={setUsuarioSimuladoId}
      />

      {/* Pestañas de estado */}
      <div className="flex max-w-full overflow-x-auto">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
          {PESTANAS.map((p) => (
            <button
              key={p.valor}
              type="button"
              aria-pressed={estado === p.valor}
              onClick={() => setEstado(p.valor)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${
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
      </div>

      {/* Búsqueda y filtros */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por folio, profesor, número de inventario o descripción"
            aria-label="Buscar préstamos"
            className={`${CAMPO} pl-9`}
          />
        </div>
        <select
          value={tipo}
          onChange={(e) => setTipo(e.target.value as '' | TipoPrestamo)}
          aria-label="Filtrar por tipo de préstamo"
          className={CAMPO}
        >
          <option value="">Todos los tipos</option>
          <option value="administrativo">Administrativo</option>
          <option value="entre_profesores">Entre profesores</option>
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
            <p className="font-medium">No se pudieron cargar los préstamos.</p>
            <p className="mt-1">{error}</p>
            <p className="mt-1 text-red-800">
              Si dice "permission denied", faltan los permisos de lectura de las tablas de
              préstamos en la base de datos.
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
        <p className="py-12 text-center text-sm text-slate-500">Cargando préstamos…</p>
      ) : sinAcceso ? (
        <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <p>Tu rol no tiene permiso para consultar préstamos.</p>
        </div>
      ) : filas.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm font-medium text-slate-900">
            {hayFiltros
              ? 'Ningún préstamo coincide con la búsqueda.'
              : estado === 'todos'
                ? 'Todavía no hay préstamos registrados.'
                : `No hay préstamos ${ETIQUETA_ESTADO[estado].toLowerCase()}s.`}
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
            {filas.length} {filas.length === 1 ? 'préstamo' : 'préstamos'}
          </p>

          {/* Tabla: tablets y computadoras */}
          <div className="hidden overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm md:block">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Folio</th>
                  <th className="px-4 py-3">Solicitante</th>
                  <th className="px-4 py-3">Bienes</th>
                  <th className="px-4 py-3">Destino</th>
                  <th className="px-4 py-3">Devolución estimada</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filas.map((p) => (
                  <tr key={p.id} className="align-top hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{p.folio}</p>
                      <div className="mt-1">
                        <InsigniaTipo tipo={p.tipo} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <p>{p.solicitanteNombre}</p>
                      {p.receptorNombre && (
                        <p className="text-xs text-slate-500">Receptor: {p.receptorNombre}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <p>{p.bienes[0]?.descripcion ?? 'Sin bienes'}</p>
                      {p.bienes.length > 1 && (
                        <p className="text-xs text-slate-500">y {p.bienes.length - 1} más</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{p.destinoTexto}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {formatearFechaSola(p.fechaDevolucionEst)}
                    </td>
                    <td className="px-4 py-3">
                      <InsigniaEstado estado={p.estadoEfectivo} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSeleccionadoId(p.id)}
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
            {filas.map((p) => (
              <li key={p.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <InsigniaEstado estado={p.estadoEfectivo} />
                  <InsigniaTipo tipo={p.tipo} />
                </div>
                <p className="mt-2 font-medium text-slate-900">{p.folio}</p>
                <p className="text-sm text-slate-700">{p.solicitanteNombre}</p>
                <p className="mt-1 text-sm text-slate-700">
                  {p.bienes[0]?.descripcion ?? 'Sin bienes'}
                  {p.bienes.length > 1 ? ` y ${p.bienes.length - 1} más` : ''}
                </p>
                <p className="text-xs text-slate-500">
                  Devolución estimada {formatearFechaSola(p.fechaDevolucionEst)}
                </p>
                <button
                  type="button"
                  onClick={() => setSeleccionadoId(p.id)}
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
        <PrestamoDetalle prestamo={seleccionado} onCerrar={() => setSeleccionadoId(null)} />
      )}
    </div>
  );
}
