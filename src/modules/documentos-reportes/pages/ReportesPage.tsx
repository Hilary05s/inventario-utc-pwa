import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Download, FileBarChart2, FileSpreadsheet, History, Loader2, RefreshCw, Table2 } from 'lucide-react';
import { useAuth } from '../../auth-usuarios';
import { HistorialDocumentos } from '../components/HistorialDocumentos';
import { descargarReporteExcel } from '../excel/reporteExcel';
import { descargarReportePdf } from '../pdf/reportePdf';
import {
  CATALOGO_REPORTES,
  cargarOpcionesFiltros,
  ETIQUETA_SITUACION,
  generarReporte,
} from '../services/reportesService';
import { registrarDocumentoReporte } from '../services/documentosService';
import { cargarReportesPermitidos, type ReportePermitido } from '../services/permisosReportes';
import type { FiltrosReporte, OpcionesFiltros, ReporteTabla, SituacionBaja, TipoReporte } from '../types';

/** Filas que se dibujan en pantalla; el PDF siempre lleva todas. */
const MAX_FILAS_VISTA_PREVIA = 200;

function mensajeError(e: unknown, porDefecto: string): string {
  return e instanceof Error ? e.message : porDefecto;
}

/** Identifica qué reporte y filtros produjeron una vista previa, para saber si ya no coincide. */
function claveDe(tipo: TipoReporte, f: FiltrosReporte): string {
  return JSON.stringify([tipo, f.edificioId, f.espacioId, f.situacion ?? null, f.profesorId ?? null]);
}

/** Filtros que aplican al tipo de reporte (los que no le corresponden quedan sin definir). */
function armarFiltros(
  tipo: TipoReporte,
  edificioId: number | null,
  espacioId: number | null,
  situacion: SituacionBaja,
  profesorId: number | null,
): FiltrosReporte {
  return {
    edificioId,
    espacioId,
    situacion: tipo === 'bienes_perdidos_baja' ? situacion : undefined,
    profesorId: tipo === 'resguardos_profesor' ? profesorId : undefined,
  };
}

/** Roles que ven el historial de documentos de todos los usuarios. */
const ROLES_HISTORIAL_COMPLETO = ['administrador', 'admin', 'secretaria'];

type Pestana = 'generar' | 'historial';

const claseSelect = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 disabled:bg-slate-50 disabled:text-slate-400';

/** Pantalla de reportes: elegir reporte, filtrar, revisar la vista previa y descargar el PDF. */
export function ReportesPage() {
  const { usuario, rolNombre, hasRole } = useAuth();
  const usuarioId = usuario?.id ?? null;
  const [pestana, setPestana] = useState<Pestana>('generar');
  const [recargaHistorial, setRecargaHistorial] = useState(0);
  const [aviso, setAviso] = useState('');

  const [opciones, setOpciones] = useState<OpcionesFiltros | null>(null);
  const [errorOpciones, setErrorOpciones] = useState('');
  const [recargaOpciones, setRecargaOpciones] = useState(0);

  // Reportes que el rol puede ver (configuracion_reportes). null = todavía cargando.
  const [permitidos, setPermitidos] = useState<ReportePermitido[] | null>(null);
  const [errorPermisos, setErrorPermisos] = useState('');
  const [recargaPermisos, setRecargaPermisos] = useState(0);

  const [tipoElegido, setTipoElegido] = useState<TipoReporte>('inventario_general');
  // Si el reporte elegido no está permitido para el rol, se usa el primero que sí lo esté.
  const tipo: TipoReporte = permitidos?.some((r) => r.tipo === tipoElegido)
    ? tipoElegido
    : (permitidos?.[0]?.tipo ?? tipoElegido);
  const permitido = permitidos?.find((r) => r.tipo === tipo) ?? null;
  const [edificioId, setEdificioId] = useState<number | null>(null);
  const [espacioId, setEspacioId] = useState<number | null>(null);
  const [situacion, setSituacion] = useState<SituacionBaja>('todos');
  const [profesorId, setProfesorId] = useState<number | null>(null);

  const [reporte, setReporte] = useState<{ clave: string; datos: ReporteTabla } | null>(null);
  const [generando, setGenerando] = useState(false);
  const [descargando, setDescargando] = useState<'pdf' | 'excel' | null>(null);
  const [error, setError] = useState('');

  // Listas de edificios, espacios y profesores para los filtros.
  useEffect(() => {
    let vigente = true;
    cargarOpcionesFiltros()
      .then((o) => { if (vigente) { setOpciones(o); setErrorOpciones(''); } })
      .catch((e: unknown) => { if (vigente) setErrorOpciones(mensajeError(e, 'No se pudieron cargar los filtros.')); });
    return () => { vigente = false; };
  }, [recargaOpciones]);

  useEffect(() => {
    let vigente = true;
    cargarReportesPermitidos(rolNombre)
      .then((lista) => { if (vigente) { setPermitidos(lista); setErrorPermisos(''); } })
      .catch((e: unknown) => { if (vigente) setErrorPermisos(mensajeError(e, 'No se pudo consultar qué reportes tienes disponibles.')); });
    return () => { vigente = false; };
  }, [rolNombre, recargaPermisos]);

  const filtros: FiltrosReporte = useMemo(
    () => armarFiltros(tipo, edificioId, espacioId, situacion, profesorId),
    [tipo, edificioId, espacioId, situacion, profesorId],
  );

  const claveActual = claveDe(tipo, filtros);
  const vistaVigente = reporte !== null && reporte.clave === claveActual;

  const espaciosDelEdificio = useMemo(
    () => (opciones?.espacios ?? []).filter((e) => edificioId === null || e.edificioId === edificioId),
    [opciones, edificioId],
  );
  const edificioPorId = useMemo(
    () => new Map((opciones?.edificios ?? []).map((e) => [e.id, e.nombre])),
    [opciones],
  );

  const cambiarEdificio = (valor: string) => {
    const id = valor ? Number(valor) : null;
    setEdificioId(id);
    // El espacio elegido deja de valer si es de otro edificio.
    if (id !== null && espacioId !== null && !opciones?.espacios.some((e) => e.id === espacioId && e.edificioId === id)) {
      setEspacioId(null);
    }
  };

  const generarCon = async (t: TipoReporte, f: FiltrosReporte) => {
    if (!opciones) return;
    setGenerando(true); setError(''); setAviso('');
    const clave = claveDe(t, f);
    try {
      const datos = await generarReporte(t, f, opciones);
      setReporte({ clave, datos });
    } catch (e) {
      setError(mensajeError(e, 'No se pudo generar el reporte.'));
    } finally {
      setGenerando(false);
    }
  };
  const generar = () => generarCon(tipo, filtros);

  /** Desde el historial: pone el reporte y los filtros guardados y vuelve a armar la vista previa. */
  const regenerar = (t: TipoReporte, guardados: FiltrosReporte) => {
    if (!permitidos?.some((r) => r.tipo === t)) return; // el rol ya no tiene ese reporte
    // Si un edificio o espacio ya no existe, se quita ese filtro en lugar de fallar.
    const edificio = opciones?.edificios.some((e) => e.id === guardados.edificioId) ? guardados.edificioId : null;
    const espacio = opciones?.espacios.some((e) => e.id === guardados.espacioId && (edificio === null || e.edificioId === edificio))
      ? guardados.espacioId : null;
    const sit = guardados.situacion ?? 'todos';
    const prof = guardados.profesorId ?? null;
    setTipoElegido(t); setEdificioId(edificio); setEspacioId(espacio); setSituacion(sit); setProfesorId(prof);
    setPestana('generar');
    void generarCon(t, armarFiltros(t, edificio, espacio, sit, prof));
  };

  /** Descarga el reporte de la vista previa (sin volver a consultar) en PDF o en Excel. */
  const descargar = async (formato: 'pdf' | 'excel') => {
    if (!reporte || !vistaVigente || !permitido?.formatos[formato]) return;
    setDescargando(formato); setError(''); setAviso('');
    try {
      const archivo = formato === 'pdf'
        ? await descargarReportePdf(reporte.datos)
        : await descargarReporteExcel(reporte.datos);
      // El archivo ya se descargó: si el registro falla, solo se avisa.
      if (usuarioId !== null) {
        try {
          await registrarDocumentoReporte({
            usuarioId,
            formato,
            reporte: reporte.datos,
            filtros,
            nombreArchivo: archivo.nombre,
            tamanioBytes: archivo.bytes,
          });
          setRecargaHistorial((n) => n + 1);
          setAviso(`Se descargó ${archivo.nombre} y quedó registrado en “Documentos generados”.`);
        } catch (e) {
          const tipoArchivo = formato === 'pdf' ? 'El PDF' : 'El archivo de Excel';
          setError(`${tipoArchivo} se descargó, pero no se pudo registrar en el historial: ${mensajeError(e, 'error desconocido')}`);
        }
      }
    } catch (e) {
      setError(mensajeError(e, formato === 'pdf' ? 'No se pudo generar el PDF.' : 'No se pudo generar el archivo de Excel.'));
    } finally {
      setDescargando(null);
    }
  };

  const avisoDesactualizada = 'Cambiaste el reporte o los filtros: actualiza la vista previa antes de descargar.';

  const infoTipo = permitido ?? CATALOGO_REPORTES.find((r) => r.tipo === tipo);
  const nombreReporte = (t: TipoReporte) =>
    permitidos?.find((r) => r.tipo === t)?.nombre ?? CATALOGO_REPORTES.find((r) => r.tipo === t)?.nombre ?? t;

  // Mientras no se sepa qué reportes puede ver el rol (o si no tiene ninguno), no se ofrece generar.
  const bloqueoGenerar = errorPermisos ? (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" />{errorPermisos}</span>
      <button type="button" onClick={() => { setErrorPermisos(''); setRecargaPermisos((n) => n + 1); }} className="font-medium underline">Reintentar</button>
    </div>
  ) : permitidos === null ? (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
      <Loader2 className="h-5 w-5 animate-spin" /> Consultando los reportes disponibles para tu rol…
    </div>
  ) : permitidos.length === 0 ? (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center">
      <FileBarChart2 className="h-8 w-8 text-slate-300" />
      <p className="text-sm font-medium text-slate-700">Tu rol no tiene reportes disponibles.</p>
      <p className="max-w-md text-sm text-slate-500">Si necesitas alguno, pide a administración que lo habilite para tu rol.</p>
    </div>
  ) : null;
  const datos = reporte?.datos ?? null;

  // Filas de la vista previa (con títulos de grupo), recortadas a MAX_FILAS_VISTA_PREVIA filas de datos.
  const vistaPrevia = useMemo(() => {
    if (!datos) return [];
    const salida: Array<{ grupo: string } | { celdas: string[] }> = [];
    let restantes = MAX_FILAS_VISTA_PREVIA;
    for (const s of datos.secciones) {
      if (restantes <= 0) break;
      if (s.titulo) salida.push({ grupo: s.titulo });
      for (const f of s.filas.slice(0, restantes)) salida.push({ celdas: f });
      restantes -= s.filas.length;
    }
    return salida;
  }, [datos]);

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      {/* Encabezado */}
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Documentos y Reportes</h1>
        <p className="text-sm text-slate-500">Genera reportes del inventario, revísalos en pantalla y descárgalos en PDF o Excel.</p>
      </div>

      {/* Pestañas */}
      <div className="flex gap-1 border-b border-slate-200" role="tablist" aria-label="Secciones">
        {([
          { valor: 'generar', texto: 'Generar reporte', Icono: FileBarChart2 },
          { valor: 'historial', texto: 'Documentos generados', Icono: History },
        ] as const).map(({ valor, texto, Icono }) => (
          <button
            key={valor}
            type="button"
            role="tab"
            aria-selected={pestana === valor}
            onClick={() => setPestana(valor)}
            className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium ${pestana === valor ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
          >
            <Icono className="h-4 w-4" />{texto}
          </button>
        ))}
      </div>

      {pestana === 'historial' && usuarioId !== null && (
        <HistorialDocumentos
          usuarioId={usuarioId}
          puedeVerTodos={hasRole(ROLES_HISTORIAL_COMPLETO)}
          recarga={recargaHistorial}
          puedeRegenerar={opciones !== null && !generando}
          tiposPermitidos={permitidos?.map((r) => r.tipo) ?? []}
          onRegenerar={regenerar}
        />
      )}

      {pestana === 'generar' && bloqueoGenerar}

      {pestana === 'generar' && !bloqueoGenerar && (<>
      {/* Elegir reporte */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" role="radiogroup" aria-label="Reporte">
        {(permitidos ?? []).map((r) => {
          const elegido = r.tipo === tipo;
          return (
            <button
              key={r.tipo}
              type="button"
              role="radio"
              aria-checked={elegido}
              onClick={() => setTipoElegido(r.tipo)}
              className={`rounded-2xl border p-4 text-left shadow-sm transition ${elegido ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300'}`}
            >
              <div className="flex items-center gap-2 font-semibold"><FileBarChart2 className="h-4 w-4 shrink-0" />{r.nombre}</div>
              <p className={`mt-1 text-xs ${elegido ? 'text-slate-300' : 'text-slate-500'}`}>{r.descripcion}</p>
            </button>
          );
        })}
      </div>

      {/* Filtros */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {errorOpciones ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-red-800">
            <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4" />{errorOpciones}</span>
            <button type="button" onClick={() => { setErrorOpciones(''); setRecargaOpciones((n) => n + 1); }} className="font-medium underline">Reintentar</button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1 text-sm font-medium text-slate-700">
              <span>Edificio</span>
              <select value={edificioId ?? ''} onChange={(e) => cambiarEdificio(e.target.value)} disabled={!opciones} className={claseSelect}>
                <option value="">Todos los edificios</option>
                {opciones?.edificios.map((e) => <option key={e.id} value={e.id}>{e.clave ? `${e.clave} · ${e.nombre}` : e.nombre}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm font-medium text-slate-700">
              <span>Espacio</span>
              <select value={espacioId ?? ''} onChange={(e) => setEspacioId(e.target.value ? Number(e.target.value) : null)} disabled={!opciones} className={claseSelect}>
                <option value="">Todos los espacios</option>
                {espaciosDelEdificio.map((e) => (
                  <option key={e.id} value={e.id}>
                    {edificioId === null ? `${edificioPorId.get(e.edificioId) ?? `Edificio #${e.edificioId}`} · ${e.nombre}` : e.nombre}
                  </option>
                ))}
              </select>
            </label>
            {tipo === 'bienes_perdidos_baja' && (
              <label className="space-y-1 text-sm font-medium text-slate-700">
                <span>Situación</span>
                <select value={situacion} onChange={(e) => setSituacion(e.target.value as SituacionBaja)} className={claseSelect}>
                  {(Object.keys(ETIQUETA_SITUACION) as SituacionBaja[]).map((s) => <option key={s} value={s}>{ETIQUETA_SITUACION[s]}</option>)}
                </select>
              </label>
            )}
            {tipo === 'resguardos_profesor' && (
              <label className="space-y-1 text-sm font-medium text-slate-700">
                <span>Profesor</span>
                <select value={profesorId ?? ''} onChange={(e) => setProfesorId(e.target.value ? Number(e.target.value) : null)} disabled={!opciones} className={claseSelect}>
                  <option value="">Todos los profesores</option>
                  {opciones?.profesores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>
              </label>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => void generar()}
            disabled={!opciones || generando}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {generando ? <Loader2 className="h-4 w-4 animate-spin" /> : reporte && !vistaVigente ? <RefreshCw className="h-4 w-4" /> : <Table2 className="h-4 w-4" />}
            {reporte && !vistaVigente ? 'Actualizar vista previa' : 'Generar vista previa'}
          </button>
          {permitido?.formatos.pdf && <button
            type="button"
            onClick={() => void descargar('pdf')}
            disabled={!vistaVigente || generando || descargando !== null}
            title={reporte && !vistaVigente ? avisoDesactualizada : undefined}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {descargando === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Descargar PDF
          </button>}
          {permitido?.formatos.excel && <button
            type="button"
            onClick={() => void descargar('excel')}
            disabled={!vistaVigente || generando || descargando !== null}
            title={reporte && !vistaVigente ? avisoDesactualizada : undefined}
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 shadow-sm hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {descargando === 'excel' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
            Exportar a Excel
          </button>}
          {!opciones && !errorOpciones && <span className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Cargando filtros…</span>}
          {reporte && !vistaVigente && !generando && (
            <span className="text-sm text-amber-700">Cambiaste el reporte o los filtros: actualiza la vista previa para descargar.</span>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertCircle className="h-4 w-4 shrink-0" />{error}
        </div>
      )}
      {aviso && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{aviso}</div>}

      {/* Vista previa */}
      {!datos ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center">
          <Table2 className="h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-700">{infoTipo?.nombre}</p>
          <p className="max-w-md text-sm text-slate-500">Elige los filtros y pulsa “Generar vista previa” para revisar el reporte antes de descargarlo.</p>
        </div>
      ) : (
        <section className={`space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition ${vistaVigente ? '' : 'opacity-60'}`} aria-label="Vista previa del reporte">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold text-slate-900">{nombreReporte(datos.tipo)}</h2>
            <p className="text-xs text-slate-500">{datos.filtros.map((d) => `${d.etiqueta}: ${d.valor}`).join(' · ')}</p>
          </div>

          <dl className="flex flex-wrap gap-2">
            {datos.resumen.map((d) => (
              <div key={d.etiqueta} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
                <dt className="text-xs text-slate-500">{d.etiqueta}</dt>
                <dd className="text-sm font-semibold text-slate-900">{d.valor}</dd>
              </div>
            ))}
          </dl>

          {datos.totalFilas > MAX_FILAS_VISTA_PREVIA && (
            <p className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800">
              La vista previa muestra las primeras {MAX_FILAS_VISTA_PREVIA} de {datos.totalFilas} filas. El PDF incluye todas.
            </p>
          )}

          <div className="max-h-[60vh] overflow-auto rounded-xl border border-slate-200">
            <table className="min-w-full text-left text-sm">
              <thead className="sticky top-0 bg-emerald-700 text-white">
                <tr>
                  {datos.columnas.map((c) => (
                    <th key={c.titulo} scope="col" className={`whitespace-nowrap px-3 py-2 font-semibold ${c.alinear === 'right' ? 'text-right' : ''}`}>{c.titulo}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {datos.totalFilas === 0 ? (
                  <tr><td colSpan={datos.columnas.length} className="px-3 py-8 text-center italic text-slate-500">No hay registros con los filtros seleccionados.</td></tr>
                ) : vistaPrevia.map((fila, i) => (
                  'grupo' in fila ? (
                    <tr key={`g${i}`} className="bg-slate-100">
                      <th colSpan={datos.columnas.length} scope="colgroup" className="px-3 py-1.5 text-left text-xs font-semibold text-slate-800">{fila.grupo}</th>
                    </tr>
                  ) : (
                    <tr key={i} className="odd:bg-white even:bg-slate-50/70">
                      {fila.celdas.map((celda, j) => (
                        <td key={j} className={`whitespace-pre-line px-3 py-1.5 align-top text-slate-700 ${datos.columnas[j]?.alinear === 'right' ? 'text-right' : ''}`}>{celda}</td>
                      ))}
                    </tr>
                  )
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      </>)}
    </div>
  );
}
