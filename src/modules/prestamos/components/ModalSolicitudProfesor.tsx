import { useMemo, useState } from 'react';
import type { FilaBienPrestable, FilaUsuario, DatosPrestamos } from '../types';
import type {
  NuevaSolicitudEntreProfesores,
  ResultadoSolicitud,
} from '../services/prestamosEscritura';
import { normalizar } from '../utils';
import { ModalBase } from './ModalBase';
import { PieModal } from './PieModal';

const CAMPO =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-slate-900 disabled:bg-slate-100';

interface Props {
  /** Usuario con el que se está trabajando (un profesor, o secretaria/administrador a nombre de uno) */
  usuarioActual: FilaUsuario | null;
  /** Bienes que se pueden prestar (ya sin los que están en otro préstamo abierto) */
  disponibles: FilaBienPrestable[];
  datos: DatosPrestamos;
  enLinea: boolean;
  onCerrar: () => void;
  onConfirmar: (n: NuevaSolicitudEntreProfesores) => Promise<ResultadoSolicitud | void>;
}

function nombreDe(u: FilaUsuario): string {
  return `${u.nombre} ${u.apellidos}`;
}

export function ModalSolicitudProfesor({
  usuarioActual,
  disponibles,
  datos,
  enLinea,
  onCerrar,
  onConfirmar,
}: Props) {
  // Fecha de hoy (AAAA-MM-DD), calculada una sola vez al abrir la ventana
  const [hoy] = useState(() => new Date().toLocaleDateString('en-CA'));

  const [solicitanteSel, setSolicitanteSel] = useState('');
  const [filtro, setFiltro] = useState('');
  const [bienId, setBienId] = useState('');
  const [destinoId, setDestinoId] = useState('');
  const [fecha, setFecha] = useState('');
  const [motivo, setMotivo] = useState('');
  const [lugar, setLugar] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Un profesor solicita para sí mismo. Secretaria/administrador eligen al profesor.
  const esProfesor = usuarioActual?.roles?.nombre === 'profesor';
  const profesores = datos.usuarios.filter(
    (u) => u.activo !== false && u.roles?.nombre === 'profesor',
  );
  const solicitante: FilaUsuario | null = esProfesor
    ? usuarioActual
    : (profesores.find((u) => String(u.id) === solicitanteSel) ?? null);

  // Dueño de cada bien = el responsable del resguardo vigente
  const duenos = useMemo(
    () => new Map(datos.resguardos.map((r) => [r.bien_id, r.usuario_id])),
    [datos.resguardos],
  );
  const usuarioPorId = useMemo(
    () => new Map(datos.usuarios.map((u) => [u.id, u])),
    [datos.usuarios],
  );

  // Solo se puede pedir un bien que esté a cargo de OTRO profesor
  const q = normalizar(filtro);
  const solicitables = disponibles.filter((b) => {
    const dueno = duenos.get(b.id);
    if (dueno === undefined || !solicitante || dueno === solicitante.id) return false;
    if (q === '') return true;
    return normalizar(`${b.num_inventario ?? ''} ${b.num_inventario_interno} ${b.descripcion}`).includes(q);
  });
  const opciones = solicitables.slice(0, 100);

  const bien = disponibles.find((b) => String(b.id) === bienId) ?? null;
  const dueno = bien ? (usuarioPorId.get(duenos.get(bien.id) ?? -1) ?? null) : null;
  if (bien && !opciones.some((o) => o.id === bien.id)) opciones.unshift(bien);

  const destino = datos.espacios.find((e) => String(e.id) === destinoId) ?? null;
  const destinosPorEdificio = new Map<string, typeof datos.espacios>();
  for (const e of datos.espacios) {
    if (e.activo === false || (bien && e.id === bien.espacio_id)) continue;
    const grupo = e.edificios?.nombre ?? 'Sin edificio';
    destinosPorEdificio.set(grupo, [...(destinosPorEdificio.get(grupo) ?? []), e]);
  }

  const puedeConfirmar =
    solicitante !== null &&
    bien !== null &&
    dueno !== null &&
    destino !== null &&
    fecha !== '' &&
    fecha >= hoy &&
    motivo.trim() !== '';

  const confirmar = async () => {
    if (!solicitante || !bien || !dueno || !destino) return;
    setGuardando(true);
    setError(null);
    try {
      await onConfirmar({
        solicitante: { id: solicitante.id, nombre: nombreDe(solicitante) },
        bien,
        receptor: { id: dueno.id, nombre: nombreDe(dueno) },
        destino,
        fechaDevolucionEst: fecha,
        motivo,
        lugarEntrega: lugar,
        usuarios: datos.usuarios,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error desconocido');
      setGuardando(false);
    }
  };

  return (
    <ModalBase
      titulo="Solicitar préstamo a otro profesor"
      subtitulo="La solicitud queda pendiente; la secretaría la gestiona y se avisa a la administración y a la dirección."
      onCerrar={onCerrar}
      bloqueado={guardando}
      ancho="amplio"
    >
      <div className="space-y-5">
        {/* Solicitante */}
        {esProfesor ? (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
            Solicitante: <strong>{usuarioActual ? nombreDe(usuarioActual) : '—'}</strong>
          </p>
        ) : (
          <div>
            <label htmlFor="sp-solicitante" className="block text-sm font-medium text-slate-900">
              Profesor solicitante
            </label>
            <select
              id="sp-solicitante"
              value={solicitanteSel}
              disabled={guardando}
              onChange={(e) => {
                setSolicitanteSel(e.target.value);
                setBienId('');
              }}
              className={`${CAMPO} mt-1`}
            >
              <option value="">Selecciona al profesor que solicita</option>
              {profesores.map((u) => (
                <option key={u.id} value={u.id}>
                  {nombreDe(u)}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Bien */}
        <div>
          <label htmlFor="sp-buscar" className="block text-sm font-medium text-slate-900">
            Bien que necesitas
          </label>
          <input
            id="sp-buscar"
            type="search"
            value={filtro}
            disabled={guardando || !solicitante}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder="Filtrar por inventario o descripción"
            className={`${CAMPO} mt-1`}
          />
          <select
            aria-label="Bien solicitado"
            value={bienId}
            disabled={guardando || !solicitante}
            onChange={(e) => {
              setBienId(e.target.value);
              setDestinoId('');
            }}
            className={`${CAMPO} mt-2`}
          >
            <option value="">
              {!solicitante
                ? 'Primero elige al solicitante'
                : `Selecciona un bien (${solicitables.length} ${solicitables.length === 1 ? 'disponible' : 'disponibles'})`}
            </option>
            {opciones.map((b) => {
              const d = usuarioPorId.get(duenos.get(b.id) ?? -1);
              return (
                <option key={b.id} value={b.id}>
                  {b.num_inventario ?? b.num_inventario_interno} · {b.descripcion}
                  {d ? ` — a cargo de ${nombreDe(d)}` : ''}
                </option>
              );
            })}
          </select>
          <p className="mt-1 text-xs text-slate-500">
            Solo aparecen bienes a cargo de otro profesor y que no estén en otro préstamo pendiente,
            activo o vencido.
          </p>
        </div>

        {bien && dueno && (
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-500">Profesor responsable del bien</dt>
              <dd className="font-medium text-slate-900">{nombreDe(dueno)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Ubicación actual</dt>
              <dd className="font-medium text-slate-900">
                {bien.espacios?.nombre ?? 'Sin espacio'}
                {bien.edificios ? ` (${bien.edificios.nombre})` : ''}
              </dd>
            </div>
          </dl>
        )}

        {bien && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="sp-destino" className="block text-sm font-medium text-slate-900">
                  Espacio donde lo usarás
                </label>
                <select
                  id="sp-destino"
                  value={destinoId}
                  disabled={guardando}
                  onChange={(e) => setDestinoId(e.target.value)}
                  className={`${CAMPO} mt-1`}
                >
                  <option value="">Selecciona el espacio</option>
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
              <div>
                <label htmlFor="sp-fecha" className="block text-sm font-medium text-slate-900">
                  Devolución estimada
                </label>
                <input
                  id="sp-fecha"
                  type="date"
                  value={fecha}
                  min={hoy}
                  disabled={guardando}
                  onChange={(e) => setFecha(e.target.value)}
                  className={`${CAMPO} mt-1`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="sp-motivo" className="block text-sm font-medium text-slate-900">
                Motivo de la solicitud
              </label>
              <textarea
                id="sp-motivo"
                rows={3}
                value={motivo}
                disabled={guardando}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Para qué necesitas el bien"
                className={`${CAMPO} mt-1`}
              />
            </div>

            <div>
              <label htmlFor="sp-lugar" className="block text-sm font-medium text-slate-900">
                Lugar de entrega <span className="font-normal text-slate-500">(opcional)</span>
              </label>
              <input
                id="sp-lugar"
                type="text"
                value={lugar}
                disabled={guardando}
                onChange={(e) => setLugar(e.target.value)}
                className={`${CAMPO} mt-1`}
              />
            </div>
          </>
        )}

        <PieModal
          error={error}
          enLinea={enLinea}
          guardando={guardando}
          puedeConfirmar={puedeConfirmar}
          textoConfirmar="Enviar solicitud"
          onCerrar={onCerrar}
          onConfirmar={() => void confirmar()}
        />
      </div>
    </ModalBase>
  );
}
