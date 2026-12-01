import { useState } from 'react';
import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react';
import { candidatosParaContexto } from '../services/resguardosService';
import type {
  BienDisponible,
  Candidato,
  Contexto,
  DatosResguardos,
  ResguardoVista,
  ResponsableNuevo,
} from '../types';
import { ETIQUETA_CONTEXTO, normalizar } from '../utils';
import { ModalBase } from './ModalBase';

const CAMPO =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-slate-900 disabled:bg-slate-100';

function aResponsable(c: Candidato): ResponsableNuevo | null {
  if (!c.identificador) return null;
  return {
    usuarioId: c.usuarioId,
    nombre: c.nombre,
    numProfesor: c.identificador.numProfesor,
    adscripcionClave: c.identificador.adscripcionClave,
  };
}

function mensajeDe(e: unknown): string {
  return e instanceof Error ? e.message : 'Error desconocido';
}

// --- Piezas compartidas -----------------------------------------------------

function SelectorResponsable({
  candidatos,
  contexto,
  valor,
  disabled,
  onCambiar,
}: {
  candidatos: Candidato[];
  contexto: Contexto;
  valor: string;
  disabled: boolean;
  onCambiar: (v: string) => void;
}) {
  const elegido = candidatos.find((c) => String(c.usuarioId) === valor) ?? null;
  const ident = elegido?.identificador ?? null;

  return (
    <div>
      <label htmlFor="responsable" className="block text-sm font-medium text-slate-900">
        Nuevo responsable
      </label>
      <select
        id="responsable"
        value={valor}
        disabled={disabled}
        onChange={(e) => onCambiar(e.target.value)}
        className={`${CAMPO} mt-1`}
      >
        <option value="">Selecciona un profesor</option>
        {candidatos.map((c) => (
          <option key={c.usuarioId} value={c.usuarioId} disabled={!c.identificador}>
            {c.nombre}
            {c.identificador ? '' : ` — sin identificador de ${ETIQUETA_CONTEXTO[contexto].toLowerCase()}`}
          </option>
        ))}
      </select>
      {candidatos.length === 0 && (
        <p className="mt-1 text-xs text-slate-500">No hay profesores activos registrados.</p>
      )}
      {ident && (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-slate-50 p-3 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Número de profesor</dt>
            <dd className="font-medium text-slate-900">{ident.numProfesor}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Folio SIIA</dt>
            <dd className="font-medium text-slate-900">{ident.folio ?? '—'}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-xs text-slate-500">Adscripción</dt>
            <dd className="font-medium text-slate-900">
              {ident.adscripcionClave} · {ident.adscripcionNombre}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="text-xs text-slate-500">Número de resguardo</dt>
            <dd className="font-medium text-slate-900">
              {ident.adscripcionClave}-{ident.numProfesor}-### (se asigna el siguiente consecutivo al guardar)
            </dd>
          </div>
        </dl>
      )}
    </div>
  );
}

function CampoObservaciones({
  valor,
  disabled,
  onCambiar,
}: {
  valor: string;
  disabled: boolean;
  onCambiar: (v: string) => void;
}) {
  return (
    <div>
      <label htmlFor="observaciones" className="block text-sm font-medium text-slate-900">
        Observaciones <span className="font-normal text-slate-500">(opcional)</span>
      </label>
      <textarea
        id="observaciones"
        rows={3}
        value={valor}
        disabled={disabled}
        onChange={(e) => onCambiar(e.target.value)}
        className={`${CAMPO} mt-1`}
      />
    </div>
  );
}

function Pie({
  error,
  enLinea,
  guardando,
  puedeConfirmar,
  textoConfirmar,
  peligro = false,
  onCerrar,
  onConfirmar,
}: {
  error: string | null;
  enLinea: boolean;
  guardando: boolean;
  puedeConfirmar: boolean;
  textoConfirmar: string;
  peligro?: boolean;
  onCerrar: () => void;
  onConfirmar: () => void;
}) {
  return (
    <div className="space-y-3">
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
          onClick={onConfirmar}
          disabled={!puedeConfirmar || guardando || !enLinea}
          className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50 ${
            peligro ? 'bg-red-700 hover:bg-red-800' : 'bg-slate-900 hover:bg-slate-800'
          }`}
        >
          {guardando && <RefreshCw className="h-4 w-4 animate-spin" />}
          {guardando ? 'Guardando…' : textoConfirmar}
        </button>
      </div>
    </div>
  );
}

// --- Asignar ----------------------------------------------------------------

export function ModalAsignar({
  bienes,
  datos,
  enLinea,
  onCerrar,
  onConfirmar,
}: {
  bienes: BienDisponible[];
  datos: DatosResguardos;
  enLinea: boolean;
  onCerrar: () => void;
  onConfirmar: (p: {
    bien: BienDisponible;
    responsable: ResponsableNuevo;
    observaciones: string;
  }) => Promise<void>;
}) {
  const [filtro, setFiltro] = useState('');
  const [bienId, setBienId] = useState('');
  const [usuarioId, setUsuarioId] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bien = bienes.find((b) => String(b.id) === bienId) ?? null;
  const q = normalizar(filtro);
  const opciones = bienes
    .filter(
      (b) =>
        q === '' ||
        normalizar(`${b.numInventario ?? ''} ${b.numInventarioInterno} ${b.descripcion}`).includes(q),
    )
    .slice(0, 100);
  if (bien && !opciones.some((o) => o.id === bien.id)) opciones.unshift(bien);

  const candidatos = bien ? candidatosParaContexto(datos, bien.contexto) : [];
  const candidato = candidatos.find((c) => String(c.usuarioId) === usuarioId) ?? null;
  const responsable = candidato ? aResponsable(candidato) : null;

  const responsableActual =
    bien?.responsableActualId != null
      ? datos.usuarios.find((u) => u.id === bien.responsableActualId)
      : null;

  const confirmar = async () => {
    if (!bien || !responsable) return;
    setGuardando(true);
    setError(null);
    try {
      await onConfirmar({ bien, responsable, observaciones });
    } catch (e) {
      setError(mensajeDe(e));
      setGuardando(false);
    }
  };

  return (
    <ModalBase
      titulo="Nuevo resguardo"
      subtitulo="Asigna un bien sin responsable a un profesor."
      onCerrar={onCerrar}
      bloqueado={guardando}
    >
      <div className="space-y-4">
        {bienes.length === 0 ? (
          <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
            No hay bienes disponibles: todos tienen un resguardo activo, están dados de baja o reportados como perdidos.
          </p>
        ) : (
          <div>
            <label htmlFor="buscar-bien" className="block text-sm font-medium text-slate-900">
              Bien
            </label>
            <input
              id="buscar-bien"
              type="search"
              value={filtro}
              disabled={guardando}
              onChange={(e) => setFiltro(e.target.value)}
              placeholder="Filtrar por inventario o descripción"
              className={`${CAMPO} mt-1`}
            />
            <select
              aria-label="Bien a asignar"
              value={bienId}
              disabled={guardando}
              onChange={(e) => {
                setBienId(e.target.value);
                setUsuarioId('');
              }}
              className={`${CAMPO} mt-2`}
            >
              <option value="">
                Selecciona un bien ({bienes.length} {bienes.length === 1 ? 'disponible' : 'disponibles'})
              </option>
              {opciones.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.numInventario ?? b.numInventarioInterno} · {b.descripcion}
                </option>
              ))}
            </select>
            {coincidenciasRecortadas(bienes.length, q, opciones.length) && (
              <p className="mt-1 text-xs text-slate-500">
                Se muestran los primeros 100. Usa el filtro para acotar.
              </p>
            )}
          </div>
        )}

        {bien && (
          <>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-slate-50 p-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Contexto del bien</dt>
                <dd className="font-medium text-slate-900">{ETIQUETA_CONTEXTO[bien.contexto]}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Ubicación</dt>
                <dd className="font-medium text-slate-900">
                  {bien.edificioNombre ?? '—'} · {bien.espacioNombre ?? 'Sin espacio'}
                </dd>
              </div>
            </dl>
            {responsableActual && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Este bien figura a nombre de {responsableActual.nombre} {responsableActual.apellidos} pero no
                tiene un resguardo activo. Al asignarlo se reemplazará ese responsable.
              </p>
            )}
            <SelectorResponsable
              candidatos={candidatos}
              contexto={bien.contexto}
              valor={usuarioId}
              disabled={guardando}
              onCambiar={setUsuarioId}
            />
            <CampoObservaciones valor={observaciones} disabled={guardando} onCambiar={setObservaciones} />
          </>
        )}

        <Pie
          error={error}
          enLinea={enLinea}
          guardando={guardando}
          puedeConfirmar={bien !== null && responsable !== null}
          textoConfirmar="Asignar bien"
          onCerrar={onCerrar}
          onConfirmar={() => void confirmar()}
        />
      </div>
    </ModalBase>
  );
}

function coincidenciasRecortadas(total: number, q: string, mostradas: number): boolean {
  return q === '' ? total > 100 : mostradas >= 100;
}

// --- Cambiar responsable ----------------------------------------------------

export function ModalCambiar({
  resguardo,
  datos,
  enLinea,
  onCerrar,
  onConfirmar,
}: {
  resguardo: ResguardoVista;
  datos: DatosResguardos;
  enLinea: boolean;
  onCerrar: () => void;
  onConfirmar: (p: {
    resguardo: ResguardoVista;
    responsable: ResponsableNuevo;
    observaciones: string;
  }) => Promise<void>;
}) {
  const [usuarioId, setUsuarioId] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const candidatos = candidatosParaContexto(datos, resguardo.contexto).filter(
    (c) => c.usuarioId !== resguardo.usuarioId,
  );
  const candidato = candidatos.find((c) => String(c.usuarioId) === usuarioId) ?? null;
  const responsable = candidato ? aResponsable(candidato) : null;

  const confirmar = async () => {
    if (!responsable) return;
    setGuardando(true);
    setError(null);
    try {
      await onConfirmar({ resguardo, responsable, observaciones });
    } catch (e) {
      setError(mensajeDe(e));
      setGuardando(false);
    }
  };

  return (
    <ModalBase
      titulo="Cambiar responsable"
      subtitulo="Se cierra el resguardo actual (queda en el historial) y se crea uno nuevo."
      onCerrar={onCerrar}
      bloqueado={guardando}
    >
      <div className="space-y-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-slate-50 p-3 text-sm">
          <div className="col-span-2">
            <dt className="text-xs text-slate-500">Bien</dt>
            <dd className="font-medium text-slate-900">
              {resguardo.descripcion} ({resguardo.numInventario ?? resguardo.numInventarioInterno})
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Responsable actual</dt>
            <dd className="font-medium text-slate-900">{resguardo.profesorNombre}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Contexto</dt>
            <dd className="font-medium text-slate-900">{ETIQUETA_CONTEXTO[resguardo.contexto]}</dd>
          </div>
        </dl>
        <SelectorResponsable
          candidatos={candidatos}
          contexto={resguardo.contexto}
          valor={usuarioId}
          disabled={guardando}
          onCambiar={setUsuarioId}
        />
        <CampoObservaciones valor={observaciones} disabled={guardando} onCambiar={setObservaciones} />
        <Pie
          error={error}
          enLinea={enLinea}
          guardando={guardando}
          puedeConfirmar={responsable !== null}
          textoConfirmar="Cambiar responsable"
          onCerrar={onCerrar}
          onConfirmar={() => void confirmar()}
        />
      </div>
    </ModalBase>
  );
}

// --- Liberar ----------------------------------------------------------------

export function ModalLiberar({
  resguardo,
  enLinea,
  onCerrar,
  onConfirmar,
}: {
  resguardo: ResguardoVista;
  enLinea: boolean;
  onCerrar: () => void;
  onConfirmar: (p: { resguardo: ResguardoVista; observaciones: string }) => Promise<void>;
}) {
  const [observaciones, setObservaciones] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirmar = async () => {
    setGuardando(true);
    setError(null);
    try {
      await onConfirmar({ resguardo, observaciones });
    } catch (e) {
      setError(mensajeDe(e));
      setGuardando(false);
    }
  };

  return (
    <ModalBase
      titulo="Liberar resguardo"
      subtitulo="Esta acción cierra el resguardo."
      onCerrar={onCerrar}
      bloqueado={guardando}
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-700">
          ¿Liberar el resguardo de <strong>{resguardo.descripcion}</strong> a cargo de{' '}
          <strong>{resguardo.profesorNombre}</strong>? El bien quedará{' '}
          <strong>sin responsable y sin número de resguardo</strong>. El resguardo se conserva en el
          historial como liberado.
        </p>
        <CampoObservaciones valor={observaciones} disabled={guardando} onCambiar={setObservaciones} />
        <Pie
          error={error}
          enLinea={enLinea}
          guardando={guardando}
          puedeConfirmar
          textoConfirmar="Liberar resguardo"
          peligro
          onCerrar={onCerrar}
          onConfirmar={() => void confirmar()}
        />
      </div>
    </ModalBase>
  );
}