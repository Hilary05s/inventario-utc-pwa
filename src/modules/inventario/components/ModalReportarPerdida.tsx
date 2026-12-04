import { useState, type FormEvent } from 'react';
import { AlertCircle, AlertTriangle, Loader2, X } from 'lucide-react';
import { marcarBienPerdido } from '../services/inventarioService';
import type { BienVista, UsuarioResumen } from '../types';
import { nombreCompletoUsuario } from '../utils';

interface Props {
  bien: BienVista;
  usuarios: UsuarioResumen[];
  actorId: number | null;
  onCerrar: () => void;
  onGuardado: (advertencias: string[]) => Promise<void>;
}

function fechaLocalInputAhora(): string {
  const d = new Date();
  const offsetMs = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function ModalReportarPerdida({
  bien,
  usuarios,
  actorId,
  onCerrar,
  onGuardado,
}: Props) {
  const [fechaLocal, setFechaLocal] = useState(fechaLocalInputAhora);
  const [reportadoPorId, setReportadoPorId] = useState<number>(
    actorId ?? bien.responsableId ?? usuarios[0]?.id ?? 0,
  );
  const [observaciones, setObservaciones] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const usuariosActivos = usuarios.filter((u) => u.activo !== false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (!reportadoPorId) {
      setError('Selecciona quién realiza el reporte.');
      return;
    }
    if (!observaciones.trim()) {
      setError('Describe las circunstancias u observaciones de la pérdida.');
      return;
    }

    setGuardando(true);
    try {
      const fechaIso = fechaLocal
        ? new Date(fechaLocal).toISOString()
        : new Date().toISOString();
      const { advertencias } = await marcarBienPerdido({
        bien,
        fechaReporteIso: fechaIso,
        reportadoPorId,
        observaciones,
        usuarios,
        actorId,
      });
      await onGuardado(advertencias);
      onCerrar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo reportar la pérdida.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-perdida-titulo"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h2 id="modal-perdida-titulo" className="text-base font-bold text-slate-900">
                Reportar bien como perdido
              </h2>
              <p className="text-xs text-slate-500">
                {bien.numInventario || bien.numInventarioInterno} · {bien.descripcion}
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

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            Al confirmar, el bien quedará marcado como <strong>perdido</strong> y se enviará una
            notificación de tipo <code>bien_perdido</code> a Administración, Secretaría y Dirección.
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Fecha y hora del reporte <span className="text-red-600">*</span>
            </label>
            <input
              type="datetime-local"
              required
              value={fechaLocal}
              onChange={(e) => setFechaLocal(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Reportado por <span className="text-red-600">*</span>
            </label>
            <select
              required
              value={reportadoPorId || ''}
              onChange={(e) => setReportadoPorId(Number(e.target.value) || 0)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              <option value="">Selecciona usuario...</option>
              {usuariosActivos.map((u) => (
                <option key={u.id} value={u.id}>
                  {nombreCompletoUsuario(u)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Observaciones de la pérdida <span className="text-red-600">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Ej. Última vez visto en Laboratorio de Cómputo durante práctica vespertina..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={onCerrar}
              disabled={guardando}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Confirmar pérdida</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

