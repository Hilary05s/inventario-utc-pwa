import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Filter, History, Loader2, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { ComparacionCambios } from '../components/ComparacionCambios';
import { cargarUsuariosFiltro, listarAuditoria } from '../services/auditoriaService';
import {
  SIN_USUARIO,
  type AccionAuditoria,
  type FiltrosAuditoria,
  type OpcionUsuario,
  type PaginaAuditoria,
  type TablaAuditada,
} from '../types';
import {
  camposModificados,
  COLOR_ACCION,
  describirRegistro,
  ETIQUETA_ACCION,
  ETIQUETA_TABLA,
  etiquetaAccion,
  etiquetaTabla,
  formatearFechaHora,
} from '../utils';

const TAM_PAGINA = 25;

const FILTROS_VACIOS: FiltrosAuditoria = {
  tabla: null,
  usuario: null,
  accion: null,
  desde: '',
  hasta: '',
  registroId: null,
};

function mensajeError(e: unknown, porDefecto: string): string {
  return e instanceof Error ? e.message : porDefecto;
}

const claseCampo = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800';

/** Historial de cambios (solo lectura): quién cambió qué, cuándo y desde dónde. */
export function AuditoriaPage() {
  const [filtros, setFiltros] = useState<FiltrosAuditoria>(FILTROS_VACIOS);
  const [pagina, setPagina] = useState(0);
  const [recarga, setRecarga] = useState(0);

  const [resultado, setResultado] = useState<PaginaAuditoria | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [abiertos, setAbiertos] = useState<Set<number>>(new Set());

  const [usuarios, setUsuarios] = useState<OpcionUsuario[]>([]);
  const [errorUsuarios, setErrorUsuarios] = useState('');

  const rangoInvalido = filtros.desde !== '' && filtros.hasta !== '' && filtros.desde > filtros.hasta;

  // Usuarios para el filtro (si falla, el resto de la página sigue funcionando).
  useEffect(() => {
    let vigente = true;
    cargarUsuariosFiltro()
      .then((lista) => { if (vigente) setUsuarios(lista); })
      .catch((e: unknown) => { if (vigente) setErrorUsuarios(mensajeError(e, 'No se pudo cargar la lista de usuarios.')); });
    return () => { vigente = false; };
  }, []);

  // Página actual con los filtros actuales (filtros y paginación en el servidor).
  useEffect(() => {
    if (rangoInvalido) return;
    let vigente = true;
    listarAuditoria(filtros, pagina, TAM_PAGINA)
      .then((r) => {
        if (!vigente) return;
        setResultado(r);
        setError('');
        setAbiertos(new Set());
      })
      .catch((e: unknown) => { if (vigente) setError(mensajeError(e, 'No se pudo consultar la auditoría.')); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [filtros, pagina, recarga, rangoInvalido]);

  /** Cambia filtros y vuelve a la primera página. */
  const actualizarFiltros = (cambios: Partial<FiltrosAuditoria>) => {
    const nuevos = { ...filtros, ...cambios };
    const invalido = nuevos.desde !== '' && nuevos.hasta !== '' && nuevos.desde > nuevos.hasta;
    if (!invalido) setCargando(true);
    setFiltros(nuevos);
    setPagina(0);
  };
  const irAPagina = (n: number) => { setCargando(true); setPagina(n); };
  const actualizar = () => { setCargando(true); setRecarga((n) => n + 1); };

  const hayFiltros = useMemo(
    () => JSON.stringify(filtros) !== JSON.stringify(FILTROS_VACIOS),
    [filtros],
  );

  const alternar = (id: number) => {
    setAbiertos((previo) => {
      const siguiente = new Set(previo);
      if (siguiente.has(id)) siguiente.delete(id); else siguiente.add(id);
      return siguiente;
    });
  };

  const total = resultado?.total ?? 0;
  const totalPaginas = Math.max(1, Math.ceil(total / TAM_PAGINA));
  const registros = resultado?.registros ?? [];
  const primero = total === 0 ? 0 : pagina * TAM_PAGINA + 1;
  const ultimo = Math.min(total, (pagina + 1) * TAM_PAGINA);

  const valorUsuario = filtros.usuario === null ? '' : String(filtros.usuario);

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      {/* Encabezado */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900"><ShieldCheck className="h-6 w-6 text-slate-500" />Auditoría</h1>
          <p className="text-sm text-slate-500">Cambios registrados automáticamente en bienes, préstamos, resguardos y usuarios. Solo lectura.</p>
        </div>
        <button
          type="button"
          onClick={actualizar}
          disabled={cargando || rangoInvalido}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {/* Filtros */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="space-y-1 text-sm font-medium text-slate-700">
            <span>Tabla</span>
            <select
              value={filtros.tabla ?? ''}
              onChange={(e) => actualizarFiltros({ tabla: (e.target.value || null) as TablaAuditada | null, registroId: null })}
              className={claseCampo}
            >
              <option value="">Todas</option>
              {(Object.keys(ETIQUETA_TABLA) as TablaAuditada[]).map((t) => <option key={t} value={t}>{ETIQUETA_TABLA[t]}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            <span>Usuario</span>
            <select
              value={valorUsuario}
              onChange={(e) => {
                const v = e.target.value;
                actualizarFiltros({ usuario: v === '' ? null : v === SIN_USUARIO ? SIN_USUARIO : Number(v) });
              }}
              className={claseCampo}
            >
              <option value="">Todos</option>
              <option value={SIN_USUARIO}>Sin usuario identificado</option>
              {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre || u.email}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            <span>Acción</span>
            <select
              value={filtros.accion ?? ''}
              onChange={(e) => actualizarFiltros({ accion: (e.target.value || null) as AccionAuditoria | null })}
              className={claseCampo}
            >
              <option value="">Todas</option>
              {(Object.keys(ETIQUETA_ACCION) as AccionAuditoria[]).map((a) => <option key={a} value={a}>{ETIQUETA_ACCION[a]}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            <span>Desde</span>
            <input type="date" value={filtros.desde} max={filtros.hasta || undefined} onChange={(e) => actualizarFiltros({ desde: e.target.value })} className={claseCampo} />
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            <span>Hasta</span>
            <input type="date" value={filtros.hasta} min={filtros.desde || undefined} onChange={(e) => actualizarFiltros({ hasta: e.target.value })} className={claseCampo} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {filtros.registroId !== null && filtros.tabla && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-medium text-white">
              <Filter className="h-3.5 w-3.5" />
              Solo {etiquetaTabla(filtros.tabla).toLowerCase()} #{filtros.registroId}
              <button type="button" onClick={() => actualizarFiltros({ registroId: null })} aria-label="Quitar filtro de registro" className="rounded-full hover:bg-white/20">
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          )}
          {hayFiltros && (
            <button type="button" onClick={() => actualizarFiltros(FILTROS_VACIOS)} className="font-medium text-slate-600 underline hover:text-slate-900">
              Limpiar filtros
            </button>
          )}
          {errorUsuarios && <span className="text-xs text-amber-700">{errorUsuarios} El filtro de usuario solo ofrece “Sin usuario identificado”.</span>}
        </div>
      </div>

      {rangoInvalido && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <AlertCircle className="h-4 w-4 shrink-0" />La fecha “Desde” es posterior a “Hasta”. Corrige el rango para consultar.
        </div>
      )}
      {error && !rangoInvalido && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" />{error}</span>
          <button type="button" onClick={actualizar} className="font-medium underline">Reintentar</button>
        </div>
      )}

      {/* Resultados */}
      {!rangoInvalido && (cargando && !resultado ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" /> Consultando el historial…
        </div>
      ) : registros.length === 0 && !error ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center">
          <History className="h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-700">{hayFiltros ? 'No hay cambios con estos filtros.' : 'Todavía no hay cambios registrados.'}</p>
        </div>
      ) : (
        <section aria-label="Registros de auditoría" className={`space-y-2 transition ${cargando ? 'opacity-60' : ''}`}>
          <p className="text-sm text-slate-500">
            {primero}–{ultimo} de {total} {total === 1 ? 'cambio' : 'cambios'}
          </p>
          <ul className="space-y-2">
            {registros.map((r) => {
              const abierto = abiertos.has(r.id);
              const campos = camposModificados(r);
              const descripcion = describirRegistro(r);
              const accion = r.accion as AccionAuditoria | null;
              return (
                <li key={r.id} className="rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <button
                    type="button"
                    onClick={() => alternar(r.id)}
                    aria-expanded={abierto}
                    className="flex w-full flex-wrap items-start gap-x-4 gap-y-2 p-4 text-left"
                  >
                    <div className="min-w-[10rem] text-xs text-slate-500">
                      <time dateTime={r.fecha ?? undefined} className="block font-medium text-slate-700">{formatearFechaHora(r.fecha)}</time>
                      {r.ipOrigen && <span className="font-mono">{r.ipOrigen}</span>}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${accion && COLOR_ACCION[accion] ? COLOR_ACCION[accion] : 'bg-slate-100 text-slate-700'}`}>
                          {etiquetaAccion(r.accion)}
                        </span>
                        <span className="text-sm font-semibold text-slate-900">{etiquetaTabla(r.tabla)}{r.registroId !== null ? ` #${r.registroId}` : ''}</span>
                        {descripcion && <span className="truncate text-sm text-slate-600">{descripcion}</span>}
                      </div>
                      <p className="text-xs text-slate-500">
                        {r.usuarioNombre ?? (r.usuarioId !== null ? `Usuario #${r.usuarioId}` : 'Sin usuario identificado')}
                        {campos.length > 0 && <> · Cambió: <span className="font-mono">{campos.slice(0, 5).join(', ')}{campos.length > 5 ? ` y ${campos.length - 5} más` : ''}</span></>}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                      {abierto ? 'Ocultar' : 'Ver cambios'}{abierto ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </span>
                  </button>
                  {abierto && (
                    <div className="space-y-3 border-t border-slate-100 px-4 pb-4 pt-3">
                      <ComparacionCambios registro={r} />
                      {r.registroId !== null && (r.tabla in ETIQUETA_TABLA) && filtros.registroId !== r.registroId && (
                        <button
                          type="button"
                          onClick={() => actualizarFiltros({ tabla: r.tabla as TablaAuditada, registroId: r.registroId })}
                          className="text-sm font-medium text-blue-700 hover:underline"
                        >
                          Ver todo el historial de {etiquetaTabla(r.tabla).toLowerCase()} #{r.registroId}
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {/* Paginación (en el servidor) */}
          {totalPaginas > 1 && (
            <nav className="flex items-center justify-between gap-2 pt-2" aria-label="Paginación">
              <button
                type="button"
                onClick={() => irAPagina(pagina - 1)}
                disabled={pagina === 0 || cargando}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronLeft className="h-4 w-4" />Anterior
              </button>
              <span className="text-sm text-slate-600">Página {pagina + 1} de {totalPaginas}</span>
              <button
                type="button"
                onClick={() => irAPagina(pagina + 1)}
                disabled={pagina + 1 >= totalPaginas || cargando}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Siguiente<ChevronRight className="h-4 w-4" />
              </button>
            </nav>
          )}
        </section>
      ))}
    </div>
  );
}
