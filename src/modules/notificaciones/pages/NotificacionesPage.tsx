import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BellOff, CheckCheck, Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '../../auth-usuarios';
import {
  listarNotificaciones,
  marcarLeida,
  marcarTodasLeidas,
} from '../services/notificacionesService';
import type { Notificacion } from '../types';
import {
  avisarCambioNotificaciones,
  destinoNotificacion,
  formatearFechaCompleta,
  formatearFechaRelativa,
  infoTipo,
  TIPOS_NOTIFICACION,
} from '../utils';

const TAM_PAGINA = 30;

function mensajeError(e: unknown): string {
  return e instanceof Error ? e.message : 'No se pudieron cargar las notificaciones.';
}

/** Bandeja de notificaciones del usuario que inició sesión. */
export function NotificacionesPage() {
  const { usuario, hasPermission } = useAuth();
  const usuarioId = usuario?.id ?? null;

  const [soloNoLeidas, setSoloNoLeidas] = useState(true);
  const [tipo, setTipo] = useState('');
  const [recarga, setRecarga] = useState(0);

  const [lista, setLista] = useState<Notificacion[]>([]);
  const [hayMas, setHayMas] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [marcandoTodas, setMarcandoTodas] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  // Momento de la última carga: base para "hace 5 min" sin leer el reloj durante el render.
  const [ahora, setAhora] = useState(() => Date.now());

  // Primera página cada vez que cambian los filtros o se pide actualizar.
  useEffect(() => {
    if (usuarioId === null) return;
    let vigente = true;
    listarNotificaciones(usuarioId, { soloNoLeidas, tipo: tipo || null, limite: TAM_PAGINA })
      .then((filas) => {
        if (!vigente) return;
        setLista(filas);
        setHayMas(filas.length === TAM_PAGINA);
        setAhora(Date.now());
        setError('');
      })
      .catch((e: unknown) => { if (vigente) setError(mensajeError(e)); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [usuarioId, soloNoLeidas, tipo, recarga]);

  const reiniciar = () => { setCargando(true); setAviso(''); };
  const cambiarSoloNoLeidas = (valor: boolean) => { if (valor !== soloNoLeidas) { reiniciar(); setSoloNoLeidas(valor); } };
  const cambiarTipo = (valor: string) => { reiniciar(); setTipo(valor); };
  const actualizar = () => { reiniciar(); setRecarga((n) => n + 1); };

  const cargarMas = async () => {
    if (usuarioId === null) return;
    setCargandoMas(true);
    try {
      // Con "No leídas", las que ya se marcaron en pantalla salieron de ese conjunto en el
      // servidor: no cuentan para el desplazamiento, o se saltarían notificaciones.
      const desplazamiento = soloNoLeidas ? lista.filter((n) => !n.leida).length : lista.length;
      const filas = await listarNotificaciones(usuarioId, {
        soloNoLeidas, tipo: tipo || null, limite: TAM_PAGINA, desplazamiento,
      });
      // Si llegó una nueva mientras tanto, la página se recorre: se evitan duplicados por id.
      setLista((previa) => {
        const ids = new Set(previa.map((n) => n.id));
        return [...previa, ...filas.filter((n) => !ids.has(n.id))];
      });
      setHayMas(filas.length === TAM_PAGINA);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargandoMas(false);
    }
  };

  const marcarUna = async (n: Notificacion) => {
    if (usuarioId === null || n.leida) return;
    // Se marca en pantalla de inmediato; si falla, se revierte y se avisa.
    // En el filtro "No leídas" se deja visible hasta la siguiente carga, para que la lista no salte.
    setLista((previa) => previa.map((x) => (x.id === n.id ? { ...x, leida: true } : x)));
    try {
      await marcarLeida(usuarioId, n.id);
      avisarCambioNotificaciones();
    } catch (e) {
      setLista((previa) => previa.map((x) => (x.id === n.id ? { ...x, leida: false } : x)));
      setError(mensajeError(e));
    }
  };

  const marcarTodas = async () => {
    if (usuarioId === null) return;
    setMarcandoTodas(true); setAviso('');
    try {
      const cambiadas = await marcarTodasLeidas(usuarioId);
      setLista((previa) => previa.map((x) => ({ ...x, leida: true })));
      setAviso(cambiadas === 0 ? 'No había notificaciones pendientes.' : `Se marcaron ${cambiadas} como leídas.`);
      setError('');
      avisarCambioNotificaciones();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setMarcandoTodas(false);
    }
  };

  if (usuarioId === null) {
    return <div className="mx-auto max-w-3xl p-4 text-sm text-slate-500 sm:p-6">Inicia sesión para ver tus notificaciones.</div>;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
      {/* Encabezado */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Notificaciones</h1>
          <p className="text-sm text-slate-500">Avisos de préstamos, devoluciones, vencimientos y bienes perdidos.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={actualizar}
            disabled={cargando}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
          <button
            type="button"
            onClick={() => void marcarTodas()}
            disabled={marcandoTodas || cargando}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {marcandoTodas ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />}
            Marcar todas como leídas
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5" role="group" aria-label="Mostrar">
          {([true, false] as const).map((valor) => (
            <button
              key={String(valor)}
              type="button"
              onClick={() => cambiarSoloNoLeidas(valor)}
              aria-pressed={soloNoLeidas === valor}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${soloNoLeidas === valor ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              {valor ? 'No leídas' : 'Todas'}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          Tipo
          <select
            value={tipo}
            onChange={(e) => cambiarTipo(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800"
          >
            <option value="">Todos</option>
            {Object.entries(TIPOS_NOTIFICACION).map(([clave, info]) => (
              <option key={clave} value={clave}>{info.etiqueta}</option>
            ))}
          </select>
        </label>
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>{error}</span>
          <button type="button" onClick={actualizar} className="font-medium underline">Reintentar</button>
        </div>
      )}
      {aviso && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{aviso}</div>}

      {/* Lista */}
      {cargando ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" /> Cargando notificaciones…
        </div>
      ) : lista.length === 0 && !error ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center">
          <BellOff className="h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-700">
            {soloNoLeidas ? 'No tienes notificaciones sin leer.' : 'No tienes notificaciones.'}
          </p>
          {soloNoLeidas && (
            <button type="button" onClick={() => cambiarSoloNoLeidas(false)} className="text-sm font-medium text-blue-700 hover:underline">
              Ver todas
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-2">
          {lista.map((n) => {
            const info = infoTipo(n.tipo);
            const Icono = info.icono;
            const destino = destinoNotificacion(n);
            return (
              <li key={n.id}>
                <article
                  className={`flex gap-3 rounded-2xl border p-4 shadow-sm ${n.leida ? 'border-slate-200 bg-white' : 'border-blue-200 bg-blue-50/60'}`}
                >
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${info.color}`}>
                    <Icono className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {!n.leida && <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" aria-label="No leída" />}
                      <h2 className={`text-sm text-slate-900 ${n.leida ? 'font-medium' : 'font-semibold'}`}>{n.titulo}</h2>
                    </div>
                    <p className="whitespace-pre-line break-words text-sm text-slate-600">{n.mensaje}</p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-slate-500">
                      <span>{info.etiqueta}</span>
                      {n.fechaRegistro && (
                        <time dateTime={n.fechaRegistro} title={formatearFechaCompleta(n.fechaRegistro)}>
                          {formatearFechaRelativa(n.fechaRegistro, ahora)}
                        </time>
                      )}
                      {destino && hasPermission(destino.permiso) && (
                        <Link
                          to={destino.ruta}
                          onClick={() => void marcarUna(n)}
                          className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
                        >
                          {destino.texto}<ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      )}
                      {!n.leida && (
                        <button type="button" onClick={() => void marcarUna(n)} className="font-medium text-slate-700 hover:underline">
                          Marcar como leída
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}

      {!cargando && hayMas && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void cargarMas()}
            disabled={cargandoMas}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {cargandoMas && <Loader2 className="h-4 w-4 animate-spin" />}
            Cargar más
          </button>
        </div>
      )}
    </div>
  );
}
