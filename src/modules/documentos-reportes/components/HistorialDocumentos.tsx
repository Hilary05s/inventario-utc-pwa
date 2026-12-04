import { useEffect, useState } from 'react';
import { AlertCircle, FileSpreadsheet, FileText, History, Loader2, RefreshCw, RotateCcw } from 'lucide-react';
import { listarDocumentos, type DocumentoGenerado } from '../services/documentosService';
import { CATALOGO_REPORTES } from '../services/reportesService';
import type { FiltrosReporte, TipoReporte } from '../types';

const TAM_PAGINA = 30;

interface Props {
  usuarioId: number;
  /** Administración y secretaría ven los documentos de todos; los demás, solo los suyos. */
  puedeVerTodos: boolean;
  /** Se incrementa cuando se registra un documento nuevo, para recargar la lista. */
  recarga: number;
  /** false mientras no estén listas las opciones de los filtros (no se puede regenerar aún). */
  puedeRegenerar: boolean;
  /** Reportes que el rol puede generar hoy (configuracion_reportes). */
  tiposPermitidos: TipoReporte[];
  onRegenerar: (tipo: TipoReporte, filtros: FiltrosReporte) => void;
}

function mensajeError(e: unknown): string {
  return e instanceof Error ? e.message : 'No se pudo cargar el historial.';
}

function formatearFechaHora(iso: string | null): string {
  if (!iso) return '—';
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '—';
  return fecha.toLocaleString('es-MX', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatearTamanio(bytes: number | null): string {
  if (bytes === null) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function nombreTipo(d: DocumentoGenerado): string {
  if (d.reporte) return CATALOGO_REPORTES.find((r) => r.tipo === d.reporte?.tipo)?.nombre ?? d.reporte.tipo;
  return d.tipoDocumento.replace(/_/g, ' ');
}

/** Pestaña "Documentos generados": historial de reportes descargados, con opción de regenerarlos. */
export function HistorialDocumentos({ usuarioId, puedeVerTodos, recarga, puedeRegenerar, tiposPermitidos, onRegenerar }: Props) {
  const [verTodos, setVerTodos] = useState(puedeVerTodos);
  const [recargaLocal, setRecargaLocal] = useState(0);
  const [lista, setLista] = useState<DocumentoGenerado[]>([]);
  const [hayMas, setHayMas] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [error, setError] = useState('');

  const soloDe = puedeVerTodos && verTodos ? null : usuarioId;

  useEffect(() => {
    let vigente = true;
    listarDocumentos({ soloDe, limite: TAM_PAGINA, desplazamiento: 0 })
      .then((filas) => {
        if (!vigente) return;
        setLista(filas);
        setHayMas(filas.length === TAM_PAGINA);
        setError('');
      })
      .catch((e: unknown) => { if (vigente) setError(mensajeError(e)); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [soloDe, recarga, recargaLocal]);

  const actualizar = () => { setCargando(true); setRecargaLocal((n) => n + 1); };
  const cambiarVerTodos = (valor: boolean) => {
    if (valor === verTodos) return;
    setCargando(true); setVerTodos(valor);
  };

  const cargarMas = async () => {
    setCargandoMas(true);
    try {
      const filas = await listarDocumentos({ soloDe, limite: TAM_PAGINA, desplazamiento: lista.length });
      setLista((previa) => {
        const ids = new Set(previa.map((d) => d.id));
        return [...previa, ...filas.filter((d) => !ids.has(d.id))];
      });
      setHayMas(filas.length === TAM_PAGINA);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargandoMas(false);
    }
  };

  const mostrarAutor = soloDe === null;

  return (
    <section className="space-y-3" aria-label="Documentos generados">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        {puedeVerTodos ? (
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5" role="group" aria-label="Mostrar">
            {([true, false] as const).map((valor) => (
              <button
                key={String(valor)}
                type="button"
                onClick={() => cambiarVerTodos(valor)}
                aria-pressed={verTodos === valor}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${verTodos === valor ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                {valor ? 'De todos' : 'Solo los míos'}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">Documentos que tú generaste.</p>
        )}
        <button
          type="button"
          onClick={actualizar}
          disabled={cargando}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      <p className="text-xs text-slate-500">
        Los archivos no se guardan en el servidor: cada documento registra el reporte y los filtros, y “Regenerar” lo vuelve a armar con los datos actuales.
      </p>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" />{error}</span>
          <button type="button" onClick={actualizar} className="font-medium underline">Reintentar</button>
        </div>
      )}

      {cargando ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" /> Cargando historial…
        </div>
      ) : lista.length === 0 && !error ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center">
          <History className="h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-700">Todavía no hay documentos generados.</p>
          <p className="text-sm text-slate-500">Cada PDF o Excel que descargues desde “Generar reporte” aparecerá aquí.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {lista.map((d) => (
            <li key={d.id} className="flex flex-wrap items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${d.formato === 'excel' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                {d.formato === 'excel' ? <FileSpreadsheet className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <h3 className="text-sm font-semibold text-slate-900">{nombreTipo(d)}</h3>
                  {d.formato && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-slate-600">{d.formato === 'excel' ? 'Excel' : 'PDF'}</span>
                  )}
                  <span className="break-all font-mono text-xs text-slate-500">{d.nombreArchivo}</span>
                </div>
                {d.reporte && d.reporte.filtrosTexto.length > 0 && (
                  <p className="text-xs text-slate-600">{d.reporte.filtrosTexto.map((f) => `${f.etiqueta}: ${f.valor}`).join(' · ')}</p>
                )}
                <p className="flex flex-wrap gap-x-3 text-xs text-slate-500">
                  <span>{formatearFechaHora(d.fechaRegistro)}</span>
                  {mostrarAutor && <span>Generó: {d.generadoPorNombre}</span>}
                  {d.reporte && <span>{d.reporte.totalFilas} {d.reporte.totalFilas === 1 ? 'fila' : 'filas'}</span>}
                  <span>{formatearTamanio(d.tamanioBytes)}</span>
                </p>
              </div>
              {d.reporte && (
                <button
                  type="button"
                  onClick={() => d.reporte && onRegenerar(d.reporte.tipo, d.reporte.filtros)}
                  disabled={!puedeRegenerar || !tiposPermitidos.includes(d.reporte.tipo)}
                  title={tiposPermitidos.includes(d.reporte.tipo)
                    ? 'Abre el reporte con los mismos filtros y datos actuales'
                    : 'Este reporte ya no está disponible para tu rol'}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" />
                  Regenerar
                </button>
              )}
            </li>
          ))}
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
    </section>
  );
}
