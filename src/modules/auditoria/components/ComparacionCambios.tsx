import { useMemo, useState } from 'react';
import type { RegistroAuditoria } from '../types';
import { compararDatos } from '../utils';

const ESTILO_FILA: Record<string, string> = {
  modificado: 'bg-amber-50',
  agregado: 'bg-emerald-50',
  eliminado: 'bg-red-50',
  igual: '',
};

const ETIQUETA_TIPO: Record<string, string> = {
  modificado: 'Cambió',
  agregado: 'Nuevo',
  eliminado: 'Eliminado',
  igual: '',
};

/** Tabla campo por campo: valor anterior contra valor nuevo, con los cambios resaltados. */
export function ComparacionCambios({ registro }: { registro: RegistroAuditoria }) {
  const [verIguales, setVerIguales] = useState(false);
  const campos = useMemo(
    () => compararDatos(registro.datosAnteriores, registro.datosNuevos),
    [registro.datosAnteriores, registro.datosNuevos],
  );
  const cambiados = campos.filter((c) => c.tipo !== 'igual');
  const iguales = campos.length - cambiados.length;
  const visibles = verIguales ? campos : cambiados;

  if (campos.length === 0) {
    return <p className="text-sm italic text-slate-500">Este registro no guarda datos de la fila.</p>;
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          {registro.accion === 'UPDATE'
            ? `${cambiados.length} ${cambiados.length === 1 ? 'campo cambió' : 'campos cambiaron'}`
            : registro.accion === 'INSERT' ? 'Valores con los que se creó el registro' : 'Valores que tenía el registro al eliminarse'}
        </span>
        {registro.accion === 'UPDATE' && iguales > 0 && (
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={verIguales} onChange={(e) => setVerIguales(e.target.checked)} className="rounded border-slate-300" />
            Mostrar también los {iguales} campos sin cambios
          </label>
        )}
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-full text-left text-xs">
          <thead className="bg-slate-100 text-slate-600">
            <tr>
              <th scope="col" className="px-3 py-1.5 font-semibold">Campo</th>
              {registro.accion !== 'INSERT' && <th scope="col" className="px-3 py-1.5 font-semibold">Antes</th>}
              {registro.accion !== 'DELETE' && <th scope="col" className="px-3 py-1.5 font-semibold">Después</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibles.map((c) => (
              <tr key={c.campo} className={registro.accion === 'UPDATE' ? ESTILO_FILA[c.tipo] : ''}>
                <th scope="row" className="whitespace-nowrap px-3 py-1.5 align-top font-mono font-medium text-slate-700">
                  {c.campo}
                  {registro.accion === 'UPDATE' && c.tipo !== 'igual' && (
                    <span className="ml-2 rounded bg-white/70 px-1 font-sans text-[10px] font-semibold uppercase text-slate-500">{ETIQUETA_TIPO[c.tipo]}</span>
                  )}
                </th>
                {registro.accion !== 'INSERT' && (
                  <td className={`max-w-md break-words px-3 py-1.5 align-top font-mono ${registro.accion === 'UPDATE' && c.tipo !== 'igual' ? 'text-red-700 line-through decoration-red-300' : 'text-slate-700'}`}>
                    {c.antes}
                  </td>
                )}
                {registro.accion !== 'DELETE' && (
                  <td className={`max-w-md break-words px-3 py-1.5 align-top font-mono ${registro.accion === 'UPDATE' && c.tipo !== 'igual' ? 'font-semibold text-emerald-800' : 'text-slate-700'}`}>
                    {c.despues}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
