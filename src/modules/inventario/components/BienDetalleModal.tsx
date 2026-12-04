import {
  AlertTriangle,
  ArchiveX,
  Barcode,
  Building2,
  CloudOff,
  Edit3,
  ImageOff,
  Nfc,
  Package,
  QrCode,
  UserCheck,
  X,
} from 'lucide-react';
import type { BienVista } from '../types';
import {
  etiquetaEstadoFisico,
  formatearFechaHora,
  formatearMoneda,
} from '../utils';
import {
  InsigniaContexto,
  InsigniaEstadoBien,
  InsigniaEstadoFisico,
} from './InsigniasBien';

interface Props {
  bien: BienVista;
  puedeEditar: boolean;
  onCerrar: () => void;
  onEditar: (bien: BienVista) => void;
  onReportarPerdida: (bien: BienVista) => void;
  onDarDeBaja: (bien: BienVista) => void;
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{etiqueta}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-900 break-words">{valor || '—'}</p>
    </div>
  );
}

export function BienDetalleModal({
  bien,
  puedeEditar,
  onCerrar,
  onEditar,
  onReportarPerdida,
  onDarDeBaja,
}: Props) {
  const imagenSrc = bien.fotoPendientePreview || bien.imagenRuta;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detalle-bien-titulo"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        {/* Cabecera */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                {bien.numInventario || 'Pendiente de trigger'}
              </span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                Int: {bien.numInventarioInterno}
              </span>
              {bien.pendienteSincronizar && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                  <CloudOff className="h-3 w-3" />
                  Pendiente de sincronizar
                </span>
              )}
              {bien.perdido && (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
                  <AlertTriangle className="h-3 w-3" />
                  Reportado como perdido
                </span>
              )}
              {bien.dadoDeBaja && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
                  <ArchiveX className="h-3 w-3" />
                  Dado de baja
                </span>
              )}
            </div>
            <h2
              id="detalle-bien-titulo"
              className="mt-2 text-lg font-bold text-slate-900"
            >
              {bien.descripcion}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Cerrar detalle"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Contenido */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Imagen y estado */}
          <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
            <div className="flex h-40 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
              {imagenSrc ? (
                <img
                  src={imagenSrc}
                  alt={bien.descripcion}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-1.5 px-3 text-center text-slate-400">
                  <ImageOff className="h-7 w-7" />
                  <span className="text-xs">Sin fotografía</span>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <InsigniaEstadoBien estado={bien.estado} />
                <InsigniaEstadoFisico codigo={bien.estadoFisicoOficial} />
                <InsigniaContexto contexto={bien.contextoResguardo} />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                <div className="rounded-lg border border-slate-200 p-2.5">
                  <p className="text-[11px] text-slate-500">Núm. de resguardo</p>
                  <p className="mt-0.5 font-mono font-semibold text-slate-900">
                    {bien.numResguardo || 'Sin asignar'}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-2.5">
                  <p className="text-[11px] text-slate-500">Estado físico oficial</p>
                  <p className="mt-0.5 font-medium text-slate-900">
                    {etiquetaEstadoFisico(bien.estadoFisicoOficial)}
                  </p>
                </div>
              </div>

              {bien.prestamoActivo && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Actualmente en préstamo <strong>{bien.prestamoActivo.folio}</strong> (estado:{' '}
                  <strong>{bien.prestamoActivo.estado}</strong>). No se puede dar de baja hasta su
                  devolución.
                </div>
              )}
            </div>
          </div>

          {/* Alerta de pérdida si aplica */}
          {bien.perdido && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900">
              <p className="font-semibold">Reporte de pérdida</p>
              <p className="mt-1 text-xs text-red-800">
                Fecha: {formatearFechaHora(bien.fechaReportePerdida)} · Reportado por:{' '}
                {bien.reportadoPorNombre || (bien.reportadoPorId ? `Usuario #${bien.reportadoPorId}` : '—')}
              </p>
              {bien.observacionesPerdida && (
                <p className="mt-1.5 text-xs text-red-800">
                  <strong>Observaciones:</strong> {bien.observacionesPerdida}
                </p>
              )}
            </div>
          )}

          {/* Ubicación y responsable */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3">
              <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase text-slate-500">Ubicación física</p>
                <p className="text-sm font-semibold text-slate-900">
                  {bien.edificioNombre || `Edificio #${bien.edificioId}`}
                </p>
                <p className="text-xs text-slate-600">
                  {bien.espacioNombre
                    ? `${bien.espacioClave ? `${bien.espacioClave} · ` : ''}${bien.espacioNombre}`
                    : 'Sin espacio asignado'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3">
              <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase text-slate-500">Responsable</p>
                <p className="text-sm font-semibold text-slate-900">
                  {bien.responsableNombre || 'Sin responsable asignado'}
                </p>
                <p className="text-xs text-slate-600">
                  Contexto: {bien.contextoResguardo === 'edificio' ? 'Edificio' : 'Carrera'}
                </p>
              </div>
            </div>
          </div>

          {/* Datos del catálogo y ficha técnica */}
          <div className="grid gap-2.5 sm:grid-cols-3">
            <Dato
              etiqueta="Artículo catálogo"
              valor={
                bien.articuloNombre
                  ? `${bien.articuloCodigo ? `${bien.articuloCodigo} · ` : ''}${bien.articuloNombre}`
                  : `#${bien.articuloId}`
              }
            />
            <Dato etiqueta="Tipo de bien" valor={bien.tipoBienNombre || `#${bien.tipoBienId}`} />
            <Dato etiqueta="Costo" valor={formatearMoneda(bien.costo)} />
            <Dato etiqueta="Marca" valor={bien.marcaNombre || '—'} />
            <Dato etiqueta="Modelo" valor={bien.modeloNombre || '—'} />
            <Dato etiqueta="Núm. de serie" valor={bien.numSerie || '—'} />
            <Dato etiqueta="Núm. de factura" valor={bien.numFactura || '—'} />
            <Dato etiqueta="Creado" valor={formatearFechaHora(bien.creadoEn)} />
            <Dato etiqueta="Actualizado" valor={formatearFechaHora(bien.actualizadoEn)} />
          </div>

          {/* Códigos de escaneo */}
          <div className="rounded-xl border border-slate-200 p-3.5">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <Package className="h-3.5 w-3.5" />
              <span>Identificadores de escaneo rápido</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs">
                <QrCode className="h-4 w-4 shrink-0 text-slate-500" />
                <div className="min-w-0">
                  <p className="text-[10px] text-slate-500">QR</p>
                  <p className="truncate font-mono text-slate-800">{bien.qrCodigo || 'Sin vincular'}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs">
                <Barcode className="h-4 w-4 shrink-0 text-slate-500" />
                <div className="min-w-0">
                  <p className="text-[10px] text-slate-500">Código barras</p>
                  <p className="truncate font-mono text-slate-800">
                    {bien.codigoBarras || 'Sin vincular'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs">
                <Nfc className="h-4 w-4 shrink-0 text-slate-500" />
                <div className="min-w-0">
                  <p className="text-[10px] text-slate-500">NFC UID</p>
                  <p className="truncate font-mono text-slate-800">{bien.nfcUid || 'Sin vincular'}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Pie de acciones */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex flex-wrap gap-2">
            {puedeEditar && !bien.dadoDeBaja && (
              <>
                <button
                  type="button"
                  onClick={() => onEditar(bien)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
                >
                  <Edit3 className="h-4 w-4" />
                  <span>Editar</span>
                </button>
                {!bien.perdido && !bien.localTempId && (
                  <button
                    type="button"
                    onClick={() => onReportarPerdida(bien)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800 transition hover:bg-amber-100"
                  >
                    <AlertTriangle className="h-4 w-4" />
                    <span>Reportar pérdida</span>
                  </button>
                )}
                {!bien.localTempId && (
                  <button
                    type="button"
                    onClick={() => onDarDeBaja(bien)}
                    disabled={Boolean(bien.prestamoActivo)}
                    title={
                      bien.prestamoActivo
                        ? `En préstamo ${bien.prestamoActivo.folio}: debe devolverse primero`
                        : 'Dar de baja este bien'
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ArchiveX className="h-4 w-4" />
                    <span>Dar de baja</span>
                  </button>
                )}
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

