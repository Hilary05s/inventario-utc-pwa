import { useMemo, useState } from 'react';
import type {
  CondicionBien,
  FilaBienPrestable,
  FilaEspacio,
  FilaUsuario,
  MotivoMovimiento,
} from '../types';
import type { NuevoPrestamoAdministrativo } from '../services/prestamosEscritura';
import {
  CONDICIONES,
  ETIQUETA_CONDICION,
  ETIQUETA_MOTIVO,
  MOTIVOS,
  condicionValida,
} from '../utils';
import { ModalBase } from './ModalBase';
import { PieModal } from './PieModal';

const CAMPO =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-slate-900 disabled:bg-slate-100';

interface Props {
  /** Bienes que se pueden prestar (ya sin los que están en otro préstamo) */
  disponibles: FilaBienPrestable[];
  espacios: FilaEspacio[];
  usuarios: FilaUsuario[];
  enLinea: boolean;
  bienInicialId?: number | null;
  solicitanteInicialId?: number | null;
  onCerrar: () => void;
  onConfirmar: (n: NuevoPrestamoAdministrativo) => Promise<void>;
}

function Etiqueta({ id, texto, opcional = false }: { id: string; texto: string; opcional?: boolean }) {
  return (
    <label htmlFor={id} className="block text-sm font-medium text-slate-900">
      {texto} {opcional && <span className="font-normal text-slate-500">(opcional)</span>}
    </label>
  );
}

export function ModalNuevoPrestamo({
  disponibles,
  espacios,
  usuarios,
  enLinea,
  bienInicialId = null,
  solicitanteInicialId = null,
  onCerrar,
  onConfirmar,
}: Props) {
  // Fecha de hoy (AAAA-MM-DD), calculada una sola vez al abrir la ventana
  const [hoy] = useState(() => new Date().toLocaleDateString('en-CA'));

  const [motivo, setMotivo] = useState<MotivoMovimiento>('prestamo');
  const [solicitanteId, setSolicitanteId] = useState(solicitanteInicialId ? String(solicitanteInicialId) : '');
  const [receptorId, setReceptorId] = useState('');
  const bienInicial = disponibles.find((b) => b.id === bienInicialId);
  const [origenId, setOrigenId] = useState(bienInicial?.espacio_id ? String(bienInicial.espacio_id) : '');
  // Bienes marcados y la condición de salida elegida para cada uno
  const [seleccion, setSeleccion] = useState<Record<number, CondicionBien>>(
    bienInicial ? { [bienInicial.id]: condicionValida(bienInicial.estado) } : {},
  );
  const [destinoTipo, setDestinoTipo] = useState<'interno' | 'externo'>('interno');
  const [destinoId, setDestinoId] = useState('');
  const [descripcionExterno, setDescripcionExterno] = useState('');
  const [responsableExterno, setResponsableExterno] = useState('');
  const [fecha, setFecha] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const usuariosActivos = usuarios.filter((u) => u.activo !== false);

  // Espacios que tienen al menos un bien disponible (solo de ahí se puede prestar)
  const bienesPorEspacio = useMemo(() => {
    const mapa = new Map<number, FilaBienPrestable[]>();
    for (const b of disponibles) {
      if (b.espacio_id === null) continue;
      mapa.set(b.espacio_id, [...(mapa.get(b.espacio_id) ?? []), b]);
    }
    return mapa;
  }, [disponibles]);
  const espaciosConBienes = espacios
    .filter((e) => bienesPorEspacio.has(e.id))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  const origen = espacios.find((e) => String(e.id) === origenId) ?? null;
  const bienesDelOrigen = origen ? (bienesPorEspacio.get(origen.id) ?? []) : [];
  const destino = espacios.find((e) => String(e.id) === destinoId) ?? null;

  // Destinos agrupados por edificio, sin el espacio de origen
  const destinosPorEdificio = new Map<string, FilaEspacio[]>();
  for (const e of espacios) {
    if (e.activo === false || (origen && e.id === origen.id)) continue;
    const grupo = e.edificios?.nombre ?? 'Sin edificio';
    destinosPorEdificio.set(grupo, [...(destinosPorEdificio.get(grupo) ?? []), e]);
  }

  const elegirOrigen = (id: string) => {
    setOrigenId(id);
    setSeleccion({}); // al cambiar de espacio se limpia la selección de bienes
    setDestinoId('');
  };

  const marcarBien = (b: FilaBienPrestable, marcado: boolean) => {
    setSeleccion((s) => {
      const copia = { ...s };
      if (marcado) copia[b.id] = condicionValida(b.estado);
      else delete copia[b.id];
      return copia;
    });
  };

  const idsMarcados = Object.keys(seleccion).map(Number);
  const destinoValido =
    destinoTipo === 'interno'
      ? destino !== null
      : descripcionExterno.trim() !== '' && responsableExterno.trim() !== '';
  const puedeConfirmar =
    solicitanteId !== '' &&
    origen !== null &&
    idsMarcados.length > 0 &&
    destinoValido &&
    fecha !== '' &&
    fecha >= hoy;

  const confirmar = async () => {
    if (!origen || solicitanteId === '') return;
    setGuardando(true);
    setError(null);
    try {
      await onConfirmar({
        motivo,
        solicitanteId: Number(solicitanteId),
        receptorId: receptorId === '' ? null : Number(receptorId),
        origen,
        bienes: bienesDelOrigen
          .filter((b) => seleccion[b.id] !== undefined)
          .map((b) => ({ bien: b, condicionSalida: seleccion[b.id] })),
        destino:
          destinoTipo === 'interno' && destino
            ? { tipo: 'interno', espacio: destino }
            : {
                tipo: 'externo',
                descripcion: descripcionExterno,
                responsableExterno,
              },
        fechaDevolucionEst: fecha,
        observaciones,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error desconocido');
      setGuardando(false);
    }
  };

  return (
    <ModalBase
      titulo="Nuevo préstamo administrativo"
      subtitulo="Se registra como pendiente; los bienes no se mueven hasta activarlo."
      onCerrar={onCerrar}
      bloqueado={guardando}
      ancho="amplio"
    >
      <div className="space-y-5">
        {/* Motivo y personas */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Etiqueta id="np-motivo" texto="Tipo de movimiento" />
            <select
              id="np-motivo"
              value={motivo}
              disabled={guardando}
              onChange={(e) => setMotivo(e.target.value as MotivoMovimiento)}
              className={`${CAMPO} mt-1`}
            >
              {MOTIVOS.map((m) => (
                <option key={m} value={m}>
                  {ETIQUETA_MOTIVO[m]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Etiqueta id="np-fecha" texto="Devolución estimada" />
            <input
              id="np-fecha"
              type="date"
              value={fecha}
              min={hoy}
              disabled={guardando}
              onChange={(e) => setFecha(e.target.value)}
              className={`${CAMPO} mt-1`}
            />
          </div>
          <div>
            <Etiqueta id="np-solicitante" texto="Solicitante" />
            <select
              id="np-solicitante"
              value={solicitanteId}
              disabled={guardando}
              onChange={(e) => setSolicitanteId(e.target.value)}
              className={`${CAMPO} mt-1`}
            >
              <option value="">Selecciona al solicitante</option>
              {usuariosActivos.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre} {u.apellidos} ({u.roles?.nombre ?? 'sin rol'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <Etiqueta id="np-receptor" texto="Receptor" opcional />
            <select
              id="np-receptor"
              value={receptorId}
              disabled={guardando}
              onChange={(e) => setReceptorId(e.target.value)}
              className={`${CAMPO} mt-1`}
            >
              <option value="">Sin receptor</option>
              {usuariosActivos.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre} {u.apellidos} ({u.roles?.nombre ?? 'sin rol'})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Origen y bienes */}
        <div>
          <Etiqueta id="np-origen" texto="Espacio de origen" />
          <select
            id="np-origen"
            value={origenId}
            disabled={guardando}
            onChange={(e) => elegirOrigen(e.target.value)}
            className={`${CAMPO} mt-1`}
          >
            <option value="">
              {espaciosConBienes.length === 0
                ? 'No hay bienes disponibles para prestar'
                : 'Selecciona el espacio donde están los bienes'}
            </option>
            {espaciosConBienes.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre}
                {e.edificios ? ` (${e.edificios.nombre})` : ''} · {bienesPorEspacio.get(e.id)?.length} disponibles
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500">
            Un préstamo incluye bienes de un solo espacio. Los bienes que ya están en otro préstamo
            pendiente, activo o vencido no aparecen.
          </p>
        </div>

        {origen && (
          <fieldset>
            <legend className="text-sm font-medium text-slate-900">
              Bienes a prestar{' '}
              <span className="font-normal text-slate-500">({idsMarcados.length} seleccionados)</span>
            </legend>
            <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {bienesDelOrigen.map((b) => {
                const marcado = seleccion[b.id] !== undefined;
                return (
                  <li key={b.id} className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                    <label className="flex min-w-0 items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={marcado}
                        disabled={guardando}
                        onChange={(e) => marcarBien(b, e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300"
                      />
                      <span className="min-w-0">
                        <span className="block font-medium text-slate-900">{b.descripcion}</span>
                        <span className="block text-xs text-slate-500">
                          {b.num_inventario ?? b.num_inventario_interno}
                        </span>
                      </span>
                    </label>
                    {marcado && (
                      <div className="sm:w-44">
                        <label htmlFor={`np-cond-${b.id}`} className="sr-only">
                          Condición de salida de {b.descripcion}
                        </label>
                        <select
                          id={`np-cond-${b.id}`}
                          value={seleccion[b.id]}
                          disabled={guardando}
                          onChange={(e) =>
                            setSeleccion((s) => ({ ...s, [b.id]: e.target.value as CondicionBien }))
                          }
                          className={CAMPO}
                        >
                          {CONDICIONES.map((c) => (
                            <option key={c} value={c}>
                              Sale: {ETIQUETA_CONDICION[c].toLowerCase()}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </fieldset>
        )}

        {/* Destino */}
        {origen && (
          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-slate-900">Destino</legend>
            <div className="flex gap-4 text-sm">
              <label className="inline-flex items-center gap-2">
                <input
                  type="radio"
                  name="np-destino"
                  checked={destinoTipo === 'interno'}
                  disabled={guardando}
                  onChange={() => setDestinoTipo('interno')}
                />
                Dentro de la universidad
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="radio"
                  name="np-destino"
                  checked={destinoTipo === 'externo'}
                  disabled={guardando}
                  onChange={() => setDestinoTipo('externo')}
                />
                Fuera de la universidad
              </label>
            </div>

            {destinoTipo === 'interno' ? (
              <div>
                <Etiqueta id="np-destino-espacio" texto="Espacio de destino" />
                <select
                  id="np-destino-espacio"
                  value={destinoId}
                  disabled={guardando}
                  onChange={(e) => setDestinoId(e.target.value)}
                  className={`${CAMPO} mt-1`}
                >
                  <option value="">Selecciona el destino</option>
                  {[...destinosPorEdificio.entries()].map(([edificio, lista]) => (
                    <optgroup key={edificio} label={edificio}>
                      {lista.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.nombre}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Etiqueta id="np-ext-desc" texto="Descripción del destino" />
                  <input
                    id="np-ext-desc"
                    type="text"
                    value={descripcionExterno}
                    disabled={guardando}
                    onChange={(e) => setDescripcionExterno(e.target.value)}
                    placeholder="Dónde irán los bienes"
                    className={`${CAMPO} mt-1`}
                  />
                </div>
                <div>
                  <Etiqueta id="np-ext-resp" texto="Responsable externo" />
                  <input
                    id="np-ext-resp"
                    type="text"
                    value={responsableExterno}
                    disabled={guardando}
                    onChange={(e) => setResponsableExterno(e.target.value)}
                    placeholder="Quién los recibe"
                    className={`${CAMPO} mt-1`}
                  />
                </div>
              </div>
            )}
          </fieldset>
        )}

        <div>
          <Etiqueta id="np-obs" texto="Observaciones" opcional />
          <textarea
            id="np-obs"
            rows={3}
            value={observaciones}
            disabled={guardando}
            onChange={(e) => setObservaciones(e.target.value)}
            className={`${CAMPO} mt-1`}
          />
        </div>

        <PieModal
          error={error}
          enLinea={enLinea}
          guardando={guardando}
          puedeConfirmar={puedeConfirmar}
          textoConfirmar="Registrar préstamo"
          onCerrar={onCerrar}
          onConfirmar={() => void confirmar()}
        />
      </div>
    </ModalBase>
  );
}
