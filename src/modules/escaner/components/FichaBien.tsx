import { AlertTriangle, ArrowRight, ImageOff } from 'lucide-react';
import { InsigniaEstadoBien, InsigniaEstadoFisico } from '../../inventario/components/InsigniasBien';
import type { BienVista } from '../../inventario/types';

interface Props {
  bien: BienVista;
  /** Administración o Secretaría: puede reportar la pérdida del bien. */
  puedeEditar: boolean;
  enLinea: boolean;
  onIniciarPrestamo: (bien: BienVista) => void;
  onReportarPerdida: (bien: BienVista) => void;
}

/** Ficha rápida de un bien encontrado con el escáner: foto, estado, ubicación y acciones. */
export function FichaBien({ bien, puedeEditar, enLinea, onIniciarPrestamo, onReportarPerdida }: Props) {
  return <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="grid gap-4 p-4 sm:grid-cols-[160px_1fr] sm:p-5">
      <div className="flex h-36 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
        {bien.fotoPendientePreview || bien.imagenRuta
          ? <img src={bien.fotoPendientePreview || bien.imagenRuta || undefined} alt={`Fotografía de ${bien.descripcion}`} className="h-full w-full object-cover" />
          : <div className="flex flex-col items-center gap-1 text-slate-400"><ImageOff className="h-7 w-7"/><span className="text-xs">Sin fotografía</span></div>}
      </div>
      <div className="min-w-0 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-slate-900 px-2 py-1 font-mono text-xs font-semibold text-white">{bien.numInventario ?? bien.numInventarioInterno}</span>
          <InsigniaEstadoBien estado={bien.estado}/><InsigniaEstadoFisico codigo={bien.estadoFisicoOficial}/>
          {bien.perdido && <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">Perdido</span>}
        </div>
        <div><h3 className="text-lg font-bold text-slate-900">{bien.descripcion}</h3><p className="text-sm text-slate-500">{bien.articuloNombre ?? 'Bien de inventario'}{bien.marcaNombre ? ` · ${bien.marcaNombre}` : ''}{bien.modeloNombre ? ` ${bien.modeloNombre}` : ''}</p></div>
        <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
          <div><dt className="inline font-medium text-slate-500">Ubicación: </dt><dd className="inline text-slate-800">{bien.edificioNombre ?? `Edificio #${bien.edificioId}`}{bien.espacioNombre ? ` · ${bien.espacioNombre}` : ' · Sin espacio'}</dd></div>
          <div><dt className="inline font-medium text-slate-500">Responsable: </dt><dd className="inline text-slate-800">{bien.responsableNombre || 'Sin responsable asignado'}</dd></div>
          {bien.numSerie && <div><dt className="inline font-medium text-slate-500">Serie: </dt><dd className="inline text-slate-800">{bien.numSerie}</dd></div>}
        </dl>
      </div>
    </div>
    <div className="flex flex-wrap gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3 sm:px-5">
      <button onClick={() => onIniciarPrestamo(bien)} disabled={bien.dadoDeBaja || bien.perdido || Boolean(bien.prestamoActivo)} title={bien.prestamoActivo ? `Ya está en el préstamo ${bien.prestamoActivo.folio}` : undefined} className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50">Iniciar préstamo<ArrowRight className="h-4 w-4"/></button>
      {puedeEditar && !bien.perdido && !bien.dadoDeBaja && !bien.localTempId && <button onClick={() => onReportarPerdida(bien)} title={!enLinea ? 'El reporte y las notificaciones se guardarán localmente.' : undefined} className="inline-flex items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800"><AlertTriangle className="h-4 w-4"/>Reportar pérdida</button>}
    </div>
  </article>;
}
