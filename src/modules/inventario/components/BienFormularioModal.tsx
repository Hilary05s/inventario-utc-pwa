import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudOff,
  Info,
  Loader2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { estaDriveConfigurado, procesarFotoArchivo } from '../services/driveFotoService';
import {
  actualizarBien,
  crearBien,
  type FotoLocalCapturada,
} from '../services/inventarioService';
import type {
  BienFormularioValues,
  BienRow,
  BienVista,
  CatalogosInventario,
  ContextoResguardo,
  EstadoBien,
  EstadoFisicoOficial,
} from '../types';
import {
  CONTEXTOS_RESGUARDO,
  ESTADOS_BIEN,
  ESTADOS_FISICOS_OFICIALES,
  nombreCompletoUsuario,
  validarNumInventarioInterno,
} from '../utils';

interface Props {
  bienEditando: BienVista | null;
  catalogos: CatalogosInventario;
  actorId: number | null;
  enLinea: boolean;
  onCerrar: () => void;
  onGuardado: () => Promise<void>;
}

const INPUT_CLASS =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none';

function valoresIniciales(
  bien: BienVista | null,
  catalogos: CatalogosInventario,
): BienFormularioValues {
  if (bien) {
    return {
      articuloId: bien.articuloId,
      descripcion: bien.descripcion,
      numInventarioInterno: bien.numInventarioInterno,
      contextoResguardo: bien.contextoResguardo,
      edificioId: bien.edificioId,
      espacioId: bien.espacioId,
      responsableId: bien.responsableId,
      marcaId: bien.marcaId,
      modeloId: bien.modeloId,
      numSerie: bien.numSerie ?? '',
      costo: bien.costo,
      numFactura: bien.numFactura ?? '',
      tipoBienId: bien.tipoBienId,
      estado: bien.estado,
      estadoFisicoOficial: bien.estadoFisicoOficial,
      imagenRuta: bien.imagenRuta ?? '',
      qrCodigo: bien.qrCodigo ?? '',
      codigoBarras: bien.codigoBarras ?? '',
      nfcUid: bien.nfcUid ?? '',
    };
  }

  const primerEdificio = catalogos.edificios.find((e) => e.activo !== false) ?? catalogos.edificios[0];
  const primerTipo = catalogos.tiposBien.find((t) => t.activo !== false) ?? catalogos.tiposBien[0];
  return {
    articuloId: 0,
    descripcion: '',
    numInventarioInterno: '09',
    contextoResguardo: 'edificio',
    edificioId: primerEdificio?.id ?? 0,
    espacioId: null,
    responsableId: null,
    marcaId: null,
    modeloId: null,
    numSerie: '',
    costo: null,
    numFactura: '',
    tipoBienId: primerTipo?.id ?? 0,
    estado: 'usable',
    estadoFisicoOficial: 'B',
    imagenRuta: '',
    qrCodigo: '',
    codigoBarras: '',
    nfcUid: '',
  };
}

export function BienFormularioModal({
  bienEditando,
  catalogos,
  actorId,
  enLinea,
  onCerrar,
  onGuardado,
}: Props) {
  const [form, setForm] = useState<BienFormularioValues>(() =>
    valoresIniciales(bienEditando, catalogos),
  );
  const [costoTexto, setCostoTexto] = useState<string>(() =>
    bienEditando?.costo !== null && bienEditando?.costo !== undefined
      ? String(bienEditando.costo)
      : '',
  );
  const [articuloPrellenado, setArticuloPrellenado] = useState(false);
  const [mostrarCodigos, setMostrarCodigos] = useState(() =>
    Boolean(bienEditando?.qrCodigo || bienEditando?.codigoBarras || bienEditando?.nfcUid),
  );
  const [fotoLocal, setFotoLocal] = useState<FotoLocalCapturada | null>(null);
  const [procesandoFoto, setProcesandoFoto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultadoCreado, setResultadoCreado] = useState<{
    modo: 'online' | 'offline';
    bien?: BienRow;
    advertencias: string[];
  } | null>(null);

  const driveConfigurado = estaDriveConfigurado();

  const espaciosFiltrados = useMemo(
    () =>
      catalogos.espacios.filter(
        (e) => e.edificio_id === form.edificioId && e.activo !== false,
      ),
    [catalogos.espacios, form.edificioId],
  );

  const modelosFiltrados = useMemo(() => {
    if (!form.marcaId) return [];
    return catalogos.modelos.filter(
      (m) => m.marca_id === form.marcaId && m.activo !== false,
    );
  }, [catalogos.modelos, form.marcaId]);

  const usuariosActivos = useMemo(
    () => catalogos.usuarios.filter((u) => u.activo !== false),
    [catalogos.usuarios],
  );

  const internoValido = validarNumInventarioInterno(form.numInventarioInterno);

  const handleSeleccionArticulo = (articuloIdStr: string) => {
    const id = Number(articuloIdStr) || 0;
    const art = catalogos.articulos.find((a) => a.id === id);
    if (!art) {
      setForm((prev) => ({ ...prev, articuloId: 0 }));
      setArticuloPrellenado(false);
      return;
    }

    setForm((prev) => {
      const prevArt = catalogos.articulos.find((a) => a.id === prev.articuloId);
      const debeAutollenarDesc =
        !bienEditando && (!prev.descripcion.trim() || prev.descripcion === prevArt?.nombre);
      return {
        ...prev,
        articuloId: art.id,
        descripcion: debeAutollenarDesc ? art.nombre : prev.descripcion,
        costo: art.precio !== null ? art.precio : prev.costo,
        numFactura: art.num_factura ?? prev.numFactura,
        tipoBienId: art.tipo_bien_id ?? prev.tipoBienId,
        imagenRuta:
          !bienEditando && !prev.imagenRuta && art.imagen_ruta ? art.imagen_ruta : prev.imagenRuta,
      };
    });

    if (art.precio !== null && art.precio !== undefined) {
      setCostoTexto(String(art.precio));
    }
    setArticuloPrellenado(true);
  };

  const handleSeleccionEdificio = (edificioIdStr: string) => {
    const edificioId = Number(edificioIdStr) || 0;
    setForm((prev) => {
      const espacioSigueValido = catalogos.espacios.some(
        (e) => e.id === prev.espacioId && e.edificio_id === edificioId,
      );
      return {
        ...prev,
        edificioId,
        espacioId: espacioSigueValido ? prev.espacioId : null,
      };
    });
  };

  const handleSeleccionMarca = (marcaIdStr: string) => {
    const marcaId = marcaIdStr ? Number(marcaIdStr) : null;
    setForm((prev) => {
      const modeloSigueValido =
        marcaId !== null &&
        catalogos.modelos.some((m) => m.id === prev.modeloId && m.marca_id === marcaId);
      return {
        ...prev,
        marcaId,
        modeloId: modeloSigueValido ? prev.modeloId : null,
      };
    });
  };

  const handleFotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcesandoFoto(true);
    setError(null);
    try {
      const procesada = await procesarFotoArchivo(file);
      setFotoLocal(procesada);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar la fotografía.');
    } finally {
      setProcesandoFoto(false);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!internoValido) {
      setError(
        'El número de inventario interno debe tener 7 dígitos iniciando con 09 (ej. 0900123).',
      );
      return;
    }

    const costoNumerico =
      costoTexto.trim() === '' ? null : Number(costoTexto.replace(',', '.'));
    if (costoNumerico !== null && (Number.isNaN(costoNumerico) || costoNumerico < 0)) {
      setError('Ingresa un costo válido.');
      return;
    }

    const payloadForm: BienFormularioValues = {
      ...form,
      costo: costoNumerico,
    };

    setGuardando(true);
    try {
      const res = bienEditando
        ? await actualizarBien({
            bien: bienEditando,
            values: payloadForm,
            actorId,
            fotoLocal,
          })
        : await crearBien({
            values: payloadForm,
            actorId,
            fotoLocal,
          });

      await onGuardado();

      // Para altas nuevas mostramos los códigos generados por los triggers de Supabase (o el aviso offline)
      if (!bienEditando) {
        setResultadoCreado({
          modo: res.modo,
          bien: res.bien,
          advertencias: res.advertencias,
        });
      } else {
        onCerrar();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el bien.');
    } finally {
      setGuardando(false);
    }
  };

  if (resultadoCreado) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
      >
        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-full ${
                resultadoCreado.modo === 'online'
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-amber-100 text-amber-700'
              }`}
            >
              {resultadoCreado.modo === 'online' ? (
                <CheckCircle2 className="h-6 w-6" />
              ) : (
                <CloudOff className="h-6 w-6" />
              )}
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {resultadoCreado.modo === 'online'
                  ? 'Bien registrado correctamente'
                  : 'Bien guardado en cola offline'}
              </h3>
              <p className="text-xs text-slate-500">
                {resultadoCreado.modo === 'online'
                  ? 'Códigos asignados automáticamente por la base de datos:'
                  : 'Se enviará a Supabase automáticamente al recuperar conexión.'}
              </p>
            </div>
          </div>

          {resultadoCreado.bien && (
            <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">Núm. inventario interno</span>
                <span className="font-mono font-semibold text-slate-900">
                  {resultadoCreado.bien.num_inventario_interno}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">Núm. inventario (trigger)</span>
                <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                  {resultadoCreado.bien.num_inventario || 'Pendiente'}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">Núm. resguardo (trigger)</span>
                <span className="font-mono text-xs font-semibold text-slate-900">
                  {resultadoCreado.bien.num_resguardo || 'Sin asignar'}
                </span>
              </div>
            </div>
          )}

          {resultadoCreado.advertencias.length > 0 && (
            <div className="mt-3 space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              {resultadoCreado.advertencias.map((adv, idx) => (
                <p key={idx}>{adv}</p>
              ))}
            </div>
          )}

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={onCerrar}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              Aceptar
            </button>
          </div>
        </div>
      </div>
    );
  }

  const previewImg = fotoLocal?.previewDataUrl || bienEditando?.fotoPendientePreview || form.imagenRuta;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="form-bien-titulo"
    >
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="form-bien-titulo" className="text-lg font-bold text-slate-900">
              {bienEditando ? 'Editar bien' : 'Registrar nuevo bien'}
            </h2>
            <p className="text-xs text-slate-500">
              {enLinea
                ? 'Los códigos de inventario y resguardo se generan automáticamente vía triggers.'
                : 'Sin conexión: el registro se guardará en IndexedDB y se sincronizará al volver internet.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Cerrar formulario"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {bienEditando && (
              <div className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-2">
                <div>
                  <span className="text-slate-500">Núm. inventario (trigger):</span>{' '}
                  <strong className="font-mono text-slate-900">
                    {bienEditando.numInventario || 'Pendiente'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Núm. resguardo (trigger):</span>{' '}
                  <strong className="font-mono text-slate-900">
                    {bienEditando.numResguardo || 'Sin asignar'}
                  </strong>
                </div>
              </div>
            )}

            {/* Artículo del catálogo & prellenado */}
            <div className="space-y-3 rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">1. Artículo y clasificación</h3>
                {articuloPrellenado && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                    <Sparkles className="h-3 w-3" />
                    Pre-llenado desde catálogo
                  </span>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Artículo del catálogo <span className="text-red-600">*</span>
                  </label>
                  <select
                    required
                    value={form.articuloId || ''}
                    onChange={(e) => handleSeleccionArticulo(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">Selecciona un artículo...</option>
                    {catalogos.articulos.map((art) => (
                      <option key={art.id} value={art.id}>
                        {art.codigo} — {art.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Descripción del bien <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.descripcion}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, descripcion: e.target.value }))
                    }
                    placeholder="Ej. Computadora de escritorio Lab 1"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Núm. inventario interno (09XXXXX) <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={7}
                    inputMode="numeric"
                    value={form.numInventarioInterno}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        numInventarioInterno: e.target.value.replace(/\D/g, ''),
                      }))
                    }
                    placeholder="0900001"
                    className={`${INPUT_CLASS} font-mono ${
                      form.numInventarioInterno.length > 2 && !internoValido
                        ? 'border-red-400 focus:border-red-500'
                        : ''
                    }`}
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Formato obligatorio: 09 seguido de 5 dígitos.
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Tipo de bien <span className="text-red-600">*</span>
                  </label>
                  <select
                    required
                    value={form.tipoBienId || ''}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, tipoBienId: Number(e.target.value) || 0 }))
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="">Selecciona...</option>
                    {catalogos.tiposBien
                      .filter((t) => t.activo !== false || t.id === form.tipoBienId)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nombre}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Costo (MXN)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={costoTexto}
                    onChange={(e) => setCostoTexto(e.target.value)}
                    placeholder="0.00"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Núm. de factura
                  </label>
                  <input
                    type="text"
                    value={form.numFactura}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, numFactura: e.target.value }))
                    }
                    placeholder="Ej. FAC-2026-001"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </div>

            {/* Marca, modelo y estado */}
            <div className="space-y-3 rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-semibold text-slate-900">
                2. Detalles técnicos y estado
              </h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Marca</label>
                  <select
                    value={form.marcaId ?? ''}
                    onChange={(e) => handleSeleccionMarca(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">Sin marca</option>
                    {catalogos.marcas
                      .filter((m) => m.activo !== false || m.id === form.marcaId)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nombre}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Modelo</label>
                  <select
                    value={form.modeloId ?? ''}
                    disabled={!form.marcaId}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        modeloId: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    className={`${INPUT_CLASS} disabled:bg-slate-100 disabled:text-slate-400`}
                  >
                    <option value="">
                      {form.marcaId ? 'Sin modelo' : 'Elige una marca primero'}
                    </option>
                    {modelosFiltrados.map((mod) => (
                      <option key={mod.id} value={mod.id}>
                        {mod.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Núm. de serie
                  </label>
                  <input
                    type="text"
                    value={form.numSerie}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, numSerie: e.target.value }))
                    }
                    placeholder="Opcional"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Estado operativo
                  </label>
                  <select
                    value={form.estado}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        estado: e.target.value as EstadoBien,
                      }))
                    }
                    className={INPUT_CLASS}
                  >
                    {ESTADOS_BIEN.map((opt) => (
                      <option key={opt.valor} value={opt.valor}>
                        {opt.etiqueta}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Estado físico oficial
                  </label>
                  <select
                    value={form.estadoFisicoOficial}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        estadoFisicoOficial: e.target.value as EstadoFisicoOficial,
                      }))
                    }
                    className={INPUT_CLASS}
                  >
                    {ESTADOS_FISICOS_OFICIALES.map((opt) => (
                      <option key={opt.valor} value={opt.valor}>
                        {opt.etiqueta}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Contexto de resguardo <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={form.contextoResguardo}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        contextoResguardo: e.target.value as ContextoResguardo,
                      }))
                    }
                    className={INPUT_CLASS}
                  >
                    {CONTEXTOS_RESGUARDO.map((opt) => (
                      <option key={opt.valor} value={opt.valor}>
                        {opt.etiqueta}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Ubicación y responsable */}
            <div className="space-y-3 rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-semibold text-slate-900">
                3. Ubicación y responsable
              </h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Edificio <span className="text-red-600">*</span>
                  </label>
                  <select
                    required
                    value={form.edificioId || ''}
                    onChange={(e) => handleSeleccionEdificio(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">Selecciona edificio...</option>
                    {catalogos.edificios
                      .filter((ed) => ed.activo !== false || ed.id === form.edificioId)
                      .map((ed) => (
                        <option key={ed.id} value={ed.id}>
                          {ed.clave ? `${ed.clave} — ` : ''}
                          {ed.nombre}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Espacio</label>
                  <select
                    value={form.espacioId ?? ''}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        espacioId: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="">Sin espacio asignado</option>
                    {espaciosFiltrados.map((esp) => (
                      <option key={esp.id} value={esp.id}>
                        {esp.clave ? `${esp.clave} · ` : ''}
                        {esp.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Responsable
                  </label>
                  <select
                    value={form.responsableId ?? ''}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        responsableId: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="">Sin responsable</option>
                    {usuariosActivos.map((u) => (
                      <option key={u.id} value={u.id}>
                        {nombreCompletoUsuario(u)}
                        {u.rolNombre ? ` (${u.rolNombre})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Fotografía */}
            <div className="space-y-3 rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">4. Fotografía del bien</h3>
                {!driveConfigurado && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                    Edge Function Drive pendiente
                  </span>
                )}
              </div>

              {!driveConfigurado && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <span>
                    La Edge Function de Google Drive está pendiente de configurar. Puedes tomar/elegir
                    una foto (se guardará en IndexedDB para subirla cuando se configure) o pegar un
                    enlace manualmente en <code>imagen_ruta</code>.
                  </span>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-[130px_1fr]">
                <div className="relative flex h-28 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50">
                  {previewImg ? (
                    <>
                      <img
                        src={previewImg}
                        alt="Vista previa del bien"
                        className="h-full w-full object-cover"
                      />
                      {fotoLocal && (
                        <button
                          type="button"
                          onClick={() => setFotoLocal(null)}
                          className="absolute top-1 right-1 rounded-full bg-slate-900/75 p-1 text-white hover:bg-red-600"
                          title="Quitar foto capturada"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </>
                  ) : (
                    <Camera className="h-6 w-6 text-slate-400" />
                  )}
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50">
                      {procesandoFoto ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Camera className="h-4 w-4" />
                      )}
                      <span>{procesandoFoto ? 'Procesando imagen...' : 'Tomar / subir fotografía'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handleFotoChange}
                        className="sr-only"
                      />
                    </label>
                    {fotoLocal && (
                      <span className="ml-2 text-xs text-emerald-700">
                        Lista ({fotoLocal.fileName})
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Enlace directo (<code>imagen_ruta</code>)
                    </label>
                    <input
                      type="url"
                      value={form.imagenRuta}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, imagenRuta: e.target.value }))
                      }
                      placeholder="https://drive.google.com/..."
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Códigos de escaneo opcionales */}
            <div className="rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setMostrarCodigos((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                <span>5. Códigos QR, barras y NFC (opcional)</span>
                {mostrarCodigos ? (
                  <ChevronUp className="h-4 w-4 text-slate-500" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-500" />
                )}
              </button>
              {mostrarCodigos && (
                <div className="grid gap-3 border-t border-slate-200 p-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Código QR
                    </label>
                    <input
                      type="text"
                      value={form.qrCodigo}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, qrCodigo: e.target.value }))
                      }
                      placeholder="Ej. QR-0900001"
                      className={`${INPUT_CLASS} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Código de barras
                    </label>
                    <input
                      type="text"
                      value={form.codigoBarras}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, codigoBarras: e.target.value }))
                      }
                      placeholder="Ej. 7501234567890"
                      className={`${INPUT_CLASS} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      NFC UID
                    </label>
                    <input
                      type="text"
                      value={form.nfcUid}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, nfcUid: e.target.value }))
                      }
                      placeholder="Ej. 04:A1:B2:C3"
                      className={`${INPUT_CLASS} font-mono`}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
            <button
              type="button"
              onClick={onCerrar}
              disabled={guardando}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{bienEditando ? 'Guardar cambios' : 'Registrar bien'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

