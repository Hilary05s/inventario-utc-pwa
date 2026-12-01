import { useState } from 'react';
import { AlertTriangle, ArrowRight, RefreshCw, WifiOff } from 'lucide-react';
import type { FilaBienMovible, FilaEspacio, FilaUsuario } from '../types';
import { normalizar } from '../utils';
import { ModalBase } from './ModalBase';

const CAMPO =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-slate-900 disabled:bg-slate-100';

interface Props {
  bienes: FilaBienMovible[];
  espacios: FilaEspacio[];
  usuarios: FilaUsuario[];
  enLinea: boolean;
  onCerrar: () => void;
  onConfirmar: (p: {
    bien: FilaBienMovible;
    destino: FilaEspacio;
    usuarioId: number;
    motivo: string;
    fecha: string;
  }) => Promise<void>;
}

export function ModalNuevoMovimiento({
  bienes,
  espacios,
  usuarios,
  enLinea,
  onCerrar,
  onConfirmar,
}: Props) {
  // Fecha de hoy (YYYY-MM-DD) calculada una sola vez al abrir la ventana
  const [hoy] = useState(() => new Date().toLocaleDateString('en-CA'));

  const [filtro, setFiltro] = useState('');
  const [bienId, setBienId] = useState('');
  const [destinoId, setDestinoId] = useState('');
  const [usuarioId, setUsuarioId] = useState('');
  const [motivo, setMotivo] = useState('');
  const [fecha, setFecha] = useState(hoy);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bien = bienes.find((b) => String(b.id) === bienId) ?? null;
  const destino = espacios.find((e) => String(e.id) === destinoId) ?? null;

  // Lista de bienes filtrable (máximo 100 a la vez para que el selector sea ligero)
  const q = normalizar(filtro);
  const opcionesBien = bienes
    .filter(
      (b) =>
        q === '' ||
        normalizar(`${b.num_inventario ?? ''} ${b.num_inventario_interno} ${b.descripcion}`).includes(q),
    )
    .slice(0, 100);
  if (bien && !opcionesBien.some((o) => o.id === bien.id)) opcionesBien.unshift(bien);

  // Destinos agrupados por edificio, sin el espacio donde ya está el bien
  const destinosPorEdificio = new Map<string, FilaEspacio[]>();
  for (const e of espacios) {
    if (bien && e.id === bien.espacio_id) continue;
    const grupo = e.edificios?.nombre ?? 'Sin edificio';
    destinosPorEdificio.set(grupo, [...(destinosPorEdificio.get(grupo) ?? []), e]);
  }

  const usuariosActivos = usuarios.filter((u) => u.activo !== false);
  const cambiaDeEdificio = bien !== null && destino !== null && destino.edificio_id !== bien.edificio_id;

  const elegirBien = (id: string) => {
    setBienId(id);
    setDestinoId('');
    // Sugerimos como usuario relacionado al responsable actual del bien
    const elegido = bienes.find((b) => String(b.id) === id);
    const sugerido =
      elegido?.responsable_id != null &&
      usuariosActivos.some((u) => u.id === elegido.responsable_id)
        ? String(elegido.responsable_id)
        : '';
    setUsuarioId(sugerido);
  };

  const puedeConfirmar =
    bien !== null && destino !== null && usuarioId !== '' && motivo.trim() !== '' && fecha !== '';

  const confirmar = async () => {
    if (!bien || !destino || usuarioId === '') return;
    // Si la fecha es hoy se guarda la hora actual; si es otro día, a mediodía de ese día
    const fechaIso =
      fecha === hoy ? new Date().toISOString() : new Date(`${fecha}T12:00:00`).toISOString();
    setGuardando(true);
    setError(null);
    try {
      await onConfirmar({ bien, destino, usuarioId: Number(usuarioId), motivo, fecha: fechaIso });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error desconocido');
      setGuardando(false);
    }
  };

  return (
    <ModalBase
      titulo="Nuevo movimiento"
      subtitulo="Mueve un bien a otro espacio y deja constancia en el historial."
      onCerrar={onCerrar}
      bloqueado={guardando}
    >
      <div className="space-y-4">
        {/* 1. Bien */}
        <div>
          <label htmlFor="mov-buscar-bien" className="block text-sm font-medium text-slate-900">
            Bien a mover
          </label>
          <input
            id="mov-buscar-bien"
            type="search"
            value={filtro}
            disabled={guardando}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder="Filtrar por inventario o descripción"
            className={`${CAMPO} mt-1`}
          />
          <select
            aria-label="Bien a mover"
            value={bienId}
            disabled={guardando}
            onChange={(e) => elegirBien(e.target.value)}
            className={`${CAMPO} mt-2`}
          >
            <option value="">
              Selecciona un bien ({bienes.length} {bienes.length === 1 ? 'disponible' : 'disponibles'})
            </option>
            {opcionesBien.map((b) => (
              <option key={b.id} value={b.id}>
                {b.num_inventario ?? b.num_inventario_interno} · {b.descripcion}
              </option>
            ))}
          </select>
          {bienes.length > 100 && (
            <p className="mt-1 text-xs text-slate-500">Se muestran hasta 100. Usa el filtro para acotar.</p>
          )}
        </div>

        {bien && (
          <>
            {/* 2. Origen (automático) y destino */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
              <div>
                <p className="text-sm font-medium text-slate-900">Espacio de origen</p>
                <p className="mt-1 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
                  {bien.espacios?.nombre ?? 'Sin espacio'}
                  <span className="block text-xs text-slate-500">
                    {bien.edificios?.nombre ?? 'Sin edificio'}
                  </span>
                </p>
              </div>
              <ArrowRight className="hidden h-5 w-5 text-slate-400 sm:mb-3 sm:block" />
              <div>
                <label htmlFor="mov-destino" className="block text-sm font-medium text-slate-900">
                  Espacio de destino
                </label>
                <select
                  id="mov-destino"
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
            </div>

            {cambiaDeEdificio && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                El destino está en otro edificio: el bien cambiará de {bien.edificios?.nombre ?? 'su edificio'}{' '}
                a {destino?.edificios?.nombre ?? 'el nuevo edificio'}.
              </p>
            )}

            {/* 3. Usuario, fecha y motivo */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="mov-usuario" className="block text-sm font-medium text-slate-900">
                  Usuario relacionado
                </label>
                <select
                  id="mov-usuario"
                  value={usuarioId}
                  disabled={guardando}
                  onChange={(e) => setUsuarioId(e.target.value)}
                  className={`${CAMPO} mt-1`}
                >
                  <option value="">Selecciona un usuario</option>
                  {usuariosActivos.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nombre} {u.apellidos} ({u.roles?.nombre ?? 'sin rol'})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="mov-fecha" className="block text-sm font-medium text-slate-900">
                  Fecha del movimiento
                </label>
                <input
                  id="mov-fecha"
                  type="date"
                  value={fecha}
                  max={hoy}
                  disabled={guardando}
                  onChange={(e) => setFecha(e.target.value)}
                  className={`${CAMPO} mt-1`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="mov-motivo" className="block text-sm font-medium text-slate-900">
                Motivo
              </label>
              <textarea
                id="mov-motivo"
                rows={3}
                value={motivo}
                disabled={guardando}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Por qué se mueve el bien"
                className={`${CAMPO} mt-1`}
              />
            </div>

            <p className="text-xs text-slate-500">
              El responsable y el resguardo del bien no cambian; solo su ubicación.
            </p>
          </>
        )}

        {/* Avisos y botones */}
        {!enLinea && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
            <p>Sin conexión: esta operación necesita internet y no se puede guardar ahora.</p>
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{error}</p>
          </div>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCerrar}
            disabled={guardando}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void confirmar()}
            disabled={!puedeConfirmar || guardando || !enLinea}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {guardando && <RefreshCw className="h-4 w-4 animate-spin" />}
            {guardando ? 'Guardando…' : 'Registrar movimiento'}
          </button>
        </div>
      </div>
    </ModalBase>
  );
}