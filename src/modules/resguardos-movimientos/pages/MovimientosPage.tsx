import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  FileText,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import { ModalNuevoMovimiento } from '../components/ModalNuevoMovimiento';
import { SelectorUsuarioPrueba } from '../components/SelectorUsuarioPrueba';
import { useMovimientos } from '../hooks/useMovimientos';
import { generarMovimientoPdf } from '../pdf/movimientoPdf';
import {
  bienesMovibles,
  espaciosDestino,
  obtenerAlcanceMovimientos,
  puedeRegistrarMovimientos,
  registrarMovimiento,
} from '../services/movimientosService';
import type { MovimientoVista } from '../types';
import { formatearFecha, normalizar } from '../utils';

interface Props {
  usuarioSimuladoId: number | null;
  onUsuarioSimuladoChange: (id: number) => void;
  /** Usuario del login real. Si se pasa (aunque sea null), se ignora el modo de prueba. */
  usuarioRealId?: number | null;
}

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

export function MovimientosPage({
  usuarioSimuladoId,
  onUsuarioSimuladoChange,
  usuarioRealId,
}: Props) {
  const { datos, movimientos, cargando, error, recargar } = useMovimientos();
  const enLinea = useEnLinea();

  const [busqueda, setBusqueda] = useState('');
  const [espacioId, setEspacioId] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [imprimiendoId, setImprimiendoId] = useState<number | null>(null);

  // Usuario con el que se prueba (temporal, ver SelectorUsuarioPrueba)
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
  const alcance = obtenerAlcanceMovimientos(usuarioActual);
  const puedeRegistrar = puedeRegistrarMovimientos(usuarioActual);

  // Lo que el usuario actual tiene permitido ver
  const visibles = useMemo(() => {
    if (alcance === 'todos') return movimientos;
    if (alcance === 'propios' && usuarioActual) {
      return movimientos.filter((m) => m.bienResponsableId === usuarioActual.id);
    }
    return [];
  }, [alcance, movimientos, usuarioActual]);

  const filas = useMemo(() => {
    const q = normalizar(busqueda);
    return visibles.filter((m) => {
      if (espacioId && String(m.origenId) !== espacioId && String(m.destinoId) !== espacioId) {
        return false;
      }
      if (!q) return true;
      const textos = [
        m.numInventario ?? '',
        m.numInventarioInterno,
        m.descripcion,
        m.usuarioNombre,
        m.motivo,
      ].join(' ');
      return normalizar(textos).includes(q);
    });
  }, [visibles, busqueda, espacioId]);

  const imprimir = async (m: MovimientoVista) => {
    setImprimiendoId(m.id);
    try {
      await generarMovimientoPdf(m);
    } catch (e) {
      setAviso({
        tipo: 'error',
        texto: `No se pudo generar el PDF: ${e instanceof Error ? e.message : 'error desconocido'}`,
      });
    } finally {
      setImprimiendoId(null);
    }
  };

  const hayFiltros = busqueda !== '' || espacioId !== '';
  const limpiarFiltros = () => {
    setBusqueda('');
    setEspacioId('');
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      {/* Encabezado */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Movimientos internos</h1>
          <p className="text-sm text-slate-500">
            Historial de cambios de ubicación de los bienes dentro de la universidad.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {puedeRegistrar && (
            <button
              type="button"
              onClick={() => setAbierto(true)}
              disabled={!datos}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Nuevo movimiento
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
            Estás sin conexión. Se muestran los últimos datos cargados y no se pueden actualizar
            hasta que regrese internet.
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

      {/* Búsqueda y filtro */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] lg:grid-cols-[2fr_1fr_auto]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por bien, número de inventario, usuario o motivo"
            aria-label="Buscar movimientos"
            className={`${CAMPO} pl-9`}
          />
        </div>
        <select
          value={espacioId}
          onChange={(e) => setEspacioId(e.target.value)}
          aria-label="Filtrar por espacio"
          className={CAMPO}
        >
          <option value="">Todos los espacios</option>
          {datos?.espacios.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nombre}
              {e.edificios ? ` (${e.edificios.nombre})` : ''}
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
            <p className="font-medium">No se pudieron cargar los movimientos.</p>
            <p className="mt-1">{error}</p>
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
        <p className="py-12 text-center text-sm text-slate-500">Cargando movimientos…</p>
      ) : alcance === 'ninguno' ? (
        <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <p>Tu rol no tiene permiso para consultar movimientos.</p>
        </div>
      ) : filas.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm font-medium text-slate-900">
            {hayFiltros
              ? 'Ningún movimiento coincide con la búsqueda.'
              : 'Todavía no hay movimientos registrados.'}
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
            {filas.length} {filas.length === 1 ? 'movimiento' : 'movimientos'}
          </p>

          {/* Tabla: tablets y computadoras */}
          <div className="hidden overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm md:block">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Bien</th>
                  <th className="px-4 py-3">Movimiento</th>
                  <th className="px-4 py-3">Usuario</th>
                  <th className="px-4 py-3">Motivo</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">Formato</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filas.map((m) => (
                  <tr key={m.id} className="align-top hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {formatearFecha(m.fecha)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{m.descripcion}</p>
                      <p className="text-xs text-slate-500">
                        {m.numInventario ?? 'Sin núm. de inventario'} · {m.numInventarioInterno}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <span className="flex flex-wrap items-center gap-2">
                        <span>{m.origenTexto}</span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                        <span className="font-medium text-slate-900">{m.destinoTexto}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{m.usuarioNombre}</td>
                    <td className="max-w-xs px-4 py-3 text-slate-700">{m.motivo || '—'}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void imprimir(m)}
                        disabled={imprimiendoId === m.id}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        {imprimiendoId === m.id ? 'Generando…' : 'PDF'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Tarjetas: celulares */}
          <ul className="space-y-3 md:hidden">
            {filas.map((m) => (
              <li key={m.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs text-slate-500">{formatearFecha(m.fecha)}</p>
                <p className="mt-1 font-medium text-slate-900">{m.descripcion}</p>
                <p className="text-xs text-slate-500">
                  {m.numInventario ?? 'Sin núm. de inventario'} · {m.numInventarioInterno}
                </p>
                <p className="mt-2 text-sm text-slate-700">
                  {m.origenTexto} <ArrowRight className="mx-1 inline h-4 w-4 text-slate-400" />
                  <span className="font-medium text-slate-900">{m.destinoTexto}</span>
                </p>
                <p className="mt-2 text-sm text-slate-700">{m.usuarioNombre}</p>
                {m.motivo && <p className="mt-1 text-sm text-slate-500">{m.motivo}</p>}
                <button
                  type="button"
                  onClick={() => void imprimir(m)}
                  disabled={imprimiendoId === m.id}
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  <FileText className="h-4 w-4" />
                  {imprimiendoId === m.id ? 'Generando PDF…' : 'Imprimir formato'}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {datos && abierto && (
        <ModalNuevoMovimiento
          bienes={bienesMovibles(datos)}
          espacios={espaciosDestino(datos)}
          usuarios={datos.usuarios}
          enLinea={enLinea}
          onCerrar={() => setAbierto(false)}
          onConfirmar={async (p) => {
            await registrarMovimiento(p);
            setAbierto(false);
            setAviso({
              tipo: 'exito',
              texto: `Movimiento registrado: ${p.bien.descripcion} → ${p.destino.nombre}.`,
            });
            recargar();
          }}
        />
      )}
    </div>
  );
}