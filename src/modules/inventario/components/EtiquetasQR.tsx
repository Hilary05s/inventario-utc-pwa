import { useMemo, useState } from 'react';
import { AlertCircle, Download, Eye, Loader2, QrCode, X } from 'lucide-react';
import type { BienVista } from '../types';
import {
  etiquetasPorPagina,
  FORMATOS_ETIQUETA,
  generarPdfEtiquetasQR,
  nombreArchivoEtiquetas,
  numeroVisibleBien,
  valorQrBien,
  type FormatoEtiqueta,
} from '../pdf/etiquetasQrPdf';

interface Props {
  /** Bienes a etiquetar: uno solo o un lote (por ejemplo, el listado filtrado). */
  bienes: BienVista[];
  onCerrar: () => void;
}

const claveBien = (bien: BienVista) => bien.localTempId ?? String(bien.id);

export function EtiquetasQR({ bienes, onCerrar }: Props) {
  const [formato, setFormato] = useState<FormatoEtiqueta>(bienes.length === 1 ? 'individual' : 'chica');
  const [posicionInicial, setPosicionInicial] = useState(1);
  const [incluirUbicacion, setIncluirUbicacion] = useState(true);
  const [dibujarBordes, setDibujarBordes] = useState(true);
  const [excluidos, setExcluidos] = useState<Set<string>>(() => new Set());
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const seleccionados = useMemo(
    () => bienes.filter((b) => !excluidos.has(claveBien(b))),
    [bienes, excluidos],
  );
  const porPagina = etiquetasPorPagina(formato);
  const usaHojas = porPagina > 1;
  const inicioEfectivo = usaHojas ? Math.min(Math.max(posicionInicial, 1), porPagina) : 1;
  const totalPaginas = Math.ceil((inicioEfectivo - 1 + seleccionados.length) / porPagina);
  const sinQrVinculado = seleccionados.filter((b) => !b.qrCodigo?.trim()).length;
  const pendientesSync = seleccionados.filter((b) => b.localTempId).length;

  const alternar = (bien: BienVista) => {
    setExcluidos((prev) => {
      const siguiente = new Set(prev);
      const clave = claveBien(bien);
      if (siguiente.has(clave)) siguiente.delete(clave);
      else siguiente.add(clave);
      return siguiente;
    });
  };

  const generar = async (accion: 'descargar' | 'ver') => {
    setError(null);
    // La pestaña se abre antes de generar para que el navegador no la bloquee como ventana emergente.
    const pestana = accion === 'ver' ? window.open('', '_blank') : null;
    setGenerando(true);
    try {
      const blob = await generarPdfEtiquetasQR(seleccionados, {
        formato,
        posicionInicial: inicioEfectivo,
        incluirUbicacion,
        dibujarBordes,
      });
      const url = URL.createObjectURL(blob);
      if (pestana) {
        pestana.location.href = url;
      } else {
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = nombreArchivoEtiquetas(seleccionados);
        enlace.click();
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      pestana?.close();
      setError(err instanceof Error ? err.message : 'No se pudo generar el PDF de etiquetas.');
    } finally {
      setGenerando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-etiquetas-titulo"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h2 id="modal-etiquetas-titulo" className="text-base font-bold text-slate-900">
                Etiquetas QR
              </h2>
              <p className="text-xs text-slate-500">
                {seleccionados.length} de {bienes.length}{' '}
                {bienes.length === 1 ? 'bien seleccionado' : 'bienes seleccionados'}
                {seleccionados.length > 0 &&
                  ` · ${totalPaginas} ${totalPaginas === 1 ? 'página' : 'páginas'}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-slate-800">Formato</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {(Object.keys(FORMATOS_ETIQUETA) as FormatoEtiqueta[]).map((clave) => (
                <label
                  key={clave}
                  className={`cursor-pointer rounded-xl border p-3 text-sm ${
                    formato === clave
                      ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="formato-etiqueta"
                    value={clave}
                    checked={formato === clave}
                    onChange={() => setFormato(clave)}
                    className="sr-only"
                  />
                  <span className="block font-medium text-slate-900">
                    {FORMATOS_ETIQUETA[clave].etiqueta}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    {FORMATOS_ETIQUETA[clave].descripcion}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-[auto_1fr] sm:items-end">
            {usaHojas && (
              <label className="block text-sm font-medium text-slate-800">
                Empezar en la etiqueta
                <input
                  type="number"
                  min={1}
                  max={porPagina}
                  value={posicionInicial}
                  onChange={(e) => setPosicionInicial(Number(e.target.value) || 1)}
                  className="mt-1 block w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                />
                <span className="mt-1 block text-xs font-normal text-slate-500">
                  Para reutilizar una hoja ya usada (1 a {porPagina}).
                </span>
              </label>
            )}
            <div className="space-y-1.5 text-sm text-slate-700">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={incluirUbicacion}
                  onChange={(e) => setIncluirUbicacion(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Incluir edificio y espacio
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={dibujarBordes}
                  onChange={(e) => setDibujarBordes(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Dibujar contorno para recortar (desactívalo en hojas de etiquetas adhesivas)
              </label>
            </div>
          </div>

          {(sinQrVinculado > 0 || pendientesSync > 0) && (
            <div className="space-y-1 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
              {sinQrVinculado > 0 && (
                <p>
                  {sinQrVinculado === 1 ? '1 bien no tiene' : `${sinQrVinculado} bienes no tienen`} QR
                  vinculado: su etiqueta codificará el número de inventario, que el escáner también
                  reconoce.
                </p>
              )}
              {pendientesSync > 0 && (
                <p>
                  {pendientesSync === 1 ? '1 bien está' : `${pendientesSync} bienes están`} pendientes
                  de sincronizar. Verifica su número de inventario antes de pegar la etiqueta.
                </p>
              )}
            </div>
          )}

          {bienes.length > 1 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-800">Bienes a imprimir</h3>
                <div className="flex gap-3 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setExcluidos(new Set())}
                    className="text-slate-600 hover:text-slate-900"
                  >
                    Todos
                  </button>
                  <button
                    type="button"
                    onClick={() => setExcluidos(new Set(bienes.map(claveBien)))}
                    className="text-slate-600 hover:text-slate-900"
                  >
                    Ninguno
                  </button>
                </div>
              </div>
              <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                {bienes.map((bien) => (
                  <li key={claveBien(bien)}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={!excluidos.has(claveBien(bien))}
                        onChange={() => alternar(bien)}
                        className="h-4 w-4 shrink-0 rounded border-slate-300"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          {numeroVisibleBien(bien)}
                        </span>
                        <span className="block truncate text-slate-600">{bien.descripcion}</span>
                      </span>
                      <span
                        className="hidden max-w-[10rem] truncate font-mono text-[11px] text-slate-400 sm:block"
                        title="Contenido del QR"
                      >
                        {valorQrBien(bien)}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {bienes.length === 1 && (
            <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <span className="font-mono font-semibold text-slate-900">
                {numeroVisibleBien(bienes[0])}
              </span>{' '}
              · {bienes[0].descripcion}
              <span className="mt-1 block">
                Contenido del QR: <span className="font-mono">{valorQrBien(bienes[0])}</span>
              </span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            onClick={onCerrar}
            disabled={generando}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={() => void generar('ver')}
            disabled={generando || seleccionados.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            <Eye className="h-4 w-4" />
            Vista previa
          </button>
          <button
            type="button"
            onClick={() => void generar('descargar')}
            disabled={generando || seleccionados.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {generando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Descargar PDF
          </button>
        </div>
      </div>
    </div>
  );
}
